const $ = selector => document.querySelector(selector);
let current = null;
let requestNumber = 0;
let userEdited = false;
function cleanTerm(text) { return String(text || '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, ''); }
async function searchTerm() {
  const term = cleanTerm($('#term').value); $('#term').value = term; current = null; $('#result').hidden = true; $('#suggestions').hidden = true;
  if (!term) { $('#status').textContent = '请输入英文单词或词组。'; return; }
  const request = ++requestNumber; $('#status').textContent = '正在查询本地词库…';
  try {
    const result = await window.desktop.queryDictionary(term); if (request !== requestNumber) return;
    current = { ...result, term }; $('#resultWord').textContent = result.word || term; $('#phonetic').textContent = result.phonetic || '';
    $('#meaning').value = result.meaning || ''; $('#meaning').readOnly = Boolean(result.found); $('#source').textContent = result.found ? '（本地词库）' : '（可手动填写）';
    $('#status').textContent = result.found ? '' : '暂未找到词义，可手动填写中文释义后保存。';
    const suggestions = Array.isArray(result.suggestions) ? result.suggestions : []; const list = $('#suggestionList'); list.replaceChildren();
    suggestions.forEach(suggestion => { const button = document.createElement('button'); button.type = 'button'; button.textContent = suggestion; button.addEventListener('click', () => { userEdited = true; $('#term').value = suggestion; searchTerm(); }); list.append(button); });
    $('#suggestions').hidden = suggestions.length === 0;
    $('#save').disabled = false; $('#save').textContent = '♡ 加入我的单词表'; $('#result').hidden = false;
  } catch (error) { if (request === requestNumber) $('#status').textContent = `查询失败：${error.message}`; }
}
function useOcr(result) {
  if (userEdited) return;
  if (result.text) { $('#term').value = cleanTerm(result.text); searchTerm(); }
  else { $('#status').textContent = result.status || '未识别到文字，请直接输入英文。'; $('#term').placeholder = '输入英文单词或词组'; }
}
$('#term').addEventListener('input', () => { userEdited = true; requestNumber++; current = null; $('#result').hidden = true; $('#suggestions').hidden = true; $('#status').textContent = '按查询查看词义。'; });
$('#search').addEventListener('submit', event => { event.preventDefault(); userEdited = true; searchTerm(); });
$('#save').addEventListener('click', async () => {
  if (!current) return;
  const meaning = $('#meaning').value.trim(); if (!meaning) { $('#status').textContent = '请先填写中文释义。'; $('#meaning').focus(); return; }
  $('#save').disabled = true;
  try { const result = await window.desktop.saveLookup({ ...current, meaning }); $('#status').textContent = result.message; $('#save').textContent = '✓ 已加入我的单词表'; }
  catch (error) { $('#status').textContent = `保存失败：${error.message}`; $('#save').disabled = false; }
});
$('#close').addEventListener('click', () => window.desktop.closeLookup());
document.addEventListener('keydown', event => { if (event.key === 'Escape') window.desktop.closeLookup(); });
window.desktop.onOcrResult(useOcr);
window.desktop.lookupInitial().then(useOcr).catch(() => { $('#status').textContent = '取词窗口未能连接，请重新框选。'; });
