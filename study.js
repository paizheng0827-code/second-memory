// The daily snapshot stores personal IDs only. Dictionary records never become study targets.
const Study = (() => {
  const dateKey = time => new Date(time).toLocaleDateString('en-CA');
  const goal = value => Math.min(1000, Math.max(1, Math.round(Number(value) || 12)));
  // Give 1–100 and 100–1000 equal space. Storage always contains the actual word count.
  function goalPosition(words) {
    const n = goal(words);
    return n <= 100 ? (n - 1) / (100 - 1) / 2 : .5 + (n - 100) / (1000 - 100) / 2;
  }
  function goalAt(position) {
    const p = Math.min(1, Math.max(0, position));
    return Math.round(p <= .5 ? 1 + p * 2 * 99 : 100 + (p - .5) * 2 * 900);
  }
  function nextDay(now, days = 1) {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  const intervals = [0, 0, 1, 2, 4, 7];
  const targetFor = (review, stars) => review ? Math.min(5, Math.max(2, stars + 1)) : 2;

  function makePlan(personal, schedule, old, target, now, starsFor = () => 0) {
    const date = dateKey(now);
    const sameDay = old?.date === date;
    const ids = new Set(personal.map(word => word.id));
    const prior = new Map((Array.isArray(old?.entries) ? old.entries : [])
      .filter(item => ids.has(item.id)).map(item => [item.id, item]));
    const reviews = [], fresh = [];
    // Keep each review's starting level until it actually passes, even across midnight.
    for (const id of new Set([...prior.keys(), ...ids])) {
      const previous = prior.get(id);
      const current = previous && (sameDay || previous.status !== 'done') ? previous : null;
      if (!current && schedule[id] > now) continue;
      const startStars = current?.startStars ?? starsFor(id);
      const review = current ? current.review : Object.hasOwn(schedule, id) || startStars >= 2;
      const targetStars = current?.targetStars ?? targetFor(review, startStars);
      const entry = { id, review, startStars, targetStars, status: 'pending' };
      if (current && sameDay) {
        Object.assign(entry, current);
        // Older versions granted completion for just looking at a flashcard.
        if (current.targetStars == null && current.status === 'done') {
          entry.status = !review && startStars >= 2 ? 'done' : 'seen';
        }
        if (entry.status === 'again' && !entry.retryAt) entry.retryAt = schedule[id] || now;
      }
      (review ? reviews : fresh).push(entry);
    }
    // Changing the slider cannot remove a word already practised today.
    let slots = goal(target) - fresh.filter(e => e.status !== 'pending').length;
    const selected = fresh.filter(e => e.status !== 'pending' || slots-- > 0);
    if (!sameDay) reviews.sort((a,b) => schedule[a.id] - schedule[b.id]);
    return { date, entries: [...selected, ...reviews] };
  }

  function groups(entries) {
    const result = [];
    for (const review of [false, true]) {
      const list = entries.filter(e => e.review === review);
      for (let i = 0; i < list.length; i += 20) {
        const number = i / 20 + 1;
        const label = review ? '到期复习' : '今日新词';
        result.push({
          key: (review ? 'review-' : 'new-') + number,
          label: label + (list.length >= 20 ? ' · 第 ' + number + ' 组' : ''),
          review, entries: list.slice(i, i + 20)
        });
      }
    }
    return result;
  }

  function ready(entry, schedule, now) {
    return entry.status === 'pending' || (entry.status === 'again' && entry.retryAt <= now);
  }

  function nextCard(entries, schedule, now) {
    return entries.find(item => item.status === 'again' && ready(item, schedule, now))
      || entries.find(item => item.status === 'pending');
  }

  function seeCard(entry, again, now) {
    if (entry.status === 'done') return;
    entry.status = again ? 'again' : 'seen';
    if (again) entry.retryAt = now + 60000;
    else delete entry.retryAt;
  }

  function grade(entry, stars, schedule, now) {
    const passed = stars >= entry.targetStars;
    const credit = passed && !entry.credited;
    if (credit) entry.credited = true;
    if (passed) {
      entry.status = 'done';
      delete entry.retryAt;
      schedule[entry.id] = nextDay(now, intervals[stars]);
    } else {
      entry.status = 'seen';
      delete entry.retryAt;
      // A later wrong answer can undo a pass. Keep the original target on the next attempt.
      if (entry.review) schedule[entry.id] = Math.min(schedule[entry.id] ?? now, now);
      else delete schedule[entry.id];
    }
    return credit;
  }

  const key = text => String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
  // Block every known relative, including ambiguous pairs excluded from correct answers.
  function relationKeys(word, row, lemma) {
    const keys = new Set();
    for (const source of [word, row, row?.satExtra, ...(row?.wordnetSenses || []), lemma, ...(lemma?.wordnetSenses || [])]) {
      if (!source) continue;
      if (source.word) keys.add(key(source.word));
      for (const field of ['synonyms', 'antonyms']) {
        if (Array.isArray(source[field])) source[field].forEach(value => keys.add(key(value)));
      }
      for (const part of (source.exchange || '').split('/')) {
        const form = part.match(/^(?:0|p|d|i|3|r|t|s):(.+)$/);
        if (form) keys.add(key(form[1]));
      }
    }
    return keys;
  }
  function relationTerms(word, row, lemma) {
    const exclude = new Set([key(word.word), key(lemma?.word)]);
    const options = new Map();
    const sources = [word, row?.satExtra, ...(row?.wordnetSenses || []), ...(lemma?.wordnetSenses || [])];
    for (const source of sources) {
      for (const type of ['synonyms', 'antonyms']) {
        if (!Array.isArray(source?.[type])) continue;
        for (const value of source[type]) {
          const normalized = key(value);
          if (!/^[a-z][a-z .'\-]*[a-z.]$/.test(normalized) || exclude.has(normalized)) continue;
          const existing = options.get(normalized);
          // A word can mean opposite things in different senses. Don't force an ambiguous choice.
          if (existing && existing.type !== type) existing.type = 'ambiguous';
          else if (!existing) options.set(normalized, { text: value.trim(), type });
        }
      }
    }
    return [...options.values()].filter(option => option.type !== 'ambiguous');
  }
  function toggleChoice(choices, index, type) {
    choices[index] = choices[index] === type ? null : type;
  }
  function evaluate(options, choices) {
    return options.map((option, index) => option.type === (choices[index] || null));
  }
  return { dateKey, goal, goalPosition, goalAt, nextDay, makePlan, groups, ready, nextCard, seeCard, grade, intervals, targetFor, key, relationKeys, relationTerms, toggleChoice, evaluate };
})();
if (typeof module !== 'undefined') module.exports = Study;
