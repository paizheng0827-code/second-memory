const {app,BrowserWindow,ipcMain}=require('electron');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const packaged=process.argv.includes('--packaged');
const root=path.resolve(__dirname,'..');
const source=packaged?path.join(root,'release-'+require('../package.json').version,'win-unpacked/resources/app.asar'):root;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'second-buddy-')));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
setTimeout(()=>{console.error('Companion timeout',errors);app.exit(1);},75000);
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
  ipcMain.handle('dictionary-exact',()=>null);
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
  const inspect=()=>js('storage.get(BuddyCore.key)');
  async function shot(label){
    for(let i=0;i<3;i++){web.invalidate();await web.capturePage();await wait(300);}
    fs.writeFileSync(path.join(__dirname,'buddy-'+label+'.png'),(await web.capturePage()).toPNG());
  }
  await open();
  const initial=await inspect();
  assert(!initial.hatched && initial.days.length===0);
  await click('#buddyInfo');
  assert(await js("$('#buddyRename').hidden && $('#buddyDialog').open && $('#wordsBar').value===0"));
  await click('#buddyPlay');
  await click('#closeBuddy');
  await js(`storage.set('sm_learned_v1',Array.from({length:49},(_,i)=>i.toString(16).padStart(32,'0')));
    storage.set('sm_saved_ids',['lucid','ephemeral','mitigate','candid']);
    storage.set('sm_daily_goal',4);
    storage.set(BuddyCore.key,{...storage.get(BuddyCore.key),seed:'00000000000000000000000000000013'});`);
  await open();
  await click('#buddyInfo');
  assert(await js("$('#wordsBar').value===49 && $('#xpLevel').textContent==='Lv.0'"));
  await shot('egg');await click('#closeBuddy');
  await click('[data-view=exam]');
  assert(await js("$('[data-mode=boss]').disabled && !$('.ex-route').textContent.includes('BOSS')"));
  await shot('locked');
  await click('[data-mode=mixed]');
  await until("!!storage.get('sm_daily_exam_v1').run?.board");
  assert(await js("storage.get('sm_daily_exam_v1').run.items.every(i=>i.mode!=='boss')"));
  await click('[data-act=pause]');
  await js("scoreWord('lucid',true);scoreWord('lucid',true);void 0");
  await until("Companion.ready() && !$('[data-mode=boss]').disabled");
  assert.equal((await inspect()).rolls,0);
  await click('#buddyInfo');
  await wait(900);
  await shot('first');
  const before=await js('Companion.portrait()');
  const names=new Set([await js('Companion.name()')]);
  assert(await js("$('#xpLevel').textContent==='Lv.1' && $('#rollPet').hidden"));
  await click('#rollName');names.add(await js('Companion.name()'));
  assert(await js("$('#rollName').disabled && storage.get(BuddyCore.key).rolls===1"));
  await js("storage.set('sm_xp_v1',{days:{},bonus:{['b'.repeat(32)]:{pk:140,daily:10}}})");
  await open();
  await click('[data-view=exam]');
  await click('#buddyInfo');
  assert(await js("$('#xpLevel').textContent==='Lv.3' && !$('#rollPet').hidden"));
  for(let i=0;i<2;i++) {await click('#rollName');names.add(await js('Companion.name()'));}
  assert.equal(names.size,4);
  assert(await js("$('#rollName').disabled && storage.get(BuddyCore.key).rolls===3"));
  const renamed=await js('Companion.name()');
  await click('#closeBuddy');
  assert(await js("$('[data-mode=boss]').textContent.includes(Companion.name())"));
  await click('#patBuddy');assert(await js("$('#companion').dataset.mood==='pat'"));
  await click('#feedBuddy');assert(await js("$('#companion').dataset.mood==='snack'"));
  await click('#restBuddy');await open();
  assert(await js("$('#companion').dataset.mood==='sleep' && Companion.ready()"));
  await click('#patBuddy');
  await click('[data-view=exam]');
  await click('[data-mode=boss]');
  await click('[data-act=restart]');
  await until("!!$('.ex-battle img')");
  assert.equal(await js("$('.ex-battle img').src"),before);
  await shot('battle');
  await click('[data-act=pause]');
  const original=await inspect();
  await js("storage.set(BuddyCore.key,{...storage.get(BuddyCore.key),form:'snake',look:'cloud'})");
  await open();
  assert.deepEqual(await inspect(),original);
  assert.equal(await js('Companion.name()'),renamed);
  assert.equal(await js('Companion.portrait()'),before);
  assert(await js("!document.querySelector('#evolveBuddy,#evolutionDialog')"));
  profile={id:'702',provider:'google',email:'example@example.net',name:'Example'};
  await open();
  assert.notEqual((await inspect()).seed,(await js("JSON.parse(localStorage.getItem(BuddyCore.key)).seed")));
  assert(!await js('Companion.ready()'));
  await js("storage.set('sm_activity',{'2020-03-01':1,'2020-08-11':1})");
  await open();
  assert(await js('!Companion.ready() && storage.get(BuddyCore.key).rolls===0'));
  profile=null;
  await open();
  assert.equal(await js('Companion.name()'),renamed);
  assert.equal(await js('Companion.portrait()'),before);
  assert.equal((await inspect()).rolls,3);
  win.setContentSize(900,650);
  await click('#buddyInfo');
  assert(await js("$('#buddyDialog').scrollHeight<=$('#buddyDialog').clientHeight+1"));
  await js("window.confirm=()=>true;void 0");
  await click('#rollPet');
  assert.notEqual(await js('Companion.portrait()'),before);
  assert.equal(await js('Companion.name()'),renamed);
  assert(await js("$('#rollPet').hidden"));
  await click('#closeBuddy');
  await js(`(()=>{
    document.documentElement.style.overflow=document.body.style.overflow='hidden';
    const demo=document.createElement('div');
    demo.style.cssText='position:fixed;inset:0;z-index:12000;background:#f7f1e8;display:grid;grid-template-columns:repeat(4,1fr);align-content:center;text-align:center;padding:22px';
    const take=['wings,spots','ghost,glasses','fangs,odd','horns,wings','horns,glasses','spots,ghost','wings,fangs','glasses,odd'];
    const states=take.map((keys,j)=>{
      for(let n=0;n<10000;n++){
        const seed=n.toString(16).padStart(32,'0'), t=BuddyCore.traits(seed);
        if(keys.split(',').every(k=>t.features.includes(k)) && t.male===[true,false,true,false,true,false,false,true][j])return {seed,hatched:true};
      }
    });
    demo.innerHTML=states.map(s=>'<div style="display:grid;justify-items:center;margin:12px"><img width="185" height="185" src="'+BuddyArt.url(BuddyArt.draw(s))+'"><b style="font-size:18px;color:#282439">'+BuddyCore.name(s.seed)+'</b></div>').join('');
    document.body.appendChild(demo);
  })()`);
  await shot('samples');
  assert.deepEqual(errors,[]);
  console.log('BUDDY_DESKTOP_OK',packaged?'packaged':'development');
  app.exit(0);
}).catch(error=>{console.error(error,errors);app.exit(1)});
