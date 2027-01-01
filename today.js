let dailyGoal, dayPlan, todayWords = [], cardId = null, wakeAt = 0;
let selectedPlanGroupId = '';
let studyGroups = [], activeGroup = null, selectedGroupKey = null;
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
  if (entry.status === 'done') return '已达标 · ' + Study.intervals[starsFor(entry.id)] + ' 天后复习';
  const state = entry.status === 'again' ? '再看一次' : entry.status === 'seen' ? '待测试' : entry.review ? '复习' : entry.groupStudy ? '词组学习' : '新词';
  const stars = starsFor(entry.id);
  if (stars >= entry.targetStars) return state + (stars === 5 ? ' · 答对保持 5 星' : ' · 目标至少 ' + entry.targetStars + ' 星');
  return `${state} · ${stars} → ${entry.targetStars} 星`;
}

function libraryStatus(id) {
  const item = dayPlan.entries.find(entry => entry.id === id);
  if (item) return statusLabel(item);
  return schedule[id] ? new Date(schedule[id]).toLocaleDateString('zh-CN', {month:'numeric',day:'numeric'}) + ' 复习' : '查看词条';
}

function listMeaning(word) {
  if (!hasWordMeaning(word)) return '暂无中文释义';
  const text = senseMeanings(word);
  // Inflection notes may reveal the answer (e.g. “believe 的过去式”).
  return hideEnglish ? text.replace(/[a-z]+(?:[-'][a-z]+)*/gi, '•••') : text;
}

const doneCount = entries => entries.filter(item => item.status === 'done').length;
const unfinishedGroup = () => studyGroups.find(group => group.entries.some(item => item.status !== 'done'));

function syncToday(personal) {
  const now = Date.now(), prior = dayPlan;
  if (prior?.date !== Study.dateKey(now)) selectedPlanGroupId = '';
  const focus = WordGroups.get(selectedPlanGroupId);
  selectedPlanGroupId = focus?.id || '';
  dayPlan = Study.makeDailyPlan(personal, schedule, prior, dailyGoal, now, starsFor, focus);
  todayKey = dayPlan.date;
  const newDay = prior?.date !== todayKey;
  const scopeChanged = (prior?.focusGroup || '') !== selectedPlanGroupId;
  if (newDay || scopeChanged) {
    selectedGroupKey = null;
    hideEnglish = hideChinese = false;
  }
  if (newDay) {
    if ($('#learnView').classList.contains('active')) $('#pageKicker').textContent = 'DAILY DOSE / ' + dateLabel();
    if ($('#planView').classList.contains('active')) $('#pageKicker').textContent = 'STUDY PLAN / ' + dateLabel();
  }
  studyGroups = Study.groups(dayPlan.entries, Boolean(focus));
  const previousKey = activeGroup?.key;
  activeGroup = studyGroups.find(group => group.key === selectedGroupKey) || unfinishedGroup() || studyGroups[0];
  selectedGroupKey = activeGroup?.key;
  const byId = new Map(personal.map(word => [word.id, word]));
  const entries = activeGroup?.entries || [];
  const ids = entries.map(entry => entry.id);
  const changed = newDay || scopeChanged || previousKey !== selectedGroupKey;
  if (changed || todayWords.some(word => !ids.includes(word.id))) {
    resetDailyQuiz();
    expandedWords.clear();
    listOrder = [];
    cardId = null;
    $('#dailyList').scrollTop = 0;
  } else if (todayWords.length !== ids.length && !$('#quizSetup').hidden) {
    resetDailyQuiz();
  }
  todayWords = ids.map(id => byId.get(id));
  dayPlan.group = selectedGroupKey;
  if (JSON.stringify(prior) !== JSON.stringify(dayPlan)) storage.set('sm_day_plan', dayPlan);
  listOrder = listOrder.filter(id => ids.includes(id));
  listOrder.push(...ids.filter(id => !listOrder.includes(id)));
  wakeAt = Study.nextDay(now);
  for (const entry of dayPlan.entries) {
    if (entry.retryAt > now) wakeAt = Math.min(wakeAt, entry.retryAt);
  }
  for (const word of personal) {
    if (schedule[word.id] > now) wakeAt = Math.min(wakeAt, schedule[word.id]);
  }
  if (!ids.includes(cardId)) cardId = Study.nextCard(entries, schedule, now)?.id || null;
  renderProgress();
  renderPlan(personal.length);
  renderGroups();
  renderStudyCard(personal.length);
  renderDailyList();
  $('#dailyListPanel').hidden = $('#dailyQuiz').hidden = !ids.length;
  if (typeof DailyExam !== 'undefined') DailyExam.sync();
  document.querySelectorAll('[data-jump]').forEach(button => { button.hidden = !ids.length; });
}

function switchGroup(key) {
  if (checkStudyClock() || !studyGroups.some(g => g.key === key)) return;
  selectedGroupKey = key;
  syncToday(personalWords());
  jumpTo('groupPanel');
}

function renderGroups() {
  $('#groupPanel').hidden = !activeGroup;
  if (!activeGroup) return;
  $('#groupTabs').innerHTML = studyGroups.map(group => {
    const count = doneCount(group.entries), size = group.entries.length;
    return `<button type="button" data-group="${group.key}" aria-pressed="${activeGroup === group}">
      ${group.label}<b>${count === size ? '✓ ' : ''}${count} / ${size}</b></button>`;
  }).join('');
  $('#groupRules').textContent = activeGroup.review
    ? '复习目标按开始时的星级计算，每个词至少升 1 星，满星词答对并保持 5 星。'
    : dayPlan.focusGroup ? '仅学习所选词组。新词达到 2 星，已学词按起始星级提升 1 星，满星词答对即可。'
      : '每个新词在测试中达到 2 星才算学会。翻卡不计星，复习不占新词名额。';
  $('#listTitle').textContent = activeGroup.label + ' · 单词表';
  $('#quizHeading').textContent = activeGroup.label + ' · 测试';
  $('#listBreakdown').textContent = `本组已达标 ${doneCount(activeGroup.entries)} / ${todayWords.length} 词`;
}

function displayGoal(words) {
  $('#dailyGoal').value = words;
  $('#dailyGoal').setAttribute('aria-valuetext', `每天 ${words} 个新词`);
  $('#goalValue').value = words;
  $('.goal-rail').style.setProperty('--goal-fill', `${Study.goalPosition(words) * 100}%`);
}

function initGoalControls() {
  const slider = $('#dailyGoal'), field = $('#goalValue'), rail = $('.goal-rail');
  const track = $('.goal-slider');
  let dragging = null;
  function save(words) {
    const next = Study.goal(words);
    displayGoal(next);
    if (next === dailyGoal) return;
    dailyGoal = next;
    storage.set('sm_daily_goal', dailyGoal);
    renderCounts();
  }
  // Keep native keyboard steps of one word. Only pointer input needs the split scale.
  slider.addEventListener('input', () => save(slider.valueAsNumber));
  function preview(event) {
    const { left, width } = rail.getBoundingClientRect();
    const x = event.clientX - left;
    // Rounding device coordinates must not miss either end or the midpoint.
    if (x <= 1) return displayGoal(1);
    if (x >= width - 1) return displayGoal(1000);
    displayGoal(Math.abs(x - width / 2) <= 1 ? 100 : Study.goalAt(x / width));
  }
  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || dragging !== null) return;
    event.preventDefault();
    slider.focus({preventScroll: true});
    dragging = event.pointerId;
    track.setPointerCapture(dragging);
    preview(event);
  });
  // Chromium can deliver a quick drag's final event outside the range before capture starts.
  window.addEventListener('pointermove', event => {
    if (event.pointerId === dragging) preview(event);
  });
  window.addEventListener('pointerup', event => {
    if (event.pointerId !== dragging) return;
    dragging = null;
    preview(event);
    save(slider.valueAsNumber);
  });
  function cancelDrag(event) {
    if (dragging === null || (event.type !== 'blur' && event.pointerId !== dragging)) return;
    dragging = null;
    displayGoal(dailyGoal);
  }
  window.addEventListener('blur', cancelDrag);
  window.addEventListener('pointercancel', cancelDrag);
  track.addEventListener('lostpointercapture', cancelDrag);
  $('#goalMidpoint').addEventListener('click', () => save(100));
  const commitField = () => save(field.value === '' ? dailyGoal : Math.max(1, field.valueAsNumber));
  field.addEventListener('change', commitField);
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    if (event.key === 'Escape') field.value = dailyGoal;
    else commitField();
    field.blur();
  });
}

function renderPlan(size) {
  const reviews = dayPlan.entries.filter(item => item.review).length;
  const fresh = dayPlan.entries.length - reviews;
  if (document.activeElement !== $('#goalValue')) displayGoal(dailyGoal);
  WordGroups.renderPlan(selectedPlanGroupId);
  const focus = WordGroups.get(selectedPlanGroupId);
  $('#regularGoalControls').hidden = Boolean(focus);
  $('#regularReviewRules').hidden = Boolean(focus);
  $('#planNewLabel').textContent = focus ? '词组学习' : '今日新词';
  $('#planReview').textContent = reviews;
  $('#planNew').textContent = fresh;
  $('#planDone').textContent = doneCount(dayPlan.entries);
  const planned = focus ? fresh : dailyGoal;
  const full = Math.floor(planned / 20), rest = planned % 20;
  const sizes = full > 3 ? [`${full} × 20`] : Array(full).fill(20);
  if (rest) sizes.push(rest);
  $('#goalGroups').textContent = planned ? `${focus ? '词组' : '新词'}分 ${Math.ceil(planned / 20)} 组　·　${sizes.join(' + ')} 词` : '词组暂无单词';
  let note = `今天安排 ${fresh} 个新词，另有 ${reviews} 个到期复习词。`;
  if (focus) note = `今日词组「${focus.name}」共 ${fresh} 词。${fresh ? '' : '可以前往我的词库添加该组单词。'}`;
  else if (!size) note = '我的词库还是空的。先去大词典选词，或自己添加单词。';
  else if (fresh > dailyGoal) note += '已保留今天练过的新词，明天按新目标安排。';
  else if (fresh < dailyGoal) note += '可学的新词少于计划，可以继续加词。';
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
      $('#wordIndex').textContent = `WORD NO. ${String(index + 1).padStart(2, '0')}　·　${statusLabel(activeGroup.entries[index])}`;
      $('#cardStars').innerHTML = starMeter(word.id);
    }
    return;
  }
  delete $('#wordCard').dataset.id;
  const entries = activeGroup?.entries || [];
  const waiting = entries.filter(item => item.status === 'again').length;
  const remaining = entries.length - doneCount(entries);
  const next = unfinishedGroup();
  $('#noticeLabel').textContent = activeGroup?.label || 'YOUR WORD GARDEN';
  $('#noticeTitle').textContent = !size ? '先收下你的第一个词' : !activeGroup ? '今天没有待学的词'
    : remaining ? '还有 ' + remaining + ' 个词待达标' : next ? '本组已达标 ✦' : '今日单词已学完 ✦';
  $('#noticeText').textContent = dayPlan.focusGroup && !activeGroup ? '当前词组没有单词，可以在我的词库中管理组内单词，或更换今天的学习范围。'
    : !size ? '在大词典里选择「加入我的词库」，或自己添加单词。'
    : !activeGroup ? '词库里的词都还没到复习时间。你也可以加入新词。'
    : remaining ? (waiting ? `还有 ${waiting} 个词将在一分钟内重新出现。` : '') + '做测试提升星级，达到每个词的目标后完成本组。'
    : next ? '继续学习「' + next.label + '」，或回看本组词卡。'
    : `今天已达标 ${dayPlan.entries.length} 个词。下次复习将按每个词的星级安排。`;
  $('#noticeAction').textContent = !activeGroup ? dayPlan.focusGroup ? '去我的词库 →' : '去大词典选词 →' : !remaining && next ? '继续下一组 →' : '去测试 ↓';
  $('#noticeExtra').textContent = activeGroup ? '再看一遍单词卡' : dayPlan.focusGroup ? '调整计划' : '自己添加单词';
}

function checkStudyClock() {
  if (Date.now() < wakeAt && todayKey === Study.dateKey(Date.now())) return false;
  const oldDate = todayKey;
  renderCounts(); renderLibrary();
  return oldDate !== todayKey;
}

function recordStudy(id, rating) {
  const entry = dayPlan.entries.find(item => item.id === id);
  if (!entry || !rating) return '';
  if (Study.gradeDailyPlan(dayPlan, entry, rating.after, schedule, Date.now())) {
    activity[todayKey] = (activity[todayKey] || 0) + 1;
    storage.set('sm_activity', activity);
  }
  storage.set('sm_schedule', schedule);
  storage.set('sm_day_plan', dayPlan);
  if (cardId === id) cardId = null;
  renderCounts(); renderLibrary();
  if (typeof StudyCircle!=='undefined' && !entry.review && entry.status==='done') StudyCircle.goal(dayPlan,dailyGoal);
  return entry.status === 'done' ? `已达标，${Study.intervals[rating.after]} 天后复习。`
    : `本次目标 ${entry.targetStars} 星，还差 ${entry.targetStars - rating.after} 星。`;
}

function answerWord(kind) {
  if (checkStudyClock() || !currentWord()) return;
  if (kind === 'easy') return jumpTo('dailyQuiz');
  const entry = activeGroup.entries.find(item => item.id === cardId);
  Study.seeCard(entry, kind === 'again', Date.now());
  storage.set('sm_day_plan', dayPlan);
  cardId = null;
  renderCounts(); renderLibrary();
  if (entry.status === 'again') showToast('1 分钟后再看这个词。');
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
  const terms = Study.relationLists(word, row);
  const example = word.example || extra.example || row?.wordnetSenses?.find(item => item.examples?.length)?.examples[0];
  const translation = word.example ? word.translation : extra.example ? extra.translation : 'WordNet 义项例句，可能使用同义词。';
  const fields = [
    ['音标 · 词性', [word.phonetic || (row?.phonetic && `/${row.phonetic}/`), senseParts(word) || (row && dictionaryPartOfSpeech(row))].filter(Boolean).join(' · ')],
    ['词根 · 前后缀', providedText(word.root) || providedText(extra.root) || rootsText(row?.roots)],
    ['词形变化', providedText(word.forms) || providedText(formatDictionaryForms(row?.exchange)) || providedText(extra.forms)],
    ['常用短语', word.phrases || extra.phrases],
    ['例句', example && [example, translation].filter(Boolean).join('\n')],
    ['英文释义', word.englishDefinition || row?.definition]
  ];
  const relations = `<div><strong>同义词（${terms.synonyms.length}）</strong><p class="tag-list">${tagHtml(terms.synonyms)}</p></div><div><strong>反义词（${terms.antonyms.length}）</strong><p class="tag-list warm">${tagHtml(terms.antonyms)}</p></div>`;
  return hookDetails(word, row) + relations + fields.filter(([, value]) => providedText(value)).map(([label, value]) =>
    `<div><strong>${label}</strong><p>${escapeHtml(value)}</p></div>`).join('');
}

function fillDetails(target, word) {
  target.innerHTML = detailMarkup(word, difficultyCache.get(Study.key(word.word)));
  studyReference(word.word).then(row => {
    if (target.isConnected && row && target.dataset.id === word.id) target.innerHTML = detailMarkup(word, row);
  });
}

function openLibraryWord(id) {
  const group = studyGroups.find(item => item.entries.some(entry => entry.id === id));
  if (group) {
    if (group !== activeGroup) switchGroup(group.key);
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
    const word = todayWords[index], entry = activeGroup.entries[index];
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
  selectedPlanGroupId = dayPlan?.date === Study.dateKey(Date.now()) ? dayPlan.focusGroup || '' : '';
  selectedGroupKey = dayPlan?.group;
  $('#groupTabs').addEventListener('click', event => {
    const button = event.target.closest('[data-group]');
    if (button) switchGroup(button.dataset.group);
  });
  initGoalControls();
  $('#planWordGroup').addEventListener('change', event => {
    const id = event.target.value;
    checkStudyClock();
    selectedPlanGroupId = id;
    renderCounts(); renderLibrary();
  });
  document.querySelectorAll('[data-go]').forEach(button => button.addEventListener('click', () => showView(button.dataset.go)));
  document.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', () => jumpTo(button.dataset.jump)));
  $('.brand').addEventListener('click', event => { event.preventDefault(); showView('learn'); });
  $('#noticeAction').addEventListener('click', () => {
    if (!activeGroup) return showView(dayPlan.focusGroup ? 'library' : 'dictionary');
    const next = unfinishedGroup();
    if (next && doneCount(activeGroup.entries) === todayWords.length) return switchGroup(next.key);
    jumpTo('dailyQuiz');
  });
  $('#noticeExtra').addEventListener('click', () => todayWords.length ? selectStudyCard(todayWords[0].id) : showView(dayPlan.focusGroup ? 'plan' : 'add'));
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
