
const $ = selector => document.querySelector(selector);
const macLookup = window.desktop?.platform === 'darwin';
if (macLookup) $('#keys').textContent = '← → 切换单词　·　Cmd + Enter 确认　·　Esc 关闭';
let current = null, requestNumber = 0, userEdited = false, received = false, saving = false;
let batch, index = 0, choice, highlighted, zoom = 1, complete = false;
const marks = [], chips = [], remembered = new Map();
const plain = text => String(text || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
const firstLine = text => String(text || '').split(/\n/)[0].slice(0, 36);
const selected = () => batch?.tokens[index];
const isSaved = () => selected()?.state === 'saved';
function makeButton(label, callback, className = '') {
  const button = document.createElement('button');
  button.type = 'button'; button.textContent = label; button.className = className;
  button.addEventListener('click', callback);
  return button;
}
function resetResult() {
  requestNumber++;
  current = null;
  $('#result').hidden = true;
  $('#similar').hidden = true;
  $('#suggestions').hidden = true;
  $('#status').textContent = '';
}
function setLocked(locked) {
  $('#term').readOnly = locked;
  $('#searchButton').disabled = locked;
  $('#save').disabled = locked;
  $('#skip').disabled = locked;
  $('#similar').disabled = locked;
  $('#meaning').readOnly = locked || Boolean(current?.found);
  for (const button of document.querySelectorAll('#choices button,#suggestionList button')) button.disabled = locked;
}
function setZoom(value) {
  zoom = Math.min(5,Math.max(1,value));
  $('#canvas').style.width = zoom * 100 + '%';
  $('#smaller').disabled = zoom <= 1;
  $('#larger').disabled = zoom >= 5;
  placePin(true);
}
function bringIntoView(view, x, y, width, height) {
  if (x < view.scrollLeft + 6 || x + width > view.scrollLeft + view.clientWidth - 6) {
    view.scrollLeft = Math.max(0, x - (view.clientWidth-width)/2);
  }
  if (y < view.scrollTop + 4 || y + height > view.scrollTop + view.clientHeight - 4) {
    view.scrollTop = Math.max(0, y - (view.clientHeight-height)/2);
  }
}
function placePin(scroll = false) {
  if (complete || !choice || !batch || !$('#snapshot').naturalWidth) return;
  const pin = $('#pin'), picture = $('#picture'), view = $('#viewport');
  const token = batch.tokens[choice.first];
  const span = choice.end === choice.first ? String(choice.first+1) : (choice.first+1) + '–' + (choice.end+1);
  const term = current?.word || choice.key;
  const meaning = firstLine(current?.meaning);
  pin.textContent = '第 ' + span + ' 词 · ' + term + (meaning ? '  ' + meaning : '');
  pin.hidden = false;
  const x = picture.offsetLeft + token.x * picture.clientWidth;
  const y = picture.offsetTop + token.y * picture.clientHeight;
  const width = token.width * picture.clientWidth;
  pin.style.maxWidth = Math.max(80,view.clientWidth-22) + 'px';
  const pinX = Math.max(6,Math.min(x + width/2 - pin.offsetWidth/2, $('#canvas').clientWidth - pin.offsetWidth - 6));
  const pinY = y - pin.offsetHeight - 7;
  pin.style.left = pinX + 'px'; pin.style.top = pinY + 'px';
  if (scroll) bringIntoView(view,pinX,pinY,pin.offsetWidth,pin.offsetHeight+12+token.height*picture.clientHeight);
}
function paintMarker(pos, active) {
  const token = batch.tokens[pos];
  const prefix = token.state === 'saved' ? '✓ ' : token.state === 'skipped' ? '↷ ' : '';
  chips[pos].firstChild.textContent = prefix + (pos+1);
  const title = `第 ${pos+1} 词 · ${token.text}` + (token.state === 'saved' ? ' → ' + token.choice.key : token.state === 'skipped' ? ' · 已跳过' : '');
  for (const item of [chips[pos],marks[pos]]) {
    item.dataset.state=token.state;
    item.classList.toggle('active',active);
    item.setAttribute('aria-pressed',String(active));
    item.title=title;
  }
}
function markChoice() {
  if (!batch) return;
  const {pending,saved,skipped} = batch.counts();
  const total = batch.tokens.length;
  $('#progressBar').max = total;
  $('#progressBar').value = total-pending;
  $('#progressText').textContent = `已处理 ${total-pending} / ${total} 词`;
  $('#summaryLine').textContent = `待确认 ${pending} 词　·　已收录 ${saved} 项　·　跳过 ${skipped} 词`;
  $('#step').textContent = `第 ${index+1} / ${total} 词`;
  $('#resume').hidden = !isSaved();
  $('#skip').hidden = isSaved();
  $('#resume').textContent = pending ? '继续确认' : '查看总结';
  $('#previous').disabled = index === 0;
  $('#next').disabled = index === total-1;
  if (highlighted) {
    for (let pos=highlighted.first;pos<=highlighted.end;pos++) paintMarker(pos,false);
  }
  highlighted = complete ? null : choice;
  if (complete) { $('#pin').hidden=true; return; }
  for (let pos=choice.first;pos<=choice.end;pos++) paintMarker(pos,true);
  const strip = $('#wordStrip'), chip = chips[index];
  const delta=chip.getBoundingClientRect().top-strip.getBoundingClientRect().top;
  if (delta<0 || delta+chip.offsetHeight>strip.clientHeight) strip.scrollTop += delta - 8;
  placePin(true);
}
function renderSuggestions(items) {
  const list = $('#suggestionList');
  list.replaceChildren();
  for (const text of items) {
    list.append(makeButton(text, () => {
      if (saving || isSaved()) return;
      userEdited=true;
      $('#term').value=text;
      searchTerm();
    }));
  }
  $('#suggestions').hidden = !items.length || isSaved();
}
async function searchTerm() {
  const term = plain($('#term').value);
  $('#term').value=term;
  resetResult();
  if (!term) { $('#status').textContent='请输入英文单词或词组。'; return; }
  const request = requestNumber;
  if (batch) {
    choice={...choice,key:term};
    if (!isSaved()) selected().preferred = choice;
    $('#choicePanel').hidden = isSaved() || ($('#choices').children.length<2 && term.toLowerCase()===selected().text.toLowerCase());
    $('#choicePanel p').textContent = $('#choices').children.length<2 ? '点击原词可还原识别结果' : '找到短语，也可只选当前单词';
    for (const button of $('#choices').children) button.setAttribute('aria-pressed',String(button.textContent.toLowerCase()===term.toLowerCase()));
    markChoice();
  }
  $('#status').textContent='正在查询本地词库…';
  try {
    const result=await window.desktop.queryDictionary(term);
    if (request!==requestNumber) return;
    current={...result,term};
    $('#resultWord').textContent=result.word || term;
    $('#phonetic').textContent=result.phonetic || '';
    $('#meaning').value=result.meaning || selected()?.draft?.[term] || '';
    $('#source').textContent=result.found ? '（本地词库）' : '（可手动填写）';
    $('#similar').hidden = !batch || isSaved() || !result.found || !/^[a-z]{4,30}$/i.test(term);
    const already = result.alreadySaved || remembered.has(term.toLowerCase());
    $('#status').textContent=isSaved() ? '本次已处理，点击编号可切换到其他词。' :
      !result.found ? '未找到释义，可选择相近拼写或手动补充。' :
      already ? '已在我的词库中，不会重复添加。' :
      batch && choice.end>choice.first ? `短语覆盖第 ${choice.first+1}–${choice.end+1} 词，确认后将作为一项保存。` : '';
    renderSuggestions(Array.isArray(result.suggestions)?result.suggestions:[]);
    $('#result').hidden=false;
    $('#save').textContent=isSaved() ? '✓ 已收录' : !batch ? '♡ 加入我的单词表' :
      already && result.found ? '已在词库 · 继续 →' : batch.counts().pending === choice.end-choice.first+1 ? '加入词库并完成 ✓' : '加入词库并继续 →';
    setLocked(isSaved());
    if (batch) {
      $('#result .hint').textContent='核对后再确认，可随时点选截图中的其他单词。';
      placePin(true);
    }
  } catch(error) {
    if (request===requestNumber) $('#status').textContent='查询失败：'+error.message;
  }
}
function choose(option) {
  if (saving) return;
  choice={...option};
  $('#term').value=choice.key;
  $('#term').readOnly=false;
  searchTerm();
}
function visit(pos) {
  if (!batch || saving || !batch.tokens[pos]) return;
  Pronunciation.cancel();
  index=pos;
  const token=selected();
  if (token.state==='skipped') {token.state='pending';delete token.choice;}
  complete=false;
  $('#finished').hidden=true;
  $('#stepping').hidden=false;
  $('#search').hidden=false;
  $('#inspector').scrollTop=0;
  const options=batch.options(pos);
  $('#choicePanel').hidden=options.length<2;
  $('#choices').replaceChildren(...options.map(option=>makeButton(option.key,()=>choose(option))));
  setLocked(isSaved());
  const prior=token.preferred;
  choose(!isSaved() && prior && options.some(o=>o.end===prior.end) ? prior : options[0]);
}
function advance(next) {
  if (next>=0) return visit(next);
  complete=true;
  resetResult();
  $('#stepping').hidden=true;
  $('#search').hidden=true;
  $('#finished').hidden=false;
  const {saved,skipped}=batch.counts();
  $('#report').textContent=`已处理 ${batch.tokens.length} 个词位，收录 ${saved} 个不同的单词或短语，跳过 ${skipped} 个词。`;
  $('#revisit').hidden=!skipped;
  markChoice();
}
function buildMarkers() {
  const strip=document.createDocumentFragment(), layer=document.createDocumentFragment();
  for (const token of batch.tokens) {
    const pos=token.index;
    const jump=()=>visit(pos);
    const mark=makeButton('',jump);
    mark.tabIndex=-1;
    mark.setAttribute('aria-label',`第 ${pos+1} 词 ${token.text}`);
    Object.assign(mark.style,{left:token.x*100+'%',top:token.y*100+'%',width:token.width*100+'%',height:token.height*100+'%'});
    const chip=makeButton('',jump);
    chip.append(document.createElement('small'),document.createTextNode(token.text));
    chip.dataset.phrase=String(token.choices.length>0);
    marks.push(mark); chips.push(chip);
    paintMarker(pos,false);
    layer.append(mark); strip.append(chip);
  }
  $('#marks').replaceChildren(layer);
  $('#wordStrip').replaceChildren(strip);
}
async function openBatch(result) {
  userEdited=true;
  resetResult();
  document.body.classList.add('batch');
  $('#heading').textContent='截图取词';
  $('#context').hidden=false;
  $('#progress').hidden=false;
  $('#keys').hidden=false;
  $('#queueTitle').textContent='识别顺序 · '+result.words.length+' 词';
  $('#snapshot').onload=()=>{setZoom(1);};
  $('#snapshot').src=result.image;
  $('#status').textContent='正在匹配本地短语…';
  setLocked(true);
  let response;
  try {response=await window.desktop.lookupPhrases();}
  catch {response={matches:[],partial:true};}
  const warnings=[];
  if (result.truncated) warnings.push(`超过 ${CaptureBatch.limit} 词，本次先处理前 ${CaptureBatch.limit} 词。请再框选剩余部分。`);
  if (response.partial) warnings.push('部分短语未能匹配，仍可逐词查找或输入短语。');
  $('#batchWarning').textContent=warnings.join(' ');
  $('#batchWarning').hidden=!warnings.length;
  batch=CaptureBatch.queue(result.words,response.matches);
  buildMarkers();
  new ResizeObserver(()=>{if (!complete) placePin(false);}).observe($('#picture'));
  visit(0);
}
function useOcr(result) {
  if (userEdited || received) return;
  if (result.words?.length && result.image) { received=true;openBatch(result);return; }
  if (result.text) {received=true; $('#term').value=plain(result.text); searchTerm();}
  else {$('#status').textContent=result.status || '未识别到文字，请直接输入英文。';$('#term').placeholder='输入英文单词或词组';}
}
$('#term').addEventListener('input',()=>{
  userEdited=true;resetResult();$('#status').textContent='按查询查看词义。';
});
$('#meaning').addEventListener('input',()=>{
  if (!batch || !current || current.found) return;
  const draft=selected().draft??=Object.create(null);
  draft[current.term]=$('#meaning').value;
});
$('#search').addEventListener('submit',event=>{
  event.preventDefault(); if (saving || isSaved()) return;
  userEdited=true;searchTerm();
});
$('#save').addEventListener('click',async()=>{
  if (!current || saving || isSaved()) return;
  const meaning=$('#meaning').value.trim();
  if (!meaning) {$('#status').textContent='请先填写中文释义。';$('#meaning').focus();return;}
  saving=true;setLocked(true);
  const key=current.term.toLowerCase();
  try {
    const result= batch && (remembered.has(key) || (current.alreadySaved && current.found)) ?
      {message:'已在我的词库中。'} : await window.desktop.saveLookup({...current,meaning});
    saving=false;
    if (!batch) {
      $('#status').textContent=result.message;$('#save').textContent='✓ 已加入我的单词表';
      setLocked(false);$('#save').disabled=true;return;
    }
    remembered.set(key,meaning);
    advance(batch.finish(choice,'saved'));
  } catch(error) {
    saving=false;setLocked(false);$('#status').textContent='保存失败：'+error.message;
  }
});
$('#similar').onclick=async()=>{
  if (!current || saving || isSaved()) return;
  const request=requestNumber;
  $('#similar').disabled=true;
  try {
    const items=await window.desktop.similarLookup(current.term);
    if (request!==requestNumber || saving) return;
    renderSuggestions(items);
    if (!items.length) $('#status').textContent='没有更相近的拼写，也可以直接编辑英文。';
  } catch {
    if (request===requestNumber) $('#status').textContent='未能查询相近拼写，请重试。';
  } finally {
    if (request===requestNumber && !saving) $('#similar').disabled=false;
  }
};
$('#resume').onclick=()=>advance(batch.next(index));
$('#skip').onclick=()=>{
  if (!saving && batch && !isSaved()) advance(batch.finish({first:index,end:index,key:selected().text},'skipped'));
};
$('#previous').onclick=()=>visit(index-1);
$('#next').onclick=()=>visit(index+1);
$('#revisit').onclick=()=>visit(batch.tokens.findIndex(t=>t.state==='skipped'));
$('#smaller').onclick=()=>setZoom(zoom-0.5);
$('#larger').onclick=()=>setZoom(zoom+0.5);
$('#fit').onclick=()=>setZoom(1);
$('#close').onclick=$('#done').onclick=()=>window.desktop.closeLookup();
document.addEventListener('keydown',event=>{
  if (event.key==='Escape') return window.desktop.closeLookup();
  if (!batch || saving || complete || event.isComposing) return;
  if ((event.ctrlKey || (macLookup && event.metaKey)) && event.key==='Enter') { event.preventDefault(); if (!event.repeat) $('#save').click(); return; }
  if (event.target.closest('input,textarea,#viewport')) return;
  if (event.key==='ArrowRight') visit(index+1);
  if (event.key==='ArrowLeft') visit(index-1);
});
window.desktop.onAppTheme?.(theme => { document.documentElement.dataset.theme = theme; });
window.desktop.onOcrResult(useOcr);
window.desktop.lookupInitial().then(useOcr).catch(()=>{if (!received) $('#status').textContent='取词窗口未能连接，请重新框选。';});
