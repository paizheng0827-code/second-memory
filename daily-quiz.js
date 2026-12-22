let quizSession = null, quizMode = 'meaning', quizRun = 0;
const relationLabel = type => type === 'synonyms' ? '同义词' : type === 'antonyms' ? '反义词' : '两者都不是';
const relationGuide = globalThis.desktop?.mobile ? '轻点选项依次切换同义词、反义词、未选。两者都不是的选项留空。' : '左键标同义词，右键标反义词，再按同一键取消。两者都不是的选项留空，然后点「确认答案」。';
const meaningGuide = '看英文，选出对应的中文释义。每题只有一个正确答案。';

function quizSetPanel(name) {
  for (const panel of ['Setup', 'Play', 'Result']) $('#quiz' + panel).hidden = name !== panel;
}

function updateQuizScope() {
  const remaining = $('#quizQuestionCount').value === 'remaining';
  const count = activeGroup?.entries.filter(item => item.status !== 'done').length || 0;
  $('#startQuiz').disabled = remaining && !count;
  $('#quizSetupStatus').textContent = remaining && !count
    ? '本组已全部达标。可选择「本组全部」再练一轮。'
    : (remaining ? '本组还有 ' + count + ' 个词未达标。' : '') +
      (quizMode === 'relation' ? '只考有同义词或反义词、且选项有中文释义的词。' : '答对加 1 星，答错减 1 星。');
}

function resetDailyQuiz(mode = quizMode) {
  quizSession = null;
  quizRun++;
  quizMode = mode;
  quizSetPanel('Setup');
  updateQuizScope();
  $('#quizInstructions').textContent = mode === 'relation' ? relationGuide : meaningGuide;
  $('#optionLabel').hidden = mode === 'relation';
  document.querySelectorAll('[data-quiz-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.quizMode === mode)));
}

async function distractorsFor(word, row, lemma, pool, count) {
  const blocked = Study.relationKeys(word, row, lemma);
  const targets = new Set([word.word, lemma?.word].filter(Boolean).map(Study.key));
  const distractors = [];
  const offset = Math.floor(Math.random() * pool.length);
  for (let i = 0; i < pool.length && distractors.length < count; i++) {
    const candidate = pool[(offset + i) % pool.length];
    const key = Study.key(candidate.word);
    if (blocked.has(key) || !/^[a-z][a-z .'-]*$/i.test(key)) continue;
    const translation = quizMeaning(candidate);
    if (!translation || quizOverlap(word, candidate) || translation === quizMeaning(word)) continue;
    const reference = await studyReference(candidate.word);
    // Also check the reverse direction. Some dictionaries only list a link on one entry.
    const reverse = Study.relationKeys(candidate, reference);
    if ([...targets].some(value => reverse.has(value))) continue;
    if (reference?.translation && quizOverlap(word, { meaning: reference.translation })) continue;
    if (row?.translation && quizOverlap({ meaning: row.translation }, candidate)) continue;
    distractors.push({ text: candidate.word, translation, type: null });
    blocked.add(key);
  }
  return distractors;
}

async function makeRelationQuestion(word, known, pool) {
  const row = await studyReference(word.word);
  const base = row?.exchange?.match(/(?:^|\/)0:([^/]+)/)?.[1];
  const lemma = base && Study.key(base) !== Study.key(word.word) ? await studyReference(base) : null;
  const terms = Study.relationTerms(word, row, lemma);
  if (!terms.length || !quizMeaning(word)) return null;
  // Human-entered glosses take priority. Only use translated English options.
  const missing = terms.map(item => Study.key(item.text)).filter(key => !known.has(key));
  for (let i = 0; i < missing.length; i += 100) {
    const keys = missing.slice(i, i + 100);
    const meanings = window.desktop?.dictionaryTranslations
      ? await window.desktop.dictionaryTranslations(keys)
      : await Promise.all(keys.map(async key => (await studyReference(key))?.translation));
    keys.forEach((key, j) => known.set(key, quizMeaning({ meaning: meanings[j] })));
  }
  const translated = terms.map(term => ({ ...term, translation: known.get(Study.key(term.text)) })).filter(item => item.translation);
  if (!translated.length) return null;
  const synonyms = shuffle(translated.filter(item => item.type === 'synonyms'));
  const antonyms = shuffle(translated.filter(item => item.type === 'antonyms'));
  const options = [];
  // Leave room for one to three unrelated options even when both lists are long.
  const relatedLimit = 3 + Math.floor(Math.random() * 3);
  while ((synonyms.length || antonyms.length) && options.length < relatedLimit) {
    if (synonyms.length) options.push(synonyms.pop());
    if (antonyms.length && options.length < relatedLimit) options.push(antonyms.pop());
  }
  const distractors = await distractorsFor(word, row, lemma, pool, Math.min(3, 6 - options.length));
  if (!distractors.length || options.length + distractors.length < 3) return null;
  options.push(...distractors);
  return { word, options: shuffle(options), base: lemma?.word };
}

// Some inflections have only a cross-reference (e.g. "went" -> "go").
// Prefer the matching sense of the base word so that "flew" doesn't mean the insect.
async function meaningQuizWord(word) {
  if (choiceMeaning(word)) return word;
  const row = await studyReference(word.word);
  const direct = cleanChoiceText(row?.translation);
  if (direct) return { ...word, senses: [], meaning: direct };
  const notes = [...wordSenses(word).map(s => s.meaning), row?.translation].filter(Boolean).join('\n');
  const base = row?.exchange?.match(/(?:^|\/)0:([^/]+)/)?.[1] ||
    (quizFormNote.test(notes) && notes.match(/([a-z][a-z'-]*)\s*的\s*(?:过去|现在|第|三单|单数|复数|比较级|最高级|时态)/i)?.[1]);
  if (!base || Study.key(base) === Study.key(word.word)) return null;
  const lemma = await studyReference(base);
  const forms = row?.exchange?.match(/(?:^|\/)1:([^/]+)/)?.[1] || '';
  const preferred = /[pdi3]/.test(forms) || /过去|现在|人称|三单|分词/.test(notes) ? /^v[ti]?\./i
    : /[rt]/.test(forms) || /比较级|最高级/.test(notes) ? /^(?:a|adj|adv)\./i : /^n\./i;
  const lines = (lemma?.translation || '').split('\n');
  const local = allWords().find(item => Study.key(item.word) === Study.key(base));
  const meaning = cleanChoiceText(lines.find(line => preferred.test(line.trim()))) ||
    (local && choiceMeaning(local)) || cleanChoiceText(lines[0]);
  return meaning ? { ...word, senses: [], meaning } : null;
}

async function beginQuiz(remainingOnly = $('#quizQuestionCount').value === 'remaining') {
  if (checkStudyClock() || !todayWords.length) return;
  const token = ++quizRun, mode = quizMode;
  const count = Math.min(8, Math.max(3, Number($('#quizOptionCount').value) || 4));
  const words = shuffle(todayWords.filter((_, i) => !remainingOnly || activeGroup.entries[i].status !== 'done'));
  if (!words.length) { updateQuizScope(); return; }
  const limit = remainingOnly ? words.length : Math.min(Number($('#quizQuestionCount').value) || words.length, words.length);
  const questions = [];
  const known = new Map(), personal = personalWords();
  const pool = mode === 'relation' ? shuffle([...personal, ...satWords, ...seedWords]) : [];
  if (mode === 'relation') {
    for (const word of [...satWords, ...seedWords, ...customWords]) {
      if (quizMeaning(word)) known.set(Study.key(word.word), quizMeaning(word));
    }
  }
  $('#startQuiz').disabled = true;
  $('#quizSetupStatus').textContent = '正在从本组词表准备题目…';
  try {
    for (let word of words) {
      if (mode === 'meaning') {
        word = await meaningQuizWord(word);
      } else if (!quizMeaning(word)) {
        const row = await studyReference(word.word);
        if (row?.translation) word = { ...word, senses: [], meaning: row.translation };
      }
      if (token !== quizRun) return;
      if (!word || !quizMeaning(word)) continue;
      // Only the Chinese distractor pool may be widened if today's list is very small.
      const question = mode === 'relation' ? await makeRelationQuestion(word, known, pool)
        : makeQuizQuestion(word, words, count) || makeQuizQuestion(word, personal, count)
          || makeQuizQuestion(word, [...personal, ...satWords, ...seedWords], count);
      if (token !== quizRun) return;
      if (question) questions.push(question);
      if (questions.length >= limit) break;
    }
    if (!questions.length) {
      $('#quizSetupStatus').textContent = mode === 'relation'
        ? '今天的词暂无可用的同反义词和中文翻译。可以试试词义测试，或添加带同反义词的词条。'
        : '今天的词暂无可用中文释义，请检查词条或减少选项。';
      return;
    }
    startRound(questions, mode, limit - questions.length);
  } catch (error) {
    if (token === quizRun) $('#quizSetupStatus').textContent = '准备测试失败，请重试。' + error.message;
  } finally {
    if (token === quizRun) $('#startQuiz').disabled = false;
  }
}

function startRound(questions, mode, omitted = 0) {
  quizSession = { questions, mode, omitted, index: 0, results: [], finished: false };
  quizSetPanel('Play');
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const session = quizSession;
  const question = session.questions[session.index];
  const relation = session.mode === 'relation';
  session.answered = false;
  session.choices = [];
  $('#quizProgress').textContent = `${relation ? '同 / 反义词' : '词义'}　${session.index + 1} / ${session.questions.length}${session.omitted ? '　·　资料不足 ' + session.omitted + ' 题' : ''}`;
  $('#quizWord').textContent = question.word.word;
  $('#quizPrompt').textContent = relation ? '哪些是它的同义词或反义词？' : '这个词是什么意思？';
  $('#quizWordPos').hidden = !relation;
  $('#quizWordPos').textContent = relation ? (question.base ? `按原形 ${question.base} 判断。` : '') + relationGuide : '';
  $('#quizOptions').innerHTML = question.options.map((option, i) => {
    const choice = `<button type="button" class="quiz-option" data-quiz-option="${i}" ${relation ? 'aria-pressed="false"' : ''}>
      <span>${String.fromCharCode(65 + i)}</span><div><b>${escapeHtml(option.text)}</b><small></small></div>
    </button>`;
    return relation ? `<div class="spoken-option">${choice}${Pronunciation.button(option.text)}</div>` : choice;
  }).join('');
  $('#quizFeedback').textContent = '';
  $('#nextQuiz').hidden = true;
  $('#skipQuiz').hidden = false;
  $('#confirmQuiz').hidden = !relation;
  $('#confirmQuiz').disabled = true;
  jumpTo('dailyQuiz');
}

function markRelation(index, type) {
  const session = quizSession;
  if (!session || session.answered || session.finished || session.mode !== 'relation') return;
  Study.toggleChoice(session.choices, index, type);
  const button = $('#quizOptions').querySelectorAll('[data-quiz-option]')[index];
  const choice = session.choices[index];
  button.dataset.choice = choice || '';
  button.setAttribute('aria-pressed', String(Boolean(choice)));
  button.querySelector('small').textContent = choice ? relationLabel(choice) : '';
  $('#confirmQuiz').disabled = !session.choices.some(Boolean);
}

function ratingChange(rating) {
  if (!rating) return '';
  return rating.before === rating.after ? `记忆程度保持 ${rating.after} 星`
    : `记忆程度 ${rating.before} → ${rating.after} 星`;
}

function gradeQuiz(index) {
  if (checkStudyClock()) return;
  const session = quizSession;
  if (!session || session.answered || session.finished) return;
  const question = session.questions[session.index];
  const relation = session.mode === 'relation';
  if (relation ? !session.choices.some(Boolean) : !question.options[index]) return;
  const matches = relation ? Study.evaluate(question.options, session.choices) : [];
  const right = relation ? matches.every(Boolean) : question.options[index].correct;
  session.answered = true;
  const rating = scoreWord(question.word.id, right);
  document.dispatchEvent(new CustomEvent('quiz-graded', { detail: { correct: right } }));
  session.results.push({ question, outcome: right ? 'correct' : 'wrong', matches, choices: [...session.choices], index, rating });
  $('#quizOptions').querySelectorAll('[data-quiz-option]').forEach((button, i) => {
    const option = question.options[i];
    button.disabled = true;
    if (relation) {
      button.classList.add(matches[i] ? 'correct' : 'incorrect');
      const marked = session.choices[i] ? '你选了' + relationLabel(session.choices[i]) : '未标记';
      button.querySelector('small').textContent = `${matches[i] ? '✓' : '✗'} ${relationLabel(option.type)}${matches[i] ? '' : '（' + marked + '）'}\n${option.translation}`;
    } else {
      if (option.correct) button.classList.add('correct');
      else if (i === index) button.classList.add('incorrect');
    }
  });
  if (relation) $('#quizWordPos').textContent = senseMeanings(question.word);
  const score = relation ? `分对了 ${matches.filter(Boolean).length} / ${matches.length} 项。` : '';
  const progress = recordStudy(question.word.id, rating);
  $('#quizFeedback').textContent = (right ? '答对啦！' : '再记一次。') + score + ratingChange(rating) + '　' + progress;
  $('#confirmQuiz').hidden = $('#skipQuiz').hidden = true;
  $('#nextQuiz').hidden = false;
  $('#nextQuiz').textContent = session.index + 1 === session.questions.length ? '查看总结 →' : '下一题 →';
  jumpTo('dailyQuiz');
}

function advanceQuiz(skip) {
  const session = quizSession;
  if (!session || session.finished) return;
  if (skip && session.answered) return;
  if (!skip && !session.answered) return;
  if (skip) session.results.push({ question: session.questions[session.index], outcome: 'skipped' });
  session.index++;
  if (session.index < session.questions.length) renderQuizQuestion();
  else finishQuiz();
}

function finishQuiz() {
  const session = quizSession;
  if (!session || session.finished) return;
  session.finished = true;
  const { questions, results } = session;
  const count = outcome => results.filter(result => result.outcome === outcome).length;
  const correct = count('correct'), wrong = count('wrong'), answered = correct + wrong;
  const other = questions.length - results.length;
  $('#quizResultTitle').textContent = (session.mode === 'relation' ? '同 / 反义词测试' : '词义测试') + ' · 本轮总结';
  const stats = [`共 ${questions.length} 题`, `答对 ${correct}`, `答错 ${wrong}`, `跳过 ${count('skipped')}`];
  if (other) stats.push(`未作答 ${other}`);
  if (answered) stats.push(`已答正确率 ${Math.round(correct / answered * 100)}%`);
  if (session.omitted) stats.push(`资料不足未出题 ${session.omitted}`);
  const remaining = todayWords.length - doneCount(activeGroup.entries);
  stats.push(remaining ? `本组还有 ${remaining} 词待达标` : '本组已达标 ✓');
  $('#practiceRemaining').hidden = !remaining;
  $('#nextGroup').hidden = Boolean(remaining) || !unfinishedGroup();
  $('#quizSummary').textContent = stats.join('　·　');
  $('#quizReview').innerHTML = results.map(({ question, outcome, matches, index, choices, rating }) => {
    const label = { correct: '✓ 答对', wrong: '✗ 答错', skipped: '跳过' }[outcome];
    const lines = session.mode === 'relation' ? question.options.map((option, i) => {
      const answer = matches && !matches[i] ? `（${choices[i] ? '你选了' + relationLabel(choices[i]) : '未标记'}）` : '';
      return `<p>${matches ? matches[i] ? '✓ ' : '✗ ' : ''}${escapeHtml(option.text)} · ${relationLabel(option.type)}${answer}　${escapeHtml(option.translation)}</p>`;
    }).join('') : outcome === 'wrong' ? `<p>你选了　${escapeHtml(question.options[index].text)}</p>` : '';
    return `<details class="quiz-record ${outcome}" ${outcome === 'wrong' ? 'open' : ''}><summary><strong>${escapeHtml(question.word.word)}</strong>　${label}　${ratingChange(rating)}</summary><p>${escapeHtml(session.mode === 'meaning' ? question.options.find(option => option.correct).text : senseMeanings(question.word))}</p>${lines}</details>`;
  }).join('');
  $('#retryMistakes').hidden = !wrong;
  quizSetPanel('Result');
  jumpTo('dailyQuiz');
}

function initDailyQuiz() {
  resetDailyQuiz('meaning');
  document.querySelectorAll('[data-quiz-mode]').forEach(button =>
    button.addEventListener('click', () => resetDailyQuiz(button.dataset.quizMode)));
  $('#quizQuestionCount').addEventListener('change', () => {
    if ($('#quizSetup').hidden) return;
    quizRun++;
    updateQuizScope();
  });
  $('#startQuiz').addEventListener('click', () => beginQuiz());
  $('#practiceRemaining').addEventListener('click', () => {
    resetDailyQuiz('meaning');
    beginQuiz(true);
    jumpTo('dailyQuiz');
  });
  $('#nextGroup').addEventListener('click', () => switchGroup(unfinishedGroup()?.key));
  $('#quizOptions').addEventListener('click', event => {
    const button = event.target.closest('[data-quiz-option]');
    if (!button || button.disabled) return;
    const index = Number(button.dataset.quizOption);
    if (quizSession?.mode === 'relation') {
      const prior = quizSession.choices[index];
      markRelation(index, globalThis.desktop?.mobile ? (prior ? 'antonyms' : 'synonyms') : event.shiftKey ? 'antonyms' : 'synonyms');
    }
    else gradeQuiz(index);
  });
  $('#quizOptions').addEventListener('contextmenu', event => {
    const button = event.target.closest('[data-quiz-option]');
    if (!button || quizSession?.mode !== 'relation') return;
    event.preventDefault();
    if (!button.disabled) markRelation(Number(button.dataset.quizOption), 'antonyms');
  });
  $('#confirmQuiz').addEventListener('click', () => gradeQuiz());
  $('#nextQuiz').addEventListener('click', () => advanceQuiz(false));
  $('#skipQuiz').addEventListener('click', () => advanceQuiz(true));
  $('#quitQuiz').addEventListener('click', finishQuiz);
  $('#resetQuiz').addEventListener('click', () => resetDailyQuiz());
  $('#retryMistakes').addEventListener('click', () => {
    const wrong = quizSession?.results.filter(result => result.outcome === 'wrong') || [];
    if (wrong.length) startRound(shuffle(wrong).map(({ question }) => ({ ...question, options: shuffle(question.options) })), quizSession.mode);
  });
}
