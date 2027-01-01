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
  const mac = window.desktop?.platform === 'darwin';
  const captureKey = mac ? 'Cmd' : 'Ctrl';
  const lookupSteps=[
    {view:'settings',target:'label:has(#screenshotEnabled)',title:'截图取词 · 图片也能查',
      body:'遇到图片、扫描件或整段英文，勾选「截图取词」。每次可框选 1–1000 个词。'+(mac?'Mac 首次使用需授予录屏权限。':'需要 Windows 英语 OCR。')+'已经勾选就直接下一步。'},
    {view:'settings',target:'#captureShortcut',title:'记住截图快捷键',
      body:`默认是 ${captureKey}+Shift+X。想换键，在这里输入新组合，例如 ${mac?'Option':'Alt'}+Shift+W。保存后把鼠标移到目标屏幕，按快捷键、拖框、松手。按 Esc 可取消。`},
    {view:'settings',target:'label:has(#selectionEnabled)',title:'选中取词 · 网页上直接查',
      body:'想在浏览器里查词，可勾选「选中取词」。默认关闭。开启后读取其他应用选中的英文，在本机查询。'+(mac?'Mac 需要辅助功能权限。':'')+'无需复制。'},
    {view:'settings',target:'#saveCaptureSettings',title:'保存后，保持应用运行',
      body:'两种弹窗默认点击外部关闭，可分别改为保留。点亮起的按钮保存设置。应用可以最小化，退出后取词会停止。'},
    {view:'settings',target:'#lookupPractice',demo:'screen',title:'试着框住 look up',
      body:`在示例上按住鼠标，拖过两个词再松手。先选短语或单词，再核对释义。实际取词时可以改拼写、点编号跳转，或按 ${captureKey}+Enter 确认。`},
    {view:'settings',target:'#lookupPractice',demo:'select',title:'试着选中 evidence',
      body:'双击或拖选示例词。实际使用时，在浏览器等其他应用中选中英文单词或词组，松手后核对弹窗再加入。没弹窗？检查开启状态，或改用截图取词。'}
  ];
  const steps=[
    {view:'learn',target:nav('dictionary'),title:'一起收下第一个词吧！',advance:true,
      body:'先挑一个想学的词。点左边亮起的「大词典」，或按下一步跟我走。随时按 Esc 跳过。'},
    {view:'dictionary',target:'#dictionarySearchForm',title:'先查一个单词',
      body:'输入英文或中文，按回车查词。也可以试试 lucid（清晰的），下一步会帮你查好。'},
    {view:'dictionary',target:'#dictionaryResults .dictionary-result',fallback:'#dictionarySearchForm',title:'点开一条结果',
      body:'点亮起的单词查看词义、音标和例句。小喇叭可以听美式发音。',advance:true},
    {view:'dictionary',target:'#dictionarySave',fallback:'#dictionarySearchForm',title:'放进我的词库',
      body:'点「加入我的词库」会真的保存这个词。只想先看看？按下一步就好。以后也能从「添加单词」自己录入。',advance:true},
    {view:'plan',target:'#dailyGoal',title:'定一个每天能完成的目标',
      body:'每天可学 1～1000 个新词。滑块中间是 100 词，也可以直接输入词数。每 20 词分一组，到期复习另计。'},
    {view:'learn',target:'#revealButton',fallback:'.progress-row',title:'先回想，再看答案',
      body:'点亮起的横条或按住空格看释义。点单词旁的小喇叭听发音，下方单词表还能遮住中文自测。'},
    {view:'learn',target:'.quiz-modes',fallback:'[data-jump="dailyQuiz"]',title:'用测试给单词升星',
      body:'选词义测试或同反义词测试，再点「开始测试」。新词到 2 星就达标，复习时再升 1 星。'},
    {view:'learn',target:nav('exam'),title:'超级挑战',advance:true,
      body:'选择今日学习词或所有已学词。积累 50 点经验升到 1 级，伙伴孵化后就能和你一起打 Boss！'},
    {view:'exam',target:nav('circle'),title:'看看学习圈',advance:true,
      body:'每学会 1 个新词就获得 1 点经验。点伙伴上方的经验条查看等级奖励。在学习圈还可加好友、参加 PK 和全服大榜。'},
    {view:'circle',target:nav('settings'),title:'去设置里学两种取词方法',advance:true,
      body:'点「设置」，试试从图片和网页里查单词。这里也能登录、切换风格和设置提醒。'},
    ...lookupSteps,
    {view:'settings',target:'.personal-settings',title:'准备好了！',
      body:'想再跟着练一次，就点「重看新手教程」。现在可以回到今日学习，按自己的节奏开始。'}
  ];
  let index=-1,target,frame,origin='learn',awaiting=false,lookupOnly=false,draft;
  const practice=id('lookupPractice'), form=id('captureSettingsForm');
  const current=()=>steps[index];
  const firstIndex=()=>lookupOnly?steps.indexOf(lookupSteps[0]):0;
  const endIndex=()=>lookupOnly?firstIndex()+lookupSteps.length:steps.length;
  const fields=()=>[id('screenshotEnabled').checked,id('captureShortcut').value,id('selectionEnabled').checked,id('closeScreenshotOutside').checked,id('closeSelectionOutside').checked];
  function restoreDraft() {
    if (!draft) return;
    [id('screenshotEnabled').checked,id('captureShortcut').value,id('selectionEnabled').checked,id('closeScreenshotOutside').checked,id('closeSelectionOutside').checked]=draft;
    draft=null;
  }
  form.addEventListener('capture-saved',({detail})=>{
    if (!lookupSteps.includes(current()) || current().demo) return;
    draft=null;
    id('tourTitle').textContent='取词设置已保存';
    id('tourBody').textContent=id('captureShortcutStatus').textContent+
      (detail.selectionEnabled?' 等显示「选中取词已启用」后，再到其他应用中选词。':' 可以最小化应用，或继续练习。');
    position();
  });
  form.addEventListener('capture-save-error',({detail})=>{
    if (!lookupSteps.includes(current()) || current().demo) return;
    go(steps.indexOf(lookupSteps[1]));
    id('tourTitle').textContent='设置还没有保存';
    id('tourBody').textContent=detail;
    position();
  });
  // This exercise only manipulates the two examples below. It never calls the
  // capture, accessibility or vocabulary bridges.
  const sample=id('practiceText'),word=id('practiceWord'),box=id('practiceBox');
  const hint=id('practiceHint'),result=id('practiceResult'),choices=id('practiceChoices');
  const meanings={'look up':'查阅，查找',look:'看，瞧',evidence:'证据，依据'};
  let dragStart=null;
  function showPractice(mode) {
    const screen=mode==='screen';
    dragStart=null;
    box.hidden=result.hidden=true;
    practice.dataset.mode=mode;
    word.textContent=screen?'look up':'evidence';
    const key=id('captureShortcut').value.trim()||captureKey+'+Shift+X';
    id('practiceTitle').textContent=screen?'截图取词 · '+(id('screenshotEnabled').checked?key:'模拟框选'):'选中取词 · 网页示例';
    hint.textContent=screen?'在虚线框内拖动鼠标，框住短语。':'双击英文单词，或按住鼠标左键拖选。';
    sample.setAttribute('aria-label',word.textContent+'，按回车模拟取词');
  }
  function preview(term) {
    const screen=current().demo==='screen';
    choices.hidden=!screen;
    hint.textContent=screen?'识别到 2 个词，选短语或第一个词。':'已选中英文，核对弹出的释义。';
    for (const button of choices.children) button.setAttribute('aria-pressed',String(button.dataset.term===term));
    id('practiceMeaning').textContent=term+' · '+meanings[term];
    id('practiceSave').textContent=screen?'加入词库并完成 ✓':'♡ 加入我的单词表';
    result.hidden=false;
    layout();
  }
  sample.addEventListener('pointerdown',e=>{
    if (e.button!==0 || current()?.demo!=='screen') return;
    const b=sample.getBoundingClientRect();
    dragStart={x:e.clientX-b.left,y:e.clientY-b.top};
    sample.setPointerCapture(e.pointerId);
    box.hidden=true;
  });
  function drawBox(e) {
    const b=sample.getBoundingClientRect();
    const x=Math.max(0,Math.min(e.clientX-b.left,b.width));
    const y=Math.max(0,Math.min(e.clientY-b.top,b.height));
    const left=Math.min(x,dragStart.x),right=Math.max(x,dragStart.x);
    const top=Math.min(y,dragStart.y),bottom=Math.max(y,dragStart.y);
    rect(box,left,top,right-left,Math.max(3,bottom-top));
    box.hidden=false;
    const w=word.getBoundingClientRect();
    return left+b.left<=w.left+8 && right+b.left>=w.right-8 && top+b.top<=w.bottom && bottom+b.top>=w.top;
  }
  sample.onpointermove=e=>{if (dragStart) drawBox(e);};
  sample.onpointercancel=()=>{dragStart=null;box.hidden=true;};
  sample.onpointerup=e=>{
    if (!current()?.demo) return;
    if (dragStart) {
      const covered=drawBox(e);
      dragStart=null;
      if (covered) preview('look up');
      else {box.hidden=result.hidden=true;hint.textContent='从 look 左上方拖到 up 右下方，再松开鼠标。';layout();}
    } else if (current().demo==='select') {
      const selected=window.getSelection();
      if (selected?.toString().trim()==='evidence' && selected.containsNode(word,true)) preview('evidence');
      else hint.textContent='试试双击 evidence，选中整个单词。';
    }
  };
  sample.ondblclick=()=>{if (current()?.demo==='select') preview('evidence');};
  sample.onkeydown=e=>{
    if (e.key==='Enter' || e.key===' ') {e.preventDefault();preview(word.textContent);}
  };
  sample.onclick=e=>{if (e.detail===0 && current()?.demo) preview(word.textContent);};
  choices.onclick=e=>{if(e.target.dataset.term) preview(e.target.dataset.term);};
  id('practiceSave').onclick=()=>{
    result.hidden=true;
    hint.textContent='练习成功！示例没有加入词库。可以再试一次。';
    id('tourNext').focus({preventScroll:true});
    layout();
  };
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
    const step=current();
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
    const count=index+1-firstIndex(),total=endIndex()-firstIndex();
    id('tourCount').textContent=count+' / '+total;
    id('tourTrack').firstElementChild.style.width=100*count/total+'%';
    id('tourBack').disabled=count===1;
    id('tourNext').textContent=count===total?(lookupOnly?'完成':'开始学习'):index===1?'查一查':'下一步';
    if (!visible(target)) target=id('pageTitle');
    target.scrollIntoView({block:step.demo?'end':'center',inline:'nearest',behavior:'instant'});
    position(); layout();
  }
  function go(i) {
    if (i>=endIndex()) return stop(true);
    if (i<firstIndex()) return;
    index=i;
    const step=steps[index];
    if (lookupSteps.includes(step) && !step.demo) draft??=fields();
    else restoreDraft();
    practice.hidden=!step.demo;
    if (step.demo) showPractice(step.demo);
    if (!id(step.view+'View').classList.contains('active')) showView(step.view);
    tour.hidden=false;
    highlight();
    (i===1?id('dictionaryQuery'):id('tourNext')).focus({preventScroll:true});
  }
  function start(onlyLookup=false) {
    if (active()) return;
    awaiting=false;lookupOnly=onlyLookup;
    origin=document.querySelector('.nav-link.active')?.dataset.view||'learn';
    go(firstIndex());
  }
  function stop(done=false,stay=false) {
    if (!active()) return;
    restoreDraft();
    index=-1; target=null; tour.hidden=true;practice.hidden=true;
    if (!lookupOnly) localStorage.setItem(stateKey,done?'finished':'skipped');
    if (lookupOnly && !stay) {
      id('startLookupTour').scrollIntoView({block:'center',behavior:'instant'});
      id('startLookupTour').focus({preventScroll:true});
      return;
    }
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
  id('startTour').onclick=()=>start();
  id('startLookupTour').onclick=()=>start(true);
  id('tourBack').onclick=()=>go(index-1);
  id('tourNext').onclick=next;
  id('tourSkip').onclick=()=>stop();
  document.addEventListener('submit',event=>{
    if (active() && event.target===id('dictionarySearchForm')) go(2);
  });
  document.addEventListener('click',event=>{
    if (!active() || tour.contains(event.target) || event.target===id('startTour') || event.target===id('startLookupTour')) return;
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
    if (current().demo==='screen' && !result.hidden && (event.ctrlKey || (mac && event.metaKey)) && event.key==='Enter') {
      event.preventDefault();id('practiceSave').click();return;
    }
    if (event.key==='Escape') {event.stopImmediatePropagation();event.preventDefault();stop();return;}
    if (event.key!=='Tab') return;
    const selector='button:enabled,input:enabled,[tabindex="0"]';
    const focusable=[...(target.matches(selector)?[target]:[]),...target.querySelectorAll(selector),...card.querySelectorAll(selector)].filter(visible);
    const focused=focusable.indexOf(document.activeElement);
    event.preventDefault();
    focusable[(focused+(event.shiftKey?-1:1)+focusable.length)%focusable.length]?.focus({preventScroll:true});
  },true);
  document.addEventListener('wheel',event=>{
    if (active() && !card.contains(event.target) && !event.ctrlKey && !(mac && event.metaKey)) event.preventDefault();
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
