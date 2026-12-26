const StudyCircle=(()=>{
  const C=CircleCore, bridge=window.desktop, account=bridge?.currentAccount?.();
  const who=account?account.provider+':'+account.id:'guest';
  const el=id=>document.getElementById(id);
  const status=text=>{el('circleStatus').textContent=text;};
  const visible=()=>el('circleView').classList.contains('active');
  const learned=new Set(storage.get('sm_learned_v1',[]));
  const extra=storage.get('sm_xp_v1',{days:{},bonus:{}});
  const progress=()=>BuddyCore.progress(learned.size,extra);
  let period='history';
  const prefs=storage.get('sm_circle_local',{joined:false,notify:true,seen:[],queue:[]});
  let info,tab='awards',page=0,busy=false,timer,lastRefresh=0;
  const save=()=>storage.set('sm_circle_local',prefs);
  const count=n=>n.toLocaleString('en-US');
  const faces=[['记忆回环',''],['小狐狸','🦊'],['熊猫','🐼'],['小兔子','🐰'],['青蛙','🐸'],['小猫','🐱'],
    ['考拉','🐨'],['小鲸鱼','🐳'],['企鹅','🐧'],['柴犬','🐶'],['小恐龙','🦕'],['水獭','🦦']];
  const editor=el('editCircle'), nickname=el('circleNickname');
  let picked=0;
  function face(id) {
    const i=Number.isInteger(id) && faces[id]?id:0;
    return '<span class="circle-face color-'+(i%6)+'" aria-hidden="true">'+
      (i?faces[i][1]:'<img src="assets/xinggu.png" alt="">')+'</span>';
  }
  function preview() {
    const name=nickname.value.normalize('NFKC').trim().replace(/ +/g,' ');
    el('previewFace').innerHTML=face(picked);
    el('previewName').textContent=name||C.alias(info.me.handle);
    el('nameLength').textContent=Array.from(name).length+' / 16';
    for (const btn of el('faceChoices').children) btn.setAttribute('aria-pressed',String(Number(btn.dataset.face)===picked));
    el('editStatus').textContent='';
  }
  function edit() {
    if (!info) return;
    nickname.value=info.me.nickname||'';
    picked=info.me.avatar||0;
    el('faceChoices').innerHTML=faces.map(([label],i)=>'<button type="button" aria-label="'+label+'" data-face="'+i+'">'+face(i)+'</button>').join('');
    preview();
    editor.showModal();
    nickname.focus();
  }
  nickname.oninput=preview;
  el('faceChoices').onclick=event=>{
    const btn=event.target.closest('button');
    if (btn) {picked=Number(btn.dataset.face);preview();}
  };
  el('resetFace').onclick=()=>{nickname.value='';picked=0;preview();};
  for (const btn of editor.querySelectorAll('.circle-cancel')) btn.onclick=()=>editor.close();
  el('editCircleForm').onsubmit=async e=>{
    e.preventDefault();
    const name=nickname.value.normalize('NFKC').trim().replace(/ +/g,' ');
    if (name && (!/^[\p{L}\p{N} _·-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name) || Array.from(name).length>16)) {
      el('editStatus').textContent='昵称限 1 到 16 个字，可用文字、数字、空格、间隔号、短横线和下划线。';
      nickname.focus();
      return;
    }
    el('saveFace').disabled=true;
    el('editStatus').textContent='正在保存…';
    const saved=await request('profile',{nickname:name,avatar:picked});
    el('saveFace').disabled=false;
    if (saved) {editor.close();showToast('学习号资料已更新');}
    else el('editStatus').textContent=el('circleStatus').textContent;
  };
  function awards() {
    const {xp,level,words,pk,daily,next,percent}=progress();
    el('learnedCount').textContent=count(words);
    el('dailyXP').textContent=count(daily);
    el('pkXP').textContent=count(pk);
    el('levelHeading').textContent='Lv.'+level;
    el('totalXP').textContent=count(xp);
    el('awardCount').textContent='累计学会 '+count(words)+' 词';
    el('nextAward').textContent=next?'距离 '+(level+1)+' 级还差 '+count(next-xp)+' 经验':'已达到最高等级';
    el('awardBar').style.width=percent+'%';
    const labels=['孵化 · 改名 +1','改名 +1','重摇外观 · 改名 +1'];
    el('awardGrid').innerHTML=BuddyCore.thresholds.map((n,i)=>`<div class="level-step ${n<=xp?'won':n===next?'next':''}">
      <strong>Lv.${i+1}</strong><b>${count(n)} XP</b>
      <small>${labels[i] || (n<=xp?'已达到':n===next?'还差 '+count(n-xp)+' XP':'')}</small>
    </div>`).join('');
  }
  function updateXP(before,celebrate) {
    const current=progress();
    awards();
    document.dispatchEvent(new CustomEvent('experience-changed',{detail:current}));
    if(celebrate && current.xp>before.xp) {
      if(current.level>before.level)showToast('升级啦！Lv.'+current.level+' · '+count(current.xp)+' XP');
      else if(current.pk>before.pk || current.daily>before.daily)
        showToast('获得 '+count(current.xp-before.xp)+' 点经验 · '+(current.pk>before.pk?'好友 PK ':'')+(current.daily>before.daily?'日榜奖励':''));
    }
  }
  async function receiveBonus(info) {
    const b=info.bonus;
    if(!b || ![b.daily,b.pk].every(n=>Number.isSafeInteger(n)&&n>=0) || !b.daily&&!b.pk)return;
    const key=await fingerprint('rewards:'+info.me.handle);
    const old=extra.bonus[key]||{pk:0,daily:0};
    const value={pk:Math.max(old.pk,b.pk),daily:Math.max(old.daily,b.daily)};
    if(old.pk===value.pk && old.daily===value.daily)return;
    const before=progress();
    extra.bonus[key]=value;
    try{storage.set('sm_xp_v1',extra);}
    catch{extra.bonus[key]=old;showToast('奖励暂时无法保存，下次联网会重试。');return;}
    updateXP(before,true);
  }
  const encoder=new TextEncoder();
  async function fingerprint(word) {
    const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(C.normalize(word)));
    return Array.from(new Uint8Array(bytes,0,16),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function persist(before,celebrate) {
    if (before===learned.size) return;
    const previous=BuddyCore.progress(before,extra);
    try {
      storage.set('sm_learned_v1',[...learned]);
      if(celebrate) {
        const day=C.rankDay();
        extra.days[day]=(extra.days[day]||0)+learned.size-before;
        for(const key of Object.keys(extra.days))if(key<day)delete extra.days[key];
        storage.set('sm_xp_v1',extra);
      }
    }catch{showToast('本机空间不足，暂时无法保存经验。');}
    updateXP(previous,celebrate);
    if(prefs.ranked)schedule();
  }
  async function learnedIds() {
    const list=personalWords(),ids=[];
    for(let i=0;i<list.length;i+=160){
      const chunk=list.slice(i,i+160);
      const hashes=await Promise.all(chunk.map(w=>fingerprint(w.word)));
      chunk.forEach((w,k)=>{if(starsFor(w.id)>=2||learned.has(hashes[k]))ids.push(w.id);});
    }
    return ids;
  }
  async function learn(id) {
    const word=allWords().find(w=>w.id===id)?.word;
    if (!word) return;
    const code=await fingerprint(word);
    const before=learned.size;
    learned.add(code);
    persist(before,true);
  }
  async function seed() {
    // Preserve achieved milestones across star loss, deletion and re-adding a spelling.
    const credited=new Set(dayPlan.entries.filter(e=>e.credited || e.startStars>=2).map(e=>e.id));
    const prior=personalWords().filter(w=>starsFor(w.id)>=2 || credited.has(w.id));
    const hashes=[];
    for (let i=0;i<prior.length;i+=160) hashes.push(...await Promise.all(prior.slice(i,i+160).map(w=>fingerprint(w.word))));
    const before=learned.size;
    for (const code of hashes) learned.add(code);
    persist(before,false);
  }
  function schedule() {
    if (!prefs.joined) return;
    clearTimeout(timer);
    timer=setTimeout(()=>request('sync'),1200);
  }
  function share(event) {
    if (!prefs.joined || !prefs.share || !event) return;
    const changed=C.queue(prefs.queue,event);
    if (JSON.stringify(changed)===JSON.stringify(prefs.queue)) return;
    prefs.queue=changed;
    save();
    schedule();
  }
  function configure() {
    el('shareActivity').checked=!!prefs.share;
    el('friendNotifications').checked=!!prefs.notify;
    el('joinRanks').checked=!!prefs.ranked;
  }
  function display() {
    const online=tab!=='awards';
    el('rankConsent').hidden=!prefs.ranked || !!prefs.periodRanks;
    el('circleOnline').hidden=!online;
    el('circleView').querySelector('.circle-hero').hidden=online;
    el('awardShelf').hidden=online;
    document.querySelectorAll('[data-tab]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab)));
    el('circleWelcome').hidden=!!prefs.joined;
    el('circleIdentity').hidden=!prefs.joined;
    el('friendPanel').hidden=!info || tab!=='friends';
    el('pkPanel').hidden=!info || tab!=='pk';
    Arena.connect(info,tab==='pk',who);
    el('boardPanel').hidden=!info || tab!=='board';
    if (!info) return;
    el('circleName').textContent=C.displayName(info.me);
    el('myAvatar').innerHTML=face(info.me.avatar);
    el('friendCode').textContent=info.me.code.match(/.{4}/g).join('-')+'  ⧉';
    const people=info.people;
    el('friendCount').textContent=people.filter(p=>p.state==='friend').length||'';
    const buttons={received:[['accept','同意'],['remove','拒绝'],['block','屏蔽']],
      friend:[['remove','解除'],['block','屏蔽']],sent:[['remove','撤回']],blocked:[['unblock','取消屏蔽']]};
    const states={received:'申请加你为好友',friend:'已互加',sent:'等待对方确认',blocked:'已屏蔽'};
    el('friendList').innerHTML=people.length?people.map(p=>`<div class="circle-person">
      <div class="circle-face-name">${face(p.avatar)}<div><strong>${escapeHtml(C.displayName(p))}</strong><small>${states[p.state]} · #${escapeHtml(p.handle.slice(-4))}</small></div></div>
      <div>${buttons[p.state].map(([action,label])=>`<button data-circle="${action}" data-peer="${escapeHtml(p.handle)}">${label}</button>`).join(' ')}</div>
    </div>`).join(''):'<p>把好友码分享给认识的朋友，双方确认后就能互相提醒。</p>';
    el('friendFeed').innerHTML=info.feed.length?info.feed.map(e=>`<div class="circle-person"><div class="circle-face-name">${face(e.avatar)}<div>
      <strong>${escapeHtml(C.message(e))}</strong><small>${new Date(e.sent).toLocaleString('zh-CN',{hour12:false})}</small></div></div></div>`).join('')
      :'<p>最近还没有动态。好友开启分享后，完成新词目标或超级挑战就会出现在这里。</p>';
    if (tab!=='board') return;
    for(const button of el('boardPanel').querySelectorAll('[data-period]'))
      button.setAttribute('aria-pressed',String(button.dataset.period===period));
    const board=info.board && (info.board.period||'history')===period ? info.board : null;
    el('rankNote').textContent=period!=='history' && prefs.ranked && !prefs.periodRanks?
      '在分享设置中重新保存参榜选项，即可同步每日词数。':
      '首次达到 2 星计 1 词。北京时间零点换日，周一换周，月初换月。周期榜只列出本期有成绩的学习号。';
    el('myRank').textContent=!info.me.ranked?'尚未参榜':board?.place?'我的排名 · '+board.place:board?'本期暂无成绩':'';
    el('rankInfo').textContent=board?'共 '+count(board.total)+' 人自愿参榜 · 词数相同并列 · 成绩由客户端上报':'正在读取榜单…';
    el('rankRows').innerHTML=!board?'':board.rows.length?board.rows.map(r=>`<div class="circle-rank ${r.handle===info.me.handle?'own':''}">
      <b>${Number(r.place)}</b><strong class="circle-face-name">${face(r.avatar)}${escapeHtml(C.displayName(r))}${r.handle===info.me.handle?'（我）':''}</strong>
      <span>${count(Number(r.learned))} 词</span></div>`).join(''):'<p>这一页还没有成绩。可在分享设置中参加大榜。</p>';
    el('rankPages').hidden=!board || board.total<=board.pageSize && !page;
    if (board) {
      el('rankPage').textContent='第 '+(page+1)+' 页';
      $('[data-circle="prev"]').disabled=!page;
      $('[data-circle="next"]').disabled=(page+1)*board.pageSize>=board.total;
    }
  }
  function receive(items) {
    const key=e=>[e.handle,e.day,e.kind,e.value].join('/');
    const recent=items.filter(e=>!prefs.seen.includes(key(e)) && e.sent>Date.now()-36*3600000);
    prefs.seen=[...new Set([...items.map(key),...prefs.seen])].slice(0,200);
    const pending=info.people.filter(p=>p.state==='received').length;
    if (recent.length && !(visible() && tab==='friends')) prefs.unread=true;
    if (visible() && tab==='friends') prefs.unread=false;
    el('circleBadge').hidden=!pending && !prefs.unread;
    el('circleBadge').textContent=pending||'•';
    if (!prefs.notify || !recent.length) return;
    const first=recent[0];
    showToast(C.message(first)+' 一起来学几个词吧！');
    bridge.circleNotify(who,first,recent.length-1).catch(()=>{});
  }
  async function request(action,params={}) {
    if (!bridge?.circle) return status('请使用 Windows 桌面版连接学习圈。');
    if (busy || (editor.open && action!=='profile') || (!prefs.joined && action!=='join')) return;
    busy=true;
    const showBoard=visible() && tab==='board';
    const today=Study.dateKey(Date.now());
    prefs.queue=prefs.queue.filter(e=>e.day===today);
    const pending=action==='sync' && prefs.share?prefs.queue:[];
    const payload={action,board:showBoard,page,period,...params};
    if (action==='sync') {
      if (prefs.ranked) payload.learned=learned.size;
      if (pending.length) payload.events=pending;
    }
    if ((action==='sync' && prefs.ranked && prefs.periodRanks) || (action==='settings' && payload.ranked)) {
      const day=C.rankDay();
      payload.daily={day,words:extra.days[day]||0};
    }
    if (action!=='sync'|| !info) status('正在连接学习圈…');
    el('circleOnline').setAttribute('aria-busy','true');
    const buttons=[...el('circleOnline').querySelectorAll('button:enabled')].filter(btn=>!btn.closest('#pkPanel'));
    for (const button of buttons) button.disabled=true;
    try {
      const result=await bridge.circle(who,payload);
      if (result.removed) {
        info=null; page=0;
        Object.assign(prefs,{joined:false,share:false,ranked:false,periodRanks:false,notify:true,queue:[],seen:[],unread:false});
        save();
        el('circleBadge').hidden=true;
        el('friendCount').textContent='';
        el('friendInput').value='';
        status('学习号及其好友、动态和排名已删除。个人学习记录保留。');
        display();
        return;
      }
      info=result;
      await receiveBonus(info);
      lastRefresh=Date.now();
      Object.assign(prefs,{joined:true,share:info.me.share,ranked:info.me.ranked});
      prefs.queue=prefs.share?prefs.queue.filter(e=>!pending.includes(e)):[];
      if (action==='settings') {prefs.notify=el('friendNotifications').checked;prefs.periodRanks=info.me.ranked;}
      if (action==='settings'||action==='join') {
        configure();
        el('circleOptions').hidden=action!=='join';
      }
      if (action==='invite') el('friendInput').value='';
      receive(info.feed);
      save();
      status(action==='invite'?'申请已发送，等待好友确认。':action==='settings'?'分享设置已保存。':
        '更新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false})+' · '+(prefs.share?'好友动态分享已开启':'未向好友分享动态'));
      display();
      if (prefs.queue.length || (visible() && tab==='board' && !showBoard)) schedule();
      return true;
    } catch(err) {
      status(String(err.message||'学习圈暂时不可用。').replace(/^Error invoking remote method .*?: Error: /,''));
    } finally {
      busy=false;
      for (const button of buttons) button.disabled=false;
      if (info?.board && tab==='board') {
        $('[data-circle="prev"]').disabled=!page;
        $('[data-circle="next"]').disabled=(page+1)*info.board.pageSize>=info.board.total;
      }
      el('circleOnline').removeAttribute('aria-busy');
    }
  }
  function select(value) {
    tab=value; page=0;
    if (tab==='friends') {
      prefs.unread=false;
      if (!info?.people.some(p=>p.state==='received')) el('circleBadge').hidden=true;
    }
    display();
    if (tab==='board') request('sync');
    if (tab==='friends'||tab==='pk') refresh();
  }
  el('circleView').addEventListener('click',async event=>{
    const btn=event.target.closest('button');
    if (!btn) return;
    if (btn.dataset.tab) return select(btn.dataset.tab);
    if (btn.dataset.period && !busy) {
      period=btn.dataset.period; page=0;display();
      return request('sync');
    }
    const action=btn.dataset.circle;
    if (!action || busy || action==='invite') return;
    if (action==='profile') return edit();
    if (action==='options') {
      configure();
      el('circleOptions').hidden=!el('circleOptions').hidden;
      return;
    }
    if (action==='copy') {
      try {await navigator.clipboard.writeText(info.me.code);showToast('好友码已复制');}
      catch {status('复制失败，请手动复制好友码。');}
      return;
    }
    if (action==='settings') {
      const ranked=el('joinRanks').checked;
      return request(action,{ranked,share:el('shareActivity').checked,learned:ranked?learned.size:undefined});
    }
    if (action==='leave' && !confirm('删除当前学习号、好友关系、动态和排名？你参加的 PK 房间和战报会一并清除。词库、星级和经验会保留。')) return;
    if (['remove','block'].includes(action) && !confirm('确认'+btn.textContent+' '+C.displayName(info.people.find(p=>p.handle===btn.dataset.peer))+'？双方共同参加的 PK 房间和战报也会清除。')) return;
    if (action==='prev'||action==='next') {
      page=Math.max(0,page+(action==='prev'?-1:1));
      return request('sync');
    }
    request(action,{peer:btn.dataset.peer});
  });
  el('friendForm').onsubmit=e=>{e.preventDefault();request('invite',{code:el('friendInput').value});};
  bridge?.onCircleOpen?.(()=>{showView('circle');select('friends');});
  function refresh() {if (prefs.joined && Date.now()-lastRefresh>5000) request('sync');}
  window.addEventListener('focus',refresh);
  window.addEventListener('online',refresh);
  setInterval(refresh,60000);
  document.addEventListener('pk-finished',schedule);
  configure(); awards(); display();
  seed().catch(()=>status('暂时无法更新经验，原有记录已保留。')).finally(refresh);
  return {learn,learnedIds,levels:()=>select('awards'),goal:(plan,limit)=>share(C.goal(plan,limit)),exam:(day,run)=>share(C.exam(day,run)),
    visit:()=>{
      if (el('circleBadge').textContent==='✦') el('circleBadge').hidden=true;
      awards();
      select(prefs.unread || info?.people.some(p=>p.state==='received')?'friends':tab);
    }};
})();
