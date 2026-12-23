const { configuration } = require('./login-config');
const google = require('./google-desktop');
const github = require('./github-desktop');
const {createSync, installPage} = require('./github-sync');
const path = require('node:path');
const {rememberLogin,credentials}=require('./remember-login');

const pages = {
  google:'https://console.cloud.google.com/auth/clients',
  github:'https://github.com/settings/applications/new',
  device:github.verificationPage
};
const manualLink = 'https://github.com/new';

function registerAccounts({app, ipcMain, shell, BrowserWindow, screen, safeStorage, Notification}, getWindow, providers = {google,github}, configFactory = configuration) {
  let profile = null, attempt = null, config, cloud = null, guide = null;
  let loginVault;
  const vault=()=>loginVault??=rememberLogin(app.getPath('userData'),safeStorage);
  let session=null, remember=false, warning='', saving=false;
  const settings = () => config ??= configFactory(app.getPath('userData'));
  const loginState=()=>({enabled:remember,available:vault().available(),warning,
    shortLived:!!session?.expires && !session.refresh});
  async function restore() {
    try {
      const saved=await vault().restore(async()=> (await settings()).get(),providers);
      remember=!!saved.enabled;
      warning=saved.warning||'';
      if (!saved.session) return;
      const {provider,access}=saved.session;
      if (provider==='github') cloud=createSync(saved.user,access,app.getPath('userData'));
      profile={provider,...saved.user};
      session=saved.session;
    } catch {warning='自动登录未完成，请手动登录。';}
  }
  function trusted(event) {
    const win = getWindow();
    return !!win && !win.isDestroyed() && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame;
  }
  function handle(channel, callback) {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!trusted(event)) throw Error('无效的账号请求。');
      return callback(event,...args);
    });
  }
  require('./circle-desktop').registerCircle({app,safeStorage,Notification},handle,()=>profile,getWindow);
  function closeGuide() {
    if (guide && !guide.isDestroyed()) guide.close();
    guide = null;
  }
  function showGuide(active,step) {
    if (!BrowserWindow || active !== cloud) return;
    function load(panel) {
      panel.loadFile(path.join(__dirname,'sync-guide.html'),{hash:step})
        .catch(()=>{ if (guide===panel) closeGuide(); });
    }
    if (guide && !guide.isDestroyed()) {
      load(guide);
      return guide.showInactive();
    }
    const {workArea:area} = screen.getDisplayMatching(getWindow().getBounds());
    const width = 366, height = 298;
    const panel = new BrowserWindow({
      width,height,x:area.x+area.width-width-16,y:area.y+area.height-height-16,
      show:false,alwaysOnTop:true,resizable:false,autoHideMenuBar:true,maximizable:false,
      icon:path.join(__dirname,'assets','xinggu.png'),backgroundColor:'#f4effc',
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false}
    });
    guide = panel;
    panel.webContents.on('will-navigate',event=>event.preventDefault());
    panel.webContents.setWindowOpenHandler(({url})=>{
      if (guide === panel && active === cloud) {
        if (url === installPage) shell.openExternal(active.installUrl()).catch(()=>getWindow()?.show());
        if (url === manualLink) openCreate(active).catch(()=>getWindow()?.show());
      }
      return {action:'deny'};
    });
    panel.on('closed',()=>{ if (guide===panel) guide=null; });
    panel.once('ready-to-show',()=>{ if (guide===panel) panel.showInactive(); });
    load(panel);
  }
  async function openCreate(active) {
    await shell.openExternal(active.createUrl());
    showGuide(active,'manual');
  }
  function cancel() {
    closeGuide();
    attempt?.abort();
    attempt = null;
  }
  // Called once during page startup before any account-specific storage is read.
  ipcMain.on('account-current', event => { event.returnValue = trusted(event) ? profile : null; });
  handle('account-settings', async () => (await settings()).get());
  handle('account-remember',async (_,enable)=>{
    if (enable===undefined) return loginState();
    if (typeof enable!=='boolean' || saving || attempt) throw Error('请先完成当前操作。');
    saving=true;
    try {
      if (!enable) await vault().forget();
      else if (!vault().available()) throw Error('此设备暂时无法安全保存登录信息。');
      else if (profile) {
        if (!session) throw Error('请重新登录后再开启自动登录。');
        await vault().save(session);
      }
      remember=enable;
      warning='';
      return loginState();
    } finally {saving=false;}
  });
  handle('account-configure', async (_, data) => {
    if (attempt || profile) throw Error('请先退出账号或取消登录。');
    if (!data || typeof data.google !== 'string' || typeof data.github !== 'string') throw Error('无效的登录配置。');
    return (await settings()).save(data);
  });
  handle('account-close-guide',closeGuide);
  handle('account-open', async (_, page) => {
    if (page === 'createSyncRepo' || page === 'installSync') {
      const active = cloud;
      if (!active) throw Error('请先登录 GitHub。');
      if (page === 'createSyncRepo') return openCreate(active);
      const url = active.installUrl();
      await shell.openExternal(url);
      if (url === installPage) showGuide(active,'install');
      return;
    }
    if (typeof page !== 'string' || !Object.hasOwn(pages,page) || (page === 'device' && !attempt?.device)) {
      throw Error('无效的账号页面。');
    }
    await shell.openExternal(pages[page]);
  });
  handle('account-sync', async (_, input) => {
    const active = cloud;
    if (!active || profile?.provider !== 'github') throw Error('请先使用 GitHub 账号登录。');
    const result = await active.sync(input);
    if (active !== cloud) throw Error('登录状态已改变。');
    if (result.kind === 'ready') closeGuide();
    return result;
  });
  function clear() { cancel(); cloud?.close(); cloud = null; profile = null; session=null; }
  handle('account-cancel',clear);
  handle('account-logout',async ()=>{
    if (saving) throw Error('正在保存自动登录设置，请稍后再试。');
    await vault().forget();
    remember=false;
    warning='';
    clear();
  });
  handle('account-login',async (event, provider) => {
    if (provider !== 'github' && provider !== 'google') throw Error('不支持的登录方式。');
    if (attempt || profile || saving) throw Error('请先完成当前登录或退出账号。');
    const controller = new AbortController();
    attempt = controller;
    const {signal} = controller;
    try {
      const client = (await (await settings()).get())[provider];
      signal.throwIfAborted();
      if (!client) throw Error('请先在“登录配置”中填写公开客户端 ID。');
      let verified, next;
      const onVerified=(identity,token,reply)=>{
        next=credentials(provider,client,identity.id,reply||{access_token:token});
        if (provider==='github') verified=createSync(identity,token,app.getPath('userData'));
      };
      const user = provider === 'google'
        ? await providers.google.signIn(url => shell.openExternal(url), client, fetch, 180000, signal,{onVerified,remember})
        : await providers.github.signIn(client, ({code, expiresAt}) => {
          if (signal.aborted || !trusted(event)) return;
          controller.device = true;
          event.sender.send('github-code',{code,expiresAt});
        }, signal, {onVerified});
      signal.throwIfAborted();
      if (!trusted(event)) throw Error('登录窗口已关闭。');
      warning='';
      if (remember && next) {
        try {
          await vault().save(next);
          if (signal.aborted) await vault().forget();
        } catch {
          remember=false;
          warning='本次已登录，但自动登录信息保存失败。';
        }
        signal.throwIfAborted();
      }
      session=next||null;
      cloud = verified || null;
      profile = {provider,...user};
      const win = getWindow();
      win.show();
      win.focus();
      return true;
    } catch (error) {
      if (signal.aborted) throw Error('登录已取消。');
      if (error.name === 'TimeoutError') throw Error('登录请求超时，请检查网络后重试。');
      if (error instanceof TypeError || error instanceof SyntaxError) throw Error('无法连接登录服务，请检查网络后重试。');
      throw error;
    } finally {
      if (attempt === controller) attempt = null;
    }
  });
  return {cancel,clear,restore};
}
module.exports = {registerAccounts};
