// Desktop integration test: only synthetic text is passed to OCR, never the user's screen.
const {app,BrowserWindow,ipcMain,nativeImage} = require('electron');
const path=require('node:path'), os=require('node:os'), fs=require('node:fs'), vm=require('node:vm');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const childProcess=require('node:child_process');
const packaged=process.argv.includes('--packaged');
const root=path.resolve(__dirname,'..');
const mac=process.platform==='darwin';
const release=path.join(root,'release-'+require('../package.json').version);
const resources=packaged?(mac?path.join(process.env.SM_TEST_MAC_APP || path.join(release,process.arch==='arm64'?'mac-arm64':'mac','Second Memory.app'),'Contents','Resources'):path.join(release,'win-unpacked/resources')):root;
const source=packaged?path.join(resources,'app.asar'):root;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'second-memory-ocr-test-')));
app.disableHardwareAcceleration();
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
let thumbnail, active, display, ready;
const windows=[];
function hiddenWindow(options) {
  const win=new BrowserWindow({...options,show:false,webPreferences:{...options.webPreferences,backgroundThrottling:false}});
  win.show=win.focus=()=>{};
  win.loadFile=file=>win.webContents.loadFile(path.join(source,file));
  win.webContents.on('console-message',(_e,level,message)=>{if(level>=3)errors.push(message)});
  windows.push(win);
  return win;
}
const host={
  app:{isPackaged:packaged,whenReady:()=>({then:callback=>{ready=callback()}}),getPath:k=>app.getPath(k),on(){}},
  BrowserWindow:hiddenWindow,ipcMain,globalShortcut:{register:()=>true,unregister(){},unregisterAll(){}},
  screen:{getDisplayNearestPoint:()=>display,getAllDisplays:()=>[display],getCursorScreenPoint:()=>({x:20,y:20})},
  systemPreferences:{getMediaAccessStatus:()=> 'granted'},
  desktopCapturer:{getSources:async()=>[{display_id:'10',thumbnail}]}
};
// Exercise the actual settings IPC without starting a global selection monitor on the test desktop.
const captureProcesses={...childProcess,spawn(){
  const monitor=new EventEmitter();
  monitor.stdout=new EventEmitter(); monitor.stdout.setEncoding=()=>{};
  monitor.stderr=new EventEmitter(); monitor.kill=()=>{monitor.killed=true;};
  queueMicrotask(()=>monitor.stdout.emit('data','READY\n'));
  return monitor;
}};
const context=vm.createContext({require:name=>name==='electron'?host:name==='node:child_process'?captureProcesses:name.startsWith('./')?require(path.join(source,name)):require(name),
  __dirname:source,process:{...process,platform:process.platform,env:process.env,resourcesPath:resources},Buffer,console,setTimeout,clearTimeout,AbortSignal});
function evaluate(code){return active.webContents.executeJavaScript(code);}
async function wait(condition) {
  for(let i=0;i<660;i++) { if(await condition()) return; await pause(40); }
  throw Error('Timed out '+condition+' '+errors.join(' '));
}
const shot=async name=>{
  await pause(350);active.webContents.invalidate();await active.webContents.capturePage();await pause(140);
  fs.writeFileSync(path.join(__dirname,'capture-'+name+'.png'),(await active.webContents.capturePage()).toPNG());
};
const view=async (code)=>{
  try { await wait(()=>evaluate(code)); }
  catch (error) { throw Error(`${code}: ${error.message}; settings: ${await evaluate("document.querySelector('#captureShortcutStatus')?.textContent || ''")}`); }
};
const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function open(lines, width=1350) {
  active=windows[0];
  const height=lines.length*58+25;
  const data=await evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=${width};canvas.height=${height};
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='#20202a';ctx.font='36px Arial';${JSON.stringify(lines)}.forEach((s,i)=>ctx.fillText(s,24,47+58*i));
    return canvas.toDataURL('image/png')})()`);
  thumbnail=nativeImage.createFromDataURL(data);
  display={id:10,scaleFactor:1,bounds:{x:0,y:0,width,height},workArea:{x:0,y:0,width:1400,height:940}};
  const start=windows.length;
  assert((await evaluate('window.desktop.startCapture()')).ok);
  await wait(()=>windows[start] && !windows[start].webContents.isLoading());
  active=windows[start];
  await evaluate(`window.desktop.selectCapture({x:0,y:0,width:${width},height:${height}})`);
  await wait(()=>windows[start+1]?._lookupInitial?.image || windows[start+1]?._lookupInitial?.status?.includes('失败'));
  active=windows[start+1];
  if(!active._lookupInitial.image) throw Error(active._lookupInitial.status);
  console.log('OCR',active._lookupInitial.words.length,active._lookupInitial.text.slice(0,150));
  await view("typeof current!=='undefined' && !!current && $('#snapshot').naturalWidth>0");
  return active._lookupInitial.words;
}
const timeout=setTimeout(()=>{console.error('Timeout',errors);process.exit(1)},105000);
async function finish(code) {
  clearTimeout(timeout);
  try {
    await vm.runInContext('dictionaryWorker?.terminate()',context);
    for (const window of windows) if (!window.isDestroyed()) window.destroy();
  } catch (error) { console.error(error); code=1; }
  process.exit(code);
}
app.whenReady().then(async()=>{
  vm.runInContext(fs.readFileSync(path.join(source,'main.js'),'utf8'),context);
  await ready;
  active=windows[0]; await view("typeof dayPlan!=='undefined' && !!dayPlan");
  if(await evaluate("!$('#tour').hidden")) await click('#tourSkip');
  await view("$('#screenshotEnabled').checked && !$('#selectionEnabled').checked");
  await click('[data-view="settings"]');
  await view("$('#jumpCaptureSettings').checkVisibility() && $('#captureSettings').checkVisibility()");
  await click('#jumpCaptureSettings');
  await view("$('#selectionEnabled').checkVisibility() && $('#selectionEnabled').getBoundingClientRect().bottom < innerHeight && $('#selectionEnabled').getBoundingClientRect().top >= 0");
  assert.equal(await evaluate("$('#captureMacPermissionHelp').hidden"),!mac);
  assert.equal(await evaluate("$('#captureShortcut').value"),mac?'Cmd+Shift+X':'Ctrl+Shift+X');
  await click('#selectionEnabled'); await click('#saveCaptureSettings');
  await view("$('#selectionEnabled').checked && $('#captureShortcutStatus').textContent.includes('选中取词已启用') && !$('#saveCaptureSettings').disabled");
  assert.equal(JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'capture-settings.json'),'utf8')).selectionEnabled,true);
  await click('#selectionEnabled'); await click('#saveCaptureSettings');
  await view("!$('#selectionEnabled').checked && $('#captureShortcutStatus').textContent.includes('选中取词已关闭')");
  console.log('CAPTURE_SETTINGS_UI_OK',process.platform);
  if(mac) {
    const words=await open(['college of pharmacy, lucid apple', 'mitigate resilient poster'],940);
    assert(words.some(w=>w.text.toLowerCase()==='lucid'));
    assert(words.some(w=>w.text.toLowerCase()==='mitigate'));
    assert(words.every(w=>w.x>=0 && w.y>=0 && w.width>0 && w.height>0));
    await view("document.querySelectorAll('#marks button').length > 0 && !!current");
    assert.equal(await evaluate("current.term.toLowerCase()"),'college of pharmacy');
    await click('#choices button:last-child');
    await view("current?.term==='college'");
    assert(!errors.length, errors.join(' '));
    console.log('MAC_CAPTURE_UI_OK',packaged?'packaged':'development');
    await finish(0);
    return;
  }
  const twenty=await open(['college of pharmacy, lucid apple','mitigate focus science green puppy',
    'open memory local planet bright','window city gentle language morning'],940);
  await shot('twenty');
  assert.equal(twenty.length,20);
  assert.equal(await evaluate("document.querySelectorAll('#marks button').length"),20);
  assert.equal(await evaluate("document.querySelectorAll('#wordStrip button').length"),20);
  assert.equal(await evaluate("current.term.toLowerCase()"),'college of pharmacy');
  assert.equal(await evaluate("document.querySelectorAll('#marks .active').length"),3);
  await click('#choices button:last-child');
  await view("current?.term==='college'");
  assert.equal(await evaluate("document.querySelectorAll('#marks .active').length"),1);
  await click('#choices button:first-child');
  await view("current?.term==='college of pharmacy'");
  await click('#save');
  await view('index===3 && !!current');
  assert.equal(await evaluate("batch.counts().pending"),17);
  await click('#skip');await view('index===4 && !!current');
  await click('#similar');await view("!$('#similar').disabled");
  assert(await evaluate("!$('#suggestions').hidden || $('#status').textContent.includes('没有更相近')"));
  await evaluate("$('#term').value='trienniall';$('#search').requestSubmit()");
  await view("current?.term==='trienniall' && !$('#suggestions').hidden");
  await click('#suggestionList button');
  await view("current?.term==='triennial' && current.found");
  assert(await evaluate("$('#pin').textContent.includes('triennial') && marks[4].classList.contains('active')"));
  await click('#next');await view('index===5 && !!current');
  await click('#previous');await view("current?.term==='triennial'");
  await shot('correction');await click('#save');
  await view('index===5 && !!current');
  assert.equal(await windows[0].webContents.executeJavaScript('personalWords().length'),2);
  await click('#marks button:last-child');await view('index===19 && !!current');
  await click('#larger');
  assert(await evaluate("$('#viewport').clientWidth<$('#picture').clientWidth"));
  await click('#skip');await view('index===5 && !!current');
  await evaluate("for (let n=0;n<14;n++) $('#skip').click()");
  assert(await evaluate("complete && !$('#finished').hidden && batch.counts().skipped===16"));
  await click('#wordStrip button:first-child');await view("!!current && !$('#resume').hidden");
  await click('#resume');await view('complete');
  await click('#revisit');await view("index===3 && !!current");
  active.close();
  const many=await open(Array(50).fill('apple tree garden grass house water bright light book city '.repeat(2)),2500);
  assert.equal(many.length,1000);
  assert.equal(await evaluate("document.querySelectorAll('#marks button').length"),1000);
  assert.equal(await evaluate("document.querySelectorAll('#wordStrip button').length"),1000);
  await click('#wordStrip button:last-child');await view('index===999 && !!current');
  await shot('thousand');
  assert(await evaluate("$('#step').textContent.includes('1000 / 1000') && marks[999].classList.contains('active') && $('#pin').textContent.includes('1000')"));
  await click('#wordStrip button:first-child');
  await view('index===0 && !!current');
  await evaluate(`(async()=>{
    for(let n=0;n<1000;n++){
      const wait=async()=>{for(let t=0;t<500;t++){if(current&&!saving)return;await new Promise(r=>setTimeout(r,5))}throw Error('Missing query '+n)};
      await wait();
      if(choice.end!==index){$('#choices button:last-child').click();await wait();}
      if(index!==n) throw Error('Sequence lost at '+n);
      $('#save').click();
    }
  })()`);
  await view('complete');
  assert.equal(await evaluate('batch.counts().saved'),10);
  assert.equal(await windows[0].webContents.executeJavaScript('personalWords().length'),12);
  assert.equal(await evaluate("document.querySelectorAll('#marks [data-state=saved]').length"),1000);
  console.log('1000 ordered confirmations, ten distinct terms');
  active.close();
  await windows[0].webContents.executeJavaScript("applyTheme('starry',true)");
  const one=await open(['ephemeral'],315);
  assert.equal(one.length,1);
  await view("document.documentElement.dataset.theme==='starry'");
  await shot('single');
  await windows[0].webContents.executeJavaScript("applyTheme('christmas',true)");
  await view("document.documentElement.dataset.theme==='christmas'");
  await shot('christmas');
  await windows[0].webContents.executeJavaScript("applyTheme('dream',true)");
  await view("document.documentElement.dataset.theme==='dream'");
  await click('#save');await view('complete');
  assert.equal(await windows[0].webContents.executeJavaScript('personalWords().length'),13);
  assert.deepEqual(errors,[]);
  console.log('CAPTURE_DESKTOP_OK',packaged?'packaged':'development');await finish(0);
}).catch(error=>{console.error(error,errors);finish(1)});
