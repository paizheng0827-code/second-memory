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
setTimeout(()=>{console.log('Timeout',errors);app.exit(1);},85000);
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
  async function click(selector,clickCount=1) {
    const {x,y,ok}=await js(`(()=>{
      const button=document.querySelector(${JSON.stringify(selector)});
      const b=button.getBoundingClientRect(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
      return {x,y,ok:button.contains(document.elementFromPoint(x,y))};
    })()`);
    assert(ok,'Cannot click '+selector+' at '+x+','+y);
    for (const type of ['mouseDown','mouseUp']) web.sendInputEvent({type,x,y,button:'left',clickCount});
    await delay(270);
  }
  async function dragWord() {
    const {x,y,w,h}=await js(`(()=>{
      const r=$('#practiceWord').getBoundingClientRect();
      const select=$('#lookupPractice').dataset.mode==='select';
      return {x:Math.floor(r.x)-8,y:Math.floor(select?r.y+r.height/2:r.y-4),w:Math.ceil(r.width)+16,h:select?0:Math.ceil(r.height)+8};
    })()`);
    web.sendInputEvent({type:'mouseDown',x,y,button:'left',clickCount:1});
    for (let i=1;i<=8;i++) web.sendInputEvent({type:'mouseMove',x:x+Math.round(i*w/8),y:y+Math.round(i*h/8),button:'left',modifiers:['leftButtonDown']});
    web.sendInputEvent({type:'mouseUp',x:x+w,y:y+h,button:'left',clickCount:1});
    await delay(250);
  }
  async function shot(name){
    await delay(350);web.invalidate();await web.capturePage();await delay(260);
    fs.writeFileSync(path.join(__dirname,'tour-'+name+'.png'),(await web.capturePage()).toPNG());
  }
  const step=async (n,total=17)=>{
    await until(`!$('#tour').hidden && $('#tourCount').textContent==='${n} / ${total}'`);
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
  let saves=0,settings={supported:true,shortcut:'Alt+Shift+W',screenshotEnabled:true,selectionEnabled:false,shortcutRegistered:true};
  ipcMain.handle('capture-settings-get',()=>settings);
  ipcMain.handle('capture-settings-save',(_,changes)=>{
    saves++;
    settings={...settings,...changes,selectionState:'running'};
    return settings;
  });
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
  await click('#tourNext');await step(12);
  await click('#tourNext');await step(13);
  await click('#selectionEnabled');
  assert(await js("$('#selectionEnabled').checked"));
  await click('#tourNext');await step(14);
  await click('#tourNext');await step(15);
  assert.equal(saves,0);
  assert(await js("!$('#selectionEnabled').checked && $('#practiceTitle').textContent.includes('Alt+Shift+W')"));
  await dragWord();
  await until("!$('#practiceResult').hidden && $('#practiceMeaning').textContent.includes('查阅')");
  await shot('screen');
  await click('[data-term=look]');
  assert(await js("$('#practiceMeaning').textContent.includes('看，瞧')"));
  web.sendInputEvent({type:'keyDown',keyCode:'Enter',modifiers:['control']});
  web.sendInputEvent({type:'keyUp',keyCode:'Enter',modifiers:['control']});
  await until("$('#practiceHint').textContent.includes('成功')");
  await click('#tourNext');await step(16);
  await dragWord();
  assert(await js("!$('#practiceResult').hidden && $('#practiceMeaning').textContent.includes('证据')"),
    await js("JSON.stringify([getSelection().toString(),$('#practiceHint').textContent])"));
  await click('#practiceSave');
  await click('#practiceWord',2);
  await until("!$('#practiceResult').hidden && $('#practiceMeaning').textContent.includes('证据')");
  await shot('select');
  await click('#practiceSave');
  assert(await js("personalWords().length===1 && $('#practiceHint').textContent.includes('成功')"));
  await click('#tourNext');await step(17);
  await shot('settings');
  await click('#tourNext');
  assert(await js("$('#tour').hidden && $('#learnView').classList.contains('active')"));
  await open();assert(await js("$('#tour').hidden"));
  await js("showView('settings');$('#startTour').click()");
  await step(1);await click('#tourSkip');
  assert(await js("$('#tour').hidden && $('#settingsView').classList.contains('active')"));
  await js("$('#startLookupTour').click()");await step(1,6);
  await click('#screenshotEnabled');await click('#tourSkip');
  assert(await js("$('#screenshotEnabled').checked && $('#lookupPractice').hidden"));
  assert.equal(saves,0);
  await click('#startLookupTour');await step(1,6);
  await click('#tourNext');await step(2,6);
  await click('#tourNext');await step(3,6);
  await click('#selectionEnabled');
  await click('#tourNext');await step(4,6);
  await click('#saveCaptureSettings');
  await until("$('#tourTitle').textContent.includes('已保存')");
  assert.equal(saves,1);
  assert(settings.selectionEnabled);
  assert(settings.closeScreenshotOutside && settings.closeSelectionOutside);
  await click('#tourNext');await step(5,6);
  await click('#tourNext');await step(6,6);
  await click('#tourNext');
  assert(await js("$('#selectionEnabled').checked && $('#settingsView').classList.contains('active') && $('#tour').hidden"));
  profile={provider:'google',name:'Learner',id:'901',email:'learner@example.org'};
  await open();await step(1);
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  assert(await js("$('#tour').hidden && localStorage.getItem('google:901:sm_tour_v1')==='skipped' && personalWords().length===0"));
  await open();assert(await js("$('#tour').hidden"));
  assert.deepEqual(errors,[]);
  console.log('TOUR_DESKTOP_OK',packaged?'packaged':'source');app.exit(0);
}).catch(e=>{console.error(e,errors);app.exit(1);});
