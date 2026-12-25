// Exercise the actual main-window navigation policy, IPC, polling and account transition.
// No external login, access to the user's own profile, or real browser is needed.
const {app,shell} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cloud = require('./sync.test').mockGitHub();
const packaged = process.argv.includes('--packaged');
const source = packaged ? path.resolve('release-'+require('../package.json').version,'win-unpacked/resources/app.asar') : path.resolve('.');
// The development Electron executable normally looks for dictionary-worker.js
// beside main.js. Use the unpacked resource paths of the installed build here.
if (packaged) {
  Object.defineProperty(app,'isPackaged',{value:true});
  Object.defineProperty(process,'resourcesPath',{value:path.dirname(source)});
}
const phase=process.env.SM_TEST_RESTART;
const dir = phase ? process.env.SM_TEST_PROFILE : fs.mkdtempSync(path.join(os.tmpdir(),'sm-login-flow-'));
if (phase) {
  assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));
  assert.match(path.basename(dir),/^sm-login-restart-\w+$/);
}
app.setPath('userData',dir);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
fs.writeFileSync(path.join(dir,'capture-settings.json'),JSON.stringify({screenshotEnabled:false,selectionEnabled:false}));
fs.writeFileSync(path.join(dir,'login-public.json'),JSON.stringify({github:'Iv23li12345678901234'}));
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const opened = [], blocked = [];
let pending=0, permitted=false, requests=0, profiles=0;
const open = async url=>{opened.push(url);};
shell.openExternal=open;
assert.equal(shell.openExternal,open);
const json=data=>({ok:true,status:200,json:async()=>data});
global.fetch=async (url,options)=>{
  assert.equal(options.redirect,'error');
  if(url.startsWith('https://api.github.com/repos/') || url.startsWith('https://api.github.com/user/installations') ||
    url==='https://api.github.com/user/repos') return cloud.request(url,options);
  if(url==='https://github.com/login/device/code'){
    requests++;
    return json({user_code:'DEMO-CODE',device_code:'mock-device',expires_in:90,interval:1,verification_uri:'https://github.com/login/device'});
  }
  if(url==='https://github.com/login/oauth/access_token'){
    assert.equal(options.body.get('device_code'),'mock-device');
    if(!permitted){pending++;return json({error:'authorization_pending'});}
    return json({access_token:'mock-access',token_type:'bearer',scope:'',expires_in:28800,refresh_token:'mock-refresh'});
  }
  assert.equal(url,'https://api.github.com/user');
  assert.equal(options.headers.Authorization,'Bearer mock-access');
  profiles++;
  return json({id:42,login:'test-learner',name:'Test Learner'});
};
let launch;
const created = new Promise(resolve=>{launch=resolve;});
app.once('browser-window-created',(_,win)=>{
  win.show=win.focus=()=>{};
  const load=win.loadFile.bind(win);
  win.loadFile=(file,opts)=>load(path.resolve(source,file),opts);
  const web=win.webContents;
  web.once('did-finish-load',()=>launch(web));
  web.on('will-navigate',(event,url)=>{
    const type=url===web.getURL()?'same-document-url':'other-url';
    setImmediate(()=>{if(event.defaultPrevented) blocked.push(type);});
  });
});
setTimeout(()=>{console.error('Login integration timeout',{blocked,profiles,pending});app.exit(1);},65000);
require(path.join(source,'main.js'));
(async()=>{
  const web=await created;
  const run=script=>web.executeJavaScript(script);
  const click=selector=>run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function until(test,label) {
    for(let i=0;i<120;i++){
      if(await test())return;
      await delay(50);
    }
    const state=await run(`({account:$('#accountName').textContent,live:desktop.currentAccount()?.provider, note:$('#accountNote').textContent,codeVisible:!$('#githubPrompt').hidden})`);
    throw Error(label+' '+JSON.stringify({state,blocked,profiles,pending}));
  }
  const ready=()=>until(()=>run("!!dayPlan && !$('#googleAccount').disabled"),'startup');
  await ready();
  await until(()=>run("!$('#rememberLogin').disabled"),'remember option unavailable');
  if (phase==='restored' || phase==='disabled') {
    assert.equal(requests,0);
    assert.equal(opened.length,0);
    assert.equal(profiles,phase==='restored'?1:0);
    if (phase==='restored') {
      assert(await run("desktop.currentAccount()?.id==='42' && $('#rememberLogin').checked && storage.get('sm_activity',{}).fixture===9"));
      await click('#rememberLogin');
      await until(()=>run("!$('#rememberLogin').disabled && !$('#rememberLogin').checked"),'could not disable');
      assert(!fs.existsSync(path.join(dir,'auto-login.bin')));
      assert(await run("desktop.currentAccount()?.id==='42'"));
    } else {
      assert(await run("!desktop.currentAccount() && !$('#rememberLogin').checked && storage.get('sm_activity',{}).fixture===7"));
    }
    return app.quit();
  }
  assert.equal(await run("$('#rememberLogin').checked"),false);
  await click('#rememberLogin');
  await until(()=>run("$('#rememberLogin').checked && !$('#rememberLogin').disabled"),'remember option not saved');
  await run("storage.set('sm_activity',{fixture:7})");
  await click('.profile');
  await click('#githubAccount');
  await until(()=>run("!$('#githubPrompt').hidden"),'missing code');
  await click('#githubOpen');
  await until(()=>pending>0,'not polling');
  assert.deepEqual(opened,['https://github.com/login/device']);
  let loads=0;
  web.on('did-finish-load',()=>{loads++;});
  permitted=true;
  await until(()=>profiles>0,'missing profile');
  await until(()=>loads===1,'login did not switch accounts');
  await ready();
  assert(await run("storageKey('id')==='github:42:id' && $('#accountIdentity').textContent==='@test-learner'"));
  const sessionFile=path.join(dir,'auto-login.bin');
  assert(fs.existsSync(sessionFile) && !fs.readFileSync(sessionFile).includes('mock-access'));
  await until(()=>run("$('#rememberLogin').checked"),'remember option not restored');
  assert(await run("!JSON.stringify(desktop.currentAccount()).includes('mock-refresh')"));
  assert(await run("$('#toast').textContent.includes('已登录 GitHub') && $('#toast').textContent.includes('@test-learner')"));
  assert(await run("!storage.get('sm_activity',{}).fixture && $('#githubPrompt').hidden && !$('#githubUserCode').textContent"));
  if (phase==='first') {
    await run("storage.set('sm_activity',{fixture:9})");
    return app.quit();
  }
  await click('.profile');
  await until(()=>run("!$('#cloudRun').disabled && !$('#cloudPanel').hidden"),'sync panel unavailable');
  assert.equal(cloud.writes,0);
  assert(await run("!JSON.stringify(desktop.currentAccount()).includes('mock-access')"));
  await run("savePersonalId('lucid');storage.set('sm_daily_goal',33);localStorage.setItem(storageKey('private_key'),'never-upload')");
  await click('#cloudRun');
  await until(()=>cloud.writes===1,'initial upload failed');
  await until(()=>run("$('#cloudStatus').textContent.includes('已同步')"),'missing sync status');
  assert.deepEqual(cloud.data().sm_saved_ids,['lucid']);
  assert.equal(cloud.data().sm_daily_goal,33);
  assert(!JSON.stringify(cloud.data()).includes('never-upload'));
  assert(!cloud.data().sm_activity?.fixture);
  await run("saveMemoryHook(personalWords().find(w=>w.id==='lucid'),'晴天的玻璃窗');scoreWord('lucid',true);scoreWord('lucid',true);void 0");
  await until(()=>cloud.writes===2,'edits were not automatically backed up');
  await until(()=>run("!$('#cloudPause').disabled"),'still syncing');
  assert.equal(cloud.data().sm_word_progress.lucid.stars,2);
  assert.equal(cloud.data().sm_word_progress.lucid.memoryHook,'晴天的玻璃窗');
  await click('#cloudPause');
  await run("storage.set('sm_daily_goal',45);window.dispatchEvent(new Event('online'))");
  assert(await run("!storage.get('sm_cloud_v1').enabled"));
  await delay(100);
  assert.equal(cloud.writes,2);
  await click('#cloudRun');
  await until(()=>cloud.writes===3,'resume failed');
  await until(()=>run("!$('#cloudRun').disabled"),'sync never finished');
  assert.equal(cloud.data().sm_daily_goal,45);
  const companion=await run("storage.get(BuddyCore.key)");
  assert(companion?.seed);
  assert.deepEqual(cloud.data().sm_companion_v1,companion);
  // Simulate signing in on a clean second machine using the temporary test profile.
  await run("for(const k of Object.keys(localStorage)) if(k.startsWith('github:42:')) localStorage.removeItem(k);void 0");
  web.reload();
  await until(()=>loads>=3,'automatic restore did not reload the study data');
  await ready();
  await until(()=>run("!$('#cloudRun').disabled"),'restore not finished');
  assert(await run("personalWords().length===1 && starsFor('lucid')===2 && dailyGoal===45 && storage.get('sm_cloud_v1').enabled"));
  assert.deepEqual(await run("storage.get(BuddyCore.key)"),companion);
  assert.equal(await run("memoryHookFor(personalWords().find(w=>w.id==='lucid'))"),'晴天的玻璃窗');
  assert.equal(cloud.writes,3);
  await click('.profile');
  const other = require(path.join(source,'github-sync.js')).createSync({login:'test-learner',id:'42'},'mock-access',dir,cloud.request);
  const base = await run("storage.get('sm_cloud_v1').base");
  await other.sync({owner:'42',action:'sync',base,data:{...cloud.data(),sm_daily_goal:77}});
  await run("storage.set('sm_daily_goal',64)");
  await click('#cloudRun');
  await until(()=>run("!$('#cloudCompare').hidden && !$('#cloudRun').disabled"),'missing conflict controls');
  assert(await run("$('#cloudDifferences').textContent.includes('每日目标') && $('#cloudLocalStats').textContent.includes('64') && $('#cloudRemoteStats').textContent.includes('77')"));
  assert.equal(cloud.data().sm_daily_goal,77);
  assert.equal(await run("storage.get('sm_daily_goal')"),64);
  await run("$('#cloudPanel').scrollIntoView({block:'center'});window.confirm=()=>true;void 0");
  await web.insertCSS('.view.active { animation:none!important; }');
  web.invalidate();
  await web.capturePage();
  await delay(550);
  fs.writeFileSync(path.join(__dirname,'account-sync.png'),(await web.capturePage()).toPNG());
  await click('#cloudPull');
  await until(()=>loads>=4,'restore choice was not applied');
  await ready();
  assert(await run("dailyGoal===77 && starsFor('lucid')===2"));
  assert.equal(cloud.writes,4);
  await click('.profile');
  await click('#googleAccount');
  await until(()=>loads===5,'logout did not switch accounts');
  assert(!fs.existsSync(sessionFile));
  await ready();
  assert(await run("!desktop.currentAccount() && storage.get('sm_activity',{}).fixture===7"));
  assert.equal(requests,1);
  assert.equal(profiles,1);
  assert.equal(opened.length,1);
  const appUrl=web.getURL();
  await run("location.href='index.html?other=1';void 0");
  await until(()=>blocked.includes('other-url'),'unrelated navigation was not blocked');
  assert.equal(web.getURL(),appUrl);
  assert.equal(loads,5);
  assert(await run("$('#cloudPanel').hidden"));
  await assert.rejects(run("desktop.syncAccount({owner:'42',data:{},action:'sync'})"),/请先/);
  // An empty local profile with cloud history must never import over that history.
  assert(await run("$('#guestTransfer').hidden"));
  await run(`
    for(const k of Object.keys(localStorage)) if(k.startsWith('github:42:')) localStorage.removeItem(k);
    localStorage.setItem('github:42:sm_cloud_v1',JSON.stringify({enabled:false}));
    localStorage.setItem('github:42:sm_theme',JSON.stringify('soda'));
    storage.set('sm_saved_ids',['lucid']);
    storage.set('sm_word_progress',{lucid:{stars:4,addedAt:1700000000000}});
    storage.set('sm_daily_goal',51);
    storage.set('sm_theme','starry');
    storage.set('sm_daily_exam_v1',{date:'2001-01-19',rated:['lucid'],ids:['lucid'],best:{}});
    localStorage.setItem('dummy_secret','do not move');
  `);
  await click('.profile');
  await click('#githubAccount');
  await until(()=>loads===6,'second login');
  await ready();
  await click('.profile');
  assert(await run("!$('#importGuest').disabled && $('#guestTransferInfo').textContent.includes('1 个词')"));
  await run("window.confirm=()=>{throw Error('Should not prompt')};void 0");
  await click('#importGuest');
  await until(()=>run("$('#guestTransferInfo').textContent.includes('云端已有')"),'cloud overwrite guard');
  assert.equal(cloud.writes,4);
  assert(await run("!personalWords().length"));
  cloud.file=null;
  await run("window.confirm=message=>{window.promptText=message;return false};void 0");
  await click('#importGuest');
  await until(()=>run("window.promptText?.includes('@test-learner') && !$('#importGuest').disabled"),'cancel import');
  assert(await run("!personalWords().length && !storage.get('sm_saved_ids')"));
  await web.insertCSS('.view.active { animation:none!important; }');
  await run("$('#guestTransfer').scrollIntoView({block:'center'});window.confirm=()=>true;void 0");
  web.invalidate();await web.capturePage();await delay(450);
  fs.writeFileSync(path.join(__dirname,'account-import.png'),(await web.capturePage()).toPNG());
  await click('#importGuest');
  await until(()=>loads===7,'import did not refresh');
  await ready();
  assert(await run(`personalWords().length===1 && starsFor('lucid')===4 && dailyGoal===51 &&
    storage.get('sm_word_progress').lucid.addedAt===1700000000000 &&
    storage.get('sm_daily_exam_v1').rated[0]==='lucid' && storage.get('sm_activity').fixture===7 &&
    storage.get('sm_theme')==='soda' && storage.get('sm_cloud_v1').enabled===false &&
    !localStorage.getItem(storageKey('dummy_secret')) && $('#importGuest').disabled`));
  assert.equal(cloud.writes,4);
  await run("scoreWord('lucid',true);void 0");
  await click('.profile');await click('#googleAccount');
  await until(()=>loads===8,'logout after import');
  await ready();
  assert(await run("!desktop.currentAccount() && starsFor('lucid')===4 && storage.get('sm_theme')==='starry'"));
  console.log('GUEST_IMPORT_OK');
  // No browser, clipboard or network access. The two GitHub pages are intercepted by shell.openExternal above.
  const [installation]=cloud.installations;
  cloud.inaccessible=true;
  cloud.installations=[];
  await click('.profile');
  await until(()=>run("!$('#githubConnect').hidden"),'missing combined entry');
  let guide;
  app.once('browser-window-created',(_,panel)=>{
    guide=panel;
    panel.showInactive=()=>{};
  });
  await click('#githubConnect');
  await until(()=>loads===9,'combined login did not finish');
  await ready();
  await until(()=>run("!$('#cloudSteps').hidden && !$('#cloudRun').disabled"),'setup did not resume after login');
  assert(await run("$('#settingsView').classList.contains('active') && $('#cloudInstall').textContent.includes('安装')"));
  assert.equal(cloud.writes,4);
  assert.equal(cloud.creates,0);
  const installPage='https://github.com/apps/second-memory-sat/installations/new';
  assert.equal(opened.at(-1),installPage);
  await until(()=>guide && !guide.webContents.isLoading(),'missing install guide');
  assert(guide.isAlwaysOnTop());
  const child=guide.webContents;
  assert(child.getURL().endsWith('#install'));
  await web.insertCSS('.view.active { animation:none!important; }');
  await run("$('#cloudPanel').scrollIntoView({block:'center',behavior:'instant'})");
  web.invalidate();await web.capturePage();await delay(400);
  fs.writeFileSync(path.join(__dirname,'account-onboarding.png'),(await web.capturePage()).toPNG());
  fs.writeFileSync(path.join(__dirname,'account-install.png'),(await child.capturePage()).toPNG());
  await click('#cloudRun');
  await until(()=>run("!$('#cloudRun').disabled"),'check did not finish');
  assert.equal(opened.filter(url=>url===installPage).length,1);
  await click('#cloudManual summary');
  assert(await run("$('#cloudCreate').checkVisibility()"));
  child.sendInputEvent({type:'mouseDown',x:156,y:186,button:'left',clickCount:1});
  child.sendInputEvent({type:'mouseUp',x:156,y:186,button:'left',clickCount:1});
  await until(()=>child.getURL().endsWith('#manual') && !child.isLoading(),'missing on-top next step');
  assert.equal(opened.at(-1),'https://github.com/new?owner=test-learner&name=second-memory-data&visibility=private');
  await delay(350);
  fs.writeFileSync(path.join(__dirname,'account-guide.png'),(await child.capturePage()).toPNG());
  child.sendInputEvent({type:'mouseDown',x:156,y:116,button:'left',clickCount:1});
  child.sendInputEvent({type:'mouseUp',x:156,y:116,button:'left',clickCount:1});
  await until(()=>opened.at(-1)==='https://github.com/apps/second-memory-sat/installations/new','guide install link');
  await click('#cloudPause');
  await until(()=>guide.isDestroyed() && run("$('#cloudSteps').hidden"),'cancel did not close guide');
  cloud.installations=[installation];
  await click('#cloudRun');
  await until(()=>run("!$('#cloudSteps').hidden && $('#cloudInstall').textContent.includes('配置')"),'existing installation not detected');
  assert(await run("$('#cloudInstallHelp').textContent.includes('Repository creation')"));
  await click('#cloudInstall');
  await until(()=>opened.at(-1)==='https://github.com/settings/installations/123','configure did not open personal installation');
  assert.equal(cloud.creates,0);
  await click('#cloudPause');
  // Install via the shortcut, then let the app create and sync without
  // opening a repository form, clicking check, or repeating the login.
  cloud.installations=[];
  const previousPages=opened.length;
  app.once('browser-window-created',(_,panel)=>{
    guide=panel;
    panel.showInactive=()=>{};
  });
  await click('#cloudRun');
  await until(()=>opened.length>previousPages && !guide.isDestroyed() && !guide.webContents.isLoading(),'installation not started');
  installation.permissions.repository_creation='write';
  cloud.installations=[installation];
  await delay(1800);
  await run("window.dispatchEvent(new Event('focus'))");
  await until(()=>run("$('#cloudSteps').hidden && $('#cloudStatus').textContent.includes('已同步')"),'did not connect automatically after grant');
  assert.equal(cloud.creates,1);
  assert.deepEqual(opened.slice(previousPages),[installPage]);
  assert(guide.isDestroyed());
  assert.equal(cloud.writes,5);
  assert.equal(cloud.data().sm_word_progress.lucid.stars,5);
  assert.equal(profiles,3);
  console.log('GUIDED_SYNC_AND_AUTO_CREATE_OK');
  assert(!blocked.includes('same-document-url'));
  console.log('LOGIN_FLOW_OK',packaged?'packaged':'development',{loads,pending,profiles});
  app.exit(0);
})().catch(err=>{console.error(err);app.exit(1);});
