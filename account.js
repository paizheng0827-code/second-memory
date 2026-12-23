const Account = (() => {
  const bridge = window.desktop;
  const desktop = typeof bridge?.currentAccount === 'function';
  const mobileSession = 'sm_active_google_profile';
  const connectAfterLogin = 'sm_connect_after_login';
  const names = {github:'GitHub',google:'Google'};
  const valid = user => typeof user?.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(user.id)
    && ((user.provider === 'google' && typeof user.email === 'string' && user.email.includes('@'))
      || (user.provider === 'github' && typeof user.login === 'string' && user.login));
  let profile = null, sync = null, refreshImport = null;
  if (desktop) {
    profile = bridge.currentAccount();
  } else if (bridge?.mobile) {
    try { profile = {...JSON.parse(sessionStorage.getItem(mobileSession)),provider:'google'}; } catch {}
  }
  if (!valid(profile)) profile = null;
  function key(name) { return profile ? profile.provider + ':' + profile.id + ':' + name : name; }

  function init() {
    const el = id => document.getElementById(id);
    const avatar = document.querySelector('.profile');
    const note = el('accountNote'), title = el('accountName'), config = el('loginConfig');
    const buttons = {github:el('githubAccount'),google:el('googleAccount')};
    let settings, busy = false, timer, sequence = 0;
    const message = error => String(error?.message || '请稍后重试。').replace(/^Error invoking remote method .*?: Error: /, '');
    avatar.addEventListener('click', () => {
      showView('settings');
      title.focus({preventScroll:true});
    });
    el('accountReminder').onclick = () => el('openReminder').click();
    if (bridge?.platform && bridge.platform !== 'win32') document.querySelector('.capture-settings').hidden = true;

    function progress(pending) {
      busy = pending;
      for (const button of Object.values(buttons)) button.disabled = pending;
      el('rememberLogin').disabled=pending || el('rememberLogin').dataset.ready!=='yes';
      el('githubConnect').hidden = pending || !desktop || !!profile || !settings?.github;
      el('cancelAccount').hidden = !(desktop && pending && !profile);
      el('guestAccount').hidden = pending || !!profile;
      config.hidden = !desktop || pending || !!profile;
      if (!pending) {
        clearInterval(timer);
        el('githubPrompt').hidden = true;
        el('githubUserCode').textContent = '';
      }
    }

    function populate() {
      el('githubConnect').hidden = !settings.github;
      el('githubVerifyName').textContent = settings.githubName
        ? '请确认授权应用为“' + settings.githubName + '”，并核对发布者。' : '请核对应用和发布者。';
      for (const [provider,button] of Object.entries(buttons)) {
        const ready = Boolean(settings[provider]);
        const input = el(provider+'Client');
        input.value = settings[provider] || '';
        input.disabled = !!settings.locked[provider];
        button.textContent = ready ? '使用 ' + names[provider] + ' 登录' : '配置 ' + names[provider] + ' 登录';
        button.classList.toggle('configured',ready);
        if (input.disabled) {
          el(provider+'Guide').textContent = '此客户端 ID 已随应用提供。';
          el(provider === 'github' ? 'registerGithub' : 'registerGoogle').hidden = true;
        }
      }
      el('saveLoginConfig').disabled = settings.locked.github && settings.locked.google;
      el('loginConfigNote').textContent = '';
    }

    function explain() {
      if (settings.repair) {
        note.textContent = '本机登录配置已损坏，请重新填写并保存。词库和学习记录不受影响。';
        return;
      }
      if (settings.github) {
        note.textContent = '开启云同步后，应用会在你的 GitHub 个人账号下自动创建或连接私有仓库 second-memory-data。访客词库需单独导入。';
      } else if (settings.google) {
        note.textContent = '点击“使用 Google 登录”，在系统浏览器中完成授权。';
      } else {
        note.textContent = '尚未配置的平台需要先填写应用的公开客户端 ID。也可继续使用访客词库。';
      }
    }
    function openPage(page) {
      const current = sequence;
      bridge.openAccountPage(page).catch(err => {
        if (current !== sequence || (page === 'device' && el('githubPrompt').hidden)) return;
        el(page === 'device' ? 'accountNote' : 'loginConfigNote').textContent = '无法打开浏览器。' + message(err);
      });
    }
    el('registerGithub').onclick = () => openPage('github');
    el('registerGoogle').onclick = () => openPage('google');
    el('githubOpen').onclick = () => openPage('device');
    el('guestAccount').onclick = () => showView('learn');
    el('resetLoginConfig').onclick = () => { populate(); config.open = false; explain(); };
    el('loginConfigForm').onsubmit = async event => {
      event.preventDefault();
      const save = el('saveLoginConfig');
      save.disabled = true;
      try {
        settings = await bridge.configureAccount({github:el('githubClient').value,google:el('googleClient').value});
        populate();
        config.open = false;
        title.scrollIntoView({block:'nearest'});
        note.textContent = '本机配置已保存。' + (settings.github || settings.google ? '点击登录按钮即可验证账号。' : '当前使用访客词库。');
      } catch (error) {
        el('loginConfigNote').textContent = message(error);
      } finally { save.disabled = false; }
    };

    bridge?.onGithubCode?.(({code, expiresAt}) => {
      if (!busy) return;
      note.textContent = '等待 GitHub 授权，完成后会自动登录。';
      el('githubUserCode').textContent = code;
      el('githubPrompt').hidden = false;
      const update = () => {
        const seconds = Math.max(0,Math.ceil((expiresAt-Date.now())/1000));
        el('githubCountdown').textContent = Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') + ' 后过期';
        el('githubOpen').disabled = seconds === 0;
      };
      update();
      timer = setInterval(update,1000);
    });

    el('cancelAccount').onclick = async () => {
      ++sequence;
      try { await bridge.cancelSignIn(); note.textContent = '已取消登录，继续使用访客词库。'; }
      catch (err) { note.textContent = message(err); }
      finally { progress(false); }
    };

    async function login(provider,connect = false) {
      if (busy) return;
      if (desktop && !settings[provider]) {
        config.open = true;
        el(provider+'Client').focus();
        el(provider+'Client').scrollIntoView({block:'center'});
        return;
      }
      const current = ++sequence;
      progress(true);
      note.textContent = provider === 'google' ? '请在系统登录窗口确认 Google 账号…' : '正在申请 GitHub 设备验证码…';
      try {
        if (desktop) {
          await bridge.signIn(provider);
        } else {
          const user = await bridge.googleLogin();
          if (!valid({...user,provider})) throw Error('无法确认 Google 身份。');
          sessionStorage.setItem(mobileSession,JSON.stringify({id:user.id,name:String(user.name || ''),email:user.email}));
        }
        if (sequence !== current) return;
        if (connect) {
          const signed = bridge.currentAccount();
          if (signed?.provider === 'github') sessionStorage.setItem(connectAfterLogin,signed.id);
        }
        clearInterval(timer);
        el('githubPrompt').hidden = true;
        el('githubUserCode').textContent = '';
        el('cancelAccount').hidden = true;
        note.textContent = '授权成功，正在打开个人词库…';
        location.reload();
      } catch (err) {
        if (sequence === current) { progress(false); note.textContent = message(err); }
      }
    }
    async function logout() {
      progress(true);
      try {
        if (desktop) {
          await sync?.stop();
          await bridge.signOut();
        }
        else { await bridge?.googleLogout?.(); sessionStorage.removeItem(mobileSession); }
        location.reload();
      } catch (err) { progress(false); note.textContent = message(err); }
    }

    function setupImport(tag) {
      const button = el('importGuest'), info = el('guestTransferInfo');
      const receipt = key('guest_import_receipt');
      let loading = false;
      el('guestTransfer').hidden = false;
      function preview() {
        if (StudySnapshot.hasStudy(StudySnapshot.check(StudySnapshot.read(localStorage,key)))) {
          throw Error('这个账号已有学习记录。仅空账号可以导入，不会覆盖现有数据。');
        }
        const guest = StudySnapshot.check(StudySnapshot.read(localStorage));
        if (!StudySnapshot.hasStudy(guest)) throw Error('这台电脑上的访客还没有学习记录。');
        return guest;
      }
      function failure(error) {
        info.textContent = error instanceof SyntaxError ? '本机记录格式异常，未导入任何数据。' : message(error);
      }
      refreshImport = () => {
        if (loading) return;
        button.disabled = true;
        try {
          const stats = StudySnapshot.stats(preview());
          info.textContent = `访客有 ${stats.words} 个词，熟记 ${stats.mastered} 个。导入后保留访客原件，两份记录独立更新。`;
          button.disabled = false;
        } catch (error) { failure(error); }
      };
      button.onclick = async () => {
        if (loading || busy) return;
        loading = true;
        button.disabled = buttons.google.disabled = true;
        try {
          const guest = preview();
          const {words} = StudySnapshot.stats(guest);
          const copy = enabled => {
            const now = bridge.currentAccount();
            if (now?.id !== profile.id || now.provider !== profile.provider) throw Error('登录账号已切换，请重新打开设置。');
            const details = enabled ? '此账号已开启云同步，导入后会自动备份。' : '本次只导入到本机。';
            if (!window.confirm(`将本机访客的 ${words} 个词及学习记录复制到 ${tag}？\n\n包括星级、添加时间、复习安排、计划和考试记录。保留访客原件和账号已设置的偏好。\n\n${details}`)) return;
            StudySnapshot.copyGuest(localStorage,key,guest);
            try { sessionStorage.setItem(receipt,String(words)); } catch {}
            location.reload();
          };
          if (profile.provider === 'github') {
            info.textContent = '正在核对本机和 GitHub 云端记录…';
            if (!sync) throw Error('无法检查云同步状态，请重新登录。');
            await sync.beforeImport(copy);
          } else copy(false);
        } catch (error) {
          loading = false;
          refreshImport();
          failure(error);
          buttons.google.disabled = false;
          return;
        }
        loading = false;
        buttons.google.disabled = false;
        refreshImport();
      };
      refreshImport();
      const count = sessionStorage.getItem(receipt);
      if (count !== null) {
        sessionStorage.removeItem(receipt);
        showToast(`已导入 ${count} 个词及学习记录，访客原件已保留。`);
      }
    }

    if (bridge?.rememberAccount) {
      const box=el('rememberLogin'),hint=el('rememberNote');
      el('rememberRow').hidden=false;
      function showRemember(data) {
        box.checked=data.enabled;
        box.dataset.ready=(data.available||data.enabled)?'yes':'no';
        box.disabled=busy || box.dataset.ready!=='yes';
        hint.textContent=data.warning || (!data.available?'此电脑暂时无法保护登录信息。':
          data.enabled ? (data.shortLived?'当前授权到期后需重新登录。':
            (profile?'下次打开时自动验证此账号。':'登录成功后将记住该账号。')+'主动退出会取消自动登录。')
            :'仅在自己的电脑上开启。登录凭据由系统加密保存在本机。');
      }
      bridge.rememberAccount().then(data=>{
        showRemember(data);
        if (data.warning) showToast(data.warning);
      }).catch(()=>{hint.textContent='暂时无法读取自动登录设置。';});
      box.onchange=async()=>{
        const enable=box.checked;
        box.disabled=true;
        try {showRemember(await bridge.rememberAccount(enable));}
        catch(err) {box.checked=!enable;box.disabled=false;hint.textContent=message(err);}
      };
    }
    if (profile) {
      const tag = profile.provider === 'github' ? '@'+profile.login : profile.email;
      el('accountSource').textContent = names[profile.provider] + ' / 已登录';
      title.textContent = profile.name || tag;
      el('accountIdentity').hidden = false;
      el('accountIdentity').textContent = tag;
      showToast('已登录 ' + names[profile.provider] + ' · ' + tag);
      el('accountAvatar').textContent = avatar.textContent = Array.from(profile.name || tag)[0].toUpperCase();
      avatar.title = names[profile.provider] + ' · ' + tag;
      avatar.setAttribute('aria-label','账号设置 · ' + avatar.title);
      el('accountPrivacy').textContent = '此账号的本机词库与访客独立。退出登录后将回到访客模式。';
      if (profile.provider === 'github' && bridge?.syncAccount && typeof CloudSync !== 'undefined') {
        const connect = sessionStorage.getItem(connectAfterLogin) === profile.id;
        sessionStorage.removeItem(connectAfterLogin);
        sync = CloudSync.init(profile, key, bridge, avatar,connect);
        if (connect) queueMicrotask(() => {
          showView('settings');
          el('cloudPanel').scrollIntoView({block:'center',behavior:'instant'});
        });
      }
      if (desktop && typeof StudySnapshot !== 'undefined') setupImport(tag);
      buttons.google.textContent = '退出登录';
      buttons.google.onclick = logout;
      progress(false);
      return;
    }
    buttons.google.onclick = () => login('google');
    buttons.github.onclick = () => login('github');
    el('githubConnect').onclick = () => login('github',true);
    if (desktop) {
      bridge.accountSettings().then(data => {
        settings = data;
        buttons.github.hidden = false;
        progress(false);
        populate();
        explain();
      }).catch(error => { note.textContent = '无法读取登录配置。' + message(error); });
    } else if (bridge?.googleStatus) {
      bridge.googleStatus().then(enabled => {
        buttons.google.disabled = !enabled;
        if (!enabled) buttons.google.textContent = 'Google 登录待配置';
      }).catch(() => { note.textContent = '无法读取 Google 配置。'; });
    } else {
      buttons.google.hidden = true;
    }
  }
  return {key,init,changed:field => sync?.changed(field),refreshImport:()=>refreshImport?.()};
})();
