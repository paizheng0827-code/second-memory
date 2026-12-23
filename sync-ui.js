const CloudSync = (() => {
  function init(profile,key,bridge,avatar) {
    const el = id => document.getElementById(id);
    const run = el('cloudRun'), pause = el('cloudPause'), status = el('cloudStatus');
    const metaKey = key('sm_cloud_v1');
    let meta = {}, pending = null, timer, flight, dirty = false, stopped = false, closing = false;
    let booting = true, interacted = false, lastCheck = 0, firstChange = 0, importing = false;
    const time = value => new Date(value).toLocaleString('zh-CN',{hour12:false});
    const stats = v => v.words + ' 个词 · 熟记 ' + v.mastered + ' 个 · 每日 ' + v.goal + ' 新词' +
      (v.date ? '\n' + v.date + ' 已达标 ' + v.done + ' / ' + v.total : '');
    const labels = {sm_custom_words:'自建词条',sm_saved_ids:'收藏',sm_schedule:'复习安排',sm_review_ids:'旧版复习记录',
      sm_activity:'学习记录',sm_word_progress:'星级与时间',sm_daily_goal:'每日目标',sm_day_plan:'今日学习',
      sm_daily_exam_v1:'每日大考',sm_theme:'风格',sm_reminder:'提醒',sm_xinggu_sleep:'吉祥物'};
    const message = error => String(error?.message || '请稍后再试。').replace(/^Error invoking remote method .*?: Error: /,'');
    const off = '学习数据仅保存在本机。开启后自动备份到你的私有仓库。';
    function controls() {
      pause.hidden = !meta.enabled;
      run.textContent = meta.enabled ? '立即同步' : meta.enabled === false ? '恢复同步' : '开启同步';
      for (const button of [run,pause,el('cloudPull'),el('cloudPush')]) button.disabled = !!flight || importing;
    }
    function announce(text,alert = false) {
      status.textContent = text;
      el('saveMode').textContent = alert ? '检查同步' : meta.enabled
        ? (text.startsWith('已同步') ? '已同步' : '本机已保存') : '本地保存';
      avatar.toggleAttribute('data-sync-alert',alert);
    }
    function save(next) {
      localStorage.setItem(metaKey,JSON.stringify(next));
      meta = next;
    }
    function snapshot() {
      return StudySnapshot.read(localStorage,key);
    }
    function replace(data) {
      for (const field of StudySnapshot.fields) localStorage.removeItem(key(field));
      for (const field of StudySnapshot.fields) {
        if (Object.hasOwn(data,field)) localStorage.setItem(key(field),JSON.stringify(data[field]));
      }
    }
    function restore(result,before) {
      StudySnapshot.check(result.data);
      try {
        replace(result.data);
        save({enabled:true,base:result.base,last:Date.now()});
      } catch {
        replace(before);
        throw Error('本机存储空间不足，已还原之前的词库。');
      }
      stopped = true;
      sessionStorage.setItem(metaKey,'restored');
      location.reload();
    }
    function compare(result) {
      pending = result;
      const conflict = result.kind === 'conflict';
      el('cloudCompare').hidden = false;
      el('cloudPush').hidden = !conflict;
      el('cloudPull').hidden = !result.cloud;
      el('cloudDifferences').textContent = result.differences?.length
        ? '有差异的内容包括' + result.differences.map(k => labels[k]).join('、') + '。' : '';
      el('cloudLocalStats').textContent = stats(result.local);
      el('cloudRemoteStats').textContent = result.cloud
        ? stats(result.cloud) + '\n备份于 ' + time(result.updated) : '未找到上次的云端文件';
      const tip = conflict ? '两份数据不一致，自动同步已暂停。请确认要保留的版本。'
        : '其他设备更新了词库，完成当前学习后可载入云端版本。';
      announce(tip,true);
      showToast('云同步需要确认，请点击右上角头像。');
    }
    function clearCompare() {
      pending = null;
      el('cloudCompare').hidden = true;
    }
    function schedule() {
      if (stopped || closing || !meta.enabled || pending || flight) return;
      clearTimeout(timer);
      firstChange ||= Date.now();
      timer = setTimeout(() => start(),Math.min(3500,Math.max(0,firstChange+20000-Date.now())));
    }
    function changed(field) {
      if (booting || stopped || !StudySnapshot.fields.includes(field)) return;
      dirty = true;
      if (!meta.enabled && !pending) return;
      if (!meta.enabled) {
        clearCompare();
        announce('本机有新内容，点击开启同步可重新核对云端。',true);
        return;
      }
      if (pending) clearCompare();
      announce('已保存到本机，等待同步…');
      schedule();
    }
    async function execute(action,initial,bootData) {
      clearTimeout(timer);
      firstChange = 0;
      const expected = pending?.expected;
      clearCompare();
      lastCheck = Date.now();
      const before = snapshot();
      // Initial rendering can generate a new day plan. Compare the previous
      // snapshot first so midnight alone never counts as a competing edit.
      const data = bootData || before;
      dirty = false;
      if (action !== 'probe') announce('正在检查私有仓库和学习进度…');
      const result = await bridge.syncAccount({owner:profile.id,data,base:meta.base,action,expected});
      if (stopped) return;
      if (result.kind === 'off') return;
      const moved = dirty || JSON.stringify(before) !== JSON.stringify(snapshot());
      if (result.kind === 'download' || result.kind === 'conflict') {
        if (moved || (result.kind === 'conflict' && JSON.stringify(before) !== JSON.stringify(data))) {
          dirty = true;
          announce('本机数据刚刚更新，已取消替换。请重新同步。',true);
          return;
        }
        if (result.kind === 'download' && !closing &&
            (action === 'cloud' || (initial && !interacted))) {
          restore(result,before);
        } else {
          compare(result);
        }
        return;
      }
      if (result.kind === 'empty') {
        announce('已连接。添加单词后会自动备份。');
        return;
      }
      save({enabled:true,base:result.base,last:Date.now()});
      dirty = moved || JSON.stringify(data) !== JSON.stringify(before);
      const count = StudySnapshot.stats(data).words;
      announce(dirty ? '新的更改已保存，等待下一次同步…' :
        '已同步 ' + count + ' 个词 · ' + time(meta.last) + ' · 自动备份已开启');
      el('cloudSetup').open = false;
    }
    function start(action = 'sync',initial = false,bootData) {
      if (flight || stopped || importing || (!meta.enabled && action === 'sync')) return flight;
      flight = execute(action,initial,bootData).catch(error => {
        if (stopped || action === 'probe') return;
        dirty = false; // Retry on reconnect, timer, next edit or login, not in a tight loop.
        announce(message(error),true);
        if (!meta.base) el('cloudSetup').open = true;
      }).finally(() => {
        flight = null;
        controls();
        if (dirty) schedule();
      });
      controls();
      return flight;
    }
    function choose(action) {
      if (!pending || flight) return;
      const question = action === 'cloud' ? '用云端版本替换这台电脑的词库和进度？应用将刷新。'
        : '用本机版本替换云端词库和进度？其他设备会收到这次更新。';
      if (window.confirm(question)) start(action);
    }
    function enable(enabled) {
      try { save({...meta,enabled}); }
      catch { announce('无法保存同步设置，请检查本机存储空间。',true); return; }
      clearCompare();
      controls();
      if (enabled) start();
      else {
        clearTimeout(timer);
        announce('本机已暂停同步。私有仓库中的备份会保留。');
      }
    }
    el('cloudPanel').hidden = false;
    el('cloudRepo').textContent = profile.login + '/second-memory-data';
    try {
      meta = JSON.parse(localStorage.getItem(metaKey) || '{}');
      if (!meta || typeof meta !== 'object') throw Error();
    } catch {
      announce('无法读取本机同步设置，已暂停同步。',true);
      run.disabled = true;
      return;
    }
    controls();
    announce(meta.enabled ? '正在连接…' : meta.enabled === false ? '本机已暂停同步。' : off);
    run.onclick = () => meta.enabled ? start() : enable(true);
    pause.onclick = () => enable(false);
    el('cloudPull').onclick = () => choose('cloud');
    el('cloudPush').onclick = () => choose('local');
    for (const [button,page] of [['cloudCreate','createSyncRepo'],['cloudInstall','installSync']]) {
      el(button).onclick = () => bridge.openAccountPage(page).catch(err => announce(message(err),true));
    }
    if (sessionStorage.getItem(metaKey) === 'restored') {
      sessionStorage.removeItem(metaKey);
      showToast('已从 GitHub 私有仓库恢复学习记录。');
    }
    for (const event of ['keydown','pointerdown','input']) {
      window.addEventListener(event,() => {interacted = true;},{once:true,capture:true});
    }
    const check = () => {
      if (!pending && meta.enabled && !closing && !booting) start();
    };
    window.addEventListener('online',check);
    window.addEventListener('focus',() => { if (Date.now() - lastCheck > 30000) check(); });
    setInterval(check,120000);
    try {
      const original = snapshot();
      queueMicrotask(() => {
        booting = false;
        if (meta.enabled) start('sync',true,original);
        else if (meta.enabled === undefined && StudySnapshot.fresh(original)) start('probe',true,original);
      });
    } catch {
      booting = false;
      announce('无法读取本机学习记录，请先检查本机数据。',true);
    }
    return {
      changed,
      async beforeImport(copy) {
        importing = true;
        controls();
        try {
          if (flight) await flight;
          if (pending || closing || stopped) throw Error('请先处理云端更新，再检查账号是否为空。');
          const result = await bridge.syncAccount({owner:profile.id,action:'inspect',data:{}});
          if (result.kind === 'occupied') throw Error('云端已有学习记录，不能导入。请先同步这个账号。');
          if (result.kind !== 'empty' && !(result.kind === 'unconfigured' && !meta.enabled && !meta.base))
            throw Error('无法核对云端记录，请检查 GitHub 私有仓库授权。');
          if (!closing && !stopped) copy(!!meta.enabled);
        } finally {
          importing = false;
          controls();
          if (dirty) schedule();
        }
      },
      async stop() {
        closing = true;
        clearTimeout(timer);
        const finish = async () => {
          if (flight) await flight;
          if (dirty && !pending && meta.enabled) await start();
        };
        await Promise.race([finish(),new Promise(resolve => setTimeout(resolve,3000))]);
        stopped = true;
      }
    };
  }
  return {init};
})();
