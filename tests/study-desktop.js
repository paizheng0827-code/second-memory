// Run with Electron. This window uses an isolated temporary profile and local SQLite data.
const { app, BrowserWindow, ipcMain } = require('electron');
const { Worker } = require('node:worker_threads');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const packaged = process.argv.includes('--packaged');
const root = path.resolve(__dirname, '..');
const data = packaged ? path.join(root, 'release-' + require('../package.json').version, 'win-unpacked/resources') : root;
const source = packaged ? path.join(data, 'app.asar') : root;
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'second-memory-study-test-')));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const timeout = setTimeout(() => { console.error('Timed out'); app.exit(1); }, 100000);
app.whenReady().then(async () => {
  const worker = new Worker(path.join(data, 'dictionary-worker.js'), { workerData: { dbPath: path.join(data, packaged ? 'dictionary.db' : 'dictionary-1.8.db') } });
  let seq = 0;
  const pending = new Map();
  worker.on('message', ({ id, error, value }) => { pending.get(id)(error, value); pending.delete(id); });
  for (const operation of ['exact', 'search', 'translations']) {
    ipcMain.handle('dictionary-' + operation, (event, payload) => new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, (error, value) => error ? reject(Error(error)) : resolve(value));
      worker.postMessage({ id, operation, payload: operation === 'exact' ? { query: payload } : payload });
    }));
  }
  ipcMain.on('account-current', event => { event.returnValue = null; });
  ipcMain.handle('account-settings', () => ({google:'',github:'',locked:{}}));
  ipcMain.handle('account-remember', () => ({enabled:false,available:true}));
  ipcMain.handle('capture-settings-get', () => ({ supported: true, shortcut: 'CommandOrControl+Shift+X' }));
  const window = new BrowserWindow({ show: false, width: 1260, height: 920, useContentSize: true,
    webPreferences: { preload: path.join(source, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  const web = window.webContents;
  web.setAudioMuted(true);
  ipcMain.handle('pronunciation-audio', (_, term) => require(path.join(source, 'speech-audio.js')).renderUSAudio(term));
  const errors = [];
  web.on('console-message', (_event, level, message) => { if (level >= 3) { errors.push(message); console.error(message); } });
  const evaluate = code => web.executeJavaScript(code);
  async function waitFor(condition) {
    for (let i = 0; i < 400; i++) {
      if (await evaluate(condition)) return;
      await pause(25);
    }
    throw Error('Condition timed out: ' + condition + ' / ' + await evaluate("$('#quizSetupStatus').textContent + ' / ' + $('#dictionaryStatus').textContent"));
  }
  async function load() {
    await window.loadFile(path.join(source, 'index.html'));
    await web.insertCSS('*,*::before,*::after { transition: none !important; animation: none !important; }');
    await waitFor("typeof dayPlan !== 'undefined' && !!dayPlan");
    await evaluate("if(!$('#tour').hidden) $('#tourSkip').click()");
  }
  const mockVoice = () => evaluate(`
    Object.defineProperty(window, 'speechSynthesis', { configurable:true, value:{
      getVoices:()=>[{lang:'en-GB',localService:true},{lang:'en-US',localService:false},{lang:'en-US',localService:true,name:'test'}],
      speak(u){window.testSpoken=[u.text,u.lang,u.voice.name];u.onstart();u.onend()}, cancel(){}
    }});
    Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text}}}); void 0`);
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const shot = async name => {
    web.invalidate();
    await pause(750);
    await web.capturePage();
    await pause(110);
    const png = (await web.capturePage()).toPNG();
    assert(png.length > 15000);
    fs.writeFileSync(path.join(root, 'tests', 'daily-' + name + '.png'), png);
  };
  await load();
  await click('[data-view=transitions]');
  assert(await evaluate("$('#transitionsView').classList.contains('active') && $('#transitionList').textContent.includes('nevertheless')"));
  await evaluate("$('#transitionSearch').value='nevertheless'; $('#transitionSearch').dispatchEvent(new Event('input'))");
  assert(await evaluate("$('#transitionList').textContent.includes('让步') && !$('#transitionList').textContent.includes('therefore')"));
  await click('[data-transition-tab=Setup]');
  await click('#transitionStart');
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-transition-answer]')].map(button=>button.textContent)"), ['相似', '对比', '让步', '时间递进', '因果', '解释', '相比较']);
  await evaluate(`{
    const use=TransitionPractice.entries.find(item=>item.term===$('#transitionPrompt').textContent && (item.context||'')===$('#transitionContext').textContent);
    [...$('#transitionOptions').children].find(button=>button.dataset.transitionAnswer!==use.category).click();
  }`);
  assert(await evaluate("!$('#transitionNext').hidden && $('#transitionFeedback').textContent.includes('正确答案')"));
  await click('#transitionQuit');
  assert(await evaluate("!$('#transitionResult').hidden && !$('#transitionRetry').hidden"));
  const missed = await evaluate("$('#transitionMistakes strong').textContent");
  await click('#transitionRetry');
  assert.equal(await evaluate("$('#transitionPrompt').textContent"), missed);
  await click('[data-view=dictionary]');
  await evaluate("$('#dictionaryQuery').value='sparse'; $('#dictionarySearchForm').requestSubmit()");
  await waitFor("$('.dictionary-result strong')?.textContent==='sparse'");
  await click('.dictionary-result');
  await click('#dictionaryDetail [data-related-word=abundant]');
  await waitFor("$('#dictionaryDetail h3')?.textContent==='abundant'");
  assert(await evaluate("!!$('#dictionaryDetail [data-related-word=sparse]')"));
  await click('[data-view=learn]');
  assert(await evaluate("$('#wordCard').hidden && $('#dailyQuiz').hidden && !$('#studyNotice').hidden"));
  await click('#noticeAction');
  for (const term of ['believed', 'lucid', 'ephemeral', 'apple', 'mitigate']) {
    await evaluate(`$('#dictionaryQuery').value = '${term}'; $('#dictionarySearchForm').requestSubmit()`);
    await waitFor(`document.querySelector('.dictionary-result strong')?.textContent.toLowerCase() === '${term}'`);
    await click('.dictionary-result');
    await click('#dictionarySave');
    await click('#dictionarySave');
  }
  assert.equal(await evaluate('personalWords().length'), 5);
  const dates = await evaluate("personalWords().map(w => wordProgress.get(w.id).addedAt)");
  assert(dates.every(t => Number.isFinite(t) && t > Date.now() - 120000 && t <= Date.now()));
  assert(await evaluate("personalWords().every(w=>starsFor(w.id)===0)"));
  await click('[data-view=library]');
  await click('#newWordGroup');
  await evaluate("$('#wordGroupName').value='阅读词汇'; $('[data-member-id=lucid]').click(); $('[data-member-id=ephemeral]').click(); $('#wordGroupForm').requestSubmit()");
  assert.deepEqual(await evaluate("[[...WordGroups.selected().wordIds].sort(), [...document.querySelectorAll('#wordTable .table-row')].map(row=>row.dataset.openWord).sort(), $('#searchWords').value, activeFilter]"), [['ephemeral','lucid'],['ephemeral','lucid'],'','all']);
  const groupId = await evaluate('WordGroups.selected().id');
  await evaluate("$('#libraryGroupFilter').value=''; $('#libraryGroupFilter').dispatchEvent(new Event('change'))");
  await click('[data-word-groups=mitigate]');
  await evaluate("$('#wordMembershipChoices input').click(); $('#wordMembershipForm').requestSubmit()");
  await evaluate(`$('#libraryGroupFilter').value=${JSON.stringify(groupId)}; $('#libraryGroupFilter').dispatchEvent(new Event('change'))`);
  assert.equal(await evaluate('WordGroups.selected().wordIds.length'), 3);
  await click('[data-group-remove=ephemeral]');
  await click('#editWordGroup');
  await evaluate("$('#wordGroupName').value='今日阅读'; $('#wordGroupForm').requestSubmit()");
  assert.equal(await evaluate('WordGroups.selected().name'), '今日阅读');
  await evaluate("schedule[personalWords().find(w=>w.word==='apple').id]=Date.now()-1000; storage.set('sm_schedule',schedule); dayPlan=null; renderCounts()");
  await click('[data-view=plan]');
  await evaluate(`$('#planWordGroup').value=${JSON.stringify(groupId)}; $('#planWordGroup').dispatchEvent(new Event('change'))`);
  assert(await evaluate("dayPlan.focusGroup && dayPlan.entries.length===2 && dayPlan.entries.every(e=>!e.review) && $('#planReview').textContent==='0'"));
  assert.deepEqual(await evaluate('dayPlan.entries.map(e=>e.id).sort()'), ['lucid','mitigate']);
  await load();
  assert.equal(await evaluate('dayPlan.focusGroup'), groupId);
  await click('[data-view=library]');
  await evaluate(`$('#libraryGroupFilter').value=${JSON.stringify(groupId)}; $('#libraryGroupFilter').dispatchEvent(new Event('change'))`);
  await click('#deleteWordGroup');
  await click('#confirmDeleteWordGroup');
  assert(await evaluate("!dayPlan.focusGroup && dayPlan.entries.some(entry=>entry.review && allWords().find(w=>w.id===entry.id)?.word==='apple') && personalWords().length===5"));
  await evaluate(`localStorage.setItem('sm_schedule', JSON.stringify({[personalWords().find(w=>w.word==='apple').id]:1, 'sat:pharmacy':0})); localStorage.removeItem('sm_day_plan');`);
  await load();
  await click('[data-view=plan]');
  // Exercise the real Chromium pointer path, including drag, release and persisted values.
  await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
  const rail = await evaluate("$('.goal-rail').getBoundingClientRect().toJSON()");
  const mouse = (type, fraction) => web.sendInputEvent({
    type, button:'left', clickCount:1, x:Math.round(rail.left + fraction * rail.width),
    y:Math.round(rail.top + rail.height / 2), modifiers:type==='mouseMove'?['leftButtonDown']:[]
  });
  for (const [position, expected] of [[0,1],[.5,100],[1,1000]]) {
    mouse('mouseDown', position);
    mouse('mouseUp', position);
    await waitFor("dailyGoal===" + expected);
    assert.equal(await evaluate("$('#goalValue').valueAsNumber"), expected);
    assert.equal(await evaluate("storage.get('sm_daily_goal')"), expected);
    assert.equal(await evaluate("$('.goal-rail').style.getPropertyValue('--goal-fill')"), position*100+'%');
  }
  assert(await evaluate("$('#goalGroups').textContent.includes('50 × 20')"));
  mouse('mouseDown', 1);
  mouse('mouseMove', .5);
  await waitFor("$('#goalValue').valueAsNumber===100");
  assert.equal(await evaluate("storage.get('sm_daily_goal')"), 1000);
  mouse('mouseUp', .5);
  await waitFor('dailyGoal===100');
  web.sendInputEvent({type:'keyDown',keyCode:'Right'});
  web.sendInputEvent({type:'keyUp',keyCode:'Right'});
  await waitFor('dailyGoal===101');
  mouse('mouseDown', .5);
  mouse('mouseMove', 1.05);
  mouse('mouseUp', 1.05);
  await waitFor('dailyGoal===1000');
  await evaluate("$('#goalValue').focus(); $('#goalValue').select()");
  await web.insertText('753');
  web.sendInputEvent({type:'keyDown',keyCode:'Enter'});
  web.sendInputEvent({type:'keyUp',keyCode:'Enter'});
  await waitFor('dailyGoal===753');
  for (const [value, expected] of [['',753],['0',1],['1001',1000]]) {
    await evaluate(`$('#goalValue').value='${value}'; $('#goalValue').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate("dailyGoal"), expected);
    assert.equal(await evaluate("$('#goalValue').valueAsNumber"), expected);
  }
  await load();
  await click('[data-view=plan]');
  assert.equal(await evaluate("$('#dailyGoal').valueAsNumber"), 1000);
  await click('#goalMidpoint');
  assert.equal(await evaluate("dailyGoal"), 100);
  await shot('plan-midpoint');
  await evaluate("$('#dailyGoal').value = 4; $('#dailyGoal').dispatchEvent(new Event('input'))");
  assert.equal(await evaluate("$('#goalValue').value"), '4');
  assert.equal(await evaluate("$('#planReview').textContent"), '1');
  await shot('plan');
  await click('[data-go=learn]');
  assert(await evaluate("dayPlan.entries.length===5 && studyGroups.length===2 && todayWords.length===4"));
  await click('[data-group="review-1"]');
  assert(await evaluate("todayWords.length===1 && todayWords[0].word==='apple'"));
  await click('[data-group="new-1"]');
  await evaluate("selectStudyCard(todayWords.find(w=>w.word==='believed').id)");
  assert.equal(await evaluate("$('#wordName').textContent"), 'believed');
  assert.equal(await evaluate("document.querySelectorAll('.study-row').length"), 4);
  await shot('card');
  // Exercise the actual offline voice through preload, IPC, WAV decoding and muted playback.
  if (process.platform === 'win32') {
    await evaluate(`Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[]}});
      const originalStart = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(...args) {
        window.testWave = [this.buffer.duration, this.buffer.getChannelData(0).some(v=>Math.abs(v)>0.001)];
        return originalStart.apply(this, args);
      }; void 0`);
    await click('#wordPronounce');
    await waitFor("window.testWave && !$('#wordPronounce').hasAttribute('aria-busy')");
    assert(await evaluate("testWave[0]>0.1 && testWave[1] && !$('#wordCard').classList.contains('revealed')"));
  }
  await click('#revealButton');
  assert(await evaluate("$('#wordCard').classList.contains('revealed') && $('#wordMeaning').textContent.includes('相信')"));
  await click('#goodButton');
  const savedIds = await evaluate('todayWords.map(w=>w.id)');
  await load();
  assert.deepEqual(await evaluate('todayWords.map(w=>w.id)'), savedIds);
  assert.deepEqual(await evaluate('personalWords().map(w=>wordProgress.get(w.id).addedAt)'), dates);
  assert(await evaluate("personalWords().every(w=>starsFor(w.id)===0)"));
  assert(await evaluate("$('#missionText').textContent.includes('0 / 4') && dailyGoal===4"));
  assert.equal(await evaluate("document.querySelectorAll('.study-row .speech-btn').length"), 4);
  await click('#toggleEnglish');
  await click('#toggleChinese');
  assert.equal(await evaluate("document.querySelectorAll('.study-row .masked').length"), 8);
  assert.equal(await evaluate("document.querySelectorAll('.study-row .speech-btn').length"), 0);
  await click('#toggleEnglish');
  await click('#toggleChinese');
  await click('#sortList');
  const sorted = await evaluate('listOrder.slice()');
  assert.deepEqual(sorted, await evaluate("todayWords.slice().sort((a,b)=>a.word.localeCompare(b.word,'en')).map(w=>w.id)"));
  await click('#shuffleList');
  assert.notDeepEqual(await evaluate('listOrder.slice()'), sorted);
  await click('#sortList');
  await click('.expand-word');
  await waitFor("document.querySelector('.study-details:not([hidden])')?.textContent.includes('词性')");
  await evaluate("jumpTo('dailyListPanel')");
  await shot('list');
  await click('.expand-word');
  await evaluate("$('#quizOptionCount').value='8'");
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert.equal(await evaluate("$('#quizOptions').querySelectorAll('.quiz-option').length"), 8);
  assert(await evaluate("$('#dailyListPanel').getBoundingClientRect().bottom < 1"));
  assert(await evaluate('quizSession.questions.every(q=>todayWords.some(w=>w.id===q.word.id))'));
  await evaluate("$('#quizOptions').querySelectorAll('.quiz-option')[quizSession.questions[0].options.findIndex(o=>!o.correct)].click()");
  assert(await evaluate("!!$('.quiz-option.incorrect') && !!$('.quiz-option.correct')"));
  await click('#nextQuiz');
  await evaluate("$('#quizOptions').querySelectorAll('.quiz-option')[quizSession.questions[1].options.findIndex(o=>o.correct)].click()");
  assert(await evaluate("starsFor(quizSession.questions[1].word.id)===1 && $('#quizFeedback').textContent.includes('0 → 1 星')"));
  await evaluate('gradeQuiz(0)');
  assert(await evaluate("starsFor(quizSession.questions[1].word.id)===1"));
  await click('#nextQuiz'); await click('#skipQuiz'); await click('#skipQuiz');
  const summary = await evaluate("$('#quizSummary').textContent");
  assert.match(summary, /答对 1.*答错 1.*跳过 2/);
  assert(await evaluate("quizSession.questions.every((q,i)=>starsFor(q.word.id)===(i===1 ? 1 : 0))"));
  await click('#retryMistakes');
  assert.equal(await evaluate('quizSession.questions.length'), 1);
  await click('#quitQuiz');
  assert.match(await evaluate("$('#quizSummary').textContent"), /未作答 1/);
  await click('#resetQuiz');
  await click('[data-quiz-mode=relation]');
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert(await evaluate("quizSession.questions.some(q=>q.word.word==='believed' && q.base==='believe')"));
  assert(await evaluate("quizSession.questions.every(q=>q.options.some(o=>o.type===null) && q.options.some(o=>o.type) && new Set(q.options.map(o=>o.text.toLowerCase())).size===q.options.length)"));
  assert(await evaluate("quizSession.questions.filter(q=>['lucid','ephemeral','mitigate'].includes(q.word.word)).every(q=>new Set(q.options.map(o=>o.type)).size===3)"));
  assert(await evaluate("quizSession.questions.every(q=>q.options.length>=2 && q.options.every(o=>/[\\u3400-\\u9fff]/.test(o.translation)))"));
  await mockVoice();
  await click('#quizOptions .speech-btn');
  assert.deepEqual(await evaluate('window.testSpoken'), [await evaluate('quizSession.questions[0].options[0].text'), 'en-US', 'test']);
  assert(await evaluate("!quizSession.choices.some(Boolean) && $('#confirmQuiz').disabled"));
  await click('.quiz-option');
  assert.equal(await evaluate('quizSession.choices[0]'), 'synonyms');
  await click('.quiz-option');
  assert.equal(await evaluate('quizSession.choices[0]'), null);
  const rightClick = () => evaluate("$('.quiz-option').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}))");
  assert.equal(await rightClick(), false);
  assert.equal(await evaluate('quizSession.choices[0]'), 'antonyms');
  await rightClick();
  assert.equal(await evaluate('quizSession.choices[0]'), null);
  assert(await evaluate("$('#confirmQuiz').disabled"));
  const n = await evaluate('quizSession.questions.length');
  for (let i = 0; i < n; i++) {
    const before = await evaluate("starsFor(quizSession.questions[quizSession.index].word.id)");
    await evaluate(`quizSession.questions[quizSession.index].options.forEach((option,j)=>{
      const button=$('#quizOptions').querySelectorAll('.quiz-option')[j];
      if(option.type==='synonyms') button.click();
      if(option.type==='antonyms') button.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}));
    })`);
    if (i === 0) {
      await evaluate("$('#quizOptions').querySelectorAll('.quiz-option')[quizSession.questions[0].options.findIndex(o=>o.type===null)].click()");
    }
    await click('#confirmQuiz');
    assert.equal(await evaluate("starsFor(quizSession.questions[quizSession.index].word.id)"), i === 0 ? Math.max(0,before-1) : before+1);
    assert(await evaluate("$('#quizOptions').innerText.includes('两者都不是')"));
    assert(await evaluate("quizSession.answered && [...$('#quizOptions').querySelectorAll('.quiz-option')].every(o=>o.disabled && /[✓✗]/.test(o.innerText) && /[\\u3400-\\u9fff]/.test(o.querySelector('small').innerText))"));
    assert(await evaluate("$('#quizWordPos').textContent.includes(quizMeaning(quizSession.questions[quizSession.index].word))"));
    if (i === 0) await shot('grading');
    await click('#nextQuiz');
  }
  assert.equal(await evaluate("quizSession.results.filter(r=>r.outcome==='wrong').length"), 1);
  assert.equal(await evaluate("document.querySelectorAll('.quiz-record').length"), n);
  await shot('summary');
  const progress = await evaluate("localStorage.getItem('sm_word_progress')");
  await load();
  assert.equal(await evaluate("localStorage.getItem('sm_word_progress')"), progress);
  await click('#resetQuiz');
  await click('[data-view=settings]'); await click('[data-theme-choice=tech]'); await click('[data-view=learn]');
  window.setContentSize(900, 650);
  await pause(140);
  await evaluate("jumpTo('dailyListPanel')");
  assert(await evaluate("['#dailyListPanel','#dailyQuiz','.study-row','.quiz-setup','.content'].every(s=>$(s).scrollWidth<=$(s).clientWidth+1)"));
  await shot('compact');
  // Test migration from the legacy storage format, all six levels and filter boundaries.
  await evaluate(`localStorage.clear();
    localStorage.setItem('sm_saved_ids', JSON.stringify(['lucid','ephemeral','candid','mitigate','resilient']));
    localStorage.setItem('sm_custom_words', JSON.stringify([{id:'signal-1700000000000',word:'signal',meaning:'信号',partOfSpeech:'noun'}]))`);
  await load();
  assert(await evaluate("wordProgress.get('signal-1700000000000').addedAt===1700000000000 && wordProgress.get('lucid').addedAt===null"));
  await evaluate("personalWords().forEach((w,i)=>{for(let j=0;j<i;j++) scoreWord(w.id,true)});renderCounts();renderLibrary()");
  await click('[data-view=library]');
  assert(await evaluate("Array.from(document.querySelectorAll('.library-tabs b')).map(el=>el.textContent).join()==='6,1,2,3'"));
  assert(await evaluate("new Set(Array.from(document.querySelectorAll('#wordTable .star-glyphs'),s=>getComputedStyle(s).color)).size===6"));
  assert(await evaluate("document.querySelectorAll('#wordTable .memory-stars').length===6 && $('#wordTable').scrollWidth<=$('#wordTable').clientWidth+1"));
  await mockVoice();
  await click('[data-open-word="lucid"] .speech-btn');
  assert.equal(await evaluate('window.testSpoken[0]'), 'lucid');
  assert(await evaluate("!$('#libraryWordDialog').open"));
  await click('[data-open-word="lucid"] .fill-time');
  assert(await evaluate("$('#addedTimeDialog').open"));
  await evaluate("$('#addedTimeInput').value='2025-03-05T12:34'; $('#addedTimeForm').requestSubmit()");
  assert(await evaluate("!$('#addedTimeDialog').open && localMinute(wordProgress.get('lucid').addedAt)==='2025-03-05T12:34'"));
  for (const [filter, levels] of [['mastered',[5]],['learning',[3,4]],['weak',[0,1,2]]]) {
    await click('[data-filter=' + filter + ']');
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#wordTable .memory-stars'),s=>Number(s.dataset.stars)).sort()"), levels);
  }
  await click('[data-filter=all]');
  await shot('library-compact');
  window.setContentSize(1260, 920);
  await evaluate("applyTheme('dream'); window.scrollTo(0,0)");
  await shot('library');
  await load();
  assert(await evaluate("localMinute(wordProgress.get('lucid').addedAt)==='2025-03-05T12:34' && starsFor('signal-1700000000000')===5"));
  await click('[data-view=library]');
  await click('[data-remove-id="lucid"]');
  assert(await evaluate("$('#removeWordDialog').open && $('#removeWordName').textContent==='lucid'"));
  await click('#cancelRemoveWord');
  assert.equal(await evaluate("personalWords().length"),6);
  await click('[data-remove-id="lucid"]');
  await click('#confirmRemoveWord');
  assert(await evaluate("!savedIds.has('lucid') && !wordProgress.has('lucid') && queryLocalDictionary('lucid').found"));
  await click('[data-remove-id="signal-1700000000000"]');
  await click('#confirmRemoveWord');
  await load();
  assert(await evaluate("customWords.length===0 && personalWords().length===4 && dayPlan.entries.length===4"));
  await evaluate(`localStorage.clear();
    const chosen = satWords.slice(0,55).map(w=>w.id);
    storage.set('sm_saved_ids',chosen);
    storage.set('sm_schedule',Object.fromEntries(chosen.slice(45).map(id=>[id,1])));
    storage.set('sm_word_progress',Object.fromEntries(chosen.slice(45).map(id=>[id,{stars:3,addedAt:Date.now()}])));
    storage.set('sm_daily_goal',45);`);
  await load();
  assert.deepEqual(await evaluate('studyGroups.map(g=>g.entries.length)'),[20,20,5,10]);
  await shot('groups');
  await click('[data-group="new-3"]');
  assert.equal(await evaluate("document.querySelectorAll('.study-row').length"),5);
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert(await evaluate("quizSession.questions.length===5 && quizSession.questions.every(q=>todayWords.includes(q.word))"));
  await click('[data-group="review-1"]');
  assert(await evaluate("!quizSession && activeGroup.entries.every(e=>e.targetStars===4)"));
  await load();
  assert(await evaluate("activeGroup.key==='review-1' && todayWords.length===10"));
  await click('[data-view=plan]');
  assert(await evaluate("$('#goalGroups').textContent.includes('20 + 20 + 5')"));
  await shot('plan-groups');
  // Test the setup filter with both a completed word and two different unfinished states.
  await evaluate(`localStorage.clear();
    storage.set('sm_saved_ids',['lucid']);
    storage.set('sm_custom_words',[
      {id:'went', word:'went', meaning:'go的过去式', partOfSpeech:'verb'},
      {id:'believed', word:'believed', meaning:'v. 相信( believe的过去式和过去分词 ); 认为', partOfSpeech:'verb'}
    ]);`);
  await load();
  await evaluate(`scoreWord('lucid',true);recordStudy('lucid',scoreWord('lucid',true));
    recordStudy('went',scoreWord('went',true));
    $('#quizQuestionCount').value='remaining';$('#quizQuestionCount').dispatchEvent(new Event('change'));
    jumpTo('dailyQuiz');`);
  assert(await evaluate("$('#quizSetupStatus').textContent.includes('2 个词未达标')"));
  await shot('remaining');
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert.deepEqual(await evaluate("quizSession.questions.map(q=>q.word.word).sort()"), ['believed','went']);
  assert(await evaluate("quizSession.questions.find(q=>q.word.id==='went').options.find(o=>o.correct).text.includes('去')"));
  assert(await evaluate("quizSession.questions.find(q=>q.word.id==='believed').options.find(o=>o.correct).text==='相信；认为'"));
  assert(await evaluate("quizSession.questions.every(q=>q.options.every(o=>!/(?:^|\\s)(?:v|vi|vt|n|adj|adv)\\.|过去式|分词|人称/.test(o.text)))"));
  assert(await evaluate("$('#quizWordPos').hidden && !$('#quizWordPos').textContent"));
  await shot('clean-quiz');
  await click('#quitQuiz');
  await click('#resetQuiz');
  await click('[data-quiz-mode=relation]');
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert(await evaluate("quizSession.questions.some(q=>q.word.id==='believed') && quizSession.questions.every(q=>q.word.id!=='lucid') && !$('#quizWordPos').hidden"));
  await click('#quitQuiz');
  await click('#resetQuiz');
  await click('[data-quiz-mode=meaning]');
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  for (let i=0;i<2;i++) {
    await evaluate("gradeQuiz(quizSession.questions[quizSession.index].options.findIndex(o=>o.correct))");
    assert(await evaluate("$('#quizWordPos').hidden && !$('#quizWordPos').textContent"));
    await click('#nextQuiz');
  }
  assert(await evaluate("!$('#quizReview').textContent.includes('过去式') && todayWords.find(w=>w.id==='went').meaning==='go的过去式'"));
  await click('#resetQuiz');
  await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  assert.deepEqual(await evaluate("quizSession.questions.map(q=>q.word.id)"), ['believed']);
  await evaluate("gradeQuiz(quizSession.questions[0].options.findIndex(o=>o.correct))");
  await click('#nextQuiz');
  await click('#resetQuiz');
  assert(await evaluate("$('#startQuiz').disabled && $('#quizSetupStatus').textContent.includes('已全部达标')"));
  await evaluate("$('#quizQuestionCount').value='all';$('#quizQuestionCount').dispatchEvent(new Event('change'))");
  assert(await evaluate("!$('#startQuiz').disabled"));
  // Exercise the manual path and time changes only inside the temporary profile.
  await evaluate("localStorage.clear()");
  await load();
  await click('#noticeExtra');
  await click('[data-add-mode=manual]');
  await click('#addSense');
  await evaluate(`(() => {
    const form = $('#manualWordForm');
    form.elements.word.value='light';
    form.elements.synonyms.value='bright, luminous';
    form.elements.antonyms.value='dark';
    const fields=form.querySelectorAll('.sense-row');
    fields[0].querySelector('[name=partOfSpeech]').value='noun';
    fields[0].querySelector('[name=meaning]').value='光线';
    fields[1].querySelector('[name=partOfSpeech]').value='adjective';
    fields[1].querySelector('[name=meaning]').value='明亮的';
    form.requestSubmit();
  })()`);
  await click('[data-view=learn]');
  assert.equal(await evaluate('todayWords.length'), 1);
  assert.match(await evaluate("$('.study-zh').textContent"), /光线[\s\S]*明亮的/);
  await click('.expand-word');
  assert.match(await evaluate("$('.study-details').textContent"), /bright.*luminous.*dark/s);
  await evaluate("window.testClock = new Date().setHours(12,0,0,0); Date.now = () => window.testClock; void 0");
  await click('#againButton');
  assert(await evaluate("$('#wordCard').hidden && $('#noticeText').textContent.includes('一分钟')"));
  await evaluate("window.testClock+=60001; checkStudyClock()");
  assert(await evaluate("!$('#wordCard').hidden && $('#wordName').textContent==='light'"));
  await click('#goodButton');
  assert(await evaluate("$('#missionText').textContent.includes('0 / 1') && $('#noticeTitle').textContent.includes('待达标')"));
  const answer = async correct => {
    await waitFor("!!quizSession && !quizSession.finished && !quizSession.answered");
    await evaluate(`gradeQuiz(quizSession.questions[0].options.findIndex(o=>o.correct===${correct}))`);
    await click('#nextQuiz');
  };
  await click('#startQuiz');
  await answer(true);
  assert(await evaluate("starsFor(todayWords[0].id)===1 && !$('#practiceRemaining').hidden && !activity[todayKey]"));
  await click('#practiceRemaining');
  await answer(true);
  assert(await evaluate("$('#missionText').textContent.includes('1 / 1') && $('#noticeTitle').textContent.includes('学完')"));
  assert.equal(await evaluate("activity[todayKey]"), 1);
  await evaluate("window.testClock=Study.nextDay(testClock); checkStudyClock()");
  assert(await evaluate("$('#planReview').textContent==='1' && $('#missionText').textContent.includes('复习 0 / 1') && dayPlan.entries[0].targetStars===3"));
  await click('#startQuiz');
  await answer(false);
  await click('#practiceRemaining');
  await answer(true);
  assert(await evaluate("starsFor(todayWords[0].id)===2 && dayPlan.entries[0].targetStars===3 && dayPlan.entries[0].status!=='done'"));
  await click('#practiceRemaining');
  await answer(true);
  assert(await evaluate("dayPlan.entries[0].status==='done' && schedule[todayWords[0].id]===Study.nextDay(testClock,2)"));
  await evaluate("window.testClock=Study.nextDay(testClock); checkStudyClock()");
  assert(await evaluate("todayWords.length===0 && $('#dailyListPanel').hidden && $('#dailyQuiz').hidden"));
  await click('[data-view=library]');
  await click('.table-row');
  assert(await evaluate("$('#libraryWordDialog').open && $('#libraryWordName').textContent==='light'"));
  await click('#closeLibraryWord');
  await evaluate("window.testClock=Study.nextDay(testClock,1); checkStudyClock()");
  assert(await evaluate("todayWords.length===1 && dayPlan.entries[0].review && dayPlan.entries[0].status==='pending'"));
  await click('[data-view=learn]');
  await click('#startQuiz');
  assert(await evaluate("quizSession.questions.length===1 && quizSession.questions[0].word.word==='light'"));
  await click('[data-view=library]');
  await click('[data-remove-id]');
  await click('#confirmRemoveWord');
  assert(await evaluate("!quizSession && !todayWords.length && !Object.keys(schedule).length && wordProgress.size===0"));
  await load();
  assert(await evaluate("!personalWords().length && !dayPlan.entries.length"));
  assert.deepEqual(errors, []);
  console.log('STUDY_DESKTOP_OK', packaged ? 'packaged' : 'development', summary, n, 'relation questions');
  await worker.terminate();
  clearTimeout(timeout);
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
