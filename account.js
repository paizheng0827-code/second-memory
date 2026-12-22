const Account = (() => {
  const sessionKey = 'sm_active_google_profile';
  const valid = user => user && typeof user.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(user.id)
    && typeof user.email === 'string' && user.email.includes('@');
  let profile;
  try { profile = JSON.parse(sessionStorage.getItem(sessionKey)); } catch {}
  if (!valid(profile)) profile = null;
  function key(name) { return profile ? 'google:' + profile.id + ':' + name : name; }

  function init() {
    const button = document.querySelector('#googleAccount');
    const note = document.querySelector('#accountNote');
    const avatar = document.querySelector('.profile');
    const title = document.querySelector('#accountName');
    const bridge = window.desktop;
    avatar.addEventListener('click', () => { showView('settings'); title.focus({preventScroll: true}); });
    document.querySelector('#accountReminder').onclick = () => document.querySelector('#openReminder').click();
    if (bridge?.platform && bridge.platform !== 'win32') document.querySelector('.capture-settings').hidden = true;
    if (profile) {
      avatar.textContent = Array.from(profile.name || profile.email)[0].toUpperCase();
      avatar.setAttribute('aria-label','切换账号 · ' + profile.email);
      title.textContent = profile.name || 'Google 账号';
      note.textContent = profile.email + ' · 词库和学习进度仅保存在此设备。退出后可回到原来的访客词库。';
      button.textContent = '退出登录';
    }
    if (!profile && bridge?.googleStatus) {
      bridge.googleStatus().then(enabled => {
        if (!enabled) {
          button.disabled = true;
          button.textContent = 'Google 登录待配置';
          note.textContent = '词库和进度保存在这台设备上。发布者配置 Google 客户端 ID 后，即可使用独立的账号词库。';
        }
      }).catch(() => {});
    }
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (profile) {
          await bridge?.googleLogout?.();
          sessionStorage.removeItem(sessionKey);
        } else {
          if (!(await bridge?.googleStatus?.())) {
            note.textContent = '此版本还没有配置 Google 客户端 ID。你可以继续使用访客词库，学习进度会保留在本机。';
            return;
          }
          note.textContent = '请在系统登录窗口确认你的 Google 账号…';
          const user = await bridge.googleLogin();
          if (!valid(user)) throw Error('无法确认 Google 身份。');
          sessionStorage.setItem(sessionKey, JSON.stringify({ id:user.id, name:String(user.name || ''), email:user.email }));
        }
        location.reload();
      } catch (error) {
        note.textContent = '未能切换账号。' + String(error.message || '').replace(/^Error invoking remote method .*?: Error: /, '');
      } finally { button.disabled = false; }
    };
  }
  return { key, init };
})();
