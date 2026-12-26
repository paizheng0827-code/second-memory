const {app,BrowserWindow,ipcMain,safeStorage}=require('electron');
const {EventEmitter}=require('node:events');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {memoryDB}=require('./circle-service.test');
const packaged=process.argv.includes('--packaged');
const source=packaged?path.resolve('release-'+require('../package.json').version,'win-unpacked/resources/app.asar'):path.resolve('.');
const {registerAccounts}=require(path.join(source,'desktop-accounts'));
const {endpoint}=require(path.join(source,'circle-desktop'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sm-circle-'));
app.setPath('userData',dir);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const notices=[],errors=[],calls=[];
class Notice extends EventEmitter {
  static isSupported(){return true;}
  constructor(data){super();this.data=data;}
  show(){notices.push(this.data);}
}
setTimeout(()=>{console.error('Timeout',errors);app.exit(1);},65000);
app.whenReady().then(async()=>{
  const worker=(await import('../community/worker.mjs')).default;
  const DB=memoryDB();
  const remote=(action,options={})=>worker.fetch(new Request(endpoint,{method:'POST',headers:{
    'Content-Type':'application/json','X-SM-Key':'b'.repeat(64)},body:JSON.stringify({action,...options})}),{DB}).then(r=>r.json());
  global.fetch=(url,options)=>{
    assert.equal(url,endpoint);
    assert.equal(options.redirect,'error');
    assert(!options.body.includes('lucid')&&!options.body.includes('token'));
    calls.push(JSON.parse(options.body));
    return worker.fetch(new Request(url,options),{DB});
  };
  const win=new BrowserWindow({width:1250,height:860,useContentSize:true,show:false,
    webPreferences:{preload:path.join(source,'preload.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  registerAccounts({app,ipcMain,safeStorage,Notification:Notice},()=>win);
  ipcMain.handle('capture-settings-get',()=>({supported:true,shortcut:'Control+Shift+X'}));
  ipcMain.handle('dictionary-exact',()=>null);
  const web=win.webContents;
  web.on('console-message',(_e,level,msg)=>{if(level>=3) errors.push(msg);});
  const js=code=>web.executeJavaScript(code);
  const click=sel=>js(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const act=name=>click('[data-circle='+name+']');
  async function until(expression) {
    for(let i=0;i<120;i++){if(await js(expression)) return;await delay(60);}
    throw Error(expression+' '+await js("$('#circleStatus').textContent"));
  }
  async function open() {
    await win.loadFile(path.join(source,'index.html'));
    await web.insertCSS('.view.active{animation:none!important;transition:none!important;}');
    await click('[data-view=circle]');
  }
  async function shot(name) {
    await delay(450);
    web.invalidate();await web.capturePage();await delay(200);
    fs.writeFileSync(path.join(__dirname,'circle-'+name+'.png'),(await web.capturePage()).toPNG());
    assert(await js('document.documentElement.scrollWidth<=innerWidth'));
  }
  await open();
  await js(`{
    const ids=[...seedWords,...satWords].slice(0,20).map(w=>w.id);
    storage.set('sm_saved_ids',ids);
    storage.set('sm_word_progress',Object.fromEntries(ids.map(id=>[id,{stars:id==='lucid'?1:2}])));
    storage.set('sm_daily_goal',1);
  }`);
  await open();
  await until("$('#learnedCount').textContent==='19'");
  assert.equal(calls.length,0);
  await click('[data-tab=friends]');
  await act('join');
  await until("!$('#circleOptions').hidden && !$('#circleIdentity').hidden");
  const original=await js("$('#circleName').textContent");
  const originalCode=await js("$('#friendCode').textContent");
  await act('profile');
  await js("$('#circleNickname').value='<name>';void 0");
  await click('#saveFace');
  assert(await js("$('#editCircle').open && $('#editStatus').textContent.includes('昵称')"));
  await js("$('#circleNickname').value='薄荷卷卷';void 0");
  await click('[data-face="7"]');
  await shot('profile');
  await click('#saveFace');
  await until("!$('#editCircle').open && $('#circleName').textContent==='薄荷卷卷'");
  const mine=await js("$('#circleName').textContent");
  assert.notEqual(mine,original);
  assert.equal(await js("$('#friendCode').textContent"),originalCode);
  await act('profile');
  await click('#resetFace');
  assert.equal(await js("$('#previewName').textContent"),original);
  await click('.circle-cancel');
  assert.equal(await js("$('#circleName').textContent"),mine);
  await click('#shareActivity');await click('#joinRanks');await act('settings');
  await until("$('#circleOptions').hidden");
  const {me}=await remote('join');
  await remote('settings',{share:true,ranked:true,learned:49});
  await js(`document.querySelector('#friendInput').value='${me.code}'`);
  await act('invite');
  await until("$('#friendList').textContent.includes('等待对方')");
  const [request]=(await remote('sync')).people;
  assert.equal(request.nickname,mine);
  assert.equal(request.avatar,7);
  await remote('accept',{peer:request.handle});
  await delay(50);
  const day=await js('dayPlan.date');
  await remote('sync',{events:[{day,kind:'goal',value:20},{day,kind:'exam',value:820}]});
  await act('sync');
  await until("$('#friendFeed').textContent.includes('820') && $('#friendList').textContent.includes('已互加')");
  assert.equal(notices.length,1);
  await shot('friends');
  await js("recordStudy('lucid',scoreWord('lucid',true));StudyCircle.exam(dayPlan.date,{items:[{}],solved:1,points:100});void 0");
  await until("$('#learnedCount').textContent==='20' && storage.get('sm_circle_local').queue.length===0");
  assert.equal((await remote('sync')).feed.length,2);
  assert.equal(notices.length,1);
  await click('[data-tab=awards]');
  assert(await js("$('#xpLevel').textContent==='Lv.0' && $('#totalXP').textContent==='20'"));
  assert(await js("document.querySelectorAll('.level-step').length===9"));
  await shot('awards');
  await js("scoreWord('lucid',false);scoreWord('lucid',true);void 0");
  await delay(100);
  assert.equal(await js("$('#learnedCount').textContent"),'20');
  await click('[data-tab=board]');
  await until("$('#myRank').textContent.includes('2')");
  assert(await js("$('.circle-rank.own').textContent.includes('薄荷卷卷') && !!$('.circle-rank.own .color-1')"));
  await shot('board');
  for(const period of ['day','month','week','history']){
    await until("!$('#circleOnline').hasAttribute('aria-busy')");
    await click('[data-period='+period+']');
    await until("!$('#circleOnline').hasAttribute('aria-busy') && !!$('.circle-rank.own')");
    assert(await js("$('.circle-rank.own').textContent.includes('"+(period==='history'?20:1)+" 词')"));
  }
  DB.raw.prepare('UPDATE members SET pk_xp=30,rank_xp=4 WHERE nickname=?').run(mine);
  await act('sync');
  await until("$('#totalXP').textContent==='54' && Companion.ready()");
  await click('#xpPanel');
  assert(await js("!$('#awardShelf').hidden && $('#pkXP').textContent==='30' && $('#dailyXP').textContent==='4'"));
  win.setContentSize(910,660);
  await js("applyTheme('starry')");
  await click('[data-tab=awards]');
  await shot('night');
  await open();
  await click('[data-tab=friends]');
  await until("!$('#friendPanel').hidden && !$('#circleOnline').hasAttribute('aria-busy')");
  assert.equal(await js("$('#circleName').textContent"),mine);
  assert.equal(await js("$('#totalXP').textContent"),'54');
  assert.equal(notices.length,1);
  await act('options');
  assert(await js("!$('#circleOptions').hidden"));
  await js("window.confirm=()=>true;void 0");
  await act('leave');
  await until("!$('#circleWelcome').hidden");
  assert.equal((await remote('sync')).people.length,0);
  assert.equal(await js("$('#learnedCount').textContent"),'20');
  assert.deepEqual(errors,[]);
  console.log('CIRCLE_DESKTOP_OK',packaged?'packaged':'source');
  app.exit(0);
}).catch(err=>{console.error(err,errors);app.exit(1);});
