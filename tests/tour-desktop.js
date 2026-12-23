const {app,ipcMain,BrowserWindow,safeStorage}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const packaged=process.argv.includes('--packaged');
const source=packaged?path.join(root,'release-'+require('../package.json').version,'win-unpacked/resources/app.asar'):root;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sm-tour-'));
app.setPath('userData',dir);
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
setTimeout(()=>{console.log('Timeout',errors);app.exit(1);},55000);
app.whenReady().then(async()=>{
  const win=new BrowserWindow({width:1120,height:800,useContentSize:true,show:false,
    webPreferences:{preload:path.join(source,'preload.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const web=win.webContents;
  web.on('console-message',(_e,l,msg)=>{if(l>=3) errors.push(msg);});
  const js=s=>web.executeJavaScript(s);
  const until=async s=>{
    for(let i=0;i<100;i++){if(await js(s))return;await delay(40);}
    throw Error(s+' '+await js("document.querySelector('#tourCount').textContent"));
  };
  async function click(selector) {
    const {x,y,ok}=await js(`(()=>{
      const button=document.querySelector(${JSON.stringify(selector)});
      const b=button.getBoundingClientRect(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
      return {x,y,ok:button.contains(document.elementFromPoint(x,y))};
    })()`);
    assert(ok,'Cannot click '+selector+' at '+x+','+y);
    for (const type of ['mouseDown','mouseUp']) web.sendInputEvent({type,x,y,button:'left',clickCount:1});
    await delay(270);
  }
  async function shot(name){
    await delay(350);web.invalidate();await web.capturePage();await delay(260);
    fs.writeFileSync(path.join(__dirname,'tour-'+name+'.png'),(await web.capturePage()).toPNG());
  }
  const step=async n=>{
    await until(`!$('#tour').hidden && $('#tourCount').textContent==='${n} / 11'`);
    await delay(220);
    const result=await js(`(()=>{
      const a=$('#tourLight').getBoundingClientRect(),b=$('#tourCard').getBoundingClientRect();
      return {shown:getComputedStyle($('.view.active')).opacity==='1' && a.width>12 && a.height>12,
        inside:b.left>=0 && b.top>=0 && b.bottom<=innerHeight && b.right<=innerWidth,
        clear:a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top};
    })()`);
    assert(result.shown && result.inside && result.clear,'Callout placement step '+n+' '+JSON.stringify(result));
  };
  let profile=null;
  ipcMain.on('account-current',e=>{e.returnValue=profile;});
  ipcMain.handle('account-settings',()=>({google:'',github:'',locked:{}}));
  ipcMain.handle('account-remember',()=>({enabled:false,available:true}));
  ipcMain.handle('capture-settings-get',()=>({supported:true,shortcut:'Control+Shift+X'}));
  ipcMain.handle('dictionary-search',()=>({rows:[{id:123,word:'lucid',translation:'清晰的',definition:'clear',pos:'adj'}],
    meta:{total:1,sat:1},hasMore:false}));
  ipcMain.handle('dictionary-exact',()=>null);
  const open=async()=>{await win.loadFile(path.join(source,'index.html'));await delay(300);};
  await open(); await step(1);await shot('start');
  await click('[data-view=dictionary]');await step(2);
  await click('#tourNext');await step(3);
  await click('.dictionary-headword');await step(4);
  assert.equal(await js("personalWords().length"),0);
  await shot('save');
  await click('#dictionarySave');await step(5);
  assert.equal(await js("personalWords().length"),1);
  await click('#tourBack');await step(4);
  await click('#tourNext');await step(5);
  win.setContentSize(900,650);
  await js("applyTheme('starry')");
  await delay(250);
  await step(5);await shot('compact');
  for(let n=6;n<=11;n++) {await click('#tourNext');await step(n);}
  await shot('settings');
  await click('#tourNext');
  assert(await js("$('#tour').hidden && $('#learnView').classList.contains('active')"));
  await open();assert(await js("$('#tour').hidden"));
  await js("showView('settings');$('#startTour').click()");
  await step(1);await click('#tourSkip');
  assert(await js("$('#tour').hidden && $('#settingsView').classList.contains('active')"));
  profile={provider:'google',name:'Learner',id:'901',email:'learner@example.org'};
  await open();await step(1);
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  assert(await js("$('#tour').hidden && localStorage.getItem('google:901:sm_tour_v1')==='skipped' && personalWords().length===0"));
  await open();assert(await js("$('#tour').hidden"));
  assert.deepEqual(errors,[]);
  console.log('TOUR_DESKTOP_OK',packaged?'packaged':'source');app.exit(0);
}).catch(e=>{console.error(e,errors);app.exit(1);});
