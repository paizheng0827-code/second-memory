const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const handlers = {}, listeners = {}, windows = [];
let cropRect, shortcut, ready, monitor, savedSettings;
const image = { isEmpty: () => false, getSize: () => ({ width: 2000, height: 1200 }), crop(rect) { cropRect = rect; return { resize() { return this; }, toPNG() { return Buffer.from('png'); } }; } };
class FakeWindow {
  constructor(options) { this.options = options; this.events = {}; this.destroyed = false; this.webContents = { events: {}, send: (name, value) => { this.sent = { name, value }; if (name === 'dictionary-request') listeners['dictionary-reply']({ sender: this.webContents }, { requestId: value.requestId, value: { found: true } }); }, setWindowOpenHandler() {}, once(name, callback) { this.events[name] = callback; } }; windows.push(this); }
  loadFile(name) { this.file = name; }
  once(name, callback) { this.events[name] = callback; }
  on(name, callback) { this.events[name] = callback; }
  close() { this.destroyed = true; if (this.events.closed) this.events.closed(); }
  isDestroyed() { return this.destroyed; }
  show() {} focus() {}
}
FakeWindow.getAllWindows = () => windows.filter(window => !window.destroyed);
const display = { id: 42, scaleFactor: 2, bounds: { x: 100, y: 50, width: 1000, height: 600 }, workArea: { x: 100, y: 50, width: 1000, height: 600 } };
const electron = {
  app: { isPackaged: false, getPath: () => 'test-data', whenReady: () => ({ then: callback => { ready = callback(); } }), on() {} },
  BrowserWindow: FakeWindow,
  ipcMain: { handle: (name, callback) => { handlers[name] = callback; }, on: (name, callback) => { listeners[name] = callback; } },
  shell: {}, screen: { getCursorScreenPoint: () => ({ x: 200, y: 200 }), getDisplayNearestPoint: () => display, getAllDisplays: () => [display], screenToDipPoint: point => ({ x: point.x / 2, y: point.y / 2 }) },
  desktopCapturer: { getSources: async () => [{ display_id: '42', thumbnail: image }] },
  globalShortcut: { register: (key, callback) => { if (key === 'Alt+Shift+Z') return false; shortcut = callback; return true; }, unregister() {}, unregisterAll() {} }, Notification: { isSupported: () => false }
};
const fakeFs = { readFile: async () => { throw Error('missing'); }, mkdir: async () => {}, mkdtemp: async () => 'temp-dir', writeFile: async (name, data) => { if (String(name).endsWith('capture-settings.json')) savedSettings = JSON.parse(data); }, unlink: async () => {}, rmdir: async () => {} };
function fakeSpawn() { monitor = new EventEmitter(); monitor.stdout = new EventEmitter(); monitor.stdout.setEncoding = () => {}; monitor.stderr = new EventEmitter(); monitor.kill = () => { monitor.killed = true; }; return monitor; }
const context = vm.createContext({
  require: name => name === 'electron' ? electron : name === 'node:fs/promises' ? fakeFs : name === 'node:child_process' ? { spawn: fakeSpawn, execFile: (_exe, _args, _options, callback) => callback(null, 'ephemeral', '') } : require(name),
  __dirname: process.cwd(), process: { platform: 'win32', pid: 123, env: { SystemRoot: 'C:\\Windows' } },
  console, Buffer, setTimeout, clearTimeout, AbortSignal
});
vm.runInContext(fs.readFileSync('main.js', 'utf8'), context);

(async () => {
  await ready;
  assert.equal(typeof shortcut, 'function');
  const main = windows[0];
  assert.equal(await handlers['capture-shortcut-status']({ sender: main.webContents }), true);
  const start = await handlers['capture-start']({ sender: main.webContents }); assert.equal(start.ok, true);
  const overlay = windows[1]; assert.equal(overlay.file, 'capture.html');
  await listeners['capture-selection']({ sender: overlay.webContents }, { x: 100, y: 100, width: 200, height: 40 });
  assert.deepEqual({ ...cropRect }, { x: 200, y: 200, width: 400, height: 80 });
  const popup = windows[2]; assert.equal(popup.file, 'lookup.html'); assert.equal(popup._lookupInitial.text, 'ephemeral');
  assert.equal(popup.sent.name, 'lookup-ocr-result');
  const reply = await handlers['lookup-query']({ sender: popup.webContents }, 'ephemeral'); assert.equal(reply.found, true);
  assert.throws(() => handlers['lookup-query']({ sender: {} }, 'ephemeral'), /无效请求/);
  popup.events.blur();
  assert(popup.isDestroyed(), 'single-word screenshot closes on blur');
  const state = await handlers['capture-settings-save']({ sender: main.webContents }, { screenshotEnabled: false, selectionEnabled: true, closeSelectionOutside: false, shortcut: 'Control+Alt+X' });
  assert.equal(state.screenshotEnabled, false); assert.equal(state.selectionEnabled, true); assert.equal(savedSettings.shortcut, 'Control+Alt+X');
  assert.equal((await handlers['capture-start']({ sender: main.webContents })).ok, false);
  monitor.stdout.emit('data', 'READY\nTEXT|400|300|' + Buffer.from('triennial').toString('base64') + '\n');
  const selectedPopup = windows[3]; assert.equal(selectedPopup._lookupInitial.text, 'triennial');
  assert.equal((await handlers['capture-settings-get']({ sender: main.webContents })).selectionState, 'running');
  await assert.rejects(handlers['capture-settings-save']({ sender: main.webContents }, { screenshotEnabled: true, selectionEnabled: false, shortcut: 'Alt+Shift+Z' }), /占用/);
  assert.equal((await handlers['capture-settings-get']({ sender: main.webContents })).selectionEnabled, true);
  await handlers['capture-settings-save']({ sender: main.webContents }, { screenshotEnabled: true, selectionEnabled: false, shortcut: 'Control+Alt+X' });
  assert.equal(monitor.killed, true);
  selectedPopup.events.blur();
  assert(!selectedPopup.isDestroyed() && savedSettings.closeSelectionOutside===false);
  await handlers['capture-settings-save']({sender:main.webContents},{...savedSettings,closeSelectionOutside:true,closeScreenshotOutside:false});
  selectedPopup.events.blur();
  assert(selectedPopup.isDestroyed());
  const pinned = vm.runInContext("popupAt({x:300,y:300,height:0},{capture:true})",context);
  pinned.events.blur();
  assert(!pinned.isDestroyed());
  console.log('Capture, selection events, settings, shortcut conflicts and OCR handoff checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
