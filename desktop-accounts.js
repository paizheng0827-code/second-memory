const { configuration } = require('./login-config');
const google = require('./google-desktop');
const github = require('./github-desktop');

const pages = {
  google:'https://console.cloud.google.com/auth/clients',
  github:'https://github.com/settings/applications/new',
  device:github.verificationPage
};

function registerAccounts({app, ipcMain, shell}, getWindow, providers = {google,github}, configFactory = configuration) {
  let profile = null, attempt = null, config;
  const settings = () => config ??= configFactory(app.getPath('userData'));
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
  function cancel() {
    attempt?.abort();
    attempt = null;
  }
  // Called once during page startup before any account-specific storage is read.
  ipcMain.on('account-current', event => { event.returnValue = trusted(event) ? profile : null; });
  handle('account-settings', async () => (await settings()).get());
  handle('account-configure', async (_, data) => {
    if (attempt || profile) throw Error('请先退出账号或取消登录。');
    if (!data || typeof data.google !== 'string' || typeof data.github !== 'string') throw Error('无效的登录配置。');
    return (await settings()).save(data);
  });
  handle('account-open', async (_, page) => {
    if (typeof page !== 'string' || !Object.hasOwn(pages,page) || (page === 'device' && !attempt?.device)) {
      throw Error('无效的账号页面。');
    }
    await shell.openExternal(pages[page]);
  });
  function clear() { cancel(); profile = null; }
  handle('account-cancel',clear);
  handle('account-logout',clear);
  handle('account-login',async (event, provider) => {
    if (provider !== 'github' && provider !== 'google') throw Error('不支持的登录方式。');
    if (attempt || profile) throw Error('请先完成当前登录或退出账号。');
    const controller = new AbortController();
    attempt = controller;
    const {signal} = controller;
    try {
      const client = (await (await settings()).get())[provider];
      signal.throwIfAborted();
      if (!client) throw Error('请先在“登录配置”中填写公开客户端 ID。');
      const user = provider === 'google'
        ? await providers.google.signIn(url => shell.openExternal(url), client, fetch, 180000, signal)
        : await providers.github.signIn(client, ({code, expiresAt}) => {
          if (signal.aborted || !trusted(event)) return;
          controller.device = true;
          event.sender.send('github-code',{code,expiresAt});
        }, signal);
      signal.throwIfAborted();
      if (!trusted(event)) throw Error('登录窗口已关闭。');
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
  return {cancel,clear};
}
module.exports = {registerAccounts};
