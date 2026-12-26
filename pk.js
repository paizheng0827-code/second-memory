// All matches run on the study-circle service. Polls only repaint changed views.
const Arena=(()=>{
  const root=$('#pkContent'),panel=$('#pkPanel'),bridge=window.desktop;
  const esc=escapeHtml, names=PK.modes;
  const name=p=>esc(CircleCore.displayName(p));
  const status=t=>$('#pkStatus').textContent=t;
  const reportError=e=>{status(message(e));showToast(message(e));};
  const active=()=>!panel.hidden && $('#circleView').classList.contains('active');
  const art=(p,cls='')=>`<img class="pk-pet ${cls}" src="${BuddyArt.url(BuddyArt.draw({seed:p.pet,hatched:true}))}" alt="">`;
  const rules={
    duel:'每只伙伴 100 HP。选目标再答题，答对攻击 10，最快加 5，三连击再加 10。防御答对抵挡本轮 20 点。剩一方或题目用完时按体力判胜。',
    teams:'红蓝两队人数相同。答对攻击 10，最快加 5，三连击再加 10 并给全队 5 点护盾。防御答对抵挡 20 点。按全队剩余体力判胜。',
    rush:'每题限答一次。答对最快得 100 分，第 2 名起从 50 分按名次递减。按服务器收到答案的顺序计分，累计分高者胜。',
    tug:'两队人数相同。答对拉近一格，答错或超时退一格，每三连对前进两格。领先 6 格即胜，否则按最后位置判定。',
    week:'每天新词达标比例占 50 分，复习占 20 分，今日词挑战最佳正确率占 30 分。没有到期复习时新词占 70 分。连续两天得分，从第 2 天起每天再加 5 分。'
  };
  const btn=(act,label,attrs='',primary=false)=>`<button type="button" data-pk="${act}" ${attrs} class="${primary?'circle-primary':''}">${label}</button>`;
  const act=(a,label,value,primary=false)=>btn(a,label,`data-val="${esc(value)}"`,primary);
  const teamName=s=>s?'蓝队':'红队';
  const player=()=>room?.players.find(p=>p.handle===info?.me.handle);
  const host=()=>room?.host===info?.me.handle;
  const dayTime=ts=>new Date(ts).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const labels=r=>['全员共有',...r.players.map(p=>name(p)+' 独有'),'部分共有','陌生 SAT'];
  const spread=(r,counts)=>counts.map((v,i)=>v?labels(r)[i]+' '+v+' 题':'').filter(Boolean).join(' · ');
  let who,info,room,selected=false,stamp=0,busy=false,loading=false,next=0,clock=0,delay=0;
  let signature='',draft,aim='',pendingChoice=-1,rooms=[],weekTimer,lastInvites=0;
  let weeks=new Set();
  const trophies=storage.get('sm_pk_medals',[]);
  const finished=new Set();
  function record(r){
    if(r.status==='done' && !finished.has(r.code+':'+r.start)){
      finished.add(r.code+':'+r.start);
      document.dispatchEvent(new CustomEvent('pk-finished'));
    }
    if(r.mode!=='week'||r.status!=='done'||!r.winner.includes(info.me.handle)||!r.players.some(p=>p.out||!r.winner.includes(p.handle)))return;
    if(!trophies.includes(r.start)){
      trophies.unshift(r.start);
      try{storage.set('sm_pk_medals',trophies);}catch{showToast('纪念勋章暂时无法保存。');}
    }
  }
  const cache=new Map();
  function rpc(action,params={}) {
    return bridge.pk(who,{action,code:room?.code,epoch:room?.epoch,...params});
  }
  function message(e) {return String(e.message||'请求失败。').replace(/^Error invoking remote method .*?: Error: /,'');}
  const weekly=()=>PK.summary(dayPlan,dailyGoal,storage.get('sm_daily_exam_v1',null));
  async function uploadWeeks() {
    if (!info || !weeks.size) return;
    const summary=weekly();
    for (const code of weeks) {
      if (room?.code===code && active()) {next=0;continue;}
      try {
        const r=await rpc('week',{code,summary});
        if(!info)return;
        record(r);
        if(r.status==='done'||r.players.find(x=>x.handle===info?.me.handle)?.out)weeks.delete(code);
      } catch { /* regular circle refresh retries */ }
    }
  }
  document.addEventListener('quiz-graded',()=>{
    if(!weeks.size)return;
    clearTimeout(weekTimer);weekTimer=setTimeout(uploadWeeks,350);
  });
  function connect(data,show,owner) {
    const entered=show&&!selected;
    who=owner;info=data;selected=show;
    if(!info){room=null;rooms=[];weeks.clear();stamp++;signature='';root.replaceChildren();return;}
    const invites=info.pkInvites||0;
    $('#pkCount').textContent=invites||'';
    if(invites&&!selected) {
      $('#circleBadge').hidden=false;$('#circleBadge').textContent='PK';
      if(invites>lastInvites)showToast('收到好友对战邀请，去学习圈看看吧！');
    }
    lastInvites=invites;
    if(show && $('#circleBadge').textContent==='PK')$('#circleBadge').hidden=true;
    if(Array.isArray(info.pkWeeks)) {
      weeks=new Set(info.pkWeeks);
      clearTimeout(weekTimer);weekTimer=setTimeout(uploadWeeks,500);
    }
    if(show && (!bridge?.pk || !bridge.pkWords)){
      status('请用最新 Windows 版参加好友 PK。');return;
    }
    if(show && (entered||!root.firstElementChild)) {
      if(!room)showHall();
      next=0;poll();
    }
  }
  // Draw illustrations locally, including the signed-in player's own partner.
  function emblem(type) {
    if(type==='duel')return `<img alt="" src="${Companion.portrait()}">`;
    const shape={
      rush:'<circle cx="50" cy="54" r="36" fill="#fff5d3"/><path d="M42 8h16M50 8v10M79 27l6-7"/><path d="M54 29 33 57h14l-2 22 24-32H54Z" fill="#ffbe48"/>',
      tug:'<path d="M17 30v47M83 30v47"/><path d="M17 30h26L33 42l10 10H17Z" fill="#fa887f"/><path d="M83 30H57l10 12-10 10h26Z" fill="#78c8ef"/><path d="M6 63Q50 74 94 63" fill="none"/><path d="M50 59l8 10-8 12-8-12Z" fill="#ffd365"/>',
      week:'<rect x="14" y="21" width="72" height="65" rx="12" fill="#fff6e9"/><path d="M15 40h70M32 12v16M68 12v16"/><path d="M33 62 45 73 68 50" stroke="#489782" stroke-width="8" fill="none"/>'
    };
    return `<svg viewBox="0 0 100 100" stroke="#373049" stroke-linecap="round" stroke-linejoin="round" stroke-width="5" aria-hidden="true">${shape[type]}</svg>`;
  }
  function showHall() {
    const locked=!Companion.ready();
    root.innerHTML=`<section class="circle-panel pk-hall"><div class="circle-line"><h2>好友对战大厅</h2>
      <form id="pkJoin"><input id="pkCode" type="text" maxlength="6" pattern="[0-9]{6}" inputmode="numeric" required placeholder="六位房间号" aria-label="房间号"><button class="circle-primary">加入</button></form></div>
      <p>2～8 人 · 创建房间后邀请好友，或让房主的好友输入房间号。</p>
      <div class="pk-tiles">${['duel','rush','tug','week'].map((m,i)=>`<article class="pk-tile pk-${m}"><div class="pk-art">${emblem(m)}</div>
        <small>0${i+1}　/　${['DUEL','SPRINT','TUG','7 DAYS'][i]}</small><h3>${names[m]}</h3>
        <p>${[locked?'伙伴孵化后开放，先试试极速抢答吧！':'选定对手，连击或防御。每只伙伴 100 HP。','同题抢答，答对最快拿 100 分。','红蓝两队比拼连击，领先六格获胜。','各自学习，累计七天积分，不用同时在线。'][i]}</p>
        <div class="pk-actions">${m==='duel'&&locked?btn('pet','查看孵化进度'):act('create',m==='tug'?'团队对战':'自由混战',m,true)+(m==='duel'?act('create','团队对战','teams'):'')}</div></article>`).join('')}</div></section>
      <section class="circle-panel pk-history"><div class="circle-line"><h2>邀请与最近对战</h2>${btn('refresh','刷新')}</div>
        ${trophies.length?`<p>🏅 七日冠军纪念勋章 × ${trophies.length}</p>`:''}<div id="pkRooms"></div></section>`;
    $('#pkJoin').onsubmit=e=>{e.preventDefault();execute('join',{code:$('#pkCode').value.trim()});};
    showRooms();
  }
  function showRooms() {
    if(!$('#pkRooms'))return;
    $('#pkCount').textContent=rooms.filter(a=>a.invited).length||'';
    $('#pkRooms').innerHTML=rooms.map(a=>`<div class="pk-record"><div><b>${names[a.mode]} · ${a.code}</b>
      <small>${a.invited?'邀请你加入':a.status==='done'?'已结束':a.status==='lobby'?'等待中':'进行中'} · ${name({nickname:a.host,handle:a.handle})} · ${a.n} 人</small></div>
      <div class="pk-actions">${a.invited?act('decline','拒绝',a.code)+act('join','接受',a.code,true):act('get',a.status==='done'?'看结算':'进入',a.code)}</div></div>`).join('')||
      '<p>还没有邀请。去「好友」互加学习号，再试试第一局吧。</p>';
  }
  const teamClass=p=>PK.team(room.mode)?(p.team?'pk-blue':'pk-red'):'';
  const sideTag=p=>PK.team(room.mode)?teamName(p.team)+' · ':'';
  function settings(r) {
    const option=(key,list)=>`<select data-field="${key}">${list.map(v=>`<option ${r.config[key]===v?'selected':''}>${v}</option>`).join('')}</select>`;
    return `<section id="pkSplit" class="circle-panel"><div class="circle-line"><h2>混合题库</h2><b>${r.config.n} 题 · 每题 ${r.config.seconds} 秒</b></div>
      <p>${spread(r,PK.counts(r.config,r.players.length))}</p>
      ${host()?`<div class="pk-actions"><label>题量 ${option('n',[5,10,20,30,40,50])}</label><label>每题秒数 ${option('seconds',[8,10,15,20])}</label>
        <label><input type="checkbox" id="pkEqual" ${r.config.equal?'checked':''}> 平分独有词</label></div>
        <div id="pkSliders"></div><div class="circle-line"><span id="pkRemainder"></span>${btn('apply','保存配置','disabled',true)}</div>`:''}
      <small>全员共有词占剩余比例。题量按比例取整，词数不足会先请房主确认补题。成员、队伍或配置变化后需重新准备。</small></section>`;
  }
  function sliders() {
    const n=room.players.length;
    const row=(key,label,value)=>`<label><span>${label}</span><input type="range" min="0" max="100" step="1" value="${value}" data-split="${key}"><b></b></label>`;
    $('#pkSliders').innerHTML=(draft.equal?row('solo','个人独有合计',draft.solo):room.players.map((p,i)=>row(i,name(p)+' 独有',draft.each[i])).join(''))+
      (n>2?row('partial','部分共有',draft.partial):'')+row('sat','陌生 SAT',draft.sat);
    totals();
  }
  function totals() {
    const n=room.players.length,counts=PK.counts(draft,n);
    const free=PK.parts(draft,n)[0];
    for(const input of root.querySelectorAll('[data-split]')) {
      const k=input.dataset.split;
      const num=k==='solo'?counts.slice(1,n+1).reduce((x,y)=>x+y,0):counts[k==='sat'?n+2:k==='partial'?n+1:+k+1];
      input.nextElementSibling.textContent=input.value+'% · '+num+' 题';
      input.max=100;
    }
    $('#pkRemainder').textContent='全员共有 '+free+'% · '+counts[0]+' 题';
    const changed=JSON.stringify(draft)!==JSON.stringify(room.config);
    $('[data-pk=apply]').disabled=!changed;
    $('[data-pk=ready]').disabled=changed||(!Companion.ready()&&PK.duel(room.mode));
    $('[data-pk=start]').disabled=changed||n<2||!room.players.every(p=>p.ready);
  }
  root.addEventListener('input',e=>{
    const input=e.target,{field,split}=input.dataset;
    if(!draft||!input.closest('#pkSplit'))return;
    if(input.id==='pkEqual'){
      draft.equal=input.checked;
      if(draft.equal)draft.solo=draft.each.reduce((a,b)=>a+b,0);
      else draft.each=room.players.map((_,i)=>Math.floor(draft.solo/room.players.length)+(i<draft.solo%room.players.length?1:0));
      sliders();return;
    }
    if(field)draft[field]=+input.value;
    if(split!==undefined){
      const obj=isNaN(+split)?draft:draft.each;
      input.value=obj[split]=Math.min(+input.value,obj[split]+PK.parts(draft,room.players.length)[0]);
    }
    totals();
  });
  function lobby(r) {
    const me=player(),duel=PK.duel(r.mode),week=r.mode==='week',locked=duel&&!Companion.ready();
    const invitees=info.people.filter(x=>x.state==='friend'&&!r.players.some(y=>x.handle===y.handle));
    draft=structuredClone(r.config);
    return `<div class="pk-lobby"><section class="circle-panel"><div class="circle-line"><h2>参赛者 ${r.players.length} / 8</h2>
      ${PK.team(r.mode)?btn('team','换到'+teamName(1-me.team)):''}</div>
      ${r.players.map(p=>`<div class="pk-record ${teamClass(p)}"><div><strong>${sideTag(p)}${name(p)}${p===me?'（我）':''}</strong><small>${p.handle===r.host?'房主 · ':''}#${p.handle.slice(-4)}</small></div><b>${p.ready?'✓ 已准备':'待准备'}</b></div>`).join('')}
      <p>${locked?'怪兽决斗需要已孵化的伙伴。':week?'准备即同意比赛期间同步每日计划完成数量和今日词挑战正确率，好友只看到积分。':'准备即同意临时提交可匹配的公共词典编号，用于分题。开赛后清除匹配表。个人释义和记忆钩子留在本机。'+(duel||r.mode==='tug'?'对局中会展示已孵化的伙伴外观。':'')}</p>
      <div class="pk-actions">${btn('ready',me.ready?'取消准备':'准备',locked?'disabled':'',!me.ready)}
      ${host()?btn('start','开始比赛',r.players.length<2||!r.players.every(p=>p.ready)?'disabled':'',true):''}
      ${btn('exit',host()?'解散房间':'离开房间')}</div>
      ${host()?`<h3>邀请好友</h3>${invitees.map(p=>`<div class="pk-record"><span>${name(p)}</span>${act('invite','邀请',p.handle)}</div>`).join('')||'<small>暂无可邀请的好友</small>'}`:''}</section>
      ${week?'<section class="circle-panel"><h2>如何计分</h2><p>'+rules.week+'</p><small>从开赛当天起按各自本地日期计七天。请当天联网打开应用，保留每天的最高积分。</small></section>':settings(r)}</div>`;
  }

  function score(p,m) {
    return p.out?'已退出':PK.duel(m)?p.hp+' HP':m==='tug'?p.score+' 格':p.score+' 分';
  }
  function scores(r) {
    const duel=PK.duel(r.mode),done=r.status==='done';
    const ordered=[...r.players].sort((a,b)=>Number(!!a.out)-Number(!!b.out)||
      (PK.team(r.mode)?a.team-b.team:0)||(duel?b.hp-a.hp:b.score-a.score));
    return `<div class="pk-scores">${ordered.map((p,i)=>`<div class="pk-score ${teamClass(p)} ${p===player()?'pk-me':''} ${p.out||!p.hp?'pk-out':''}">
      ${duel&&p.pet?art(p,r.reveal&&r.news?.some(n=>n.to===p.handle&&n.dealt)?'pk-hit':''):''}
      <div><strong>${sideTag(p)}${name(p)}${p===player()?'（我）':''}</strong>
      <b>${score(p,r.mode)}</b>${duel?`<meter min="0" max="100" value="${p.hp}"></meter>`:''}
      <small>${r.mode==='week'?Object.keys(p.days).length+' 天得分':!done&&r.reveal&&p.last?p.last:'答对 '+p.hits+' 题'}</small></div>
    </div>`).join('')}</div>`;
  }
  function rope(r) {
    if(r.mode!=='tug')return '';
    const pos=Math.max(-6,Math.min(6,r.rope));
    const captain=team=>{
      const p=r.players.find(x=>x.team===team&&x.pet&&!x.out);
      const seed=(team?'b':'a').repeat(32);
      return p?art(p):`<img class="pk-pet" alt="" src="${BuddyArt.url(BuddyArt.draw({seed,hatched:false}))}">`;
    };
    return `<div class="pk-rope">${captain(0)}<b>红队</b><div><i style="left:${50-pos*7}%">◆</i></div><b>蓝队</b>${captain(1)}</div>
      <center>${pos?teamName(pos>0?0:1)+'领先 '+Math.abs(pos)+' 格':'双方持平'}</center>`;
  }
  function targets(r) {
    if(!PK.duel(r.mode)||!player().hp||r.reveal)return '';
    const options=r.players.filter(x=>x.hp&&!x.out&&x!==player()&&(r.mode==='duel'||x.team!==player().team));
    if(aim!=='guard'&&!options.some(x=>x.handle===aim))aim=options[0]?.handle;
    return `<div class="pk-actions pk-aim">本轮目标　${options.map(t=>act('aim',CircleCore.displayName(t),t.handle,aim===t.handle)).join('')}
       ${act('aim','防御','guard',aim==='guard')}</div>`;
  }
  async function loadWords(ids) {
    const missing=ids.filter(id=>!cache.has(id));
    if(!missing.length)return;
    const rows=await bridge.pkWords({ids:missing});
    for(const w of rows)cache.set(w.id,{...w,gloss:cleanChoiceText(w.meaning).split(/[；\n]/)[0].slice(0,80)||w.meaning.slice(0,80)});
  }
  function game(r) {
    const q=r.q,main=cache.get(q.id);
    if(!main?.gloss)throw Error('请检查本机离线词典版本。');
    const opts=[...new Set(q.others.map(id=>cache.get(id)?.gloss).filter(t=>t&&t!==main.gloss))].slice(0,3);
    opts.splice(q.position,0,main.gloss);
    const watching=!player().hp||player().out;
    let msg=watching?'正在观战':r.reveal?r.choice===undefined?'本题超时':r.choice===q.position?'答对了！':'来看看正确答案':r.answered?'已提交，等待其他人…':'选择正确的中文释义';
    if(r.reveal && PK.duel(r.mode)) {
      const who=h=>name(r.players.find(x=>x.handle===h));
      msg+='　'+r.news.map(x=>who(x.from)+' → '+who(x.to)+' −'+x.dealt).join(' · ');
    }
    return `<section class="circle-panel pk-play">${rope(r)}${scores(r)}
      <div class="pk-clock"><strong>第 ${r.index+1} / ${r.config.n} 题</strong><span>已答 ${r.received} 人</span><b id="pkTime"></b></div>
      <div class="pk-question"><h3>${esc(main.word)}</h3>${targets(r)}
      <div class="pk-choices">${opts.map((o,i)=>`<button data-pk="answer" data-val="${i}" disabled class="${r.reveal?(i===q.position?'pk-right':r.choice===i?'pk-wrong':''):i===pendingChoice?'pk-picked':''}"><b>${'ABCD'[i]}</b> ${esc(o)}</button>`).join('')}</div></div>
      <p class="pk-feedback" role="status">${msg}</p></section>`;
  }
  function weeklyView(r) {
    const days=Object.entries(player().days).sort();
    return `<section class="circle-panel"><h2>七日积分榜</h2>
      <p>${r.status==='done'?'赛程已结束':'截止 '+dayTime(r.end)+' · 每日最高 100 分，连续学习另加分'}</p>
      ${scores(r)}<h3>我的每日最佳</h3><div class="pk-actions">${days.map(([date,v])=>`<b>${date.slice(5)}　${v} 分</b>`).join(' · ')||'今天还没有得分'}</div>
      <p>${rules.week}</p>${r.status==='play'?btn('learn','去今日学习 →','',true):''}</section>`;
  }
  function result(r) {
    const winners=r.players.filter(p=>!p.out&&r.winner.includes(PK.team(r.mode)?p.team:p.handle));
    const title=!r.winner.length||winners.length===r.players.length?'平局':PK.team(r.mode)?teamName(r.winner[0])+'获胜':winners.map(name).join('、')+' 获胜';
    const words=r.played||[];
    return `<section class="circle-panel pk-end"><small>${esc(r.reason)} · ${dayTime(r.ended)}</small><h2>${title}</h2>
      ${r.winner.length&&winners.length<r.players.length&&winners.some(p=>p.handle===info.me.handle)?'<p>第一名 · +'+r.players.length*10+' XP</p>':''}
      ${r.mode==='week'&&trophies.includes(r.start)?'<p>🏅 获得七日冠军纪念勋章</p>':''}
      ${r.mode==='week'?'':rope(r)+scores(r)}${btn('hall','返回大厅','',true)}</section>`+
      (r.mode==='week'?weeklyView(r):`<section class="circle-panel"><h2>本场词表 · 答错或超时 ${r.miss.length} 词</h2>
      <p>${spread(r,r.actual)}</p>${words.map(id=>{
        const w=cache.get(id);
        if(!w)return '';
        const saved=personalWords().some(v=>Study.key(v.word)===Study.key(w.word));
        return `<div class="pk-record"><div><b>${r.miss.includes(id)?'↻ ':''}${esc(w.word)}</b><small>${esc(w.gloss)}</small></div>
        ${saved?'已在词库':act('collect','＋ 加入词库',id)}</div>`;
      }).join('')}</section>`);
  }
  function timer() {
    if(!active()||!room?.q||!$('#pkTime'))return;
    const now=Date.now()+clock,q=room.q;
    const wait=now<q.from;
    const left=Math.max(0,Math.ceil(((room.reveal|| (wait?q.from:q.until))-now)/1000));
    $('#pkTime').textContent=(room.reveal?'结算中 ':wait?'即将开始 ':'剩余 ')+left+' 秒';
    const freeze=wait||now>=q.until||busy||room.answered||!!room.reveal||!player().hp||player().out;
    root.querySelectorAll('[data-pk=answer]').forEach(b=>b.disabled=freeze);
    root.querySelectorAll('[data-pk=aim]').forEach(b=>b.disabled=busy||room.answered);
  }
  async function paint(r) {
    const old=room;
    if(old?.code!==r.code||old.index!==r.index){pendingChoice=-1;aim='';}
    const edit=draft&&old?.code===r.code&&old.epoch===r.epoch&&r.status==='lobby'&&host()?draft:null;
    room=r;
    record(r);
    if(r.mode==='week'&&r.status==='play'&&!player().out)weeks.add(r.code);
    if(r.q)await loadWords([r.q.id,...r.q.others]);
    if(r.played)await loadWords(r.played);
    const title=`<div class="pk-top"><div>${btn('hall','‹ 大厅')} <b>${names[r.mode]}</b>　#${r.code}</div>
      ${r.status==='play'&&!player().out?btn('exit','退出比赛'):''}</div>`;
    const body=r.status==='lobby'?lobby(r):r.status==='done'?result(r):r.mode==='week'?weeklyView(r):game(r);
    root.innerHTML=title+body+(r.mode!=='week'&&r.status!=='done'?`<p class="pk-help">${rules[r.mode]}</p>`:'');
    if(r.q&&r.reveal&&player().hp && old?.index===r.index&&!old.reveal) {
      document.dispatchEvent(new CustomEvent('quiz-graded',{detail:{correct:r.choice===r.q.position,exam:true}}));
    }
    if($('#pkSliders')){
      if(edit){
        draft=edit;$('#pkEqual').checked=edit.equal;
        for(const field of root.querySelectorAll('[data-field]'))field.value=edit[field.dataset.field];
      }
      sliders();
    }
    timer();
    if(active()&&(!old||old.status!==r.status))panel.scrollIntoView({block:'start'});
  }
  async function update(action,args,generation) {
    const start=Date.now();
    const result=await rpc(action,args);
    if(stamp!==generation)return;
    if(action==='list'){
      rooms=result.rooms;
      const key=JSON.stringify(rooms);
      if(signature!==key){showRooms();signature=key;}
      return;
    }
    if(result.left) {
      if(room)weeks.delete(room.code);
      return goHall();
    }
    if(result.offer){
      const o=result.offer;
      if(confirm('有 '+o.shortage+' 题缺少可选词。按以下分配补足并开赛？\n'+spread(result,o.actual))) {
        return update('start',{confirm:o.confirm},generation);
      }
      return;
    }
    clock=result.now-(Date.now()+start)/2;
    const key=JSON.stringify({...result,now:0,sent:undefined});
    if(signature!==key || action==='answer') {
      await paint(result);
      signature=key;
    }
    if(result.sent)showToast('邀请已发送。');
  }
  function goHall(){
    room=null;signature='';draft=null;pendingChoice=-1;status('');showHall();
    panel.scrollIntoView({block:'start'});next=0;
  }
  async function poll() {
    if(!bridge?.pk||!active()||loading||busy||Date.now()<next||!info)return;
    const generation=stamp;
    loading=true;
    const week=room?.status==='play'&&room.mode==='week'&&!player().out;
    try {
      await update(!room?'list':week?'week':'get',week?{summary:weekly()}:{},generation);
      if(generation===stamp){status('');delay=0;}
    }catch(e){
      if(generation===stamp){status(message(e));delay=Math.min(8000,delay+1400);}
    }finally{
      loading=false;
      next=Date.now()+(delay||(!room?6000:room.status==='lobby'?1600:room.q?800:12000));
    }
  }
  async function execute(action,args={}) {
    if(busy)return;
    busy=true;const generation=++stamp;
    status('');timer();
    try {
      if(action==='ready'&&args.ready) {
        if(room.mode==='week')args.zone=new Date().getTimezoneOffset();
        else {
          if(PK.duel(room.mode)||(room.mode==='tug'&&Companion.ready())){
            if(!Companion.ready())throw Error('请先孵化伙伴。');
            args.pet=storage.get(BuddyCore.key).seed;
          }
          const terms=[...new Set(personalWords().map(w=>Study.key(w.word)).filter(w=>w.length<=120))];
          const ids=[];
          for(let i=0;i<terms.length;i+=2000){
            const rows=await bridge.pkWords({terms:terms.slice(i,i+2000)});
            for(const w of rows)if(cleanChoiceText(w.meaning))ids.push(w.id);
          }
          if(ids.length>50000)throw Error('单场最多支持 5 万个可匹配词条。');
          args.ids=ids;
        }
      }
      await update(action,args,generation);
      delay=0;
    }catch(e){
      reportError(e);
      if(action==='answer')pendingChoice=-1;
    }finally{busy=false;next=0;timer();}
  }
  root.addEventListener('click',async e=>{
    const b=e.target.closest('[data-pk]');
    if(!b||busy)return;
    const {pk:action,val}=b.dataset;
    if(action==='pet')return Companion.open();
    if(action==='learn')return showView('learn');
    if(action==='hall'){stamp++;goHall();return;}
    if(action==='refresh'){next=0;return poll();}
    if(action==='exit'&&!confirm(room.status==='lobby'?(host()?'要解散房间吗？':'离开这个房间？'):'退出将放弃本场比赛。只想暂时离开可以点「大厅」。'))return;
    if(action==='collect'){
      try{
        const row=await bridge.exactLargeDictionary(cache.get(+val).word);
        saveDictionaryEntry(row);b.disabled=true;b.textContent='已加入';
      }catch(e){status(message(e));}
      return;
    }
    if(action==='aim'){
      aim=val;
      for(const button of root.querySelectorAll('[data-pk=aim]'))button.classList.toggle('circle-primary',button.dataset.val===val);
      return;
    }
    if(action==='apply')return execute('config',{config:draft});
    if(action==='create')return execute(action,{mode:val});
    if(['join','decline','get'].includes(action))return execute(action,{code:val});
    if(action==='invite')return execute(action,{peer:val});
    if(action==='ready')return execute(action,{ready:!player().ready});
    if(action==='answer') {
      pendingChoice=+val;b.classList.add('pk-picked');
      return execute(action,{choice:+val,target:aim,index:room.index});
    }
    execute(action);
  });
  setInterval(()=>{if(active()){timer();poll();}},200);
  return {connect};
})();
