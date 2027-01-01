const seedWords = [
  { id: 'lucid', word: 'lucid', partOfSpeech: 'adjective', phonetic: '/ˈluːsɪd/', meaning: '清晰的，易懂的；神志清醒的', root: 'luc / light（光）+ -id（具有…性质）', hook: '像一束光穿过晨雾：清楚、明亮、毫不含糊。', synonyms: ['clear', 'coherent', 'rational'], antonyms: ['vague', 'confused', 'obscure'], forms: 'lucidly adv.　lucidity n.', phrases: 'a lucid explanation · lucid dream', example: '“Her lucid explanation turned a difficult idea into something everyone could grasp.”', translation: '她清晰的解释让每个人都理解了这个难题。' },
  { id: 'ephemeral', word: 'ephemeral', partOfSpeech: 'adjective', phonetic: '/ɪˈfemərəl/', meaning: '短暂的，转瞬即逝的', root: 'epi-（在…之上）+ hemer（日）', hook: '只活一天的花，提醒你瞬间也值得认真看。', synonyms: ['fleeting', 'transient', 'brief'], antonyms: ['enduring', 'permanent'], forms: 'ephemerally adv.　ephemerality n.', phrases: 'ephemeral beauty · an ephemeral trend', example: '“The joy of a sunset is ephemeral, which is why we stop to watch it.”', translation: '日落的喜悦短暂，因此我们才会停下来看它。' },
  { id: 'candid', word: 'candid', partOfSpeech: 'adjective', phonetic: '/ˈkændɪd/', meaning: '坦率的，直言不讳的；抓拍的', root: 'cand / white（纯白、真诚）', hook: '一颗不打柔光的心：白白亮亮，坦坦荡荡。', synonyms: ['frank', 'honest', 'forthright'], antonyms: ['evasive', 'guarded'], forms: 'candidly adv.　candor n.', phrases: 'a candid conversation · candid photo', example: '“Her candid feedback helped the team improve the project.”', translation: '她坦诚的反馈帮助团队改进了项目。' },
  { id: 'mitigate', word: 'mitigate', partOfSpeech: 'verb', phonetic: '/ˈmɪtɪɡeɪt/', meaning: '减轻，缓和', root: 'mitis / mild（温和的）', hook: '把猛烈的风，调成一阵温和的微风。', synonyms: ['alleviate', 'ease', 'lessen'], antonyms: ['aggravate', 'intensify'], forms: 'mitigated · mitigating · mitigation n.', phrases: 'mitigate a risk · mitigate the effects', example: '“Planting more trees can mitigate the effects of urban heat.”', translation: '多种树能缓解城市热岛效应。' },
  { id: 'resilient', word: 'resilient', partOfSpeech: 'adjective', phonetic: '/rɪˈzɪliənt/', meaning: '有韧性的；能迅速恢复的', root: 're-（回）+ salire（跳跃）', hook: '被按下去，却总会弹回来。', synonyms: ['adaptable', 'tough', 'elastic'], antonyms: ['fragile', 'vulnerable'], forms: 'resilience n.　resiliently adv.', phrases: 'a resilient community · remain resilient', example: '“Children are often remarkably resilient after a setback.”', translation: '孩子们在挫折后往往表现出惊人的复原力。' }
];

const storageKey = key => typeof Account === 'undefined' ? key : Account.key(key);
const storage = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(storageKey(key))) ?? fallback; } catch { return fallback; } },
  set(key, value) {
    localStorage.setItem(storageKey(key), JSON.stringify(value));
    if (typeof Account !== 'undefined') Account.changed?.(key);
  }
};
let customWords = storage.get('sm_custom_words', []);
let savedIds = new Set(storage.get('sm_saved_ids', []));
let schedule = storage.get('sm_schedule', null) || Object.fromEntries(storage.get('sm_review_ids', []).map(id => [id, 0]));
let todayKey = new Date().toLocaleDateString('en-CA');
let activity = storage.get('sm_activity', {});
let activeFilter = 'all';
let libraryPage = 0;
const pageSize = 40;
const seedKeys = new Set(seedWords.map(word => word.word.toLowerCase()));
const satWords = (globalThis.SAT_WORDS || []).filter(word => !seedKeys.has(word.word.toLowerCase()));
let cachedCustomWords = null;
let cachedAllWords = [];
const difficultyCache = new Map();
const satKeys = new Set((globalThis.SAT_WORDS || []).map(word => word.word.toLowerCase()));

const $ = (selector) => document.querySelector(selector);
const allWords = () => { if (cachedCustomWords !== customWords) { cachedCustomWords = customWords; cachedAllWords = [...seedWords, ...customWords, ...satWords]; } return cachedAllWords; };
const personalWords = () => { const ids = new Set(customWords.map(word => word.id)); return allWords().filter(word => ids.has(word.id) || savedIds.has(word.id)); };
const currentWord = () => todayWords.find(word => word.id === cardId);
const wordSenses = (word) => Array.isArray(word.senses) && word.senses.length ? word.senses : [{ partOfSpeech: word.partOfSpeech || '', meaning: word.meaning || '' }];
const senseMeanings = (word) => wordSenses(word).map(sense => word.senses?.length ? `${sense.partOfSpeech}：${sense.meaning}` : sense.meaning).join('\n');
const hasWordMeaning = (word) => wordSenses(word).some(sense => Boolean(providedText(sense.meaning)));
const senseParts = (word) => [...new Set(wordSenses(word).map(sense => sense.partOfSpeech).filter(Boolean))].join(' / ');
const tagHtml = items => items?.length ? items.map(item => `<button type="button" class="tag related-word" data-related-word="${escapeHtml(item)}" title="查看 ${escapeHtml(item)} 的词条">${escapeHtml(item)}</button>`).join('') : '<span class="relation-empty">资料暂无</span>';
const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
const dateLabel = () => new Intl.DateTimeFormat('en-US', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date()).toUpperCase();

function renderCurrentWord() {
  const word = currentWord();
  if (!word) return;
  const index = todayWords.indexOf(word);
  const entry = activeGroup.entries[index];
  $('#wordIndex').textContent = `WORD NO. ${String(index + 1).padStart(2, '0')}　·　${statusLabel(entry)}`;
  $('#wordName').textContent = word.word;
  $('#cardStars').innerHTML = starMeter(word.id);
  $('#wordName').classList.toggle('long-word', word.word.length > 11);
  $('#wordPhonetic').innerHTML = `${escapeHtml(word.phonetic || '音标待补充')} <span>·</span> <em>${escapeHtml(senseParts(word))}</em>`;
  $('#editMemoryHook').dataset.editHook = word.id;
  $('#wordMeaning').textContent = hasWordMeaning(word) ? senseMeanings(word) : '暂无中文释义';
  $('#wordRoot').textContent = word.root || '待补充';
  const relations = Study.relationLists(word);
  $('#wordSynonyms').innerHTML = tagHtml(relations.synonyms);
  $('#wordAntonyms').innerHTML = tagHtml(relations.antonyms);
  $('#wordForms').textContent = word.forms || '待补充';
  $('#wordPhrases').textContent = word.phrases || '待补充';
  $('#wordEnglish').textContent = word.englishDefinition || ''; $('#wordEnglishSection').hidden = !word.englishDefinition;
  $('#wordExample').innerHTML = `${escapeHtml(word.example || '例句待补充。')} <small>${escapeHtml(word.translation || '')}</small>`;
  $('#saveWord').classList.toggle('saved', savedIds.has(word.id));
  $('#saveWord').innerHTML = `<span>${savedIds.has(word.id) ? '♥' : '♧'}</span> ${savedIds.has(word.id) ? '已保存' : '保存这个词'}`;
  $('#wordCard').classList.remove('revealed');
  $('#wordDetails').inert = true;
  $('#revealButton').querySelector('span').textContent = (globalThis.desktop?.mobile ? '轻点展开' : '按住空格');
  renderWordDifficulty(word);
}

const rarityNames = { common: '常用', uncommon: '少见', rare: '罕见', unranked: '绝无仅有*' };
function difficultyTags(row, word = '') {
  const tags = [rarityNames[row?.rarity] || '词频未知'];
  if (row?.sat || satKeys.has(word.toLowerCase())) tags.push('SAT');
  return tags;
}
function renderWordDifficulty(word) {
  const target = $('#wordDifficulty'), key = word.word.toLowerCase();
  const show = row => {
    target.innerHTML = difficultyTags(row, word.word).map(tag => `<span>${escapeHtml(tag)}</span>`).join('');
    if (row?.definition && !word.englishDefinition) { $('#wordEnglish').textContent = row.definition; $('#wordEnglishSection').hidden = false; }
    if (row?.exchange && !providedText(word.forms)) $('#wordForms').textContent = formatDictionaryForms(row.exchange);
    if (row?.phonetic && !word.phonetic) $('#wordPhonetic').innerHTML = `${escapeHtml('/' + row.phonetic + '/')} <span>·</span> <em>${escapeHtml(senseParts(word))}</em>`;
    if (row?.translation && !hasWordMeaning(word)) $('#wordMeaning').textContent = row.translation;
    $('#memoryHook').textContent = memoryHookFor(word, row) || hookPrompt;
    if (!word.root && row?.roots?.length) $('#wordRoot').textContent = rootsText(row.roots);
    const relations = Study.relationLists(word, row);
    $('#wordSynonyms').innerHTML = tagHtml(relations.synonyms);
    $('#wordAntonyms').innerHTML = tagHtml(relations.antonyms);
    if (!word.phrases && row?.satExtra?.phrases) $('#wordPhrases').textContent = row.satExtra.phrases;
    if (!word.example && (row?.satExtra?.example || row?.wordnetSenses?.some(sense => sense.examples?.length))) {
      const sentence = row?.satExtra?.example || row.wordnetSenses.find(sense => sense.examples?.length).examples[0];
      const note = row?.satExtra?.example ? row.satExtra.translation || '' : 'WordNet 义项例句，可能使用同义词。';
      $('#wordExample').innerHTML = `${escapeHtml(sentence)} <small>${escapeHtml(note)}</small>`;
    }
  };
  show(difficultyCache.get(key) || word);
  if (!difficultyCache.has(key) && window.desktop?.exactLargeDictionary) {
    studyReference(word.word).then(row => { if (currentWord()?.id === word.id) show(row || word); });
  }
}

function renderProgress() {
  const total = dayPlan.entries.length, done = dayPlan.entries.filter(item => item.status === 'done').length;
  const fresh = dayPlan.entries.filter(e => !e.review);
  const reviews = dayPlan.entries.filter(e => e.review);
  const focus = WordGroups.get(dayPlan.focusGroup);
  $('#missionText').textContent = focus ? `${focus.name} ${done} / ${total}　·　词组学习` : `新词 ${doneCount(fresh)} / ${fresh.length}　复习 ${doneCount(reviews)} / ${reviews.length}`;
  $('#missionProgress').style.width = `${total ? done / total * 100 : 0}%`;
  $('#reviewBadge').textContent = total - done;
  $('#planShortcut').textContent = focus ? `计划 · ${focus.name}` : `计划 · ${dailyGoal} 新词`;
  let streak = 0; const date = new Date();
  if (!activity[date.toLocaleDateString('en-CA')]) date.setDate(date.getDate() - 1);
  while (activity[date.toLocaleDateString('en-CA')]) { streak++; date.setDate(date.getDate() - 1); }
  $('#streakCount').textContent = String(streak).padStart(2, '0');
}

// Study metadata is keyed by the personal entry ID. This also covers saved SAT
// words without changing the shared dictionary or duplicating its entries.
const wordProgress = new Map(Object.entries(storage.get('sm_word_progress', {})));
const hookPrompt = '为它写下一句属于你的记忆钩子。';
function defaultHook(word, row = difficultyCache.get(Study.key(word.word))) {
  return providedText(word.hook) || providedText(row?.satExtra?.hook);
}

function memoryHookFor(word, row) {
  return wordProgress.get(word.id)?.memoryHook || defaultHook(word, row);
}

function hookButton(word) {
  return `<button type="button" class="hook-edit" data-edit-hook="${escapeHtml(word.id)}" aria-haspopup="dialog" aria-label="编辑 ${escapeHtml(word.word)} 的记忆钩子">编辑记忆钩子</button>`;
}

function hookDetails(word, row) {
  return `<div class="hook-details"><strong>记忆钩子</strong>${hookButton(word)}
    <p data-hook-text="${escapeHtml(word.id)}">${escapeHtml(memoryHookFor(word, row) || hookPrompt)}</p></div>`;
}

// Keep a personal override alongside the word's progress. Preserve the original
// hint for reset, including hints loaded later from the offline dictionary.
function saveMemoryHook(word, value) {
  const previous = wordProgress.get(word.id);
  if (!previous) throw new Error('这个词已不在我的词库中。');
  const progress = { ...previous };
  const text = value.trim();
  if (text && text !== defaultHook(word)) progress.memoryHook = text;
  else delete progress.memoryHook;
  storage.set('sm_word_progress', { ...Object.fromEntries(wordProgress), [word.id]: progress });
  wordProgress.set(word.id, progress);
}

function initHookEditor() {
  const dialog = $('#hookDialog'), input = $('#hookInput'), error = $('#hookError');
  let word, edited;
  input.addEventListener('input', () => { edited = true; });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-edit-hook]');
    if (!button || dialog.open) return;
    word = personalWords().find(item => item.id === button.dataset.editHook);
    if (!word) return;
    $('#hookWord').textContent = word.word;
    $('#hookMeaning').textContent = senseMeanings(word);
    error.hidden = true;
    edited = false;
    input.value = memoryHookFor(word);
    dialog.showModal();
    input.focus();
    input.select();
    const editing = word;
    if (!defaultHook(word)) studyReference(word.word).then(row => {
      if (dialog.open && word === editing && !edited && !input.value && row) {
        input.value = defaultHook(word, row);
        input.select();
      }
    });
  });
  $('#cancelHook').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    word = null;
    input.value = '';
  });
  $('#resetHook').onclick = () => {
    edited = false;
    input.value = defaultHook(word);
    input.focus();
    input.select();
  };
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault();
      $('#hookForm').requestSubmit();
    }
  });
  $('#hookForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!word) return;
    if (!wordProgress.has(word.id)) {
      error.textContent = '这个词已不在我的词库中。';
      error.hidden = false;
      return;
    }
    try {
      saveMemoryHook(word, input.value);
    } catch {
      error.textContent = '保存失败。请检查本机空间后重试，输入的内容仍在这里。';
      error.hidden = false;
      return;
    }
    const text = memoryHookFor(word) || hookPrompt;
    if (currentWord()?.id === word.id) $('#memoryHook').textContent = text;
    for (const node of document.querySelectorAll('[data-hook-text]')) {
      if (node.dataset.hookText === word.id) node.textContent = text;
    }
    const changed = wordProgress.get(word.id).memoryHook;
    dialog.close();
    showToast(changed ? '记忆钩子已保存。' : '已恢复原来的提示。');
  });
}
const clampStars = value => Math.max(0, Math.min(5, Math.trunc(Number(value) || 0)));
const starsFor = id => clampStars(wordProgress.get(id)?.stars);
const memoryGroup = stars => stars === 5 ? 'mastered' : stars >= 3 ? 'learning' : 'weak';
function saveWordProgress() {
  try {
    storage.set('sm_word_progress', Object.fromEntries(wordProgress));
  } catch {
    showToast('本地空间不足，星级和添加时间暂时只能保留到本次关闭。');
  }
}

function legacyTime(word, now) {
  const direct = word.addedAt || word.createdAt;
  const recorded = typeof direct === 'string' && !/^\d+$/.test(direct) ? Date.parse(direct) : Number(direct);
  if (recorded > 0 && recorded <= now) return { addedAt: recorded };
  // Old manual/AI IDs end in the creation timestamp. Lookup IDs also have a random suffix.
  const match = String(word.id).match(/^(?:lookup:(\d{13})-[a-z0-9]+|[a-z-]+-(\d{13}))$/i);
  const created = match && Number(match[1] || match[2]);
  return created && created <= now ? { addedAt: created, estimated: true } : { addedAt: null };
}

function ensureWordProgress(words, legacy = false, now = Date.now()) {
  let changed = false;
  for (const word of words) {
    if (wordProgress.has(word.id)) continue;
    const time = legacy ? legacyTime(word, now) : { addedAt: now };
    wordProgress.set(word.id, { stars: 0, ...time });
    changed = true;
  }
  if (changed) saveWordProgress();
}

function savePersonalId(id) {
  const next = new Set(savedIds);
  next.add(id);
  storage.set('sm_saved_ids', [...next]);
  savedIds = next;
  ensureWordProgress([{ id }]);
  renderCounts();
  renderLibrary();
}

function scoreWord(id, correct) {
  const progress = wordProgress.get(id);
  if (!progress) return null;
  const before = starsFor(id);
  const after = clampStars(before + (correct ? 1 : -1));
  if (before !== after) {
    progress.stars = after;
    saveWordProgress();
    if (after===2 && before<2 && typeof StudyCircle!=='undefined') StudyCircle.learn(id);
  }
  return { before, after };
}

function starMeter(id) {
  const n = starsFor(id);
  return `<span class="memory-stars" data-stars="${n}" aria-label="记忆程度 ${n} 星，满分 5 星">
    <span class="star-glyphs" aria-hidden="true">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span><b>${n} 星</b>
  </span>`;
}

function localMinute(timestamp) {
  const d = new Date(timestamp);
  const two = value => String(value).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

function addedTimeMarkup(id) {
  const { addedAt, estimated } = wordProgress.get(id) || {};
  const fillButton = `<button type="button" data-time-id="${escapeHtml(id)}" class="fill-time">补填</button>`;
  if (!addedAt) return `<span class="added-time">添加时间未记录　${fillButton}</span>`;
  const date = new Date(addedAt);
  const stamp = localMinute(addedAt).replace('T', ' ');
  const tip = estimated ? '根据旧版词条创建时间估算' : '添加于 ' + date.toLocaleString('zh-CN', { hour12: false });
  return `<span class="added-time" title="${escapeHtml(tip)}">${estimated ? '约 ' : '添加于 '}<time datetime="${date.toISOString()}">${stamp}</time>${estimated ? ' ' + fillButton : ''}</span>`;
}

function editAddedTime(id) {
  const word = personalWords().find(item => item.id === id);
  const data = wordProgress.get(id);
  if (!word || !data) return;
  $('#addedTimeWord').textContent = word.word;
  $('#addedTimeForm').dataset.id = id;
  $('#addedTimeInput').value = data.addedAt ? localMinute(data.addedAt) : '';
  $('#addedTimeInput').max = localMinute(Date.now());
  $('#addedTimeDialog').showModal();
}

function renderCounts() {
  const words = personalWords();
  WordGroups.reconcile(words);
  syncToday(words);
  renderLibraryCounts(WordGroups.filter(words));
}

function renderLibraryCounts(words) {
  const counts = { mastered: 0, learning: 0, weak: 0 };
  for (const word of words) counts[memoryGroup(starsFor(word.id))]++;
  $('#allCount').textContent = words.length;
  for (const [group, count] of Object.entries(counts)) $('#' + group + 'Count').textContent = count;
}

function renderLibrary() {
  const query = $('#searchWords').value.trim().toLowerCase();
  const personal = personalWords();
  WordGroups.renderLibraryControls(personal);
  let words = WordGroups.filter(personal);
  renderLibraryCounts(words);
  const selectedGroup = WordGroups.selected();
  if (activeFilter !== 'all') words = words.filter(word => memoryGroup(starsFor(word.id)) === activeFilter);
  if (query) words = words.filter(word => `${word.word} ${senseMeanings(word)} ${(word.synonyms || []).join(' ')}`.toLowerCase().includes(query));
  words.sort((a, b) => (wordProgress.get(b.id)?.addedAt || 0) - (wordProgress.get(a.id)?.addedAt || 0));
  const pages = Math.max(1, Math.ceil(words.length / pageSize));
  libraryPage = Math.min(libraryPage, pages - 1);
  $('#pageInfo').textContent = `${words.length} 个单词 · ${libraryPage + 1} / ${pages} 页`;
  $('#prevPage').disabled = libraryPage === 0; $('#nextPage').disabled = libraryPage >= pages - 1;
  document.querySelectorAll('.library-tabs button').forEach(button => {
    const active = button.dataset.filter === activeFilter;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#wordTable').innerHTML = words.length ? words.slice(libraryPage * pageSize, (libraryPage + 1) * pageSize).map(word => `
    <article class="table-row" data-open-word="${escapeHtml(word.id)}">
      <div class="entry-head"><div class="spoken-line"><button class="word" title="打开词条">${escapeHtml(word.word)}</button>${Pronunciation.button(word.word)}</div>
        <span class="pos">${escapeHtml([word.phonetic, senseParts(word)].filter(Boolean).join(' · '))}</span>
      </div>
      <div class="entry-gloss"><p class="definition">${escapeHtml(senseMeanings(word) || '暂无中文释义')}</p><div class="entry-notes"><span class="due">${libraryStatus(word.id)}</span>${hookButton(word)}<button type="button" class="word-group-action" ${selectedGroup ? 'data-group-remove' : 'data-word-groups'}="${escapeHtml(word.id)}" aria-label="${selectedGroup ? '移出组 ' : '编辑分组 '}${escapeHtml(word.word)}">${selectedGroup ? '移出组' : '分组'}</button></div></div>
      <div class="entry-progress">${starMeter(word.id)}${addedTimeMarkup(word.id)}</div>
      <div class="entry-actions">
        <button class="star ${savedIds.has(word.id) ? 'saved' : ''}" data-save-id="${escapeHtml(word.id)}" aria-label="${savedIds.has(word.id) ? '取消收藏' : '收藏'} ${escapeHtml(word.word)}">${savedIds.has(word.id) ? '♥' : '♡'}</button>
        <button class="remove-word" data-remove-id="${escapeHtml(word.id)}" aria-label="删除 ${escapeHtml(word.word)}">删除</button>
      </div>
    </article>`).join('') : '<div class="empty-state">这里还没有匹配的单词。</div>';
}

function persist() {
  storage.set('sm_custom_words', customWords);
  storage.set('sm_saved_ids', [...savedIds]);
  storage.set('sm_schedule', schedule);
  storage.set('sm_activity', activity);
}

let toastTimer;
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function toggleSave(id = currentWord()?.id) {
  if (!id) return;
  if (savedIds.has(id)) {
    savedIds.delete(id);
    showToast(customWords.some(word => word.id === id) ? '已取消收藏，词条仍在我的词库。' : '已从我的词库移除，复习记录已保留。');
    persist(); renderCounts(); renderLibrary();
  } else { savePersonalId(id); showToast('已保存到我的词库。'); }
  if (currentWord()?.id === id) renderCurrentWord();
}

function requestWordRemoval(id) {
  const word = personalWords().find(item => item.id === id);
  if (!word) return;
  $('#removeWordDialog').dataset.id = id;
  $('#removeWordName').textContent = word.word;
  $('#removeWordDialog').showModal();
}

function removePersonalWord() {
  const dialog = $('#removeWordDialog');
  const id = dialog.dataset.id;
  const word = personalWords().find(item => item.id === id);
  if (!word) return dialog.close();
  customWords = customWords.filter(item => item.id !== id);
  savedIds.delete(id);
  wordProgress.delete(id);
  delete schedule[id];
  expandedWords.delete(id);
  persist();
  saveWordProgress();
  dictionaryLoaded = false;
  dictionarySequence++;
  dictionaryDetailSequence++;
  selectedDictionaryRow = null;
  renderCounts();
  renderLibrary();
  dialog.close();
  showToast('已从我的词库删除「' + word.word + '」。');
}

function showView(view) {
  Pronunciation.cancel();
  $('#soundButton').hidden = view !== 'learn';
  document.querySelectorAll('.view').forEach((item) => item.classList.toggle('active', item.id === `${view}View`));
  document.querySelectorAll('.nav-link').forEach((item) => item.classList.toggle('active', item.dataset.view === view));
  const labels = { learn: ['DAILY DOSE / ' + dateLabel(), '今日学习<span> · 记忆回环</span>'], plan: ['STUDY PLAN / ' + dateLabel(), '我的<span>学习计划</span>'], dictionary: ['WORD UNIVERSE / 词典', '在词海里，<span>发现新世界。</span>'], library: ['YOUR WORD GARDEN', '每一枚词，都是<span>你的。</span>'], add: ['MAKE IT YOURS', '收下新的<span>记忆。</span>'], chat: ['DREAM GUIDE / ASK ANYTHING', '在梦里，<span>找到答案。</span>'], settings: ['SETTINGS / 风格', '把这里，变成<span>你的模样。</span>'] };
  labels.exam = ['SUPER CHALLENGE / ' + dateLabel(), '超级<span>挑战</span>'];
  labels.circle = ['STUDY CIRCLE / ' + dateLabel(), '我的<span>学习圈</span>'];
  labels.transitions = ['SAT READING & WRITING', 'SAT <span>连接词</span>'];
  if (view==='circle' && typeof StudyCircle!=='undefined') StudyCircle.visit();
  $('#pageKicker').textContent = labels[view][0]; $('#pageTitle').innerHTML = labels[view][1];
  if (view === 'dictionary' && !dictionaryLoaded) runDictionarySearch();
  else if (view === 'dictionary' && selectedDictionaryRow) updateDictionarySaveButton();
  if (['learn', 'plan', 'exam'].includes(view)) checkStudyClock();
  if (typeof DailyExam !== 'undefined') DailyExam.onView(view);
  if (view === 'settings' && typeof Account !== 'undefined') Account.refreshImport?.();
  window.scrollTo(0, 0);
}

function setReminderLabel() {
  const reminder = storage.get('sm_reminder', null);
  $('#reminderState').textContent = reminder?.enabled ? `每天 ${reminder.time}` : '设置提醒';
  $('#reminderTime').value = reminder?.time || '20:30';
}

async function saveReminder() {
  const time = $('#reminderTime').value;
  if (!time) return;
  if (window.desktop?.setReminder) {
    try { await window.desktop.setReminder(time); }
    catch { $('#notificationNote').textContent = '请在系统设置中允许 Second Memory 发送通知。'; return; }
  } else if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  storage.set('sm_reminder', { enabled: true, time, lastPing: '' }); setReminderLabel(); $('#reminderDialog').close();
  showToast(`提醒已设为每天 ${time}。`);
}

function checkReminder() {
  const reminder = storage.get('sm_reminder', null); if (!reminder?.enabled) return;
  const now = new Date(); const time = now.toTimeString().slice(0, 5); const stamp = now.toDateString();
  if (time === reminder.time && reminder.lastPing !== stamp) {
    reminder.lastPing = stamp; storage.set('sm_reminder', reminder);
    showToast('该回来背几个 SAT 单词了。');
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Second Memory', { body: '该回来背几个 SAT 单词了。' });
  }
}

let generatedWord = null;
const previewLabels = { partOfSpeech: '词性', phonetic: '音标', meaning: '词意', root: '词根与前后缀', hook: '记忆钩子', synonyms: '同义词', antonyms: '反义词', forms: '时态与词形变化', phrases: '常用短语', example: '例句', translation: '例句翻译' };

function clearWordPreview() { generatedWord = null; $('#wordPreview').hidden = true; }

function displayWordPreview(entry) {
  $('#previewTitle').textContent = entry.word;
  const container = $('#previewFields'); container.replaceChildren();
  for (const [field, label] of Object.entries(previewLabels)) {
    const item = document.createElement('div'); const heading = document.createElement('label'); const value = document.createElement('p');
    heading.textContent = label; value.textContent = Array.isArray(entry[field]) ? entry[field].join(' · ') || '无常见词条' : entry[field];
    item.append(heading, value); container.append(item);
  }
  $('#wordPreview').hidden = false;
}

function buildManualEntry(data, senses, existingWords, now = Date.now()) {
  const word = (data.word || '').trim();
  if (!/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(word) || word.length > 80) throw new Error('请输入一个英文单词。');
  if (existingWords.some(item => item.word.toLowerCase() === word.toLowerCase())) throw new Error('这个单词已经在自建词库中，可直接搜索学习。');
  const cleanSenses = senses.map(sense => ({ partOfSpeech: sense.partOfSpeech.trim(), meaning: sense.meaning.trim() }));
  if (!cleanSenses.length || cleanSenses.some(sense => !sense.partOfSpeech || !sense.meaning)) throw new Error('请填写每组词性和含义。');
  const text = name => (data[name] || '').trim();
  const list = name => text(name).split(/[,，]/).map(item => item.trim()).filter(Boolean);
  return { id: `${word.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`, word, senses: cleanSenses,
    partOfSpeech: cleanSenses.map(sense => sense.partOfSpeech).join(' / '), meaning: cleanSenses.map(sense => sense.meaning).join('；'),
    phonetic: text('phonetic'), root: text('root'), hook: text('hook'), synonyms: list('synonyms'), antonyms: list('antonyms'),
    forms: text('forms'), phrases: text('phrases'), example: text('example'), translation: text('translation') };
}

function updateSenseRemoveButtons() {
  const buttons = document.querySelectorAll('#senseList .remove-sense');
  buttons.forEach(button => { button.disabled = buttons.length === 1; });
}

function parseCaptureShortcut(value, platform = globalThis.desktop?.platform) {
  const mac = platform === 'darwin';
  const parts = String(value || '').split('+').map(part => part.trim()).filter(Boolean);
  const example = mac ? 'Cmd+Shift+X' : 'Ctrl+Shift+X';
  if (parts.length < 2) throw new Error(`请输入组合快捷键，例如 ${example}。`);
  const key = parts.pop().toUpperCase();
  const names = { CTRL: mac ? 'Control' : 'CommandOrControl', CONTROL: mac ? 'Control' : 'CommandOrControl', COMMANDORCONTROL: 'CommandOrControl', ALT: 'Alt', SHIFT: 'Shift' };
  if (mac) Object.assign(names, { CMD: 'CommandOrControl', COMMAND: 'CommandOrControl', OPTION: 'Alt', '⌘': 'CommandOrControl', '⌃': 'Control', '⌥': 'Alt' });
  const modifiers = parts.map(part => names[part.toUpperCase()]);
  if (modifiers.some(part => !part) || new Set(modifiers).size !== modifiers.length || !modifiers.some(part => ['CommandOrControl','Control','Alt'].includes(part)) || !/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key)) throw new Error(`请使用 ${mac ? 'Cmd、Ctrl 或 Option' : 'Ctrl 或 Alt'}，加字母、数字或 F1–F12，例如 ${example}。`);
  return [...modifiers, key].join('+');
}
function displayCaptureShortcut(value, platform = globalThis.desktop?.platform) {
  const mac = platform === 'darwin';
  const names = { CommandOrControl: mac ? 'Cmd' : 'Ctrl', Control: 'Ctrl', Alt: mac ? 'Option' : 'Alt' };
  return String(value || '').split('+').map(part => names[part] || part).join('+');
}
function renderCaptureSettings(state, updateFields = false) {
  const platform = state.platform || globalThis.desktop?.platform;
  const mac = platform === 'darwin';
  $('#captureSettings').hidden = !state.supported;
  $('#jumpCaptureSettings').hidden = !state.supported;
  $('#captureMacPermissionHelp').hidden = !mac;
  $('#captureShortcut').placeholder = mac ? 'Cmd+Shift+X' : 'Ctrl+Shift+X';
  $('#captureShortcutHint').textContent = mac ? '手动输入组合，例如 Cmd+Shift+X 或 Option+Shift+W。' : '手动输入组合，例如 Ctrl+Shift+X 或 Alt+Shift+W。';
  $('#captureOcrHint').textContent = mac ? '每次可框选 1–1000 个词，使用 Mac 本机文字识别，首次截图需授权录屏。' : '每次可框选 1–1000 个词。先匹配短语，再对照原图逐词确认。需要 Windows 英语 OCR。';
  $('#captureSelectionHint').textContent = mac ? '通过 Mac 辅助功能读取所选英文，需用户授权；不修改剪贴板。部分应用可能不提供所选文字。' : '开启后，监听选择操作并通过 Windows 无障碍接口读取所选英文；不修改剪贴板。部分应用可能不支持。';
  if (updateFields) {
    $('#closeScreenshotOutside').checked = state.closeScreenshotOutside !== false;
    $('#closeSelectionOutside').checked = state.closeSelectionOutside !== false;
    $('#screenshotEnabled').checked = state.screenshotEnabled; $('#selectionEnabled').checked = state.selectionEnabled; $('#captureShortcut').value = displayCaptureShortcut(state.shortcut, platform); }
  $('#startCapture').disabled = !state.supported || !state.screenshotEnabled;
  let screenshot = !state.screenshotEnabled ? '截图取词已关闭' : state.shortcutRegistered ? `截图快捷键已启用：${displayCaptureShortcut(state.shortcut, platform)}` : '截图快捷键不可用或已被占用，仍可使用按钮框选';
  if (mac && state.screenshotEnabled && state.screenPermission !== 'granted') screenshot += '，需授予录屏权限';
  const selection = !state.selectionEnabled ? '选中取词已关闭' : state.selectionState === 'running' ? '选中取词已启用' : state.selectionState === 'starting' ? '选中取词正在启动' : state.selectionError || '选中取词未能启动';
  $('#captureShortcutStatus').textContent = state.supported ? `${screenshot}；${selection}。` : '请在 Windows 或 macOS 桌面应用中使用取词功能。';
}

function normalizeLookupTerm(value) {
  const term = String(value || '').trim().replace(/\s+/g, ' ');
  if (!term || term.length > 120 || !/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*(?: [a-zA-Z]+(?:[-'][a-zA-Z]+)*)*$/.test(term)) throw new Error('请输入英文单词或词组。');
  return term;
}

function editDistanceAtMost(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let minimum = i;
    for (let j = 1; j <= b.length; j++) { row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); minimum = Math.min(minimum, row[j]); }
    if (minimum > limit) return limit + 1;
    previous = row;
  }
  return previous[b.length];
}

function suggestLookupTerms(term) {
  const key = term.toLowerCase();
  if (key.length < 4 || key.length > 60) return [];
  const limit = key.length >= 8 ? 2 : 1;
  const candidates = new Map();
  for (const entry of allWords()) {
    const values = [entry.word];
    if (key.includes(' ')) values.push(...(entry.phrases || '').split(' · ').map(phrase => phrase.match(/^\s*(.*?)（.+?）\s*$/)?.[1]).filter(Boolean));
    for (const value of values) {
      const normalized = value.toLowerCase().trim();
      if (!normalized || normalized === key || normalized.includes(' ') !== key.includes(' ') || Math.abs(normalized.length - key.length) > limit || candidates.has(normalized)) continue;
      const distance = editDistanceAtMost(key, normalized, limit);
      if (distance <= limit) candidates.set(normalized, { word: value, distance });
    }
  }
  return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.word.localeCompare(b.word)).slice(0, 5).map(item => item.word);
}

function localPhraseMatches(keys) {
  const wanted = new Set(keys), found = new Set();
  for (const word of allWords()) {
    const key = word.word.trim().toLowerCase();
    if (wanted.has(key) && hasWordMeaning(word)) found.add(key);
    for (const phrase of (word.phrases || '').split(' · ')) {
      const match = phrase.match(/^\s*(.*?)（(.+?)）\s*$/);
      if (!match || !/[\u3400-\u9fff]/.test(match[2])) continue;
      const text = match[1].trim().toLowerCase();
      if (wanted.has(text)) found.add(text);
    }
  }
  return [...found];
}

function queryLocalDictionary(value, suggest = true) {
  const term = normalizeLookupTerm(value); const key = term.toLowerCase();
  const exact = customWords.find(word => word.word.toLowerCase() === key) || allWords().find(word => word.word.toLowerCase() === key);
  if (exact) { const found = hasWordMeaning(exact); return { found, kind: 'word', id: exact.id, word: exact.word, phonetic: exact.phonetic || '', meaning: found ? senseMeanings(exact) : '' }; }
  for (const word of allWords()) {
    for (const phrase of (word.phrases || '').split(' · ')) {
      const match = phrase.match(/^\s*(.*?)（(.+?)）\s*$/);
      if (match && match[1].trim().toLowerCase() === key && /[\u3400-\u9fff]/.test(match[2])) return { found: true, kind: 'phrase', word: term, meaning: match[2].trim(), phonetic: '' };
    }
  }
  return { found: false, kind: 'unknown', word: term, meaning: '', phonetic: '', suggestions: suggest ? suggestLookupTerms(term) : [] };
}

function wordnetWords(senses, field) { return [...new Set((Array.isArray(senses) ? senses : []).flatMap(sense => Array.isArray(sense[field]) ? sense[field] : []).filter(Boolean))]; }
function rootsText(roots) { return [...new Set((Array.isArray(roots) ? roots : []).map(root => [root.root, root.kind, root.meaning, root.origin].filter(Boolean).join(' · ')).filter(Boolean))].map(value => `ECDICT 例词关联：${value}`).join('\n'); }
function providedText(value) { return typeof value === 'string' && value.trim() && !/^(?:原始资料未提供|待补充|暂无词形变化|暂无中文释义)$/.test(value.trim()) ? value.trim() : ''; }

function formatDictionaryForms(exchange) {
  const names = { p: '过去式', d: '过去分词', i: '现在分词', '3': '第三人称单数', r: '比较级', t: '最高级', s: '复数', '0': '原形', '1': '变形标记' };
  return String(exchange || '').split('/').map(item => { const pos = item.indexOf(':'); if (pos < 0) return item; const key = item.slice(0, pos), value = item.slice(pos + 1); return `${names[key] || key}：${value}`; }).filter(Boolean).join(' · ') || '原始资料未提供';
}
function dictionaryPartOfSpeech(row) {
  const parts = [...String(row.translation || '').matchAll(/(?:^|\n)\s*([a-z]{1,6})\.\s*/gi)].map(match => match[1] + '.');
  return [...new Set(parts)].join(' / ') || (row.pos || '').split('/').map(part => part.split(':')[0]).filter(Boolean).join(' / ') || '词典';
}

async function queryDictionaryWithFallback(value) {
  const local = queryLocalDictionary(value, !window.desktop?.exactLargeDictionary);
  if (local.found || !window.desktop?.exactLargeDictionary) {
    if (local.id) local.alreadySaved = savedIds.has(local.id) || customWords.some(w => w.id === local.id);
    return local;
  }
  const row = await window.desktop.exactLargeDictionary(normalizeLookupTerm(value));
  if (!row) {
    local.suggestions = suggestLookupTerms(normalizeLookupTerm(value));
    try { const result = await window.desktop.searchLargeDictionary({ query: value, level: 'all', limit: 5 }); local.suggestions = [...new Set([...(local.suggestions || []), ...(result.suggestions || [])])].slice(0, 5); } catch {}
    return local;
  }
  return { found: Boolean(row.translation), kind: 'dictionary', word: row.word, phonetic: row.phonetic ? `/${row.phonetic}/` : '', meaning: row.translation || '', suggestions: local.suggestions || [] };
}

function saveDictionaryEntry(row, overrideMeaning = '') {
  if (!row || typeof row.word !== 'string' || !Number.isSafeInteger(row.id)) throw new Error('词典条目无效，请重新查询。');
  const key = row.word.toLowerCase();
  let existing = customWords.find(word => word.word.toLowerCase() === key) || allWords().find(word => word.word.toLowerCase() === key);
  if (!existing) {
    const meaning = (row.translation || overrideMeaning || '').trim();
    const sat = row.satExtra || {};
    const relations = Study.relationLists({ word: row.word }, row);
    const entry = { id: `dict:${row.id}`, word: row.word, partOfSpeech: dictionaryPartOfSpeech(row), phonetic: row.phonetic ? `/${row.phonetic}/` : '', meaning,
      root: providedText(sat.root) || rootsText(row.roots), hook: sat.hook || '', synonyms: relations.synonyms, antonyms: relations.antonyms,
      forms: providedText(formatDictionaryForms(row.exchange)) || sat.forms || '', phrases: sat.phrases || '', example: sat.example || '', translation: sat.translation || '', englishDefinition: row.definition || '', rarity: row.rarity, sat: Boolean(row.sat) };
    const updated = [entry, ...customWords]; storage.set('sm_custom_words', updated); customWords = updated; existing = entry;
  }
  savePersonalId(existing.id);
  return { message: '已加入「我的词库」。' };
}

async function saveLookupWithDictionary(payload) {
  if (payload?.kind !== 'dictionary') return saveLookupEntry(payload);
  const meaning = String(payload.meaning || '').trim(); if (!meaning || meaning.length > 2000) throw new Error('请填写不超过 2000 字的中文释义。');
  const row = await window.desktop.exactLargeDictionary(normalizeLookupTerm(payload.term));
  if (!row) throw new Error('词典条目不存在，请重新查询。');
  return saveDictionaryEntry(row, meaning);
}

function personalDictionaryRow(word) {
  return { id: `personal:${word.id}`, personalId: word.id, personalEntry: word, word: word.word, phonetic: (word.phonetic || '').replace(/^\//, '').replace(/\/$/, ''),
    translation: hasWordMeaning(word) ? senseMeanings(word) : '', definition: word.englishDefinition || '', pos: word.partOfSpeech || '', exchange: '', rarity: word.rarity || '', sat: satKeys.has(word.word.toLowerCase()) || Boolean(word.sat), bnc: 0, frq: 0, collins: 0, oxford: 0, tag: '' };
}
function matchingPersonalWords(query) {
  const key = query.trim().toLowerCase();
  return personalWords().filter(word => !key || (/[\u3400-\u9fff]/.test(key) ? senseMeanings(word).toLowerCase().includes(key) : word.word.toLowerCase().startsWith(key)));
}
let dictionaryLoaded = false, dictionaryLevel = 'all', dictionaryPage = 0, dictionaryRows = [], dictionarySequence = 0, dictionaryDetailSequence = 0, selectedDictionaryRow = null, dictionaryHasMore = false;
async function runDictionarySearch() {
  dictionaryLoaded = true; const sequence = ++dictionarySequence;
  const query = $('#dictionaryQuery').value.trim();
  dictionaryDetailSequence++;
  selectedDictionaryRow = null; $('#dictionaryDetail').innerHTML = '<p class="dictionary-empty">☁<br>点选左边的词，<br>打开它的小宇宙。</p>';
  dictionaryRows = []; dictionaryHasMore = false; $('#dictionaryResults').replaceChildren(); $('#dictionarySuggestions').replaceChildren();
  $('#dictionaryStatus').textContent = '正在查找…'; $('#dictionaryPrev').disabled = true; $('#dictionaryNext').disabled = true;
  if (dictionaryLevel === 'mine') {
    const matches = matchingPersonalWords(query); dictionaryHasMore = (dictionaryPage + 1) * 25 < matches.length;
    dictionaryRows = matches.slice(dictionaryPage * 25, (dictionaryPage + 1) * 25).map(personalDictionaryRow);
    $('#dictionaryStatus').textContent = matches.length ? `共有 ${matches.length} 条个人单词，点击查看原有内容和补充资料。` : '没有匹配的个人单词。';
    $('#dictionaryPage').textContent = `第 ${dictionaryPage + 1} 页`; $('#dictionaryPrev').disabled = dictionaryPage === 0; $('#dictionaryNext').disabled = !dictionaryHasMore;
    renderDictionaryRows(); return;
  }
  if (!window.desktop?.searchLargeDictionary) { $('#dictionaryStatus').textContent = '请在桌面应用中打开离线大词典。'; return; }
  try {
    const result = await window.desktop.searchLargeDictionary({ query, level: dictionaryLevel, page: dictionaryPage, limit: 25 });
    if (sequence !== dictionarySequence) return;
    const matches = dictionaryLevel === 'all' && dictionaryPage === 0 ? matchingPersonalWords(query) : [];
    dictionaryRows = [...matches.slice(0, 25).map(personalDictionaryRow), ...result.rows]; dictionaryHasMore = result.hasMore;
    $('#dictionaryCount').textContent = `收录 ${result.meta.total.toLocaleString()} 条离线参考词目 · ${result.meta.sat.toLocaleString()} 条带 SAT 标签 · 另含个人单词`;
    $('#dictionaryStatus').textContent = dictionaryRows.length ? (matches.length > 25 ? `已优先显示 25 条个人单词；选择“我的单词”可查看全部 ${matches.length} 条。` : '选择一条查看详情；个人单词会优先显示。') : '没有找到匹配词条，可以换个拼写或筛选条件。';
    $('#dictionarySuggestions').innerHTML = result.suggestions?.length ? '<span>相近拼写：</span>' + result.suggestions.map(suggestion => `<button type="button" data-dictionary-suggestion="${escapeHtml(suggestion)}">${escapeHtml(suggestion)}</button>`).join('') : '';
    $('#dictionaryPage').textContent = `第 ${dictionaryPage + 1} 页`; $('#dictionaryPrev').disabled = dictionaryPage === 0; $('#dictionaryNext').disabled = !dictionaryHasMore;
    renderDictionaryRows();
  } catch (error) { if (sequence === dictionarySequence) { $('#dictionaryStatus').textContent = `无法查询词典：${error.message}`; $('#dictionaryPrev').disabled = dictionaryPage === 0; } }
}
function renderDictionaryRows() {
  $('#dictionaryResults').innerHTML = dictionaryRows.map((row, index) => `<div class="dictionary-result" data-dictionary-index="${index}"><span><span class="spoken-line"><button type="button" class="dictionary-headword"><strong>${escapeHtml(row.word)}</strong></button>${Pronunciation.button(row.word)}</span><small>${escapeHtml(row.translation || row.definition || '暂无释义')}</small></span><span class="dictionary-result-tags">${row.personalId ? '<i>我的单词</i>' : ''}${difficultyTags(row, row.word).map(tag => `<i>${escapeHtml(tag)}</i>`).join('')}</span></div>`).join('');
}
function mergePersonalDictionaryRow(personal, base) {
  if (!base) return personal;
  return { ...base, ...personal, rarity: base.rarity || personal.rarity, sat: Boolean(base.sat || personal.sat), phonetic: personal.phonetic || base.phonetic,
    translation: personal.translation || base.translation, definition: personal.definition || base.definition, pos: personal.pos || base.pos,
    referenceTranslation: base.translation, referenceDefinition: base.definition, referencePhonetic: base.phonetic,
    exchange: base.exchange, roots: base.roots, wordnetSenses: base.wordnetSenses, satExtra: base.satExtra, bnc: base.bnc, frq: base.frq, collins: base.collins, oxford: base.oxford, tag: base.tag };
}
function updateDictionarySaveButton() {
  const button = $('#dictionarySave');
  if (!button || !selectedDictionaryRow) return;
  if (selectedDictionaryRow.relatedOnly) { button.hidden = true; return; }
  const entry = personalWords().find(word => selectedDictionaryRow.personalId
    ? word.id === selectedDictionaryRow.personalId : Study.key(word.word) === Study.key(selectedDictionaryRow.word));
  const block = $('#dictionaryHook');
  if (block) {
    if (entry) block.innerHTML = hookDetails(entry, selectedDictionaryRow);
    else block.innerHTML = `<label>记忆钩子</label><p>${escapeHtml(block.dataset.original || '加入我的词库后，可以写下自己的记忆钩子。')}</p>`;
  }
  button.textContent = !entry ? '＋ 加入我的词库' : savedIds.has(entry.id) ? '✓ 已在我的词库' : '已在我的词库 · 加入收藏';
}

function renderDictionaryDetail(row) {
  selectedDictionaryRow = row;
  const personal = row.personalEntry;
  const extra = seedWords.find(item => item.word.toLowerCase() === row.word.toLowerCase()) || row.satExtra || satWords.find(item => item.word.toLowerCase() === row.word.toLowerCase());
  const section = (label, value) => `<div class="dictionary-detail-block"><label>${escapeHtml(label)}</label><p>${escapeHtml(value || '原始资料未提供')}</p></div>`;
  const relations = Study.relationLists({ ...extra, ...personal, word: row.word, synonyms: [...(extra?.synonyms || []), ...(personal?.synonyms || [])], antonyms: [...(extra?.antonyms || []), ...(personal?.antonyms || [])] }, row);
  const relationSection = (label, type) => `<div class="dictionary-detail-block"><label>${label}（${relations[type].length}）</label><p class="tag-list ${type === 'antonyms' ? 'warm' : ''}">${tagHtml(relations[type])}</p></div>`;
  let example = [personal, extra].filter(item => item?.example).map(item => `${item.example}${item.translation ? '\n' + item.translation : ''}`).filter((item, index, values) => values.indexOf(item) === index).join('\n');
  if (!example && row.wordnetSenses?.some(sense => sense.examples?.length)) example = 'WordNet 义项例句（可能使用同义词）：\n' + [...new Set(row.wordnetSenses.flatMap(sense => sense.examples || []))].slice(0, 3).join('\n');
  const root = [...new Set([providedText(personal?.root), providedText(extra?.root), rootsText(row.roots)].filter(Boolean))].join('\n');
  const phrases = [...new Set([providedText(personal?.phrases), providedText(extra?.phrases)].filter(Boolean))].join('\n');
  const forms = providedText(personal?.forms) || providedText(formatDictionaryForms(row.exchange)) || providedText(extra?.forms);
  const wordnet = Array.isArray(row.wordnetSenses) && row.wordnetSenses.length ? `<details class="dictionary-wordnet"><summary>WordNet 按义项查看（${row.wordnetSenses.length}）</summary><p>同义词和反义词仅在对应义项下适用；例句可能使用该义项的同义词。</p>${row.wordnetSenses.map((sense, index) => `<div class="dictionary-sense"><strong>${index + 1}. ${escapeHtml(sense.pos || '')}</strong><p>${escapeHtml(sense.gloss || '')}</p>${sense.synonyms?.length ? `<p>同义</p><p class="tag-list">${tagHtml(sense.synonyms)}</p>` : ''}${sense.antonyms?.length ? `<p>反义</p><p class="tag-list warm">${tagHtml(sense.antonyms)}</p>` : ''}${sense.examples?.length ? `<p>例句：${escapeHtml(sense.examples.join(' / '))}</p>` : ''}</div>`).join('')}</details>` : '';

  $('#dictionaryDetail').innerHTML = `<div class="dictionary-detail-head"><div><p class="eyebrow">WORD DETAILS ✦</p><div class="spoken-line"><h3>${escapeHtml(row.word)}</h3>${Pronunciation.button(row.word)}</div><p>${escapeHtml(row.phonetic ? '/' + row.phonetic + '/' : '音标未提供')} · ${escapeHtml(dictionaryPartOfSpeech(row))}</p></div><div class="dictionary-result-tags">${difficultyTags(row, row.word).map(tag => `<i>${escapeHtml(tag)}</i>`).join('')}</div></div>
    <button type="button" class="primary-button dictionary-save" id="dictionarySave">＋ 加入我的词库</button>
    ${section('中文释义', row.translation)}${row.referenceTranslation && row.referenceTranslation !== row.translation ? section('参考词典中文释义', row.referenceTranslation) : ''}${row.satExtra?.meaning && row.satExtra.meaning !== row.translation && row.satExtra.meaning !== row.referenceTranslation ? section('SAT 学习词义', row.satExtra.meaning) : ''}${section('英文释义', row.definition)}${row.referenceDefinition && row.referenceDefinition !== row.definition ? section('参考词典英文释义', row.referenceDefinition) : ''}${row.referencePhonetic && row.referencePhonetic !== row.phonetic ? section('参考词典音标', '/' + row.referencePhonetic + '/') : ''}${section('词形与时态', forms)}${personal?.forms && row.exchange && personal.forms !== formatDictionaryForms(row.exchange) ? section('参考词典词形', formatDictionaryForms(row.exchange)) : ''}${section('词根与前后缀（含例词关联）', root)}<div id="dictionaryHook" class="dictionary-detail-block" data-original="${escapeHtml(providedText(extra?.hook))}"></div>${relationSection('同义词（按不同义项汇总）', 'synonyms')}${relationSection('反义词（按不同义项汇总）', 'antonyms')}<p class="dictionary-data-note">点击关系词查看其词条。关系汇总含 SAT 原词表、WordNet 直接及形容词间接反义关系，使用时请结合词义。</p>${section('短语', phrases)}${section('例句', example)}${wordnet}${row.detail ? section('词典扩展信息', row.detail) : ''}${row.audio ? section('音频来源', row.audio) : ''}
    <p class="dictionary-data-note">词频排名：BNC ${row.bnc || '未收录'} · FRQ ${row.frq || '未收录'}。柯林斯星级：${row.collins || '未标记'} · 牛津核心词：${row.oxford ? '有标记' : '无标记'} · 考试标签：${escapeHtml(row.tag || '未标记')}。来源：ECDICT、WordNet${row.sat ? '及 SAT 学习词表' : ''}${personal ? '及你的词条' : ''}；词根例词关联不保证完整拆分，缺失信息不作猜测。</p>`;
  updateDictionarySaveButton();
}

async function selectDictionaryRow(row, element) {
  const sequence = ++dictionaryDetailSequence;
  renderDictionaryDetail(row);
  document.querySelectorAll('.dictionary-result').forEach(item => item.classList.toggle('selected', item === element));
  if (row.personalId && window.desktop?.exactLargeDictionary) {
    try {
      const base = await window.desktop.exactLargeDictionary(row.word);
      if (sequence === dictionaryDetailSequence) renderDictionaryDetail(mergePersonalDictionaryRow(row, base));
    } catch {}
  }
}

async function openRelatedWord(term) {
  $('#libraryWordDialog')?.close();
  dictionaryLevel = 'all'; dictionaryPage = 0; dictionaryLoaded = true;
  document.querySelectorAll('[data-dictionary-level]').forEach(button => {
    const selected = button.dataset.dictionaryLevel === 'all';
    button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
  });
  $('#dictionaryQuery').value = term;
  showView('dictionary');
  const search = runDictionarySearch(), sequence = dictionarySequence, detailSequence = dictionaryDetailSequence;
  await search;
  const stillCurrent = () => sequence === dictionarySequence && detailSequence === dictionaryDetailSequence && $('#dictionaryView').classList.contains('active');
  if (!stillCurrent()) return;
  const index = dictionaryRows.findIndex(row => Study.key(row.word) === Study.key(term));
  if (index >= 0) {
    await selectDictionaryRow(dictionaryRows[index], $(`[data-dictionary-index="${index}"]`));
  } else {
    let row;
    try { row = await window.desktop?.exactLargeDictionary?.(term); } catch {}
    if (!stillCurrent()) return;
    if (!row) {
      const local = allWords().find(word => Study.key(word.word) === Study.key(term));
      row = local ? { ...personalDictionaryRow(local), satExtra: local, relatedOnly: !personalWords().some(word => word.id === local.id) }
        : { word: term, relatedOnly: true };
    }
    await selectDictionaryRow(row);
  }
  if (sequence === dictionarySequence && $('#dictionaryView').classList.contains('active')) $('#dictionaryDetail').scrollIntoView({ block: 'start' });
}

function saveLookupEntry(payload) {
  const term = normalizeLookupTerm(payload?.term); const meaning = String(payload?.meaning || '').trim();
  if (!meaning || meaning.length > 2000) throw new Error('请填写不超过 2000 字的中文释义。');
  const key = term.toLowerCase();
  let existing = customWords.find(word => word.word.toLowerCase() === key) || allWords().find(word => word.word.toLowerCase() === key);
  if (existing && customWords.some(word => word.id === existing.id) && !hasWordMeaning(existing)) {
    const updated = { ...existing, meaning, senses: [{ partOfSpeech: existing.partOfSpeech || (term.includes(' ') ? 'phrase' : 'word'), meaning }] };
    const next = customWords.map(word => word.id === existing.id ? updated : word); storage.set('sm_custom_words', next); customWords = next; existing = updated;
  }
  if (!existing) {
    const item = { id: `lookup:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, word: term, partOfSpeech: term.includes(' ') ? 'phrase' : 'word', meaning, senses: [{ partOfSpeech: term.includes(' ') ? 'phrase' : 'word', meaning }], phonetic: '', root: '', hook: '', synonyms: [], antonyms: [], forms: '', phrases: '', example: '', translation: '' };
    const next = [item, ...customWords]; storage.set('sm_custom_words', next); customWords = next; existing = item;
  }
  savePersonalId(existing.id);
  return { message: '已加入「我的词库」。' };
}

function applyTheme(theme, save = false) {
  const selected = ['dream', 'soda', 'tech', 'starry', 'christmas'].includes(theme) ? theme : 'dream';
  document.documentElement.dataset.theme = selected;
  window.desktop?.setAppTheme?.(selected);
  document.querySelectorAll('[data-theme-choice]').forEach(button => {
    const active = button.dataset.themeChoice === selected;
    button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active));
  });
  if (save) {
    try { storage.set('sm_theme', selected); } catch { showToast('风格已切换，但未能保存设置。'); }
  }
}

function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}

function quizSense(word) { return wordSenses(word).find(s => /[\u3400-\u9fff]/.test(providedText(s.meaning))); }
function quizMeaning(word) { return (quizSense(word)?.meaning || '').trim(); }

// Dictionary translations can contain inline grammar labels even when partOfSpeech is separate.
// This formatting is only for the choices in a meaning quiz. Keep the original entries intact.
const quizFormNote = /(?:过去|现在|完成|进行)(?:时(?:态)?|式|形式|分词)|时态|动名词|第[一二三123]人称|三单|(?:单数|复数|比较级|最高级|原形|原型|变位|变形|词形)(?:形式)?|past (?:tense|participle)|present participle|plural of/i;
const quizPosLabel = /(?<![a-z])(?:n|v|vt|vi|a|adj|adv|pl|sing|pron|det|aux|modal|conj|prep|int|interj|art|num|abbr|pref|suf|suff|un|na|vbl|pp|phr|exclam|quant|comb|pn|pla|ing|noun|verb|adjective|adverb|preposition|pronoun|conjunction|interjection|article)(?:\s*[.．]+|(?=\s*(?:[\u3400-\u9fff:：/／&·]|$)))/gi;
const quizChinesePos = /^(?:(?:(?:可数|不可数|专有)?名词|(?:不?及物|助|情态)?动词|形容词|副词|代词|介词|连词|冠词|感叹词|数词|限定词)(?:\s*[:：.．·]|\s+)|[名动形副介代连冠数叹]\s*[:：.．·])/;
function cleanChoiceText(value) {
  const gloss = providedText(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/[（(【\[]([^（）()【】\[\]]*)[）)】\]]/g, (full, note) => {
      if (quizFormNote.test(note) || /^\s*(?:pl|sing|pp)\./i.test(note) ||
          !note.replace(quizPosLabel, '').trim() || quizChinesePos.test(note.trim() + '：')) return '';
      return full;
    });
  const parts = [];
  const domain = /^\s*\[[\u3400-\u9fff]{1,5}\]\s*/;
  const lines = gloss.split(/\r?\n/);
  const general = lines.some(line => line.trim() && !domain.test(line));
  for (const line of lines) {
    // Avoid substituting a specialised acronym definition for "be 的第三人称" etc.
    if (general && domain.test(line)) continue;
    for (let part of line.replace(domain, '').split(/[;；]+/)) {
      part = part.replace(quizPosLabel, '')
        .replace(/^[\s.,，、:：·/&／]+|[\s.,，、:：·/&／]+$/g, '')
        .replace(quizChinesePos, '').replace(/\s+/g, ' ').trim();
      if (!/[\u3400-\u9fff]/.test(part)) continue;
      // Drop references such as “go 的过去式”, but keep actual senses like “复数的”.
      if (quizFormNote.test(part) && (/[a-z]|过去式|分词|时态|人称|三单|的(?:复数|单数|比较级|最高级)|(?:复数|单数)形式/i.test(part))) continue;
      if (!parts.includes(part)) parts.push(part);
    }
  }
  return parts.join('；');
}

function choiceMeaning(word) {
  for (const sense of wordSenses(word)) {
    const text = cleanChoiceText(sense.meaning);
    if (text) return text;
  }
  return '';
}

function meaningPieces(word) {
  return wordSenses(word).flatMap(s => (s.meaning || '').replace(/[（(\[【][^）)\]】]*[）)\]】]/g, '').split(/[，,；;、\/\n：:。\s]+/))
    .map(text => text.replace(/[^\u3400-\u9fff]/g, '')).filter(text => text.length >= 2);
}

function quizOverlap(left, right) {
  const a = meaningPieces(left), b = meaningPieces(right);
  return a.some(x => b.some(y => x.includes(y) || y.includes(x)));
}

function makeQuizQuestion(word, candidates, optionCount, random = Math.random) {
  const answer = choiceMeaning(word); if (!answer) return null;
  const chosen = [{ text: answer, correct: true }];
  const used = new Set([answer.replace(/\s+/g, '')]);
  const related = new Set((word.synonyms || []).map(value => value.toLowerCase()));
  const comparisons = [word];
  for (const candidate of shuffle(candidates, random)) {
    const text = choiceMeaning(candidate); const normalized = text.replace(/\s+/g, '');
    if (!text || candidate.id === word.id || candidate.word.toLowerCase() === word.word.toLowerCase() || used.has(normalized)) continue;
    if (related.has(candidate.word.toLowerCase()) || (candidate.synonyms || []).some(value => value.toLowerCase() === word.word.toLowerCase())) continue;
    if (comparisons.some(other => quizOverlap(other, candidate))) continue;
    used.add(normalized); comparisons.push(candidate); chosen.push({ text, correct: false });
    if (chosen.length === optionCount) break;
  }
  if (chosen.length < optionCount) return null;
  return { word, options: shuffle(chosen, random) };
}

function init() {
  if (typeof Account !== "undefined") Account.init();
  Study.addRelations(seedWords);
  if (typeof TransitionPractice !== 'undefined') TransitionPractice.init();
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-related-word]');
    if (button) openRelatedWord(button.dataset.relatedWord);
  });
  initHookEditor();
  if (typeof Companion !== 'undefined') Companion.init();
  applyTheme(storage.get('sm_theme', 'dream'));
  ensureWordProgress(personalWords(), true);
  WordGroups.init(); initToday(); renderCounts(); renderLibrary(); setReminderLabel(); showView('learn');
  document.querySelectorAll('.nav-link').forEach((button) => button.addEventListener('click', () => showView(button.dataset.view)));
  document.querySelectorAll('[data-theme-choice]').forEach(button => button.addEventListener('click', () => applyTheme(button.dataset.themeChoice, true)));
  if (window.desktop?.onDictionaryRequest) {
    window.desktop.onDictionaryRequest(async request => {
      try {
        const handlers = new Map([
          ['phrases', localPhraseMatches], ['similar', suggestLookupTerms],
          ['query', queryDictionaryWithFallback], ['save', saveLookupWithDictionary]
        ]);
        const handle = handlers.get(request.operation);
        if (!handle) throw new Error('不支持的请求。');
        window.desktop.dictionaryReply({ requestId: request.requestId, value: await handle(request.payload) });
      }
      catch (error) { window.desktop.dictionaryReply({ requestId: request.requestId, error: error.message || '处理失败。' }); }
    });
  }
  if (window.desktop?.getCaptureSettings) {
    let latestCaptureStatus;
    $('#jumpCaptureSettings').hidden = false;
    $('#jumpCaptureSettings').addEventListener('click', () => {
      $('#captureSettings').scrollIntoView({ block: 'start', behavior: 'instant' });
      $('#screenshotEnabled').focus({ preventScroll: true });
    });
    window.desktop.onCaptureSettingsStatus(state => {
      latestCaptureStatus = state;
      renderCaptureSettings(state);
    });
    window.desktop.getCaptureSettings().then(state => { renderCaptureSettings(state, true); if (!state.supported) $('#saveCaptureSettings').disabled = true; }).catch(() => { $('#captureShortcutStatus').textContent = '无法读取取词设置。'; });
    $('#captureSettingsForm').addEventListener('submit', async event => {
      event.preventDefault(); const button = $('#saveCaptureSettings'); button.disabled = true;
      const previousStatus = latestCaptureStatus;
      try {
        const shortcut = parseCaptureShortcut($('#captureShortcut').value);
        const state = await window.desktop.saveCaptureSettings({
          closeScreenshotOutside: $('#closeScreenshotOutside').checked,
          closeSelectionOutside: $('#closeSelectionOutside').checked, screenshotEnabled: $('#screenshotEnabled').checked, selectionEnabled: $('#selectionEnabled').checked, shortcut });
        renderCaptureSettings(state, true);
        if (latestCaptureStatus && latestCaptureStatus !== previousStatus) renderCaptureSettings(latestCaptureStatus);
        showToast('取词设置已保存。');
        event.target.dispatchEvent(new CustomEvent('capture-saved',{detail:state}));
      } catch (error) {
        $('#captureShortcutStatus').textContent = error.message || '无法保存取词设置。';
        event.target.dispatchEvent(new CustomEvent('capture-save-error',{detail:$('#captureShortcutStatus').textContent}));
      }
      finally { button.disabled = false; }
    });
    $('#startCapture').addEventListener('click', async () => { try { const result = await window.desktop.startCapture(); if (!result.ok) showToast(result.message); } catch { showToast('无法启动屏幕取词。'); } });
  } else {
    $('#captureSettings').hidden = Boolean(window.desktop?.platform);
    $('#captureShortcutStatus').textContent = '请在 Windows 或 macOS 桌面应用中使用取词功能。';
    $('#startCapture').disabled = true; $('#saveCaptureSettings').disabled = true;
  }
  $('#revealButton').addEventListener('click', () => { const card = $('#wordCard'); const revealed = card.classList.toggle('revealed'); $('#wordDetails').inert = !revealed; $('#revealButton').querySelector('span').textContent = revealed ? '收起词条' : (globalThis.desktop?.mobile ? '轻点展开' : '按住空格'); });
  $('#saveWord').addEventListener('click', () => toggleSave());

  $('#againButton').addEventListener('click', () => answerWord('again')); $('#goodButton').addEventListener('click', () => answerWord('good')); $('#easyButton').addEventListener('click', () => answerWord('easy'));
  $('#dictionarySearchForm').addEventListener('submit', event => { event.preventDefault(); dictionaryPage = 0; runDictionarySearch(); });
  document.querySelectorAll('[data-dictionary-level]').forEach(button => button.addEventListener('click', () => {
    dictionaryLevel = button.dataset.dictionaryLevel; dictionaryPage = 0;
    document.querySelectorAll('[data-dictionary-level]').forEach(item => { const selected = item === button; item.classList.toggle('active', selected); item.setAttribute('aria-pressed', String(selected)); });
    runDictionarySearch();
  }));
  $('#dictionaryPrev').addEventListener('click', () => { if (dictionaryPage > 0) { dictionaryPage--; runDictionarySearch(); } });
  $('#dictionaryNext').addEventListener('click', () => { if (dictionaryHasMore) { dictionaryPage++; runDictionarySearch(); } });
  $('#dictionaryResults').addEventListener('click', async event => {
    const button = event.target.closest('[data-dictionary-index]'); if (!button) return;
    const row = dictionaryRows[Number(button.dataset.dictionaryIndex)]; if (!row) return;
    await selectDictionaryRow(row, button);
  });
  $('#dictionarySuggestions').addEventListener('click', event => { const button = event.target.closest('[data-dictionary-suggestion]'); if (!button) return; $('#dictionaryQuery').value = button.dataset.dictionarySuggestion; dictionaryPage = 0; runDictionarySearch(); });
  $('#dictionaryDetail').addEventListener('click', event => {
    if (event.target.id !== 'dictionarySave' || !selectedDictionaryRow) return;
    try {
      if (selectedDictionaryRow.personalId) {
        if (!allWords().some(word => word.id === selectedDictionaryRow.personalId)) throw new Error('个人词条不存在，请重新查询。');
        savePersonalId(selectedDictionaryRow.personalId);
      } else saveDictionaryEntry(selectedDictionaryRow);
      updateDictionarySaveButton(); showToast('已加入「我的词库」。');
    } catch (error) { showToast(error.message || '保存失败，请重试。'); }
  });
  $('#searchWords').addEventListener('input', () => { libraryPage = 0; renderLibrary(); });
  $('#prevPage').addEventListener('click', () => { libraryPage = Math.max(0, libraryPage - 1); renderLibrary(); });
  $('#nextPage').addEventListener('click', () => { libraryPage++; renderLibrary(); });
  document.querySelectorAll('.library-tabs button').forEach(button => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter; libraryPage = 0; renderLibrary();
  }));
  $('#cancelAddedTime').addEventListener('click', () => $('#addedTimeDialog').close());
  $('#addedTimeForm').addEventListener('submit', event => {
    event.preventDefault();
    const id = event.currentTarget.dataset.id, progress = wordProgress.get(id);
    const addedAt = new Date($('#addedTimeInput').value).getTime();
    if (!progress || !Number.isFinite(addedAt) || addedAt > Date.now()) return;
    wordProgress.set(id, { ...progress, addedAt, estimated: false });
    saveWordProgress();
    $('#addedTimeDialog').close();
    renderLibrary();
  });
  $('#cancelRemoveWord').addEventListener('click', () => $('#removeWordDialog').close());
  $('#confirmRemoveWord').addEventListener('click', removePersonalWord);
  $('#wordTable').addEventListener('click', event => {
    if (event.target.closest('[data-edit-hook]')) return;
    if (event.target.dataset.wordGroups) return WordGroups.openMembership(event.target.dataset.wordGroups);
    if (event.target.dataset.groupRemove) return WordGroups.removeWord(event.target.dataset.groupRemove);
    if (event.target.dataset.removeId) return requestWordRemoval(event.target.dataset.removeId);
    if (event.target.dataset.timeId) return editAddedTime(event.target.dataset.timeId);
    const id = event.target.dataset.saveId;
    if (id) return toggleSave(id);
    const row = event.target.closest('[data-open-word]');
    if (row) openLibraryWord(row.dataset.openWord);
  });
  document.querySelectorAll('[data-add-mode]').forEach(button => button.addEventListener('click', () => {
    const manual = button.dataset.addMode === 'manual';
    $('#aiAddPanel').hidden = manual; $('#manualWordForm').hidden = !manual;
    document.querySelectorAll('[data-add-mode]').forEach(item => { const selected = item === button; item.classList.toggle('active', selected); item.setAttribute('aria-pressed', String(selected)); });
  }));
  $('#addSense').addEventListener('click', () => {
    const row = document.createElement('div'); row.className = 'sense-row';
    row.innerHTML = '<label>词性 *<input name="partOfSpeech" required placeholder="例如: verb / 动词" /></label><label>含义 *<input name="meaning" required placeholder="填写对应释义" /></label><button type="button" class="remove-sense" aria-label="删除这组词性和含义">×</button>';
    $('#senseList').append(row); updateSenseRemoveButtons(); row.querySelector('input').focus();
  });
  $('#senseList').addEventListener('click', event => { const button = event.target.closest('.remove-sense'); if (button && !button.disabled) { button.closest('.sense-row').remove(); updateSenseRemoveButtons(); } });
  $('#manualWordForm').addEventListener('submit', event => {
    event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form));
    const senses = [...form.querySelectorAll('.sense-row')].map(row => ({ partOfSpeech: row.querySelector('[name="partOfSpeech"]').value, meaning: row.querySelector('[name="meaning"]').value }));
    try {
      const entry = buildManualEntry(data, senses, customWords);
      const updated = [entry, ...customWords]; storage.set('sm_custom_words', updated); customWords = updated;
      ensureWordProgress([entry]);
      form.reset(); [...$('#senseList').querySelectorAll('.sense-row')].slice(1).forEach(row => row.remove()); updateSenseRemoveButtons();
      $('#manualStatus').textContent = '带 * 为必填项，其余内容可按需填写。'; activeFilter = 'all'; libraryPage = 0; $('#searchWords').value = '';
      renderCounts(); renderLibrary(); showToast(`“${entry.word}” 已保存到词库。`); showView('library');
    } catch (error) { $('#manualStatus').textContent = error.message || '保存失败，请检查本地存储。'; }
  });
  $('#apiKey').addEventListener('input', () => { $('#addApiKey').value = $('#apiKey').value; });
  $('#addApiKey').addEventListener('input', () => { $('#apiKey').value = $('#addApiKey').value; });
  $('#newWord').addEventListener('input', clearWordPreview);
  $('#wordForm').addEventListener('submit', async (event) => {
    event.preventDefault(); clearWordPreview();
    const word = $('#newWord').value.trim(); const key = $('#addApiKey').value.trim(); const status = $('#wordGenerationStatus');
    if (!/^[a-zA-Z]+(?:[-'][a-zA-Z]+)*$/.test(word)) { status.textContent = '请输入一个英文单词。'; return; }
    if (customWords.some(item => item.word.toLowerCase() === word.toLowerCase())) { status.textContent = '这个单词已经在自建词库中，可直接搜索学习。'; return; }
    if (!key) { status.textContent = '请先输入 OpenAI API 密钥。'; $('#addApiKey').focus(); return; }
    if (!window.desktop) { status.textContent = '请在桌面应用中生成词条。'; return; }
    $('#generateWord').disabled = true; $('#newWord').disabled = true; $('#addApiKey').disabled = true; status.textContent = '正在为你整理词条，通常需要一些时间…';
    try {
      const entry = await window.desktop.generateWord({ key, word });
      generatedWord = { ...entry, word, id: `${word.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}` };
      displayWordPreview(generatedWord); status.textContent = '词条已生成，请核对后保存。';
    } catch (error) { status.textContent = `生成失败：${error.message || '请检查网络和 API 密钥后重试。'}`; }
    finally { $('#generateWord').disabled = false; $('#newWord').disabled = false; $('#addApiKey').disabled = false; }
  });
  $('#saveGeneratedWord').addEventListener('click', () => {
    if (!generatedWord) return;
    const word = generatedWord.word; customWords = [generatedWord, ...customWords]; persist();
    ensureWordProgress([generatedWord]); clearWordPreview(); $('#newWord').value = '';
    $('#wordGenerationStatus').textContent = 'AI 生成的内容请核对后保存。'; activeFilter = 'all'; libraryPage = 0; $('#searchWords').value = '';
    renderCounts(); renderLibrary(); showToast(`“${word}” 已种进你的词库。`); showView('library');
  });
  $('#openReminder').addEventListener('click', () => $('#reminderDialog').showModal()); $('#closeReminder').addEventListener('click', () => $('#reminderDialog').close()); $('#saveReminder').addEventListener('click', saveReminder);
  $('#chatForm').addEventListener('submit', async (event) => {
    event.preventDefault(); const key = $('#apiKey').value.trim(); const question = $('#chatQuestion').value.trim();
    if (!key) return showToast('请先输入 OpenAI API 密钥。');
    if (!window.desktop) return showToast('请在桌面应用中使用问答。');
    const log = $('#chatLog'); const user = document.createElement('p'); user.className = 'user-message'; user.textContent = question; log.append(user);
    $('#chatQuestion').value = ''; $('#sendChat').disabled = true; $('#sendChat').textContent = '正在思考…';
    try { const answer = await window.desktop.askAI({ key, question, word: currentWord()?.word || '' }); const message = document.createElement('p'); message.className = 'ai-message'; message.textContent = answer; log.append(message); }
    catch (error) { const message = document.createElement('p'); message.className = 'ai-message'; message.textContent = `连接失败：${error.message}`; log.append(message); }
    finally { $('#sendChat').disabled = false; $('#sendChat').textContent = '发送问题 ✦'; log.scrollTop = log.scrollHeight; }
  });
  document.addEventListener('keydown', event => {
    if (event.code !== 'Space' || !$('#learnView').classList.contains('active') || !currentWord()) return;
    if (event.target.closest('button, input, textarea, select, dialog') || $('#wordCard').getBoundingClientRect().bottom < 0) return;
    event.preventDefault(); $('#wordCard').classList.add('revealed'); $('#wordDetails').inert = false; $('#revealButton').querySelector('span').textContent = '收起词条';
  });
  setInterval(checkReminder, 30000); checkReminder();
}
init();
