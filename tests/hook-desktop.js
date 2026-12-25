const {app,BrowserWindow,ipcMain}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const packaged=process.argv.includes('--packaged');
const root=path.resolve(__dirname,'..');
const source=packaged?path.join(root,'release-'+require('../package.json').version,'win-unpacked/resources/app.asar'):root;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'second-hook-')));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
setTimeout(()=>{console.error('Memory hook timeout',errors);app.exit(1);},75000);
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,width:1120,height:800,useContentSize:true,webPreferences:{
    preload:path.join(source,'preload.js'),contextIsolation:true,sandbox:true,backgroundThrottling:false}});
  const web=win.webContents;
  web.on('console-message',(_e,level,msg)=>{if(level>=3)errors.push(msg);});
  let profile=null;
  ipcMain.on('account-current',e=>{e.returnValue=profile;});
  ipcMain.handle('account-settings',()=>({google:'',github:'',locked:{}}));
  ipcMain.handle('account-remember',()=>({enabled:false,available:true}));
  ipcMain.handle('capture-settings-get',()=>({supported:true,shortcut:'Control+Shift+X'}));
  let release;
  ipcMain.handle('dictionary-exact',(_event,text)=>text==='apple' && !release
    ? new Promise(resolve=>{release=resolve;}) : null);
  const js=s=>web.executeJavaScript(s);
  const click=s=>js(`document.querySelector(${JSON.stringify(s)}).click()`);
  const until=async s=>{
    for(let i=0;i<100;i++){if(await js(s))return;await wait(55);}
    throw Error(s+' '+errors.join());
  };
  async function open(){
    await win.loadFile(path.join(source,'index.html'));
    await web.insertCSS('.view.active {animation:none!important}');
    await until('!!dayPlan');
    await js("if(!$('#tour').hidden) $('#tourSkip').click()");
    await wait(240);
  }

  async function shot(label){
    for(let i=0;i<3;i++){web.invalidate();await web.capturePage();await wait(300);}
    fs.writeFileSync(path.join(__dirname,'hook-'+label+'.png'),(await web.capturePage()).toPNG());
  }

  const type=value=>js(`$('#hookInput').value=${JSON.stringify(value)};$('#hookInput').dispatchEvent(new Event('input'))`);
  await open();
  await js(`storage.set('sm_custom_words',[{id:'dict:123',word:'apple',meaning:'苹果',partOfSpeech:'n.'}]);
    storage.set('sm_saved_ids',['dict:123','lucid']); storage.set('sm_daily_goal',2);`);
  await open();
  await js("selectStudyCard('dict:123');$('#wordCard').scrollIntoView({block:'center'})");
  assert(await js("$('#memoryHook').textContent===hookPrompt"));
  await click('#editMemoryHook');
  assert(await js("$('#hookDialog').open && $('#hookWord').textContent==='apple' && !$('#hookInput').value"));
  const note='想起课桌上的红苹果。\n<apple> & apple';
  await type(note);
  release({word:'apple',satExtra:{hook:'词典中的提示'}});
  await until("difficultyCache.has('apple')");
  assert.equal(await js("$('#hookInput').value"),note);
  await click('#saveHook');
  assert.equal(await js("$('#memoryHook').textContent"),note);
  await click('.study-item[data-id="dict:123"] .expand-word');
  assert.equal(await js("$('#dailyList [data-hook-text]').textContent"),note);
  assert(!await js("!!$('#dailyList [data-hook-text] apple')"));
  await click('#dailyList [data-edit-hook]');
  await click('#resetHook');
  assert.equal(await js("$('#hookInput').value"),'词典中的提示');
  await click('#cancelHook');
  assert.equal(await js("$('#memoryHook').textContent"),note);
  await js("selectStudyCard('lucid'); $('#wordCard').scrollIntoView({block:'center'})");
  const original=await js("$('#memoryHook').textContent");
  await shot('card');
  await click('#revealButton');
  await click('#editMemoryHook');
  assert.equal(await js("$('#hookInput').value"),original);
  const saved='像刚擦干净的窗户，窗外的一切都清清楚楚。';
  await type(saved);
  await shot('editor');
  await js("$('#hookInput').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true}))");
  assert(await js("!$('#hookDialog').open && $('#wordCard').classList.contains('revealed')"));
  const before=await js("wordProgress.get('lucid')");
  assert.equal(before.memoryHook,saved);
  await open();
  await click('[data-view=library]');
  await click('#wordTable [data-edit-hook="lucid"]');
  assert(await js("$('#libraryView').classList.contains('active') && $('#hookDialog').open"));
  assert.equal(await js("$('#hookInput').value"),saved);
  await type('新联想');
  await click('#saveHook');
  assert.deepEqual(await js("wordProgress.get('lucid')"),{...before,memoryHook:'新联想'});
  await js("renderDictionaryDetail(personalDictionaryRow(personalWords().find(w=>w.id==='lucid')))");
  assert.equal(await js("$('#dictionaryHook [data-hook-text]').textContent"),'新联想');
  await click('#dictionaryHook [data-edit-hook]');
  await type('  ');
  await click('#saveHook');
  assert.equal(await js("$('#dictionaryHook [data-hook-text]').textContent"),original);
  assert(!await js("Object.hasOwn(wordProgress.get('lucid'),'memoryHook')"));
  await js("savePersonalId('mitigate')");
  assert(await js("!dayPlan.entries.some(w=>w.id==='mitigate')"));
  await click('[data-open-word="mitigate"] .word');
  await click('#libraryWordDetails [data-edit-hook]');
  await type('把大风调到最低档');
  await click('#saveHook');
  assert(await js("$('#libraryWordDialog').open && $('#libraryWordDetails [data-hook-text]').textContent==='把大风调到最低档'"));
  await click('#closeLibraryWord');
  await click('#wordTable [data-edit-hook="mitigate"]');
  assert.equal(await js("$('#hookInput').value"),'把大风调到最低档');
  await click('#cancelHook');
  profile={id:'103',provider:'google',name:'sample',email:'sample@example.net'};
  await open();
  await js("storage.set('sm_custom_words',[{id:'dict:123',word:'apple',meaning:'苹果',hook:'原始提示'}])");
  await open();
  assert.equal(await js("$('#memoryHook').textContent"),'原始提示');
  await click('#editMemoryHook');
  await type('独立账户');
  await click('#saveHook');
  profile=null;
  await open();
  await js("selectStudyCard('dict:123')");
  assert.equal(await js("$('#memoryHook').textContent"),note);
  win.setContentSize(900,650);
  await click('#editMemoryHook');
  for (const theme of ['dream','soda','tech','starry','christmas']) {
    await js(`applyTheme('${theme}')`);
    assert(await js("$('#hookDialog').scrollWidth<=$('#hookDialog').clientWidth && $('#saveHook').getBoundingClientRect().bottom<innerHeight"));
  }
  assert.deepEqual(errors,[]);
  console.log('HOOK_DESKTOP_OK',packaged?'packaged':'development');
  app.exit(0);
}).catch(error=>{console.error(error,errors);app.exit(1)});
