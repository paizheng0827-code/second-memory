// Exercise the actual main-window navigation policy, IPC, polling and account transition.
// No external login, access to the user's own profile, or real browser is needed.
const {app,shell} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const packaged = process.argv.includes('--packaged');
const source = packaged ? path.resolve('release-'+require('../package.json').version,'win-unpacked/resources/app.asar') : path.resolve('.');
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'sm-login-flow-'));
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
setTimeout(()=>{console.error('Login integration timeout',{blocked,profiles,pending});app.exit(1);},40000);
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
  assert(await run("$('#toast').textContent.includes('已登录 GitHub') && $('#toast').textContent.includes('@test-learner')"));
  assert(await run("!storage.get('sm_activity',{}).fixture && $('#githubPrompt').hidden && !$('#githubUserCode').textContent"));
  await click('.profile');
  await click('#googleAccount');
  await until(()=>loads===2,'logout did not switch accounts');
  await ready();
  assert(await run("!desktop.currentAccount() && storage.get('sm_activity',{}).fixture===7"));
  assert.equal(requests,1);
  assert.equal(profiles,1);
  assert.equal(opened.length,1);
  const appUrl=web.getURL();
  await run("location.href='index.html?other=1';void 0");
  await until(()=>blocked.includes('other-url'),'unrelated navigation was not blocked');
  assert.equal(web.getURL(),appUrl);
  assert.equal(loads,2);
  assert(!blocked.includes('same-document-url'));
  console.log('LOGIN_FLOW_OK',packaged?'packaged':'development',{loads,pending,profiles});
  app.exit(0);
})().catch(err=>{console.error(err);app.exit(1);});
