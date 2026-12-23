// Test the real preload, IPC handlers, renderer and local profile storage with simulated providers.
const {app, BrowserWindow, ipcMain} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const root = path.resolve(__dirname,'..');
const packaged = process.argv.includes('--packaged');
const bundled = process.argv.includes('--bundled');
const source = packaged ? path.join(root,'release-'+require('../package.json').version,'win-unpacked/resources/app.asar') : root;
const {registerAccounts}=require(path.join(source,'desktop-accounts.js'));
const {configuration}=require(path.join(source,'login-config.js'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sm-account-'));
app.setPath('userData',dir);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const errors=[];
setTimeout(()=>{console.error('Account test timeout',errors);app.exit(1);},70000);
app.whenReady().then(async()=>{
  const win=new BrowserWindow({width:1120,height:810,show:false,useContentSize:true,webPreferences:{
    preload:path.join(source,'preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  const web=win.webContents;
  web.on('console-message',(_event,level,message)=>{if(level>=3) errors.push(message)});
  const page=script=>web.executeJavaScript(script);
  const click=selector=>page(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function until(condition) {
    for(let attempt=0;attempt<120;attempt++) {if(await page(condition)) return;await delay(40);}
    throw Error('Timeout '+condition+' '+await page("$('#accountNote').textContent"));
  }
  async function reload(action) {
    const done=new Promise(resolve=>web.once('did-finish-load',resolve));
    await action();
    await done;
    await until("!!dayPlan && !$('#googleAccount').disabled");
  }
  const shot=async name=>{
    await web.insertCSS('.view.active { animation:none!important; }');
    await delay(450);
    web.invalidate();await web.capturePage();await delay(380);
    fs.writeFileSync(path.join(__dirname,'account-'+name+'.png'),(await web.capturePage()).toPNG());
  };
  ipcMain.handle('capture-settings-get',()=>({supported:true,shortcut:'CommandOrControl+Shift+X'}));
  ipcMain.handle('dictionary-exact',()=>null);
  const opened=[];
  let confirm,githubName='learner';
  const gh=bundled ? process.env.SM_GITHUB_CLIENT_ID : 'Ov23li12345678901234',google='1234-test.apps.googleusercontent.com';
  if (bundled) assert(gh && packaged, 'Expected the release client ID and a packaged build');
  const accounts=registerAccounts({app,ipcMain,shell:{openExternal:url=>opened.push(url)}},
    ()=>({webContents:web,show(){},focus(){},isDestroyed:()=>win.isDestroyed()}),{
      github:{signIn:(id,notify,signal)=>new Promise((resolve,reject)=>{
        assert.equal(id,gh);
        signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});
        notify({code:'ABCD-EFGH',expiresAt:Date.now()+900000});
        confirm=()=>resolve({id:'123',login:githubName,name:'GitHub Learner'});
      })},
      google:{signIn:async(_,id)=>{assert.equal(id,google);return {id:'123',name:'Google Learner',email:'learner@example.org'};}}
    // Ignore the runner environment here so a missing ID inside the package fails the test.
    },()=>configuration(dir,{},bundled ? source : dir));
  web.on('did-start-loading',accounts.cancel);
  await win.loadFile(path.join(source,'index.html'));
  await until("!!dayPlan && !$('#googleAccount').disabled");
  await page("storage.set('sm_saved_ids',['lucid']);storage.set('sm_daily_exam_v1',{ids:['lucid'],rated:['lucid'],best:{}})");
  await click('.profile');
  if (bundled) {
    assert.equal(await page("$('#githubAccount').textContent"),'使用 GitHub 登录');
    assert(await page("$('#githubClient').disabled && $('#registerGithub').hidden"));
    assert.equal(await page("$('#githubClient').value"),gh);
    await until("$('#githubAccount').checkVisibility({opacityProperty:true}) && $('#githubAccount').getBoundingClientRect().bottom < innerHeight");
    await delay(1000);
    await shot('bundled');
    await click('#githubAccount');
    await until("!$('#githubPrompt').hidden");
    if (process.env.SM_GITHUB_APP_NAME) {
      assert((await page("$('#githubVerifyName').textContent")).includes(process.env.SM_GITHUB_APP_NAME.trim()));
    }
    await reload(()=>confirm());
    assert.equal(await page("storageKey('test')"),'github:123:test');
    await reload(()=>click('#googleAccount'));
    assert.equal(await page("personalWords()[0].id"),'lucid');
    assert.deepEqual(errors,[]);
    console.log('BUNDLED_GITHUB_LOGIN_OK');
    app.exit(0);
    return;
  }
  await shot('guest');
  await click('#githubAccount');
  assert(await page("$('#loginConfig').open && document.activeElement.id==='githubClient'"));
  await click('#registerGithub');
  await click('#registerGoogle');
  await until("!!$('#saveLoginConfig')");
  assert.deepEqual(opened,['https://github.com/settings/applications/new','https://console.cloud.google.com/auth/clients']);
  await assert.rejects(page("desktop.openAccountPage('file:///unwanted')"),/无效/);
  await page("$('#githubClient').value='invalid'");
  await click('#saveLoginConfig');
  await until("$('#loginConfigNote').textContent.includes('Client ID')");
  assert(!fs.existsSync(path.join(dir,'login-public.json')));
  await page(`$('#githubClient').value='${gh}';$('#googleClient').value='${google}'`);
  await click('#saveLoginConfig');
  await until("!$('#loginConfig').open");
  await click('#githubAccount');
  await until("$('#githubUserCode').textContent==='ABCD-EFGH'");
  await click('#githubOpen');
  await shot('code');
  assert.equal(opened.at(-1),'https://github.com/login/device');
  await assert.rejects(page("desktop.signIn('google')"),/当前登录/);
  await click('#cancelAccount');
  await until("$('#githubPrompt').hidden && !$('#githubAccount').disabled");
  assert(await page("!desktop.currentAccount() && !$('#githubUserCode').textContent"));
  await click('#githubAccount');
  await until("!$('#githubPrompt').hidden");
  await reload(()=>confirm());
  assert.equal(await page("storageKey('test')"),'github:123:test');
  assert.equal(await page("personalWords().length"),0);
  assert.equal(await page("storage.get('sm_daily_exam_v1',null)"),null);
  await page("storage.set('sm_saved_ids',['ephemeral']);storage.set('sm_daily_exam_v1',{ids:['ephemeral'],rated:['ephemeral'],best:{}})");
  await reload(()=>web.reload());
  assert.equal(await page("personalWords()[0].id"),'ephemeral');
  await click('.profile');
  await shot('signed');
  await reload(()=>click('#googleAccount'));
  assert(await page("personalWords()[0].id==='lucid' && storage.get('sm_daily_exam_v1').rated[0]==='lucid'"));
  await click('.profile');
  await reload(()=>click('#googleAccount'));
  assert.equal(await page("storageKey('test')"),'google:123:test');
  assert.equal(await page("personalWords().length"),0);
  await click('.profile');
  assert(await page("$('#cloudPanel').hidden && !$('#importGuest').disabled"));
  await page("window.confirm=message=>message.includes('learner@example.org');void 0");
  await reload(()=>click('#importGuest'));
  assert(await page("storageKey('test')==='google:123:test' && personalWords()[0].id==='lucid' && $('#importGuest').disabled"));
  await page("storage.set('sm_saved_ids',['candid'])");
  await reload(()=>click('#googleAccount'));
  githubName='renamed';
  await click('#githubAccount');
  await until("!$('#githubPrompt').hidden");
  await reload(()=>confirm());
  assert(await page("personalWords()[0].id==='ephemeral' && $('#accountIdentity').textContent==='@renamed'"));
  accounts.clear();
  await reload(()=>web.reload());
  assert.equal(await page("personalWords()[0].id"),'lucid');
  win.setContentSize(900,650);
  await click('.profile');
  await click('[data-theme-choice=starry]');
  await click('#loginConfig summary');
  await page("$('#loginConfig').scrollIntoView()");
  await delay(1200);
  await shot('config');
  assert(await page("document.documentElement.scrollWidth<=innerWidth"));
  assert.deepEqual(errors,[]);
  console.log('ACCOUNT_DESKTOP_OK',packaged?'packaged':'development');
  app.exit(0);
}).catch(error=>{console.error(error,errors);app.exit(1);});
