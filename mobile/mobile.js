(() => {
  let sequence = 0;
  const pending = new Map();
  const android = window.SecondMemory;
  const platform = android ? 'android' : 'ios';
  window.receiveNative = (id, data, error) => {
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    clearTimeout(job.timer);
    if (error) job.reject(new Error(error)); else job.resolve(data);
  };
  function native(action, args = {}) {
    return new Promise((resolve,reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => window.receiveNative(id, null, '系统请求超时，请重试。'), action === 'login' ? 180000 : 45000);
      pending.set(id, {resolve,reject,timer});
      try {
        const message = JSON.stringify({id,action,...args});
        if (android) android.post(message);
        else window.webkit.messageHandlers.SecondMemory.postMessage(message);
      } catch { window.receiveNative(id, null, '未能连接系统服务。'); }
    });
  }
  const dictionary = createDictionary((sql,args) => native('query', {
    sql:sql.replace("json_extract(lexical_extra.sat_json, '$.meaning')", '(SELECT meaning FROM mobile_meaning m WHERE m.word_key=entries.word_key)'),args
  }));
  window.desktop = {
    ...createAI(window.fetch.bind(window)), mobile:true, platform,
    searchLargeDictionary: dictionary.search,
    exactLargeDictionary: query => dictionary.exact({query}),
    dictionaryTranslations: dictionary.translations,
    googleStatus: () => native('status'),
    googleLogin: () => native('login'),
    googleLogout: () => native('logout'),
    speakUS: text => native('speak',{text}),
    stopSpeech: () => native('stop').catch(()=>{}),
    setReminder: time => native('reminder',{time})
  };
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.sidebar-foot').hidden = true;
    const labels = { learn: '学习', exam: '挑战', transitions: '连接词', plan: '计划', circle: '学习圈', dictionary: '词典', library: '词库', add: '加词', chat: '问答', settings: '设置' };
    document.querySelectorAll('.nav-link').forEach(btn => {
      btn.lastChild.nodeType === 3 && (btn.lastChild.textContent = '');
      btn.querySelectorAll('span,b').forEach(item => item.setAttribute('aria-hidden','true'));
      const text = labels[btn.dataset.view];
      for (const node of [...btn.childNodes]) if (node.nodeType === 3) node.remove();
      btn.append(document.createTextNode(text));
    });
    document.querySelector('#dictionaryResults').addEventListener('click',e=>{
      if (!e.target.closest('.dictionary-result') || e.target.closest('.speech-btn')) return;
      requestAnimationFrame(()=>document.querySelector('#dictionaryDetail').scrollIntoView({block:'start'}));
    });
    document.addEventListener('contextmenu', e=>{
      if (e.target.closest('.quiz-option')) {e.preventDefault(); e.stopPropagation();}
    },true);
  });
})();
