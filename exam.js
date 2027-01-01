// Loaded before app.js. Look up account-scoped storage and the plan only when the view opens.
const DailyExam = (() => {
  const root = document.getElementById('examView');
  const dailyKey='sm_daily_exam_v1',allKey='sm_all_exam_v1';
  let key=dailyKey,allIds=[];
  const allScope=()=>key===allKey;
  const scopeButtons=()=>`<nav class="ex-scope" aria-label="挑战词表">
    <button data-act="today" aria-pressed="${!allScope()}">今日学习词</button>
    <button data-act="all" aria-pressed="${allScope()}">所有已学词</button>
  </nav>`;
  const names = { match: '极速消消乐', repair: '单词修复师', boss: '怪兽 BOSS 战', mixed: '混合闯关' };
  const enemies = ['咬字豆', '墨汁团', '卷耳大王'];
  const intro = {
    match: ['MATCH', '配对中英文，连续消除赢得加分。'],
    repair: ['REPAIR', '听读音、看词义，拼回缺失的字母。'],
    boss: ['BATTLE', '选对词义发动攻击，三连击触发必杀技。']
  };
  const clock = ms => [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map(n => String(n).padStart(2,'0')).join(':');
  const esc = value => escapeHtml(value);
  const signed = value => (value > 0 ? '+' : '') + value;
  let day, visible = false, playing = false, generation = 0, since = 0, transition;
  let selected, words = new Map(), pendingMode;
  const saved = () => storage.set(key, day);
  const active = () => day.run && day.run.solved < day.run.items.length;
  const wordAt = i => words.get(day.run.items[i].id);
  const mean = word => choiceMeaning(word) || word.meaning || '听发音，补全拼写';
  const time = () => day.run.ms + (since ? performance.now() - since : 0);
  const unlocked=()=>typeof Companion!=='undefined' && Companion.ready();
  const lockedText='升到 1 级（50 经验）孵化伙伴后开启。';
  function refreshCompanion() {
    if (visible && !playing && root.querySelector('.ex-banner') && !pendingMode) lobby();
  }
  document.addEventListener('companion-hatched',refreshCompanion);
  document.addEventListener('companion-renamed',refreshCompanion);

  function monster(kind) {
    const ears = [
      'M37 46Q20 42 24 18Q45 21 50 37M92 37Q99 17 117 16Q120 40 104 47',
      'M54 39Q26 15 52 10L66 36M73 35Q91 1 100 21L86 41',
      'M44 42C-7 59 6 5 33 21Q11 22 37 31M96 42C147 59 134 5 107 21Q129 22 103 31'
    ][kind];
    return `<svg viewBox="0 0 140 120" aria-hidden="true" class="ex-monster">
      <ellipse cx="70" cy="106" rx="47" ry="6" fill="#23214b" opacity=".14"/>
      <g fill="${['#fe977b','#a199ff','#63d3b8'][kind]}" stroke="#443354" stroke-width="3.5" stroke-linejoin="round">
        <path d="${ears}" fill="#ffdc78"/>
        <path d="M39 68Q6 53 11 78Q17 91 35 87M101 68Q134 53 129 78Q123 91 105 87"/>
        <path d="M21 76C21 43 42 28 70 28S119 43 119 76Q118 113 96 103Q86 109 70 102Q51 109 43 103Q20 111 21 76Z"/>
        <path d="M24 76Q54 106 116 76Q117 107 96 101Q85 108 70 100Q51 107 43 101Q25 109 24 76" fill="#432051" stroke="none" opacity=".14"/>
        <g fill="white"><ellipse cx="51" cy="62" rx="12" ry="13"/><ellipse cx="89" cy="62" rx="12" ry="13"/></g>
        <path d="M36 47L59 54M81 54L104 47" stroke-width="5" stroke-linecap="round"/>
        <g stroke="none" fill="#392c55"><ellipse cx="55" cy="63" rx="5" ry="7"/><ellipse cx="85" cy="63" rx="5" ry="7"/>
        <path d="M50 79Q70 74 90 79Q71 106 50 79Z"/><path fill="white" d="M56 79L61 86L65 78M75 78L79 86L84 79"/>
        <path stroke="white" stroke-width="5" stroke-linecap="round" opacity=".6" d="M55 39L62 37M70 36h1"/></g>
      </g></svg>`;
  }
  function art(mode) {
    if (mode === 'boss') return monster(0);
    const tile = (x,y,angle,label,fill) => `<g transform="translate(${x} ${y}) rotate(${angle})">
      <rect x="-27" y="-25" width="54" height="58" rx="13" fill="#514169"/>
      <rect x="-27" y="-29" width="54" height="56" rx="13" stroke="#514169" stroke-width="3" fill="${fill}"/>
      <path d="M-18 -17h12" stroke="white" opacity=".8" stroke-width="4" stroke-linecap="round"/>
      <text text-anchor="middle" y="10" font-weight="bold" font-size="26" fill="#393353">${label}</text></g>`;
    return `<svg viewBox="0 0 174 120" aria-hidden="true">
      <ellipse cx="87" cy="105" rx="60" ry="6" fill="#23214b" opacity=".12"/>
      ${mode === 'match' ? tile(56,63,-13,'Aa','#faffff') + tile(118,57,12,'词','#97e7cf') +
      '<path d="M98 5 73 25H87L80 40 110 17H96Z" fill="#ffdd6b" stroke="#514169" stroke-width="3" stroke-linejoin="round"/>'
      : tile(43,68,-10,'c','#fff1ba') + tile(132,68,9,'t','#fff1ba') +
      '<path d="M75 95h24" stroke="#514169" stroke-width="5" stroke-linecap="round"/>' + tile(87,38,4,'a','#ffb978')}
    </svg>`;
  }

  function stop() {
    ++generation;
    clearTimeout(transition);
    transition = null;
    selected = null;
    if (playing) {
      day.run.ms = time();
      since = 0;
      playing = false;
      saved();
      Pronunciation.cancel();
    }
  }

  function sync() {
    if (!visible) return;
    day ??= storage.get(key, null);
    const ids = allScope()?allIds:dayPlan.entries.map(e => e.id);
    const changed = day?.date !== dayPlan.date || day.ids.length !== ids.length || day.ids.some((id,i) => id !== ids[i]);
    if (!changed) return;
    stop();
    const sameDay = day?.date === dayPlan.date;
    day = { date: dayPlan.date, ids, rated: sameDay ? day.rated : [], best: {} };
    saved();
    $('#pageKicker').textContent = 'SUPER CHALLENGE / ' + dateLabel();
    lobby();
  }

  async function selectScope(all) {
    stop();
    const token=generation;
    if(all){
      root.innerHTML='<div class="ex-panel" role="status">正在整理已学词…</div>';
      const ids=await StudyCircle.learnedIds();
      if(!visible || token!==generation)return;
      allIds=ids;
    }
    key=all?allKey:dailyKey;
    day=null;
    sync();
    // The two runs and best scores are independent. Each word still changes stars once per day.
    const other=storage.get(all?dailyKey:allKey,null);
    if(other?.date===day.date)day.rated=[...new Set([...day.rated,...other.rated])];
    lobby();
  }
  function onView(view) {
    if(visible)stop();
    visible = view === 'exam';
    if(visible)selectScope(allScope());
  }

  function best(mode) {
    const record = day.best[mode];
    return record ? `今日最佳　${record.grade} · ${record.hits}/${day.ids.length} · ${clock(record.ms)}` : '';
  }

  function lobby() {
    pendingMode = null;
    const count = day.ids.length;
    if (!count) {
      root.innerHTML = `${scopeButtons()}<div class="ex-panel ex-center">${monster(2)}<h2>${allScope()?'还没有已学词':'今天还没有考题'}</h2>
        <p>${allScope()?'把词库里的词学到 2 星，就能在这里挑战。':'可切换到所有已学词，或从大词典加入新词。'}</p>
        <button class="ex-primary" data-act="dictionary">去大词典加词 →</button></div>`;
      return;
    }
    const reviews = dayPlan.entries.filter(e => e.review).length;
    const hatched=unlocked();
    const route = ExamCore.stages('mixed',count,hatched).map(s => names[s.mode] + ' ' + s.count).join('　→　');
    const blocked=!hatched && active() && day.run.mode==='boss';
    root.innerHTML = `
      ${scopeButtons()}
      <div class="ex-banner">
        <div><small>${allScope()?'LEARNED　/　所有已学词':'ALL GROUPS　/　全部分组'}</small>
          <h2>${allScope()?'挑战已学词 ·':'今天挑战'} <strong>${count}</strong> 个词</h2>
          <p>${allScope()?'我的词库里曾达到 2 星的词，包含后来降星的词。':dayPlan.focusGroup?'今日指定词组 · 包含本组已达标的词':`新词 ${count-reviews}　＋　到期复习 ${reviews}　·　含已达标的词`}</p></div>
        <div class="ex-route"><button class="ex-primary" data-mode="mixed">混合闯关　→</button>
          <p>${route}</p>${best('mixed') ? `<b>${best('mixed')}</b>` : ''}</div>
      </div>
      <div id="exResume" class="ex-row" ${day.run ? '' : 'hidden'}>${day.run ? `<b>${day.run.practice ? '错词重练' : names[day.run.mode]}　·　${day.run.solved} / ${day.run.items.length}　 ·　${clock(day.run.ms)}</b>
        <button class="ex-primary" data-act="resume" ${blocked?'disabled':''}>${blocked?'等待伙伴孵化':active() ? '继续挑战' : '查看成绩'} →</button>` : ''}</div>
      <h3>单项挑战 <small>任选一种，考完全部 ${count} 个词</small></h3>
      <div class="ex-cards">${ExamCore.modes.map((mode,i) => `
        <button class="ex-card" data-mode="${mode}" ${mode==='boss'&&!hatched?'disabled':''}>
          <span class="ex-art"><small>0${i+1}　/　${intro[mode][0]}</small>${art(mode)}</span>
          <span class="ex-details"><strong>${names[mode]}<span>${mode==='boss'&&!hatched?'未解锁':'↗'}</span></strong>
          <span>${mode==='boss'?(hatched?esc(Companion.name())+' 和你并肩作战。'+intro.boss[1]:lockedText):intro[mode][1]}</span>${best(mode) ? `<b>${best(mode)}</b>` : ''}</span>
        </button>`).join('')}</div>
      ${hatched?'':'<p class="ex-note">混合闯关仍会考完整份词表。 <button data-act="buddy">查看孵化进度 ›</button></p>'}
      <p class="ex-note">两份词表进度独立，每个词每天只按首次挑战计星，答对加 1 星，答错减 1 星。订正和重玩不重复计星。中途离开自动保存。</p>`;
  }

  async function prepare(run, resume = false) {
    if (!run || (!unlocked() && run.mode==='boss' && run.solved<run.items.length)) return lobby();
    // Keep every unfinished word when resuming a pre-hatching mixed run.
    if (!unlocked() && run.mode==='mixed') {
      for (const item of run.items) if (item.mode==='boss' && !item.done) item.mode='match';
      if (run.board?.mode==='boss') run.board=null;
    }
    const token = ++generation;
    root.innerHTML = '<div class="ex-panel ex-center" role="status">正在准备挑战词表…</div>';
    const pool = new Map(personalWords().map(word => [word.id, word]));
    const ready = new Map();
    for (let from=0;from<run.items.length;from+=32) {
      const group=run.items.slice(from,from+32);
      const cleanWords=await Promise.all(group.map(item=>meaningQuizWord(pool.get(item.id)).catch(()=>null)));
      if (token !== generation) return;
      for (const [offset,item] of group.entries()) {
        const word=pool.get(item.id), clean=cleanWords[offset];
        ready.set(item.id, clean || word);
        if (!resume) {
          if (!clean && /[a-z]/i.test(word.word)) item.mode = 'repair';
          if (item.mode === 'repair' && !/[a-z]/i.test(word.word)) item.mode = unlocked()?'boss':'match';
        }
      }
    }
    words = ready;
    if (!resume) {
      // Keep fallback spelling questions together if some entries have no usable Chinese gloss.
      run.items.sort((a,b) => ExamCore.modes.indexOf(a.mode) - ExamCore.modes.indexOf(b.mode));
      day.run = run;
    }
    if (!active()) return result();
    playing = true;
    since = performance.now();
    window.scrollTo(0,0);
    draw();
  }

  // Keep homographs, shared glosses and synonyms off the same matching board.
  function compatible(i,j) {
    const a = wordAt(i), b = wordAt(j);
    return Study.key(a.word) !== Study.key(b.word) && mean(a) !== mean(b) && !quizOverlap(a,b)
      && !(a.synonyms || []).some(s => Study.key(s) === Study.key(b.word))
      && !(b.synonyms || []).some(s => Study.key(s) === Study.key(a.word));
  }
  function choices(word) {
    const question = makeQuizQuestion(word, [...words.values()], 4) || makeQuizQuestion(word, allWords(), 4);
    if (question) return question.options;
    return shuffle([{text:mean(word),correct:true}, ...seedWords.filter(w => mean(w) !== mean(word))
      .slice(0,3).map(w => ({text:mean(w),correct:false}))]);
  }
  function boardFor(run) {
    const i = run.items.findIndex(item => !item.done);
    const mode = run.items[i].mode;
    const word = wordAt(i);
    if (mode === 'match') {
      const left = ExamCore.matchBatch(run.items, compatible);
      const right = left.length === 1 ? choices(word).map(o => ({ i: o.correct ? i : -1, text: o.text }))
        : shuffle(left).map(j => ({i:j, text:mean(wordAt(j))}));
      if (left.length > 1 && left.every((id,k) => right[k].i === id)) right.push(right.shift());
      return { mode, left, right };
    }
    if (mode === 'repair') return { mode, i, ...ExamCore.puzzle(word.word, starsFor(word.id), shuffle) };
    return { mode, i, options: choices(word), blocked: [] };
  }


  function matching(board) {
    const list = board.left;
    const single = list.length === 1;
    return `<p>${single ? '从右侧找出唯一对应的中文，留意干扰项。' : '两边各选一张卡片，配成一对即可消除。再点一次取消选择。'}</p>
      <div class="ex-match">
        <div>${list.map((i,k) => `<div class="ex-pair ${day.run.items[i].done ? 'ex-gone' : ''}">
          <button data-side="left" data-n="${k}">${esc(wordAt(i).word)}</button>${Pronunciation.button(wordAt(i).word)}</div>`).join('')}</div>
        <div>${board.right.map((choice,k) => `<button data-side="right" data-n="${k}" class="${day.run.items[choice.i]?.done ? 'ex-gone' : ''}">${esc(choice.text)}</button>`).join('')}</div>
      </div>`;
  }

  function repairing(board) {
    const word = wordAt(board.i);
    const filled = board.input.length;
    const holes = board.gaps.map((gap,k) => board.keys[board.input[k]]);
    return `<div class="ex-repair"><p>用下方字母或键盘填空　·　退格撤销，回车确认</p>
      <h2>${esc(mean(word))} ${Pronunciation.button(word.word)}</h2>
      <div class="ex-spelling">${board.letters.map((ch,k) => {
        const gap = board.gaps.indexOf(k);
        if (gap < 0) return `<span>${esc(ch)}</span>`;
        return `<b class="${gap === filled ? 'ex-cursor' : ''}">${holes[gap] || ' '}</b>`;
      }).join('')}</div>
      <div class="ex-keys">${board.keys.map((key,k) => `<button data-key="${k}" ${board.input.includes(k) || filled === holes.length ? 'disabled' : ''}>${key}</button>`).join('')}</div>
      <div class="ex-actions"><button data-act="hint">看答案（算答错）</button><button data-act="undo" ${filled ? '' : 'disabled'}>⌫ 撤销</button>
        <button class="ex-primary" data-act="check" ${filled === holes.length ? '' : 'disabled'}>确认修复 →</button></div></div>`;
  }

  function battle(board) {
    const run = day.run, word = wordAt(board.i);
    const targets = run.items.filter(item => item.mode === 'boss');
    const hp = targets.filter(item => !item.done).length;
    const shield = board.blocked.length > 0;
    return `<div class="ex-battle">
      <img src="${Companion.portrait()}" alt="${esc(Companion.name())}" />
      <div><small>${shield ? '护盾开启 · 答对即可击破' : '每三连击发动必杀技'}</small>
        <strong>${enemies[run.enemy]}　${hp} / ${targets.length} HP</strong>
        <div class="ex-track"><i style="width:${100*hp/targets.length}%"></i></div>
      </div><div class="ex-enemy ${shield ? 'ex-shield' : ''}">${monster(run.enemy)}</div>
      </div>
      <h2 class="ex-target">${esc(word.word)} ${Pronunciation.button(word.word)}</h2>
      <div class="ex-options">${board.options.map((o,k) => `<button data-choice="${k}" ${board.blocked.includes(k) ? 'disabled' : ''}><b>${'ABCD'[k]}</b> ${esc(o.text)}</button>`).join('')}</div>`;
  }

  function draw(message = '') {
    const run = day.run;
    if (!active()) return result();
    const board = run.board ??= boardFor(run);
    const { mode } = board;
    const stages = [...new Set(run.items.map(item => item.mode))];
    const mark = stages.length > 1 ? `第 ${stages.indexOf(mode)+1} / ${stages.length} 关　` : '';
    root.innerHTML = `<section class="ex-panel">
      <div class="ex-hud"><strong>${mark}${names[mode]}</strong>
        <b>${run.solved} / ${run.items.length}</b><span>${run.combo} 连击</span><span>${run.points} 分</span>
        <time>${clock(time())}</time><button data-act="pause">Ⅱ 暂停</button>
      </div>
      <div class="ex-track"><i style="width:${100*run.solved/run.items.length}%"></i></div>
      <div class="ex-game">${{match:matching,repair:repairing,boss:battle}[mode](board)}</div>
      <div id="exFeedback" role="status">${esc(message)}</div>
    </section>`;
    saved();
  }

  function result() {
    const run = day.run, { hits, grade, missed, accuracy } = ExamCore.report(run);
    const rows = missed.map(item => {
      const word = words.get(item.id);
      return `<div class="ex-missed"><strong>${esc(word.word)} ${Pronunciation.button(word.word)}</strong>
        <span>${esc(mean(word))}</span><b>错 ${item.attempts-1} 次</b></div>`;
    }).join('');
    root.innerHTML = `<section class="ex-panel ex-center">
      <small>${run.practice ? '错词重练' : names[run.mode]}　/　${run.items.length} 词全部通关</small>
      <h2 class="ex-grade">${grade}</h2>
      <strong>${run.record ? '刷新今日最佳！　' : ''}${run.points} 分　·　首次答对 ${hits} / ${run.items.length}（${accuracy}%）</strong>
      <div class="ex-stats">
        ${[['用时',clock(run.ms)],['最高连击',run.peak],['记忆星级',signed(run.delta)],['已订正',missed.length]].map(([label,value]) =>
          `<div><small>${label}</small><strong>${value}</strong></div>`).join('')}
      </div>
      <div class="ex-actions"><button data-act="back">返回超级挑战</button>
        ${run.practice && day.previous ? '<button data-act="original">查看原成绩</button>' : ''}
        <button class="ex-primary" data-act="${missed.length ? 'retry' : 'learn'}">${missed.length ? '重练错词 · ' + missed.length : '回到今日学习'} →</button></div>
      ${rows ? `<h3>错词回顾 <small>按答错次数排序</small></h3>${rows}` : '<p>全部一次答对！</p>'}
      </section>`;
    window.scrollTo(0,0);
  }


  function strike(panel,burst) {
    const arena=panel.querySelector('.ex-battle');
    const pet=arena.querySelector('img'),enemy=arena.querySelector('.ex-enemy');
    const health=arena.querySelector('.ex-track i');
    const left=day.run.items.filter(x=>x.mode==='boss' && !x.done).length;
    const count=day.run.items.filter(x=>x.mode==='boss').length;
    const flash=document.createElement('span');
    flash.className='ex-impact';
    flash.textContent=burst?'连击！ −1':'−1';
    enemy.append(flash);
    const update=()=>{
      health.style.width=100*left/count+'%';
      arena.querySelector('strong').textContent=enemies[day.run.enemy]+'　'+left+' / '+count+' HP';
      enemy.classList.remove('ex-shield');
      arena.classList.add('ex-impacting');
    };
    if(matchMedia('(prefers-reduced-motion: reduce)').matches){update();return;}
    const a=pet.getBoundingClientRect(),b=enemy.getBoundingClientRect();
    const distance=b.left-a.right+a.width*.4;
    const wind=burst?175:95,travel=burst?175:145;
    const duration=burst?780:490;
    const hit=wind+travel;
    const step=burst?distance:Math.min(37,distance*.3);
    pet.animate([
      {transform:'rotate(-8deg)'},
      {transform:'translate(-9px,5px) rotate(-22deg) scale(1.08,.9)',offset:wind/duration},
      {transform:`translate(${step*.55}px,-18px) rotate(12deg)`,offset:(wind+travel*.55)/duration},
      {transform:`translate(${step}px,-2px) rotate(24deg) scale(1.12)`,offset:hit/duration},
      {transform:'rotate(-8deg)'}
    ],{duration,easing:'linear'});
    const bolt=document.createElement('i');
    bolt.className='ex-bolt';
    bolt.setAttribute('aria-hidden','true');
    bolt.style.left=pet.offsetLeft+pet.offsetWidth*.8+'px';
    arena.append(bolt);
    bolt.animate([{transform:'translate(0,-50%) scale(.4)',opacity:0},
      {opacity:1,offset:.16},
      {transform:`translate(${distance}px,-50%) scale(${burst?1.8:1})`,opacity:1}],
      {delay:wind,duration:travel});
    enemy.animate([{transform:'scale(.88)',filter:'brightness(2)'},{transform:'translateX(14px) rotate(15deg)'},{transform:'none'}],
      {delay:hit,duration:duration-hit,easing:'ease-out'});
    flash.animate([{opacity:1,transform:'translateY(0)'},{opacity:1,offset:.65},{opacity:0,transform:'translateY(-32px)'}],
      {delay:hit,duration:duration-hit});
    setTimeout(()=>{if(arena.isConnected)update();},hit);
  }

  function submit(index, right, controls = [], reveal = false) {
    const run = day.run, board = run.board;
    const status = ExamCore.answer(day, index, right, (id, correct) => {
      const rating = scoreWord(id, correct);
      recordStudy(id, rating);
      return rating;
    });
    if (!status) return;
    const { first, burst } = status;
    const word = wordAt(index);
    let message = right ? `${burst ? '三连击！' : first ? '答对了！' : '订正成功！'} +${first ? burst ? 150 : 100 : 30} 分` : '还差一点，再试一次。';
    if (board.mode === 'match') {
      if (right) {
        message += '　' + word.word + ' · ' + mean(word);
        // Replenish in pairs so the one newly arrived card cannot reveal its own match.
        const left = board.left.filter(i => !run.items[i].done);
        if (left.length <= 1 || left.length <= board.left.length - 2) run.board = null;
      } else if (run.items[index].attempts >= 2) {
        message = '提示　' + word.word + ' · ' + mean(word);
      }
    } else if (board.mode === 'repair') {
      if (right) {
        message += '　' + word.word;
        run.board = null;
      } else {
        board.input = [];
        if (reveal || run.items[index].attempts >= 2) message = '照着再拼一遍　' + word.word;
      }
    } else if (right) {
      if (burst) message = '必杀技 · 连击冲撞！ +150 分';
      else if (board.blocked.length) message = '击破护盾！ +30 分';
      if (run.solved === run.items.length) message += '　击败了' + enemies[run.enemy] + '！';
      run.board = null;
    } else {
      board.blocked.push(Number(controls[0].dataset.choice));
      message = '出现护盾！重新选对这个词才能继续。';
    }
    if (!active()) {
      run.ms = time();
      since = 0;
      ExamCore.finish(day);
      if (typeof StudyCircle!=='undefined') StudyCircle.exam(day.date,run);
    }
    saved();
    selected = null;
    document.dispatchEvent(new CustomEvent('quiz-graded', {detail:{correct:right, exam:true}}));
    const panel = root.querySelector('.ex-panel');
    panel.classList.add(right ? burst ? 'ex-burst' : 'ex-hit' : 'ex-miss');
    if(right && board.mode==='boss')strike(panel,burst);
    controls.forEach(control => control.classList.add('ex-answered'));
    $('#exFeedback').textContent = message;
    transition = setTimeout(() => {
      transition = null;
      if (!active()) { stop(); result(); }
      else draw(right ? '' : message);
    }, right ? (board.mode === 'match' && !burst ? 260 : burst ? 850 : 540) : 460);
  }

  function match(button, board) {
    const side = button.dataset.side;
    if (selected?.dataset.side === side) {
      selected.classList.remove('ex-selected');
      if (selected === button) { selected = null; return; }
    }
    button.classList.add('ex-selected');
    if (!selected || side === selected.dataset.side) { selected = button; return; }
    const left = side === 'left' ? button : selected;
    const right = side === 'right' ? button : selected;
    const i = board.left[left.dataset.n];
    submit(i, i === board.right[right.dataset.n].i, [left,right]);
  }

  function handle(button) {
    const {act,mode,side,key:letter,choice} = button.dataset;
    if (button.disabled || checkStudyClock() || !root.contains(button)) return;
    if (act==='today'||act==='all') return selectScope(act==='all');
    if (act==='buddy') return Companion.open();
    if (!unlocked() && (mode==='boss' || (act==='restart' && pendingMode==='boss'))) return;
    if (act === 'learn' || act === 'dictionary') return showView(act);
    if (act === 'pause' || act === 'back' || act === 'cancel') { stop(); lobby(); return; }
    if (act === 'resume') return prepare(day.run, true);
    if (act === 'original') {
      day.run = day.previous;
      delete day.previous;
      saved();
      return prepare(day.run, true);
    }
    if (act === 'retry') {
      if (!day.run.practice) day.previous = day.run;
      const ids = ExamCore.report(day.run).missed.map(item => item.id);
      const retryMode=!unlocked() && day.run.mode==='boss'?'match':day.run.mode;
      return prepare(ExamCore.start(retryMode,shuffle(ids),true,unlocked()));
    }
    if (mode || act === 'restart') {
      if (mode && active()) {
        pendingMode = mode;
        $('#exResume').innerHTML = `<b>开始「${names[mode]}」会覆盖未完成的进度，已计星的词仍会保留。</b>
          <button data-act="cancel">取消</button><button class="ex-primary" data-act="restart">开始新一轮</button>`;
        $('#exResume').scrollIntoView({block:'nearest'});
        return;
      }
      delete day.previous;
      return prepare(ExamCore.start(mode || pendingMode, shuffle(day.ids),false,unlocked()));
    }
    if (!playing || transition || button.disabled) return;
    const board = day.run.board;
    if (side) return match(button, board);
    if (choice != null) return submit(board.i, board.options[choice].correct, [button]);
    if (board.mode !== 'repair') return;
    if (act === 'hint') return submit(board.i, false, [$('.ex-spelling')], true);
    if (act === 'check') return submit(board.i, ExamCore.restored(board), [$('.ex-spelling')]);
    const feedback = $('#exFeedback').textContent;
    if (act === 'undo') board.input.pop();
    else if (letter != null) board.input.push(Number(letter));
    else return;
    draw(feedback);
  }

  root.addEventListener('click', e => {
    const button = e.target.closest('button:not(.speech-btn)');
    if (button) handle(button);
  });
  document.addEventListener('keydown', e => {
    if (!playing || transition || e.ctrlKey || e.metaKey || e.altKey || e.isComposing ||
        document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select')) return;
    const board = day.run.board;
    if (board.mode !== 'repair') return;
    const action = {Backspace:'undo', Enter:'check'}[e.key];
    const k = board.keys.findIndex((key,i) => key === e.key.toLowerCase() && !board.input.includes(i));
    if (!action && k < 0) return;
    e.preventDefault();
    if (!e.repeat) root.querySelector(action ? `[data-act="${action}"]` : `[data-key="${k}"]`)?.click();
  });

  setInterval(() => {
    if (!playing || !since) return;
    root.querySelector('time').textContent = clock(time());
  }, 500);
  window.addEventListener('beforeunload', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) { stop(); lobby(); }
  });
  return { onView, sync };
})();
