// Run on a temporary profile so both the initial empty view and saved preferences can be checked.
const {app, BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const packaged = process.argv.includes('--packaged');
const source = packaged ? path.join(root, 'release-' + require('../package.json').version, 'win-unpacked/resources/app.asar') : root;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'sm-exam-')));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const errors = [];
setTimeout(()=>{console.error('Timeout',errors);app.exit(1);},100000);
app.whenReady().then(async()=>{
  const win = new BrowserWindow({width:1340,height:900,show:false,useContentSize:true,webPreferences:{sandbox:true,backgroundThrottling:false}});
  const web = win.webContents;
  web.on('console-message',(_event,level,message)=>{if(level>=3) errors.push(message);});
  const run = script=>web.executeJavaScript(script);
  const click = selector=>run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function load(){
    await win.loadFile(path.join(source,'index.html'));
    await web.insertCSS('.view.active, .theme-choice {transition:none!important;animation:none!important;}');
    assert.deepEqual(errors,[]);
  }
  const shot = async name=>{
    await delay(name==='starry' ? 1600 : 390);
    web.invalidate(); await web.capturePage(); await delay(210);
    const pic = await web.capturePage();
    fs.writeFileSync(path.join(__dirname,'exam-'+name+'.png'),pic.toPNG());
  };

  const nav = name=>click('[data-view='+name+']');
  const act = name=>click('#examView [data-act='+name+']');
  const game = ()=>run("storage.get('sm_daily_exam_v1',{}).run");
  await load();
  await nav('exam');
  assert(await run("!!$('#examView [data-act=dictionary]')"));
  await run(`{
    const ids=[...seedWords,...satWords.filter(w=>choiceMeaning(w))].slice(0,24).map(w=>w.id);
    storage.set('sm_saved_ids',ids);
    storage.set('sm_schedule',{lucid:0,ephemeral:0,candid:0});
    storage.set('sm_word_progress',{lucid:{stars:3},ephemeral:{stars:2},candid:{stars:4}});
    storage.set('sm_daily_goal',21);
    storage.set('sm_learned_v1',Array.from({length:50},(_,i)=>i.toString(16).padStart(32,'0')));
  }`);
  await load();
  assert(await run("Companion.ready()"));
  await run("dayPlan.entries[1].status='done'; storage.set('sm_day_plan',dayPlan)");
  assert.equal(await run('studyGroups.length'),3);
  await nav('exam');
  await act('all');await delay(150);
  assert.deepEqual((await run("storage.get('sm_all_exam_v1').ids")).sort(),['candid','ephemeral','lucid']);
  await click('[data-mode=boss]');await delay(250);
  const all=await run("storage.get('sm_all_exam_v1').run");
  assert.equal(all.items.length,3);
  await click('[data-choice="'+all.board.options.findIndex(o=>o.correct)+'"]');
  assert(await run("!!$('.ex-battle .ex-bolt') && !!$('.ex-impact')"));
  await delay(650);
  await act('pause');
  await act('today');
  assert.equal(await game(),undefined);
  await act('all');await delay(150);
  assert.equal(await run("storage.get('sm_all_exam_v1').run.solved"),1);
  await act('today');
  assert(await run("$('#examView').textContent.includes('到期复习 3')"));
  const palettes=new Set();
  const themes=['dream','starry','christmas','soda','tech'];
  for(const theme of themes) {
    await nav('settings');
    await click('[data-theme-choice='+theme+']');
    await nav('exam');
    assert.equal(await run("document.documentElement.dataset.theme"),theme);
    palettes.add(await run("getComputedStyle($('.ex-banner')).backgroundImage"));
    assert.equal(await run("getComputedStyle($('.app-shell')).backgroundImage.includes('starry-night.png')"), theme==='starry');
    assert(await run("$('#examView').textContent.includes('到期复习 3')"));
    await shot(theme);
  }
  assert.equal(palettes.size,themes.length);
  await click('[data-mode=mixed]');
  await delay(180);
  let r=await game();
  assert.equal(r.items.length,24);
  assert.equal(r.board.mode,'match');
  await shot('match');
  const pair=async(wrong=false)=>{
    const b=(await game()).board;
    const k=b.left.findIndex(i=>!r.items[i].done);
    const j=b.right.findIndex(o=>wrong ? o.i!==b.left[k] : o.i===b.left[k]);
    await click('[data-side=right][data-n="'+j+'"]');
    await click('[data-side=left][data-n="'+k+'"]');
  };
  await pair(true);
  await delay(550);
  await act('pause');
  await load();
  await nav('exam');
  await act('resume');
  await delay(200);
  assert.deepEqual((await game()).board,r.board);
  const seen=new Set();
  win.setContentSize(900,650);
  let wrongBoss=false;
  for(let i=0;i<30;i++){
    r=await game();
    if(!r.board) break;
    const b=r.board;
    if(!seen.has(b.mode)) {
      seen.add(b.mode);
      await shot('compact-'+b.mode);
      assert(await run("document.documentElement.scrollWidth<=innerWidth && $('#companion').getBoundingClientRect().bottom<=innerHeight"));
    }
    if (b.mode==='match') await pair();
    if (b.mode==='repair') {
      for(const j of b.gaps) {
        await run(`document.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(b.letters[j].toLowerCase())}}))`);
      }
      await act('check');
    }
    if (b.mode==='boss') {
      assert(await run("$('.ex-battle img').src===Companion.portrait()"));
      const k=b.options.findIndex(o=>o.correct===wrongBoss);
      await click('[data-choice="'+k+'"]');
      if (!wrongBoss) {
        wrongBoss=true;
        await delay(550);
        await shot('shield');
        assert(await run("!!$('.ex-shield')"));
        continue;
      }
    }
    await delay(930);
    assert.equal((await game()).solved,r.solved+1);
  }
  assert.equal(seen.size,3);
  assert.equal(r.solved,24);
  assert.equal(r.items.filter(i=>!i.correct).length,2);
  assert.equal(await run("storage.get('sm_daily_exam_v1',{}).rated.length"),24);
  assert(await run("dayPlan.entries.every(e=>e.status!=='pending')"));
  await shot('result');
  await act('retry');
  await delay(150);
  assert.equal((await game()).items.length,2);
  await act('pause');
  for(const mode of ['boss','match','repair']) {
    await click('[data-mode='+mode+']');
    await act('restart');
    await delay(180);
    const current=await game();
    assert.equal(current.items.length,24);
    assert(current.items.every(i=>i.mode===mode));
    if (mode==='boss') {
      const b=current.board;
      await click('[data-choice="'+b.options.findIndex(o=>o.correct)+'"]');
      await delay(650);
      assert.equal((await game()).delta,0);
    }
    await act('pause');
  }
  await run("savedIds.delete('lucid');renderCounts()");
  assert.equal(await game(),undefined);
  assert.equal(await run('dayPlan.entries.length'),23);
  assert.deepEqual(errors,[]);
  console.log('EXAM_DESKTOP_OK',packaged?'packaged':'development');
  app.exit(0);
}).catch(e=>{console.error(e,errors);app.exit(1);});
