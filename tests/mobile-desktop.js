const { app, BrowserWindow, ipcMain } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const assert = require('node:assert/strict');
const root = path.resolve('mobile/android/app/src/main/assets');
const db = new DatabaseSync(path.join(root,'dictionary.db'),{readOnly:true});
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'sm-mobile-')));
app.disableHardwareAcceleration();
const pause = ms => new Promise(r=>setTimeout(r,ms));
setTimeout(()=>app.exit(1),50000);
app.whenReady().then(async () => {
  const window = new BrowserWindow({width:375,height:800,show:false,useContentSize:true,
    webPreferences:{preload:path.join(__dirname,'mobile-preload.js'),nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const web = window.webContents;
  const evaluate = s => web.executeJavaScript(s);
  const errors = [];
  web.on('console-message',(_e,l,m)=>{if (l>=3) {errors.push(m);console.log(m)}});
  const click = sel => evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const waitFor = async text => {
    for(let i=0;i<180;i++){if(await evaluate(text))return;await pause(30)}
    throw Error('timeout ' +text);
  };
  ipcMain.on('mobile',(_e,m)=>{
    const {action,id,sql,args}=JSON.parse(m);
    const data = action==='query' ? db.prepare(sql).all(...args) :
      action==='login' ? {id:'test-account',name:'Guest A',email:'demo@example.org'} : true;
    evaluate(`window.receiveNative(${id},${JSON.stringify(data)},'')`);
  });
  const shot = async name=>{
    await pause(540);web.invalidate();await web.capturePage();await pause(160);
    fs.writeFileSync(path.resolve('tests','mobile-'+name+'.png'),(await web.capturePage()).toPNG());
    const overflow=await evaluate(`[innerWidth,document.body.scrollWidth,...[...document.querySelectorAll('.view.active *')].filter(n=>n.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(n=>n.id||n.className)]`);
    console.log(name,overflow);
    if (overflow[1] > overflow[0]+1) errors.push(name+' overflow');
  };
  await window.loadFile(path.join(root,'www/index.html'));
  await waitFor("typeof dayPlan !== 'undefined' && !!dayPlan");
  await web.insertCSS('*,*::before,*::after { animation:none!important; transition:none!important;scroll-behavior:auto!important }');
  await shot('home');
  await click('[data-view=transitions]');
  assert(await evaluate("$('#transitionsView').classList.contains('active') && $('[data-view=transitions]').textContent.includes('连接词')"));
  await shot('transitions');
  await click('[data-transition-tab=Setup]');
  await click('#transitionStart');
  assert.equal(await evaluate("$('#transitionOptions').children.length"),7);
  await shot('transitions-quiz');
  await click('[data-view=dictionary]');
  for (const word of ['lucid','mitigate','ephemeral']) {
    await evaluate(`$('#dictionaryQuery').value='${word}';$('#dictionarySearchForm').requestSubmit()`);
    await waitFor(`document.querySelector('.dictionary-result strong')?.textContent.toLowerCase()==='${word}'`);
    await click('.dictionary-result');
    await click('#dictionarySave');
  }
  await shot('dictionary');
  await click('#dictionaryDetail [data-related-word=permanent]');
  await waitFor("$('#dictionaryDetail h3')?.textContent.toLowerCase()==='permanent'");
  assert(await evaluate("!!$('#dictionaryDetail [data-related-word=ephemeral]')"));
  await click('[data-view=library]');
  await click('#newWordGroup');
  await evaluate("$('#wordGroupName').value='移动端词组'; $('[data-member-id=lucid]').click(); $('[data-member-id=ephemeral]').click()");
  await shot('word-group-editor');
  await evaluate("$('#wordGroupForm').requestSubmit()");
  assert.equal(await evaluate('WordGroups.selected().wordIds.length'), 2);
  await shot('word-group-library');
  const focusId = await evaluate('WordGroups.selected().id');
  await click('[data-view=plan]');
  await evaluate(`$('#planWordGroup').value=${JSON.stringify(focusId)}; $('#planWordGroup').dispatchEvent(new Event('change'))`);
  assert(await evaluate("dayPlan.focusGroup && dayPlan.entries.length===2 && dayPlan.entries.every(entry=>!entry.review)"));
  await shot('word-group-plan');
  await click('[data-view=library]');
  await click('#deleteWordGroup');
  await click('#confirmDeleteWordGroup');
  await click('[data-view=learn]');
  await shot('learn');
  await click('#revealButton');
  await evaluate("jumpTo('dailyListPanel')");
  await shot('list');
  await click('[data-quiz-mode=relation]');await click('#startQuiz');
  await waitFor("!$('#quizPlay').hidden");
  for (const choice of ['synonyms','antonyms',null]) {
    await click('.quiz-option');
    assert.equal(await evaluate('quizSession.choices[0]'),choice);
  }
  await shot('quiz');
  for(const view of ['plan','library','add','chat','settings']){await click('[data-view='+view+']');await shot(view)}
  assert.equal(await evaluate('personalWords().length'),3);
  const reload=async()=>{const done=new Promise(r=>web.once('did-finish-load',r));await click('#googleAccount');await done;await waitFor("!!dayPlan")};
  await reload();
  assert.equal(await evaluate('personalWords().length'),0);
  assert.equal(await evaluate("$('#accountName').textContent"),'Guest A');
  await click('[data-view=settings]');await reload();
  assert.equal(await evaluate('personalWords().length'),3);
  assert.deepEqual(errors,[]);
  console.log('MOBILE_UI_OK');app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
