// The companion is private to the current study profile. The learning circle
// supplies only the count of distinct words that have reached two stars.
const Companion=(()=>{
  const core=BuddyCore;
  const el=id=>document.getElementById(id);
  const panel=el('companion'),pet=el('patBuddy'),feed=el('feedBuddy'),rest=el('restBuddy');
  const line=el('buddyLine'),dialog=el('buddyDialog'),portrait=el('buddyPortrait');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let state,progress,stage=-1,sleeping=false,frame,timer;
  let pats=0,snacks=0,streak=0,justHatched=false;
  const ready=()=>!!state?.hatched;
  const name=()=>ready()?core.name(state.nameSeed||state.seed,state.rolls):'怪兽蛋';
  function message(text) {
    line.textContent=text;
    el('buddyReply').textContent=text;
  }
  function mood(value) {
    panel.dataset.mood=dialog.dataset.mood=value;
  }
  function idle() {
    mood(sleeping?'sleep':'idle');
    message(sleeping?'嘘，轻一点…':justHatched?'我破壳啦！点名字认识我':ready()?'摸摸头，或点名字看档案':'升到 1 级孵化 · 50 经验');
    if (dialog.open && !sleeping) el('buddyReply').textContent=encourage();
  }
  function encourage() {
    const total=dayPlan?.entries.length;
    if (!total) return '去大词典挑个喜欢的词吧！';
    const left=dayPlan.entries.filter(item=>item.status!=='done').length;
    if (!left) return '今天的 '+total+' 个词都达标啦，真棒！';
    if (left===1) return '就差最后一个词了，我陪你！';
    if (left===total) return '一起拿下今天的第一个词吧！';
    return '今天还差 '+left+' 个词达标，加油！';
  }
  function react(value,text,duration=3500) {
    if (sleeping) return;
    clearTimeout(timer);
    mood('idle');
    void pet.offsetWidth;
    mood(value);
    message(text);
    timer=setTimeout(idle,duration);
  }
  function refreshControls() {
    const hatched=ready();
    el('buddyName').textContent=el('buddyTitle').textContent=name();
    el('buddyInfo').title=hatched?'伙伴档案 · 重摇名字':'查看孵化进度';
    el('buddyInfo').setAttribute('aria-label',name()+'，'+el('buddyInfo').title);
    el('buddyGrowth').hidden=hatched;
    el('buddyRename').hidden=!hatched;
    const {xp,level,next,percent}=progress;
    el('xpLevel').textContent='Lv.'+level;
    el('xpLabel').textContent=xp+(next?' / '+next:' · 满级')+' XP';
    el('xpFill').style.width=percent+'%';
    el('buddyWords').textContent=xp+' / 50 经验';
    el('wordsBar').value=xp;
    const left=core.namesLeft(state,level);
    el('renameNote').textContent='1～3 级各获得 1 次重摇名字的机会。'+
      (state.nameSeed?'已重摇过伙伴外观。':'3 级可重摇一次外观，保留名字。');
    el('rollName').disabled=!left;
    el('rollName').textContent=left?'重摇名字 · 还剩 '+left+' 次':'暂无改名次数';
    el('rollPet').hidden=level<3||!!state.nameSeed;
    el('buddyGo').textContent=hatched?'超级挑战 →':'去学习 →';
    feed.textContent=hatched?'喂星星':'暖暖蛋';
    feed.disabled=sleeping;
    rest.setAttribute('aria-pressed',String(sleeping));
    rest.textContent=sleeping?'叫醒它':'睡一会';
    const action=sleeping?'叫醒它':hatched?'摸摸头':'敲一敲';
    for (const button of [pet,portrait]) {
      button.title=action;
      button.setAttribute('aria-label',action+' · '+name());
    }
    el('buddyPlay').textContent=sleeping?'叫醒它':hatched?'喂一颗星星':'给蛋暖一暖';
  }
  function draw(birth) {
    stage=ready()?3:Math.min(2,Math.floor(progress.xp*3/50));
    const svg=BuddyArt.draw(state,stage);
    pet.innerHTML=portrait.innerHTML=svg;
    if (birth && !sleeping && !reduced.matches) {
      const shell=BuddyArt.url(BuddyArt.draw({...state,hatched:false},2));
      for (const button of [pet,portrait]) {
        for (const part of ['top','bottom']) {
          const piece=new Image();
          piece.src=shell;
          piece.alt='';
          piece.className='buddy-shell '+part;
          button.append(piece);
          setTimeout(()=>piece.remove(),1400);
        }
      }
    }
    const source=BuddyArt.url(svg);
    for (const img of document.querySelectorAll('.tour-head img,.award-art img')) img.src=source;
    panel.dataset.stage=dialog.dataset.stage=ready()?'hatched':'egg';
    refreshControls();
  }
  function save(next) {
    try {storage.set(core.key,next);return true;}
    catch {showToast('无法保存伙伴进度，请检查本机存储空间。');return false;}
  }
  function grow(initial=false) {
    const previous=state;
    const next=core.advance(state,progress.level);
    if (next!==state || initial && !storage.get(core.key,null)) save(next);
    state=next;
    const birth=!previous.hatched && ready();
    if (birth) justHatched=true;
    if (initial || birth || !ready() && stage!==Math.min(2,Math.floor(progress.xp*3/50))) draw(birth);
    else refreshControls();
    if (birth) {
      react('hatch','破壳啦！我是'+name()+'！',5100);
      document.dispatchEvent(new CustomEvent('companion-hatched'));
    }
  }
  function setRest(value) {
    clearTimeout(timer);
    sleeping=value;
    try {storage.set('sm_xinggu_sleep',value);} catch {showToast('本次休息状态未能保存。');}
    refreshControls();
    idle();
    if (!value) react('cheer',ready()?'睡饱啦，准备好啦！':'蛋壳里传来两声咚咚！');
  }
  function pat() {
    if (sleeping) return setRest(false);
    if (justHatched && !dialog.open) return open();
    const choices=ready()?['再来一下，刚好挠到痒处！','咕噜……手感像团子吗？',encourage(),'摸摸头，灵感加一！']:
      ['咚咚！里面也敲了两下。','蛋轻轻晃了一下。','咔哒，有什么在伸懒腰！'];
    react('pat',choices[pats++%choices.length]);
  }
  function snack() {
    if (sleeping) return setRest(false);
    const choices=ready()?['咔嚓，柠檬味的星星！','这颗有点像棉花糖。','嗝，满肚子星光！']:
      ['蛋壳变暖了，轻轻晃了晃。','里面传来小小的呼噜声。','好暖！一起学个词吧。'];
    react('snack',choices[snacks++%choices.length]);
  }
  function open() {
    justHatched=false;
    refreshControls();
    if (!dialog.open) dialog.showModal();
    if (!sleeping) react('greet',ready()?'我叫'+name()+'，一起去打 Boss 吧！':'咚、咚！我在里面听你背词呢。');
  }
  function center() {
    cancelAnimationFrame(frame);
    for (const face of document.querySelectorAll('#companion .face,#buddyPortrait .face')) {
      face.style.removeProperty('--look-x');
      face.style.removeProperty('--look-y');
    }
  }
  function follow(area,button) {
    area.addEventListener('pointermove',event=>{
      if (sleeping || reduced.matches || event.pointerType!=='mouse') return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const rect=button.getBoundingClientRect(),face=button.querySelector('.face');
        const x=event.clientX-rect.x-rect.width/2, y=event.clientY-rect.y-rect.height/2;
        const k=(ready()?4:2)/Math.max(30,Math.hypot(x,y));
        face.style.setProperty('--look-x',x*k+'px');
        face.style.setProperty('--look-y',y*k+'px');
      });
    });
    area.addEventListener('pointerleave',center);
  }
  function init() {
    const saved=storage.get(core.key,null);
    const original=core.normalize(saved);
    state=original||core.fresh();
    if (original && original!==saved) save(original);
    progress=core.progress(new Set(storage.get('sm_learned_v1',[])).size,storage.get('sm_xp_v1',{}));
    sleeping=storage.get('sm_xinggu_sleep',false)===true;
    idle();
    grow(true);
    el('buddyInfo').onclick=open;
    el('xpPanel').onclick=()=>{showView('circle');StudyCircle.levels();};
    el('rollPet').onclick=()=>{
      if(progress.level<3 || state.nameSeed || !confirm('重摇会永久替换当前伙伴的外观。名字和经验不变，机会只有一次。确定重摇吗？'))return;
      const next=core.rerollPet(state,progress.level);
      if(next===state || !save(next))return;
      state=next;
      draw(false);
      document.dispatchEvent(new CustomEvent('companion-renamed'));
      message('新造型！我还是'+name()+'。');
    };
    el('closeBuddy').onclick=()=>dialog.close();
    el('buddyGo').onclick=()=>{dialog.close();showView(ready()?'exam':'learn');};
    el('rollName').onclick=()=>{
      const next=core.reroll(state,progress.level);
      if (next===state || !save(next)) return;
      state=next;
      refreshControls();
      document.dispatchEvent(new CustomEvent('companion-renamed'));
      if (sleeping) message('新名字是'+name()+'。');
      else react('cheer','我叫'+name()+'！');
    };
    pet.onclick=portrait.onclick=pat;
    feed.onclick=el('buddyPlay').onclick=snack;
    rest.onclick=()=>setRest(!sleeping);
    follow(panel,pet);follow(dialog,portrait);
    reduced.addEventListener('change',center);
    document.addEventListener('experience-changed',e=>{
      const prior=progress;
      progress=e.detail;
      grow();
      if (panel.dataset.mood!=='hatch' && prior.words!==progress.words && progress.words%10===0)
        react('cheer','累计学会 '+progress.words+' 词啦！');
    });
    document.addEventListener('quiz-graded',e=>{
      const {correct,exam}=e.detail;
      streak=correct?streak+1:0;
      const reply=correct?(streak%3===0?'连对 '+streak+' 题！好节奏！':exam?'答对啦，继续冲！':'答对啦，送你一颗星！'):
        (exam?'别急，找找线索再来。':'看一眼释义，再试试。');
      react(correct?'cheer':'think',reply);
    });
  }
  return {init,ready,open,name,portrait:()=>BuddyArt.url(BuddyArt.draw(state))};
})();
