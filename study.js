// The daily snapshot stores personal IDs only. Dictionary records never become study targets.
const Study = (() => {
  const dateKey = time => new Date(time).toLocaleDateString('en-CA');
  const goal = value => Math.min(100, Math.max(1, Math.round(Number(value) || 12)));
  function nextDay(now, days = 1) {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  function makePlan(personal, schedule, old, target, now) {
    const date = dateKey(now);
    const ids = new Set(personal.map(word => word.id));
    const prior = old?.date === date && Array.isArray(old.entries)
      ? old.entries.filter(item => ids.has(item.id)) : [];
    const attempted = prior.filter(item => item.status !== 'pending');
    const reviews = [], fresh = [];
    const seen = new Set(attempted.map(item => item.id));
    // Keep unattempted words stable across restarts and additions, with due reviews first.
    for (const id of [...prior.map(item => item.id), ...ids]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const review = Object.hasOwn(schedule, id);
      if (review && schedule[id] > now) continue;
      (review ? reviews : fresh).push({ id, review, status: 'pending' });
    }
    reviews.sort((a, b) => schedule[a.id] - schedule[b.id]);
    const pending = [...reviews, ...fresh].slice(0, Math.max(0, goal(target) - attempted.length));
    const selected = new Map([...attempted, ...pending].map(item => [item.id, item]));
    const entries = [];
    for (const { id } of [...prior, ...pending]) {
      if (selected.has(id)) {
        entries.push(selected.get(id));
        selected.delete(id);
      }
    }
    return { date, entries };
  }

  function ready(entry, schedule, now) {
    return entry.status === 'pending' || (entry.status === 'again' && schedule[entry.id] <= now);
  }

  function nextCard(entries, schedule, now) {
    return entries.find(item => item.status === 'again' && ready(item, schedule, now))
      || entries.find(item => item.review && item.status === 'pending')
      || entries.find(item => item.status === 'pending');
  }

  function grade(entry, kind, schedule, now) {
    const credit = kind !== 'again' && !entry.credited;
    if (credit) entry.credited = true;
    entry.status = kind === 'again' ? 'again' : 'done';
    schedule[entry.id] = kind === 'again' ? now + 60000 : nextDay(now, kind === 'easy' ? 4 : 1);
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
  return { dateKey, goal, nextDay, makePlan, ready, nextCard, grade, key, relationKeys, relationTerms, toggleChoice, evaluate };
})();
if (typeof module !== 'undefined') module.exports = Study;
