// Read this profile's first-run state before initToday writes its first plan.
(()=>{
  const id=name=>document.getElementById(name);
  const key=name=>Account.key(name);
  const stateKey=key('sm_tour_v1');
  const first=!localStorage.getItem(stateKey) && !localStorage.getItem(key('sm_day_plan')) &&
    !localStorage.getItem(key('sm_saved_ids')) && !localStorage.getItem(key('sm_custom_words'));
  const connecting=!!sessionStorage.getItem('sm_connect_after_login');
  const tour=id('tour'),card=id('tourCard'),light=id('tourLight');
  const shields=[...tour.querySelectorAll('.tour-shield')];
  const nav=view=>'[data-view="'+view+'"]';
  const steps=[
    {view:'learn',target:nav('dictionary'),title:'你好，我是星咕！',advance:true,
      body:'先挑一个想学的词。点左边亮起的「大词典」，或按下一步跟我走。随时按 Esc 跳过。'},
    {view:'dictionary',target:'#dictionarySearchForm',title:'先查一个单词',
      body:'输入英文或中文，按回车查词。也可以试试 lucid（清晰的），下一步会帮你查好。'},
    {view:'dictionary',target:'#dictionaryResults .dictionary-result',fallback:'#dictionarySearchForm',title:'点开一条结果',
      body:'点亮起的单词查看词义、音标和例句。小喇叭可以听美式发音。',advance:true},
    {view:'dictionary',target:'#dictionarySave',fallback:'#dictionarySearchForm',title:'放进我的词库',
      body:'点「加入我的词库」会真的保存这个词。只想先看看？按下一步就好。以后也能从「添加单词」自己录入。',advance:true},
    {view:'plan',target:'#dailyGoal',title:'定一个每天能完成的目标',
      body:'拖动滑块设置每天的新词数，松手就保存。每 20 词分一组，到期复习另外计算。'},
    {view:'learn',target:'#revealButton',fallback:'.progress-row',title:'先回想，再看答案',
      body:'点亮起的横条或按住空格看释义。点单词旁的小喇叭听发音，下方单词表还能遮住中文自测。'},
    {view:'learn',target:'.quiz-modes',fallback:'[data-jump="dailyQuiz"]',title:'用测试给单词升星',
      body:'选词义测试或同反义词测试，再点「开始测试」。新词到 2 星就达标，复习时再升 1 星。'},
    {view:'learn',target:nav('exam'),title:'每日大考',advance:true,
      body:'点这里可以挑战今天的新词和复习词。大考结束后会显示分数、评级和错词。'},
    {view:'exam',target:nav('circle'),title:'看看学习圈',advance:true,
      body:'每学会 20、50、100 个不同的词都会拿到勋章。在「好友」里可创建学习号、换头像、起昵称，或选择参加大榜。'},
    {view:'circle',target:nav('settings'),title:'最后，认识一下设置',advance:true,
      body:'点这里可以登录、切换风格和设置提醒。在自己的电脑上还可以开启下次自动登录。'},
    {view:'settings',target:'.personal-settings',title:'准备好了！',
      body:'想再跟着练一次，就点「重看新手教程」。现在可以回到今日学习，按自己的节奏开始。'}
  ];
  let index=-1,target,frame,origin='learn',awaiting=false;
  const active=()=>index>=0;
  const visible=node=>node && node.getClientRects().length;
  function rect(el,x,y,w,h) {
    Object.assign(el.style,{left:x+'px',top:y+'px',width:Math.max(0,w)+'px',height:Math.max(0,h)+'px'});
  }
  function position() {
    if (!active() || !visible(target)) return;
    const b=target.getBoundingClientRect(),w=innerWidth,h=innerHeight;
    const left=Math.max(3,b.left-6),right=Math.min(w-3,b.right+6);
    const top=Math.max(3,b.top-6),bottom=Math.min(h-3,b.bottom+6);
    rect(light,left,top,right-left,bottom-top);
    rect(shields[0],0,0,w,top); rect(shields[1],0,bottom,w,h-bottom);
    rect(shields[2],0,top,left,bottom-top);rect(shields[3],right,top,w-right,bottom-top);
    const cw=card.offsetWidth,ch=card.offsetHeight,gap=20;
    let x=(left+right-cw)/2,y=(top+bottom-ch)/2;
    if (right+gap+cw<=w-12) x=right+gap;
    else if (left>=cw+gap+12) x=left-gap-cw;
    else if (bottom+gap+ch<=h-10 || top<ch+gap+10) y=bottom+gap;
    else y=top-gap-ch;
    card.style.left=Math.max(10,Math.min(x,w-cw-10))+'px';
    card.style.top=Math.max(10,Math.min(y,h-ch-10))+'px';
  }
  function layout() {
    if (!active()) return;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(position);
  }
  function highlight() {
    if (!active()) return;
    const step=steps[index];
    const primary=document.querySelector(step.target);
    const fallback=!visible(primary);
    target=fallback?document.querySelector(step.fallback||'#pageTitle'):primary;
    id('tourTitle').textContent=step.title;
    id('tourBody').textContent=step.body;
    if (fallback && (index===2 || index===3)) {
      id('tourTitle').textContent='找一下想学的词';
      id('tourBody').textContent='查到结果后，点单词再选「加入我的词库」。可以换一个词查，也可以点下一步继续。';
    }
    if (fallback && index===5) id('tourBody').textContent='今天的进度显示在这里。加入新词后就能翻卡学习，按住空格查看释义。';
    id('tourCount').textContent=(index+1)+' / '+steps.length;
    id('tourTrack').firstElementChild.style.width=100*(index+1)/steps.length+'%';
    id('tourBack').disabled=index===0;
    id('tourNext').textContent=index===steps.length-1?'开始学习':index===1?'查一查':'下一步';
    if (!visible(target)) target=id('pageTitle');
    target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    position(); layout();
  }
  function go(i) {
    if (i>=steps.length) return stop(true);
    if (i<0) return;
    index=i;
    const step=steps[index];
    if (!id(step.view+'View').classList.contains('active')) showView(step.view);
    tour.hidden=false;
    highlight();
    (i===1?id('dictionaryQuery'):id('tourNext')).focus({preventScroll:true});
  }
  function start() {
    if (active()) return;
    awaiting=false;
    origin=document.querySelector('.nav-link.active')?.dataset.view||'learn';
    go(0);
  }
  function stop(done=false,stay=false) {
    if (!active()) return;
    index=-1; target=null; tour.hidden=true;
    localStorage.setItem(stateKey,done?'finished':'skipped');
    if (!stay) {
      showView(done?'learn':origin);
      document.querySelector('.nav-link.active')?.focus({preventScroll:true});
    }
  }
  function next() {
    if (index===1) {
      if (!id('dictionaryQuery').value.trim()) id('dictionaryQuery').value='lucid';
      id('dictionarySearchForm').requestSubmit();
      return;
    }
    if (index===2) {
      const firstRow=document.querySelector(steps[2].target);
      if (firstRow) firstRow.click();
      else go(4);
      return;
    }
    go(index+1);
  }
  id('startTour').onclick=start;
  id('tourBack').onclick=()=>go(index-1);
  id('tourNext').onclick=next;
  id('tourSkip').onclick=()=>stop();
  document.addEventListener('submit',event=>{
    if (active() && event.target===id('dictionarySearchForm')) go(2);
  });
  document.addEventListener('click',event=>{
    if (!active() || tour.contains(event.target) || event.target===id('startTour')) return;
    const step=steps[index];
    if (!target.contains(event.target)) {stop(false,true);return;}
    if (index===3 && target.id==='dictionarySave' &&
        !personalWords().some(word=>Study.key(word.word)===Study.key(selectedDictionaryRow?.word))) {
      id('tourBody').textContent='没有保存成功，请重试。也可以按下一步继续参观。';
      position();
      return;
    }
    if (step.advance && event.target.closest(step.target) && !event.target.closest('.speech-btn')) go(index+1);
  });
  document.addEventListener('keydown',event=>{
    if (!active()) return;
    if (event.key==='Escape') {event.stopImmediatePropagation();event.preventDefault();stop();return;}
    if (event.key!=='Tab') return;
    const selector='button:enabled,input:enabled,[tabindex="0"]';
    const focusable=[...(target.matches(selector)?[target]:[]),...target.querySelectorAll(selector),...card.querySelectorAll(selector)].filter(visible);
    const current=focusable.indexOf(document.activeElement);
    event.preventDefault();
    focusable[(current+(event.shiftKey?-1:1)+focusable.length)%focusable.length]?.focus({preventScroll:true});
  },true);
  document.addEventListener('wheel',event=>{
    if (active() && !card.contains(event.target) && !event.ctrlKey) event.preventDefault();
  },{capture:true,passive:false});
  window.addEventListener('resize',highlight);
  document.addEventListener('scroll',layout,true);
  const observe=new MutationObserver(()=>{if (index===2||index===3) highlight();});
  for (const name of ['dictionaryResults','dictionaryDetail']) observe.observe(id(name),{childList:true});
  const views=new MutationObserver(()=>{
    if (awaiting && id('learnView').classList.contains('active')) start();
    if (active()) requestAnimationFrame(()=>{
      if (active() && !id(steps[index].view+'View').classList.contains('active')) stop(false,true);
    });
  });
  for (const view of document.querySelectorAll('.view')) views.observe(view,{attributeFilter:['class']});
  document.addEventListener('DOMContentLoaded',()=>{
    if (!first || window.desktop?.mobile) return;
    // Do not interrupt GitHub setup or the return from a user-initiated login.
    if (connecting && !id('learnView').classList.contains('active')) awaiting=true;
    else if (id('learnView').classList.contains('active')) start();
  });
})();
