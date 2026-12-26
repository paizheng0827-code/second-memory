const {app,BrowserWindow,ipcMain,safeStorage}=require('electron');
const {EventEmitter}=require('node:events');
const assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {memoryDB}=require('./circle-service.test');
const packaged=process.argv.includes('--packaged');
const source=packaged?path.resolve('release-'+require('../package.json').version,'win-unpacked/resources/app.asar'):path.resolve('.');
const {registerAccounts}=require(path.join(source,'desktop-accounts'));
const {endpoint}=require(path.join(source,'circle-desktop'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sm-pk-'));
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
setTimeout(()=>{console.error('Timeout',errors);app.exit(1);},90000);
app.whenReady().then(async()=>{
  const worker=(await import('../community/worker.mjs')).default;
  const DB=memoryDB();
  const remote=(action,options={})=>worker.fetch(new Request(endpoint,{method:'POST',headers:{
    'Content-Type':'application/json','X-SM-Key':'b'.repeat(64)},body:JSON.stringify({action,...options})}),{DB}).then(r=>r.json());
  global.fetch=(url,options)=>{
    assert([endpoint,endpoint.replace('/circle','/pk')].includes(url));
    assert.equal(options.redirect,'error');
    assert(!options.body.includes('lucid')&&!options.body.includes('token'));
    calls.push(JSON.parse(options.body));
    if(options.body.includes('"action":"ready"')) assert(!/memoryHook|addedAt|stars|sm_saved/.test(options.body));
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
    throw Error(expression+' '+await js("$('#pkStatus').textContent+' '+$('#circleStatus').textContent"));
  }
  async function open() {
    await win.loadFile(path.join(source,'index.html'));
    await web.insertCSS('.view.active{animation:none!important;transition:none!important;}');
    await click('[data-view=circle]');
  }
  async function shot(name) {
    await delay(450);
    web.invalidate();await web.capturePage();await delay(200);
    fs.writeFileSync(path.join(__dirname,'pk-'+name+'.png'),(await web.capturePage()).toPNG());
    assert(await js('document.documentElement.scrollWidth<=innerWidth'));
  }

  const sqlite = new (require('node:sqlite').DatabaseSync)('dictionary-1.8.db',{readOnly:true});
  const dictionary=require('../dictionary-core')((q,params)=>sqlite.prepare(q).all(...params));
  ipcMain.handle('pk-words',(_,payload)=>dictionary.pkWords(payload));
  const pk=label=>click('[data-pk='+label+']');
  await open();
  await js(`storage.set('sm_saved_ids',['lucid','candid','mitigate','ephemeral']);
    storage.set('sm_learned_v1',Array.from({length:50},(_,i)=>i.toString(16).padStart(32,'0')));`);
  await open();
  await click('[data-tab=pk]');
  await act('join');
  await until("!!$('#pkJoin')");
  await act('options');
  const mine=DB.raw.prepare('SELECT id,code FROM members').get();
  const peers=[];
  for(let i=1;i<=7;i++){
    const key=('a'+i).repeat(32);
    const sender=async(action,data={},api='pk')=>{
      const res=await worker.fetch(new Request('https://test.invalid/v1/'+api,{method:'POST',headers:{
        'content-type':'application/json','x-sm-key':key},body:JSON.stringify({action,...data})}),{DB});
      const obj=await res.json();
      if(!res.ok)throw Error(obj.error);
      return obj;
    };
    await sender('join',{},'circle');
    await sender('profile',{nickname:['','糯米卷','阿橙','小虎','米糕','柚子','栗子','岛岛'][i],avatar:i},'circle');
    await sender('invite',{code:mine.code},'circle');
    peers.push(sender);
  }
  DB.raw.exec("UPDATE links SET state='friend'");
  await act('sync');
  await until("$('#friendCount').textContent==='7'");
  await shot('hall');
  await click('[data-pk=create][data-val=teams]');
  await until("!!$('#pkSplit')");
  await pk('invite');
  await until("$('#toast').textContent.includes('邀请已发送')");
  const code=DB.raw.prepare('select code from pk_rooms').get().code;
  let r;
  for(const peer of peers) r=await peer('join',{code});
  await until("document.querySelectorAll('.pk-lobby .pk-record').length===8 && !document.querySelector('[data-pk=invite]')");
  await click('#pkEqual');
  await js(`const slider=$('[data-split="0"]');slider.value='8';slider.dispatchEvent(new Event('input',{bubbles:true}));`);
  await pk('apply');
  await until("!!$('[data-pk=apply]').disabled");
  await shot('room');
  r=await peers[0]('get',{code});
  assert.equal(r.config.each[0],8);
  for(let i=0;i<7;i++)r=await peers[i]('ready',{code,epoch:r.epoch,ready:true,ids:[410582,42432,111463],pet:(100+i).toString().padStart(32,'0')});
  await until("document.querySelectorAll('.pk-lobby .pk-record b').length===8");
  await delay(2100);
  await pk('ready');
  await until("!$('[data-pk=start]').disabled");
  await js("window.confirm=()=>true;void 0");
  await pk('start');
  await until("!!$('#pkTime')");
  await until("!$('[data-pk=answer]').disabled");
  await shot('battle');
  assert.equal(await js("document.querySelectorAll('.pk-score').length"),8);
  const game=await peers[0]('get',{code});
  await click('[data-pk=answer][data-val="'+game.q.position+'"]');
  await until("$('.pk-feedback').textContent.includes('已提交')");
  for(let i=0;i<7;i++)await peers[i]('answer',{code,index:0,choice:i%4,target:'guard'});
  await until("!!$('.pk-right')");
  await shot('round');
  for(const peer of peers)await peer('exit',{code});
  await until("!!$('.pk-end')");
  await shot('summary');
  await pk('hall');
  await click('[data-pk=create][data-val=week]');
  await until("!!$('.pk-lobby') && $('.pk-top').textContent.includes('七日')");
  const weekly=DB.raw.prepare("SELECT code FROM pk_rooms WHERE json_extract(body,'$.mode')='week'").get().code;
  r=await peers[0]('join',{code:weekly});
  await peers[0]('ready',{code:weekly,epoch:r.epoch,ready:true,zone:0});
  await until("$('.pk-lobby').textContent.includes('已准备')");
  await pk('ready');await until("!$('[data-pk=start]').disabled");
  await pk('start');await until("!!$('.pk-scores')");
  await js("dayPlan.entries[0].status='done';document.dispatchEvent(new CustomEvent('quiz-graded',{detail:{correct:true}}))");
  await until("$('.pk-me b').textContent!=='0 分'");
  await shot('week');
  assert.deepEqual(errors,[]);
  console.log('PK_DESKTOP_OK',packaged?'packaged':'source');
  app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
