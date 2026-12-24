// Run on a temporary profile so both the initial empty view and saved preferences can be checked.
const {app, BrowserWindow} = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const packaged = process.argv.includes('--packaged');
const source = packaged ? path.join(root, 'release-' + require('../package.json').version, 'win-unpacked/resources/app.asar') : root;
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'sm-night-')));
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor','1');
const delay = ms=>new Promise(resolve=>setTimeout(resolve,ms));
const errors = [];
setTimeout(()=>{console.error('Timeout',errors);app.exit(1);},60000);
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
    if (name.startsWith('christmas')) {
      assert(await run("document.documentElement.dataset.theme==='christmas'"));
      // The off-screen compositor can retain the previous palette for a frame.
      for (let i=0;i<4;i++) {web.invalidate();await web.capturePage();await delay(230);}
    }
    await delay(390);
    web.invalidate(); await web.capturePage(); await delay(210);
    const pic = await web.capturePage();
    fs.writeFileSync(path.join(__dirname,'night-'+name+'.png'),pic.toPNG());
  };
  await load();
  assert.equal(await run("$('.brand-icon').naturalWidth"),512);
  await run("const skyTest = new Image(); skyTest.src='assets/starry-night.png'; skyTest.decode()");
  await run("Promise.all(['snow-globe','holiday-lights','santas-sleigh','snowflakes'].map(name=>{const img=new Image();img.src='assets/'+name+'.svg';return img.decode();})).then(()=>true)");
  async function verifySleigh() {
    assert(await run(`(()=>{
      const s=$('.holiday-sleigh').getBoundingClientRect();
      return s.width>90 && s.top>=0 && s.left>=$('#pageTitle').getBoundingClientRect().right &&
        s.right<=$('.top-actions').getBoundingClientRect().left &&
        s.bottom<=$('.progress-row').getBoundingClientRect().top;
    })()`),'Holiday art must fit between the title and actions');
  }
  await click('[data-view=settings]');
  for(const theme of ['christmas','soda','tech','dream','starry']){
    await click('[data-theme-choice='+theme+']');
    assert.equal(await run("document.documentElement.dataset.theme"),theme);
    assert.equal(await run("getComputedStyle($('.meaning-orbit')).backgroundImage.includes('snow-globe.svg')"),theme==='christmas');
    assert.equal(await run("getComputedStyle($('.sidebar')).backgroundImage.includes('snowflakes.svg') && !!$('.holiday-sleigh').offsetWidth"),theme==='christmas');
    assert.equal(await run("getComputedStyle($('#companion')).backgroundImage.includes('repeating-linear-gradient')"),theme==='christmas');
    if (theme==='christmas') {
      await run("$('.theme-grid').scrollIntoView({block:'center'})");
      await shot('christmas-settings');
      assert(await run("document.querySelectorAll('.theme-choice[aria-pressed=true]').length===1 && document.documentElement.scrollWidth<=innerWidth"));
      await load();
      assert.equal(await run("document.documentElement.dataset.theme"),theme);
      await shot('christmas-empty');
      await click('[data-view=settings]');
    }
  }
  assert(await run("matchMedia('(prefers-reduced-motion: reduce)').matches || getComputedStyle($('.open-eye')).animationName==='blink'"));
  await delay(400);
  await shot('settings');
  await click('[data-view=learn]');
  await shot('empty');
  await click('#patBuddy');
  assert.equal(await run("$('#companion').dataset.mood"),'pat');
  await click('#feedBuddy');
  assert.equal(await run("$('#companion').dataset.mood"),'snack');
  assert.equal(await run("personalWords().length"),0);
  await click('#restBuddy');
  await run("storage.set('sm_saved_ids',['lucid','ephemeral','candid','mitigate','resilient']);");
  await load();
  assert(await run("$('#companion').dataset.mood==='sleep' && $('#feedBuddy').disabled && document.documentElement.dataset.theme==='starry'"));
  await click('#patBuddy');
  assert(await run("!$('#feedBuddy').disabled && $('#companion').dataset.mood==='cheer'"));
  await run("$('#companion').dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:60,clientY:450}))");
  for(let i=0;i<10;i++){
    web.invalidate(); await web.capturePage(); await delay(80);
    if(await run("!!$('.face').style.getPropertyValue('--look-x')")) break;
  }
  assert(await run("matchMedia('(prefers-reduced-motion: reduce)').matches || !!$('.face').style.getPropertyValue('--look-x')"));
  await run("$('#companion').dispatchEvent(new PointerEvent('pointerleave'))");
  await delay(3100);
  await shot('learn');
  await run("applyTheme('christmas')");
  await shot('christmas-learn');
  await verifySleigh();
  assert(await run(`['companion','recallPanel'].every(id=>{
    const trim=getComputedStyle(document.getElementById(id),'::after');
    return trim.borderTopStyle==='dashed' && trim.pointerEvents==='none';
  })`));
  assert(await run("$('#wordPronounce').getBoundingClientRect().right<$('.meaning-orbit').getBoundingClientRect().left"));
  assert(await run("parseFloat(getComputedStyle($('#wordCard'),'::before').height)<$('#cardStars').getBoundingClientRect().top-$('#wordCard').getBoundingClientRect().top"));
  await run("applyTheme('starry')");
  await click('#revealButton');
  await run("jumpTo('wordCard')");
  await shot('details');
  await click('#startQuiz');
  await delay(150);
  await run("gradeQuiz(quizSession.questions[0].options.findIndex(o=>o.correct))");
  assert(await run("$('#companion').dataset.mood==='cheer' && starsFor(quizSession.questions[0].word.id)===1"));
  await shot('quiz');
  await click('#nextQuiz');
  await run("gradeQuiz(quizSession.questions[1].options.findIndex(o=>!o.correct))");
  assert(await run("$('#companion').dataset.mood==='think'"));
  await click('#restBuddy');
  await click('#nextQuiz');
  await run("gradeQuiz(quizSession.questions[2].options.findIndex(o=>o.correct))");
  assert(await run("$('#companion').dataset.mood==='sleep'"));
  for (const view of ['library','plan','add','chat','dictionary']) {
    await click('[data-view='+view+']');
    await shot(view);
  }
  await click('#restBuddy');
  await click('[data-view=learn]');
  await click('#revealButton');
  win.setContentSize(900,650);
  await delay(280);
  await shot('compact');
  await run("applyTheme('christmas')");
  await shot('christmas-compact');
  await verifySleigh();
  assert(await run("document.documentElement.scrollWidth<=innerWidth && $('#companion').getBoundingClientRect().bottom<=innerHeight"));
  assert.deepEqual(errors,[]);
  console.log('NIGHT_DESKTOP_OK',packaged?'packaged':'development');
  app.exit(0);
}).catch(e=>{console.error(e,errors);app.exit(1);});
