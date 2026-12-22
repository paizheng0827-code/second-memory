let dailyGoal, dayPlan, todayWords = [], cardId = null, wakeAt = 0;
let listOrder = [], hideEnglish = false, hideChinese = false;
const expandedWords = new Set();
const referenceRequests = new Map();

// A shared in-flight lookup prevents duplicate IPC when the card and list open together.
function studyReference(text) {
  const key = Study.key(text);
  if (difficultyCache.has(key)) return Promise.resolve(difficultyCache.get(key));
  if (!window.desktop?.exactLargeDictionary) return Promise.resolve(null);
  if (!referenceRequests.has(key)) {
    const pending = window.desktop.exactLargeDictionary(text)
      .then(row => { difficultyCache.set(key, row || null); return row; })
      .catch(() => null).finally(() => referenceRequests.delete(key));
    referenceRequests.set(key, pending);
  }
  return referenceRequests.get(key);
}

function statusLabel(entry) {
  if (entry.status === 'done') return '已完成';
  if (entry.status === 'again') return schedule[entry.id] <= Date.now() ? '再复习' : '稍后重温';
  return entry.review ? '复习' : '新词';
}

function libraryStatus(id) {
  const item = dayPlan.entries.find(entry => entry.id === id);
  if (item) return item.status === 'pending' ? (item.review ? '今日复习' : '今日新词') : statusLabel(item);
  return reviewIds.includes(id) ? '待复习' : '查看词条';
}

function listMeaning(word) {
  if (!hasWordMeaning(word)) return '暂无中文释义';
  const text = senseMeanings(word);
  // Inflection notes may reveal the answer (e.g. “believe 的过去式”).
  return hideEnglish ? text.replace(/[a-z]+(?:[-'][a-z]+)*/gi, '•••') : text;
}

function syncToday(personal) {
  const now = Date.now();
  const prior = dayPlan;
  dayPlan = Study.makePlan(personal, schedule, prior, dailyGoal, now);
  todayKey = dayPlan.date;
  const newDay = prior?.date !== todayKey;
  const byId = new Map(personal.map(word => [word.id, word]));
  const ids = dayPlan.entries.map(item => item.id);
  todayWords = ids.map(id => byId.get(id));
  if (newDay) {
    cardId = null;
    listOrder = [];
    expandedWords.clear();
    hideEnglish = hideChinese = false;
    if ($('#learnView').classList.contains('active')) $('#pageKicker').textContent = 'DAILY DOSE / ' + dateLabel();
    if ($('#planView').classList.contains('active')) $('#pageKicker').textContent = 'STUDY PLAN / ' + dateLabel();
  }
  if (newDay || !Array.isArray(prior.entries) || prior.entries.some(item => !ids.includes(item.id))) resetDailyQuiz();
  if (JSON.stringify(prior) !== JSON.stringify(dayPlan)) storage.set('sm_day_plan', dayPlan);
  listOrder = listOrder.filter(id => ids.includes(id));
  listOrder.push(...ids.filter(id => !listOrder.includes(id)));
  reviewIds = [];
  wakeAt = Study.nextDay(now);
  for (const word of personal) {
    if (schedule[word.id] <= now) reviewIds.push(word.id);
    else if (schedule[word.id] < wakeAt) wakeAt = schedule[word.id];
  }
  if (!ids.includes(cardId)) cardId = Study.nextCard(dayPlan.entries, schedule, now)?.id || null;
  renderProgress();
  renderPlan(personal.length);
  renderStudyCard(personal.length);
  renderDailyList();
  $('#dailyListPanel').hidden = $('#dailyQuiz').hidden = !ids.length;
  document.querySelectorAll('[data-jump]').forEach(button => { button.hidden = !ids.length; });
}

function renderPlan(size) {
  const total = todayWords.length, reviews = dayPlan.entries.filter(item => item.review).length;
  const outstanding = reviewIds.filter(id => !dayPlan.entries.some(entry => entry.id === id)).length;
  $('#dailyGoal').value = dailyGoal;
  $('#dailyGoal').setAttribute('aria-valuetext', `每天 ${dailyGoal} 个词`);
  $('#goalValue').textContent = dailyGoal;
  $('#dailyGoal').style.setProperty('--goal-fill', `${(dailyGoal - 1) / 99 * 100}%`);
  $('#planReview').textContent = reviews;
  $('#planNew').textContent = total - reviews;
  $('#planDone').textContent = dayPlan.entries.filter(item => item.status === 'done').length;
  $('#listBreakdown').textContent = `${total} 个词　·　复习 ${reviews}　新词 ${total - reviews}`;
  let note = `我的词库共 ${size} 个词，今天安排 ${total} 个。`;
  if (!size) note = '我的词库还是空的。先去大词典选词，或自己添加单词。';
  else if (total > dailyGoal) note += '已保留今天练过的词，明天按新目标安排。';
  else if (total < dailyGoal) note += '今天可学的词少于目标，可以继续加词。';
  if (outstanding) note += `还有 ${outstanding} 个到期词，调高目标可在今天继续复习。`;
  $('#planNote').textContent = note;
}

function renderStudyCard(size) {
  const word = currentWord();
  $('#wordCard').hidden = $('#recallPanel').hidden = !word;
  $('#studyNotice').hidden = Boolean(word);
  $('#soundButton').disabled = !word;
  if (word) {
    if ($('#wordCard').dataset.id !== word.id) {
      $('#wordCard').dataset.id = word.id;
      renderCurrentWord();
    } else {
      const index = todayWords.indexOf(word);
      $('#wordIndex').textContent = `WORD NO. ${String(index + 1).padStart(2, '0')}　·　${statusLabel(dayPlan.entries[index])}`;
    }
    return;
  }
  delete $('#wordCard').dataset.id;
  const waiting = dayPlan.entries.filter(item => item.status === 'again').length;
  const hasList = todayWords.length > 0;
  $('#noticeLabel').textContent = !hasList ? 'YOUR WORD GARDEN' : waiting ? 'REVISIT / 记忆回环' : 'DAILY GOAL / COMPLETE';
  $('#noticeTitle').textContent = !size ? '先收下你的第一个词' : !hasList ? '今天没有待学的词' : waiting ? '稍后再见一面' : '今日单词已学完 ✦';
  $('#noticeText').textContent = !size ? '在大词典里选择「加入我的词库」，或自己添加单词。今日学习只会从你的词库选词。'
    : !hasList ? '词库里的词都还没到复习时间。你也可以加入新词。'
    : waiting ? `还有 ${waiting} 个词将在一分钟内重新出现。现在可以翻看单词表，或先做测试。`
    : `今天完成了 ${todayWords.length} 个词。单词表和测试会保留到今天结束。`;
  $('#noticeAction').textContent = hasList ? '去测试 ↓' : '去大词典选词 →';
  $('#noticeExtra').textContent = hasList ? '再看一遍单词卡' : '自己添加单词';
}

function checkStudyClock() {
  if (Date.now() < wakeAt && todayKey === Study.dateKey(Date.now())) return false;
  const oldDate = todayKey;
  renderCounts(); renderLibrary();
  return oldDate !== todayKey;
}

function recordStudy(id, kind) {
  const entry = dayPlan.entries.find(item => item.id === id);
  if (!entry) return;
  if (Study.grade(entry, kind, schedule, Date.now())) {
    activity[todayKey] = (activity[todayKey] || 0) + 1;
    storage.set('sm_activity', activity);
  }
  storage.set('sm_schedule', schedule);
  storage.set('sm_day_plan', dayPlan);
  if (cardId === id) cardId = null;
  renderCounts(); renderLibrary();
}

function answerWord(kind) {
  if (checkStudyClock() || !currentWord()) return;
  recordStudy(cardId, kind);
  showToast(kind === 'again' ? '1 分钟后再复习这个词。' : kind === 'easy' ? '已记住，4 天后再复习。' : '已记住，明天再复习。');
  if ($('#wordCard').getBoundingClientRect().top < 0) jumpTo(currentWord() ? 'wordCard' : 'studyNotice');
}

function jumpTo(id) {
  document.getElementById(id).scrollIntoView({ block: 'start' });
}

function selectStudyCard(id) {
  if (!todayWords.some(word => word.id === id)) return;
  cardId = id;
  renderStudyCard(personalWords().length);
  jumpTo('wordCard');
}

function detailMarkup(word, row) {
  const extra = row?.satExtra || {};
  const terms = type => [...new Set([...(word[type] || []), ...(extra[type] || []), ...wordnetWords(row?.wordnetSenses, type)])].join(' · ');
  const example = word.example || extra.example || row?.wordnetSenses?.find(item => item.examples?.length)?.examples[0];
  const translation = word.example ? word.translation : extra.example ? extra.translation : 'WordNet 义项例句，可能使用同义词。';
  const fields = [
    ['音标 · 词性', [word.phonetic || (row?.phonetic && `/${row.phonetic}/`), senseParts(word) || (row && dictionaryPartOfSpeech(row))].filter(Boolean).join(' · ')],
    ['词根 · 前后缀', providedText(word.root) || providedText(extra.root) || rootsText(row?.roots)],
    ['同义词', terms('synonyms')], ['反义词', terms('antonyms')],
    ['词形变化', providedText(word.forms) || providedText(formatDictionaryForms(row?.exchange)) || providedText(extra.forms)],
    ['常用短语', word.phrases || extra.phrases], ['记忆线索', word.hook || extra.hook],
    ['例句', example && [example, translation].filter(Boolean).join('\n')],
    ['英文释义', word.englishDefinition || row?.definition]
  ];
  return fields.filter(([, value]) => providedText(value)).map(([label, value]) =>
    `<div><strong>${label}</strong><p>${escapeHtml(value)}</p></div>`).join('') || '<p>暂时没有更多资料。</p>';
}

function fillDetails(target, word) {
  target.innerHTML = detailMarkup(word, difficultyCache.get(Study.key(word.word)));
  studyReference(word.word).then(row => {
    if (target.isConnected && row && target.dataset.id === word.id) target.innerHTML = detailMarkup(word, row);
  });
}

function openLibraryWord(id) {
  if (todayWords.some(word => word.id === id)) {
    showView('learn');
    selectStudyCard(id);
    return;
  }
  const word = personalWords().find(item => item.id === id);
  if (!word) return;
  $('#libraryWordName').textContent = word.word;
  $('#libraryWordMeaning').textContent = senseMeanings(word) || '暂无中文释义';
  const target = $('#libraryWordDetails');
  target.dataset.id = word.id;
  fillDetails(target, word);
  $('#libraryWordDialog').showModal();
}

function renderDailyList() {
  const table = $('#dailyList');
  $('#toggleEnglish').textContent = hideEnglish ? '显示英文' : '隐藏英文';
  $('#toggleChinese').textContent = hideChinese ? '显示中文' : '隐藏中文';
  $('#toggleEnglish').setAttribute('aria-pressed', String(hideEnglish));
  $('#toggleChinese').setAttribute('aria-pressed', String(hideChinese));
  const masked = '<span class="masked" aria-label="已隐藏">••••••</span>';
  table.innerHTML = listOrder.map((id, i) => {
    const index = todayWords.findIndex(item => item.id === id);
    const word = todayWords[index], entry = dayPlan.entries[index];
    const open = expandedWords.has(id);
    return `<article class="study-item" data-id="${escapeHtml(id)}">
      <div class="study-row">
        <div class="study-en"><div class="spoken-line"><button data-card="${index}" title="打开单词卡">${hideEnglish ? masked : escapeHtml(word.word)}</button>${hideEnglish ? '' : Pronunciation.button(word.word)}</div><small class="state-${entry.status}">${statusLabel(entry)}</small></div>
        <div class="study-zh">${hideChinese ? masked : escapeHtml(listMeaning(word))}</div>
        <button class="expand-word" aria-label="第 ${i + 1} 个词的详细资料" aria-expanded="${open}" aria-controls="details-${i}" data-expand="${index}">⌄</button>
      </div>
      <div class="study-details" id="details-${i}" data-id="${escapeHtml(id)}" ${open ? '' : 'hidden'}></div>
    </article>`;
  }).join('');
  for (const target of table.querySelectorAll('.study-details:not([hidden])')) {
    fillDetails(target, todayWords.find(word => word.id === target.dataset.id));
  }
}

function initToday() {
  dailyGoal = Study.goal(storage.get('sm_daily_goal', 12));
  dayPlan = storage.get('sm_day_plan', null);
  $('#dailyGoal').addEventListener('input', event => {
    dailyGoal = Study.goal(event.target.value);
    storage.set('sm_daily_goal', dailyGoal);
    renderCounts();
  });
  document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => showView(button.dataset.go)));
  document.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', () => jumpTo(button.dataset.jump)));
  $('.brand').addEventListener('click', event => { event.preventDefault(); showView('learn'); });
  $('#noticeAction').addEventListener('click', () => todayWords.length ? jumpTo('dailyQuiz') : showView('dictionary'));
  $('#noticeExtra').addEventListener('click', () => todayWords.length ? selectStudyCard(todayWords[0].id) : showView('add'));
  $('#closeLibraryWord').addEventListener('click', () => $('#libraryWordDialog').close());
  $('#toggleEnglish').addEventListener('click', () => { hideEnglish = !hideEnglish; expandedWords.clear(); renderDailyList(); });
  $('#toggleChinese').addEventListener('click', () => { hideChinese = !hideChinese; expandedWords.clear(); renderDailyList(); });
  $('#shuffleList').addEventListener('click', () => {
    const mixed = shuffle(listOrder);
    if (mixed.length > 1 && mixed.every((id, index) => id === listOrder[index])) mixed.push(mixed.shift());
    listOrder = mixed;
    renderDailyList(); $('#dailyList').scrollTop = 0;
  });
  $('#sortList').addEventListener('click', () => {
    listOrder = [...todayWords].sort((a, b) => a.word.localeCompare(b.word, 'en', { sensitivity: 'base' })).map(word => word.id);
    renderDailyList(); $('#dailyList').scrollTop = 0;
  });
  $('#dailyList').addEventListener('click', event => {
    const card = event.target.closest('[data-card]');
    if (card) return selectStudyCard(todayWords[Number(card.dataset.card)].id);
    const button = event.target.closest('[data-expand]');
    if (!button) return;
    const word = todayWords[Number(button.dataset.expand)];
    const target = document.getElementById(button.getAttribute('aria-controls'));
    if (target.hidden) { expandedWords.add(word.id); fillDetails(target, word); }
    else expandedWords.delete(word.id);
    target.hidden = !target.hidden;
    button.setAttribute('aria-expanded', String(!target.hidden));
  });
  initDailyQuiz();
  window.addEventListener('focus', checkStudyClock);
  setInterval(checkStudyClock, 1000);
}
