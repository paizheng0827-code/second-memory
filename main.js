const { app, BrowserWindow, ipcMain, shell, screen, desktopCapturer, globalShortcut, nativeTheme, systemPreferences, Notification: DesktopNotification } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { execFile, spawn } = require('node:child_process');
const { Worker } = require('node:worker_threads');

let mainWindow = null;
const accounts = require(path.join(__dirname,'desktop-accounts.js')).registerAccounts({app, ipcMain, shell, BrowserWindow, screen,
  safeStorage:require('electron').safeStorage,Notification:DesktopNotification}, () => mainWindow);
let appTheme = 'dream';
const appIcon = path.join(__dirname, 'assets', 'xinggu.png');
let captureWindow = null;
let lookupWindow = null;
let captureBusy = false;
let shortcutRegistered = false;
let registeredShortcut = null;
let selectionMonitor = null;
let selectionState = 'off';
let selectionError = '';
const captureSupported = process.platform === 'win32' || process.platform === 'darwin';
const isMac = process.platform === 'darwin';
const macCaptureHelper = () => app.isPackaged
  ? path.join(process.resourcesPath, '..', 'Helpers', 'mac-capture')
  : path.join(__dirname, '.local-mac-capture', 'mac-capture');
const captureDefaults = { closeScreenshotOutside: true, closeSelectionOutside: true, screenshotEnabled: true, selectionEnabled: false, shortcut: 'CommandOrControl+Shift+X' };
let captureSettings = { ...captureDefaults };
let requestNumber = 0;
const pendingRequests = new Map();
let dictionaryWorker = null;
let dictionaryRequestId = 0;
const dictionaryPending = new Map();

ipcMain.on('app-theme', (event, theme) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || !['dream','soda','tech','starry','christmas'].includes(theme)) return;
  appTheme = theme;
  if (nativeTheme) nativeTheme.themeSource = theme==='starry' ? 'dark' : 'system';
  mainWindow.setBackgroundColor?.(theme==='starry' ? '#11192f' : theme==='christmas' ? '#f9f3e4' : '#e5ddf4');
  if (lookupWindow && !lookupWindow.isDestroyed()) lookupWindow.webContents.send('app-theme', theme);
});

function createWindow() {
  const window = new BrowserWindow({ width: 1440, height: 960, icon: appIcon, show: false, minWidth: 900, minHeight: 650, backgroundColor: '#e5ddf4', title: 'Second Memory', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  mainWindow = window;
  window.webContents.on?.('will-navigate', (event, url) => {
    // Account changes reload the current local document to reopen the correct word library.
    if (url !== window.webContents.getURL() || !url.startsWith('file://')) event.preventDefault();
  });
  window.webContents.on?.('did-start-loading', () => {
    accounts.cancel();
    if (lookupWindow && !lookupWindow.isDestroyed()) lookupWindow.close();
  });
  window.on('close', accounts.clear);
  window.webContents.once('did-finish-load', () => { if (!window.isDestroyed()) window.show(); });
  window.loadFile('index.html');
  window.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://platform.openai.com/')) shell.openExternal(url); return { action: 'deny' }; });
  window.on('focus', () => { if (isMac) sendCaptureState(); });
  window.on('closed', () => {
    if (mainWindow !== window) return;
    mainWindow = null;
    if (captureWindow && !captureWindow.isDestroyed()) captureWindow.close();
    if (lookupWindow && !lookupWindow.isDestroyed()) lookupWindow.close();
    if (isMac) {
      stopSelectionMonitor();
      if (registeredShortcut) globalShortcut.unregister(registeredShortcut);
      registeredShortcut = null; shortcutRegistered = false;
    }
  });
}
function startCaptureServices() {
  if (!captureSupported) return;
  try { updateRegisteredShortcut(captureSettings); } catch { shortcutRegistered = false; }
  if (captureSettings.selectionEnabled) startSelectionMonitor();
}
app.whenReady().then(async () => {
  if (process.platform==='win32') app.setAppUserModelId?.('com.secondmemory.desktop');
  await Promise.all([loadCaptureSettings(),accounts.restore()]); createWindow();
  startCaptureServices();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!mainWindow || mainWindow.isDestroyed()) { createWindow(); startCaptureServices(); } });
app.on('will-quit', () => { stopSelectionMonitor(); globalShortcut.unregisterAll(); if (dictionaryWorker) dictionaryWorker.terminate(); });

function getDictionaryWorker() {
  if (dictionaryWorker) return dictionaryWorker;
  const root = app.isPackaged ? process.resourcesPath : __dirname;
  const worker = new Worker(path.join(root, 'dictionary-worker.js'), { workerData: { dbPath: path.join(root, app.isPackaged ? 'dictionary.db' : 'dictionary-1.8.db') } });
  dictionaryWorker = worker;
  worker.on('message', message => { const pending = dictionaryPending.get(message.id); if (!pending) return; clearTimeout(pending.timer); dictionaryPending.delete(message.id); if (message.error) pending.reject(new Error(message.error)); else pending.resolve(message.value); });
  const failed = () => { if (dictionaryWorker !== worker) return; dictionaryWorker = null; for (const pending of dictionaryPending.values()) { clearTimeout(pending.timer); pending.reject(new Error('无法打开本地词典，请检查应用文件。')); } dictionaryPending.clear(); };
  worker.on('error', failed); worker.on('exit', failed);
  return worker;
}
function requestLargeDictionary(operation, payload = {}) {
  return new Promise((resolve, reject) => {
    const id = ++dictionaryRequestId;
    const timer = setTimeout(() => { dictionaryPending.delete(id); reject(new Error('词典查询超时，请缩小查询范围。')); }, 30000);
    dictionaryPending.set(id, { resolve, reject, timer });
    try { getDictionaryWorker().postMessage({ id, operation, payload }); }
    catch { clearTimeout(timer); dictionaryPending.delete(id); reject(new Error('无法启动本地词典。')); }
  });
}
ipcMain.handle('dictionary-search', (event, payload) => { if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。'); return requestLargeDictionary('search', payload); });
ipcMain.handle('dictionary-exact', (event, query) => { if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。'); return requestLargeDictionary('exact', { query }); });
ipcMain.handle('pk-words', (event, payload) => {
  if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。');
  return requestLargeDictionary('pkWords', payload);
});
ipcMain.handle('dictionary-translations', (event, terms) => {
  if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。');
  return requestLargeDictionary('translations', terms);
});

function validShortcut(value) {
  if (typeof value !== 'string') return false;
  const parts = value.split('+'), key = parts.pop(), allowed = ['CommandOrControl', 'Control', 'Alt', 'Shift'];
  return parts.length > 0 && parts.every(part => allowed.includes(part)) && new Set(parts).size === parts.length && parts.some(part => ['CommandOrControl', 'Control', 'Alt'].includes(part)) && /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key);
}

ipcMain.handle('pronunciation-audio', (event, text) => {
  if (!event.sender || (event.sender !== mainWindow?.webContents && event.sender !== lookupWindow?.webContents)) {
    throw new Error('无效的朗读请求。');
  }
  return require('./speech-audio.js').renderUSAudio(text);
});
async function loadCaptureSettings() {
  try {
    const saved = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'capture-settings.json'), 'utf8'));
    captureSettings = { closeScreenshotOutside: saved.closeScreenshotOutside !== false,
      closeSelectionOutside: saved.closeSelectionOutside !== false, screenshotEnabled: typeof saved.screenshotEnabled === 'boolean' ? saved.screenshotEnabled : true, selectionEnabled: saved.selectionEnabled === true, shortcut: validShortcut(saved.shortcut) ? saved.shortcut : captureDefaults.shortcut };
  } catch { captureSettings = { ...captureDefaults }; }
}
function shortcutAction() {
  startScreenCapture().then(result => { if (!result.ok && DesktopNotification.isSupported()) new DesktopNotification({ title: '屏幕取词', body: result.message }).show(); });
}
function updateRegisteredShortcut(settings) {
  const wanted = settings.screenshotEnabled ? settings.shortcut : null;
  if (wanted === registeredShortcut) { shortcutRegistered = Boolean(wanted); return; }
  const previous = registeredShortcut;
  if (previous) globalShortcut.unregister(previous);
  registeredShortcut = null; shortcutRegistered = false;
  if (wanted) {
    let ok = false; try { ok = globalShortcut.register(wanted, shortcutAction); } catch { ok = false; }
    if (!ok) {
      if (previous) { try { if (globalShortcut.register(previous, shortcutAction)) { registeredShortcut = previous; shortcutRegistered = true; } } catch {} }
      throw new Error('快捷键已被占用或不可用，请换一个组合。');
    }
    registeredShortcut = wanted; shortcutRegistered = true;
  }
}
function macScreenPermission() {
  try { return systemPreferences?.getMediaAccessStatus('screen') || 'unknown'; } catch { return 'unknown'; }
}
const macScreenPermissionMessage = '请在 macOS 系统设置 → 隐私与安全性 → 屏幕录制（或屏幕与系统录音）中允许 Second Memory，然后重新打开应用。';
const macSelectionPermissionMessage = '请在 macOS 系统设置 → 隐私与安全性 → 辅助功能中允许 Second Memory（如系统显示取词组件，也请授权），然后重新保存取词设置。';
function captureState() { return { ...captureSettings, shortcutRegistered, selectionState, selectionError, supported: captureSupported,
  platform: process.platform, ...(isMac ? { screenPermission: macScreenPermission() } : {}) }; }
function sendCaptureState() { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('capture-settings-status', captureState()); }
function stopSelectionMonitor() {
  const child = selectionMonitor; selectionMonitor = null; selectionState = 'off'; selectionError = '';
  if (child && !child.killed) child.kill();
}
function startSelectionMonitor(prompt = false) {
  if (selectionMonitor || !captureSupported) return;
  selectionState = 'starting'; selectionError = ''; sendCaptureState();
  const script = app.isPackaged ? path.join(process.resourcesPath, 'selection-monitor.ps1') : path.join(__dirname, 'selection-monitor.ps1');
  const executable = isMac ? macCaptureHelper() : path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = isMac ? ['selection', String(process.pid), ...(prompt ? ['--prompt'] : [])]
    : ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-OwnerPid', String(process.pid)];
  const failureMessage = isMac ? 'Mac 选中取词组件无法启动，请检查辅助功能权限，并重新保存取词设置。' : '选中取词已停止，请检查 Windows 无障碍组件并重新保存设置。';
  let child;
  try { child = spawn(executable, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch { selectionState = 'error'; selectionError = failureMessage; sendCaptureState(); return; }
  selectionMonitor = child; let buffer = '';
  child.stdout.setEncoding('utf8'); child.stdout.on('data', chunk => {
    if (selectionMonitor !== child || !captureSettings.selectionEnabled) return;
    buffer += chunk; if (buffer.length > 8192) buffer = '';
    let newline; while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim(); buffer = buffer.slice(newline + 1);
      if (line === 'READY') { selectionState = 'running'; selectionError = ''; sendCaptureState(); continue; }
      if (isMac && line === 'PERMISSION') { selectionState = 'permission'; selectionError = macSelectionPermissionMessage; sendCaptureState(); continue; }
      if (selectionState !== 'running') continue;
      if (lookupWindow?._lookupInitial?.capture) continue;
      const match = line.match(/^TEXT\|(-?\d+)\|(-?\d+)\|([A-Za-z0-9+/=]+)$/); if (!match || captureBusy) continue;
      const text = Buffer.from(match[3], 'base64').toString('utf8').trim();
      if (text.length > 120 || !/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*(?: [a-zA-Z]+(?:[-'][a-zA-Z]+)*)*$/.test(text)) continue;
      let point = { x: Number(match[1]), y: Number(match[2]) }; if (!Number.isSafeInteger(point.x) || !Number.isSafeInteger(point.y)) continue;
      if (!isMac) { try { point = screen.screenToDipPoint(point); } catch {} }
      popupAt({ x: point.x, y: point.y, width: 0, height: 0 }, { text, status: '' });
    }
  });
  child.stderr.on('data', () => {});
  const failed = () => { if (selectionMonitor !== child) return; selectionMonitor = null; selectionState = 'error'; selectionError = failureMessage; sendCaptureState(); };
  child.on('error', failed); child.on('exit', failed);
}
async function saveCaptureSettings(value) {
  if (!value || typeof value.screenshotEnabled !== 'boolean' || typeof value.selectionEnabled !== 'boolean' || !validShortcut(value.shortcut)) throw new Error('请选择有效的快捷键组合。');
  if (!captureSupported) throw new Error('屏幕取词和选中取词目前支持 Windows 和 macOS。');
  const next = { screenshotEnabled: value.screenshotEnabled, selectionEnabled: value.selectionEnabled, shortcut: value.shortcut };
  for (const key of ['closeScreenshotOutside','closeSelectionOutside']) {
    if (value[key] !== undefined && typeof value[key] !== 'boolean') throw new Error('请检查取词窗口设置。');
    next[key] = value[key] ?? captureSettings[key];
  }
  const previous = captureSettings;
  updateRegisteredShortcut(next);
  try { await fs.mkdir(app.getPath('userData'), { recursive: true }); await fs.writeFile(path.join(app.getPath('userData'), 'capture-settings.json'), JSON.stringify(next), 'utf8'); }
  catch { try { updateRegisteredShortcut(previous); } catch {} throw new Error('设置保存失败，请检查应用的数据目录。'); }
  captureSettings = next;
  if (next.selectionEnabled) {
    if (selectionState === 'error' || selectionState === 'permission') stopSelectionMonitor();
    startSelectionMonitor(true);
  } else stopSelectionMonitor();
  if (!next.screenshotEnabled && captureWindow && !captureWindow.isDestroyed()) captureWindow.close();
  sendCaptureState(); return captureState();
}

function popupAt(bounds, initial = { text: '', status: '正在本机识别英文…' }) {
  if (lookupWindow && !lookupWindow.isDestroyed()) lookupWindow.close();
  const area = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y }).workArea;
  const width = Math.min(initial.capture ? 1010 : 430, area.width);
  const height = Math.min(initial.capture ? 724 : 600, area.height);
  const x = Math.max(area.x, Math.min(bounds.x, area.x + area.width - width));
  const y = Math.max(area.y, Math.min(bounds.y + bounds.height + 10, area.y + area.height - height));
  const backgroundColor = appTheme==='starry' ? '#11192f' : appTheme==='christmas' ? '#f9f3e4' : '#f8f3fc';
  const window = new BrowserWindow({ x, y, width, height, minWidth: 350, minHeight: 400, frame: false, resizable: true, alwaysOnTop: true, skipTaskbar: true, backgroundColor, icon: appIcon, show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  if (isMac) window.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
  lookupWindow = window;
  window._lookupInitial = initial;
  // Single-word OCR and failed OCR both replace _lookupInitial. Keep the original source.
  const closeSetting = initial.capture ? 'closeScreenshotOutside' : 'closeSelectionOutside';
  window.on('blur', () => {
    if (lookupWindow === window && !window.isDestroyed() && captureSettings[closeSetting]) window.close();
  });
  window.loadFile('lookup.html');
  window.once('ready-to-show', () => {
    if (window.isDestroyed()) return;
    window.webContents.send('app-theme', appTheme);
    window.show();
  });
  window.on('closed', () => { if (lookupWindow === window) lookupWindow = null; });
  return window;
}

async function runLocalOcr(image) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'second-memory-ocr-'));
  const imagePath = path.join(directory, 'selection.png');
  try {
    const png = image.toPNG();
    await fs.writeFile(imagePath, png);
    const script = app.isPackaged ? path.join(process.resourcesPath, 'ocr.ps1') : path.join(__dirname, 'ocr.ps1');
    return await new Promise((resolve, reject) => {
      const executable = isMac ? macCaptureHelper() : path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const args = isMac ? ['ocr', imagePath] : ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-ImagePath', imagePath];
      execFile(executable, args, { windowsHide: true, timeout: 20000, maxBuffer: 1024 * 1024, encoding: 'utf8' }, (error, stdout, stderr) => {
        if (error) return reject(new Error(isMac ? 'Mac 本机文字识别失败，请检查应用文件或重新框选英文。' : String(stderr).includes('OCR_LANGUAGE_UNAVAILABLE') ? '请先在 Windows 设置中安装英语文字识别语言包。' : '本机文字识别失败，请检查 Windows 英语 OCR 组件。'));
        try {
          const raw = stdout.trim();
          if (!raw.startsWith('{')) return resolve({ text: raw });
          const parsed = require('./capture-batch.js').tokenize(JSON.parse(raw));
          resolve({ ...parsed, text: parsed.words.map(t => t.text).join(' '),
            image: parsed.words.length ? 'data:image/png;base64,' + png.toString('base64') : '' });
        } catch { reject(new Error('未能读取识别位置，请重新框选英文。')); }
      });
    });
  } finally {
    await fs.unlink(imagePath).catch(() => {});
    await fs.rmdir(directory).catch(() => {});
  }
}

async function startScreenCapture() {
  if (!captureSupported) return { ok: false, message: '屏幕取词目前支持 Windows 和 macOS。' };
  if (!captureSettings.screenshotEnabled) return { ok: false, message: '请先在设置中开启截图取词。' };
  if (captureBusy) return { ok: false, message: '请先完成或取消当前框选。' };
  captureBusy = true;
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const displays = screen.getAllDisplays();
    const maxWidth = Math.max(...displays.map(d => Math.ceil(d.bounds.width * d.scaleFactor)));
    const maxHeight = Math.max(...displays.map(d => Math.ceil(d.bounds.height * d.scaleFactor)));
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: maxWidth, height: maxHeight }, fetchWindowIcons: false });
    if (isMac && macScreenPermission() !== 'granted') throw new Error(macScreenPermissionMessage);
    const source = sources.find(item => item.display_id === String(display.id)) || (sources.length === 1 ? sources[0] : null);
    if (!source || source.thumbnail.isEmpty()) throw new Error('无法读取当前屏幕，请检查系统的屏幕录制权限。');
    const screenshot = source.thumbnail; const bounds = display.bounds;
    const overlay = new BrowserWindow({ ...bounds, frame: false, transparent: true, backgroundColor: '#00000000', resizable: false, movable: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: false, show: false, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    if (isMac) { overlay.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true }); overlay.setAlwaysOnTop?.(true, 'screen-saver'); }
    captureWindow = overlay;
    overlay.loadFile('capture.html');
    overlay.once('ready-to-show', () => { overlay.show(); overlay.focus(); });
    overlay.on('closed', () => { if (captureWindow === overlay) { captureWindow = null; captureBusy = false; } });
    overlay.webContents.once('did-finish-load', () => overlay.webContents.send('capture-ready'));
    overlay._captureImage = screenshot;
    overlay._displayBounds = bounds;
    return { ok: true };
  } catch (error) {
    captureBusy = false;
    if (isMac) sendCaptureState();
    return { ok: false, message: isMac && macScreenPermission() !== 'granted' ? macScreenPermissionMessage : error.message || '无法开始屏幕框选。' };
  }
}

ipcMain.handle('capture-start', async event => event.sender === mainWindow?.webContents ? startScreenCapture() : { ok: false, message: '无法启动屏幕取词。' });
ipcMain.handle('capture-shortcut-status', event => event.sender === mainWindow?.webContents && shortcutRegistered);
ipcMain.handle('capture-settings-get', event => { if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。'); return captureState(); });
ipcMain.handle('capture-settings-save', (event, settings) => { if (event.sender !== mainWindow?.webContents) throw new Error('无效请求。'); return saveCaptureSettings(settings); });
ipcMain.on('capture-cancel', event => { if (captureWindow && event.sender === captureWindow.webContents) captureWindow.close(); });
ipcMain.on('capture-selection', async (event, rectangle) => {
  if (!captureWindow || event.sender !== captureWindow.webContents) return;
  const overlay = captureWindow; const bounds = overlay._displayBounds; const image = overlay._captureImage;
  const values = ['x', 'y', 'width', 'height'].map(key => Number(rectangle?.[key]));
  if (values.some(value => !Number.isFinite(value)) || values[2] < 6 || values[3] < 6) { overlay.close(); return; }
  const [left, top, width, height] = values;
  const size = image.getSize();
  const x1 = Math.max(0, Math.min(size.width - 1, Math.floor(left * size.width / bounds.width)));
  const y1 = Math.max(0, Math.min(size.height - 1, Math.floor(top * size.height / bounds.height)));
  const x2 = Math.max(x1 + 1, Math.min(size.width, Math.ceil((left + width) * size.width / bounds.width)));
  const y2 = Math.max(y1 + 1, Math.min(size.height, Math.ceil((top + height) * size.height / bounds.height)));
  let crop = image.crop({ x: x1, y: y1, width: x2 - x1, height: y2 - y1 });
  const longEdge = Math.max(x2-x1, y2-y1);
  const factor = Math.min(3900/longEdge, x2-x1 < 1200 && y2-y1 < 2000 ? 2 : 1);
  if (factor !== 1) crop = crop.resize({ width: Math.max(1,Math.floor((x2-x1)*factor)), quality: 'best' });
  overlay.close();
  const popup = popupAt({ x: Math.round(bounds.x + left), y: Math.round(bounds.y + top), width, height },
    { capture:true, text:'', status:'正在本机识别英文…' });
  try {
    const result = await runLocalOcr(crop);
    popup._lookupInitial = { ...result, capture: Boolean(result.words?.length),
      status: result.text ? '' : '没有识别到英文，可以直接输入英文单词或词组。' };
  } catch (error) { popup._lookupInitial = { text: '', status: error.message }; }
  if (!popup.isDestroyed() && lookupWindow === popup) popup.webContents.send('lookup-ocr-result', popup._lookupInitial);
});

function requestDictionary(operation, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return Promise.reject(new Error('请先打开 Second Memory 主窗口。'));
  return new Promise((resolve, reject) => {
    const requestId = ++requestNumber;
    const timer = setTimeout(() => { pendingRequests.delete(requestId); reject(new Error('词库暂时没有响应，请重试。')); }, 10000);
    pendingRequests.set(requestId, { resolve, reject, timer });
    mainWindow.webContents.send('dictionary-request', { requestId, operation, payload });
  });
}
ipcMain.handle('lookup-initial', event => event.sender === lookupWindow?.webContents ? lookupWindow._lookupInitial : { text: '', status: '' });
ipcMain.handle('lookup-phrases', async event => {
  if (!lookupWindow || event.sender !== lookupWindow.webContents) throw new Error('无效请求。');
  const words = lookupWindow._lookupInitial.words;
  if (!words?.length) return { matches: [] };
  return require('./capture-batch.js').matchPhrases(words,
    keys => requestDictionary('phrases', keys), keys => requestLargeDictionary('phrases', keys));
});
ipcMain.handle('lookup-similar', async (event, term) => {
  if (!lookupWindow || event.sender !== lookupWindow.webContents || typeof term !== 'string' ||
      !/^[a-zA-Z]+$/.test(term) || term.length > 120) throw new Error('请输入英文单词。');
  const [local, large] = await Promise.all([requestDictionary('similar', term), requestLargeDictionary('similar', term)]);
  return [...new Set([...local, ...large])].slice(0, 6);
});
ipcMain.handle('lookup-query', (event, term) => { if (event.sender !== lookupWindow?.webContents) throw new Error('无效请求。'); return requestDictionary('query', term); });
ipcMain.handle('lookup-save', (event, payload) => { if (event.sender !== lookupWindow?.webContents) throw new Error('无效请求。'); return requestDictionary('save', payload); });
ipcMain.on('lookup-close', event => { if (lookupWindow && event.sender === lookupWindow.webContents) lookupWindow.close(); });
ipcMain.on('dictionary-reply', (event, response) => {
  if (event.sender !== mainWindow?.webContents) return;
  const pending = pendingRequests.get(response?.requestId); if (!pending) return;
  clearTimeout(pending.timer); pendingRequests.delete(response.requestId);
  if (response.error) pending.reject(new Error(response.error)); else pending.resolve(response.value);
});

ipcMain.handle('ask-ai', (_event, data) => require('./ai.js')(fetch).askAI(data));
ipcMain.handle('generate-word', (_event, data) => require('./ai.js')(fetch).generateWord(data));
