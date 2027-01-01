// Shared by the renderer (only these keys leave the profile) and main process.
const StudySnapshot = (() => {
  const buddy = typeof module!=='undefined' ? require('./buddy-core') : BuddyCore;
  const fields = [
    'sm_custom_words', 'sm_saved_ids', 'sm_schedule', 'sm_review_ids', 'sm_activity',
    'sm_word_progress', 'sm_daily_goal', 'sm_day_plan', 'sm_daily_exam_v1',
    'sm_theme', 'sm_reminder', 'sm_xinggu_sleep', 'sm_learned_v1', 'sm_xp_v1', 'sm_all_exam_v1', buddy.key, 'sm_word_groups_v1'
  ];
  const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const id = v => typeof v === 'string' && v.length > 0 && v.length <= 1024 &&
    !Object.hasOwn(Object.prototype, v) && !/[<>"\x00-\x1f]/.test(v);
  const ids = v => Array.isArray(v) && v.every(id);
  const stars = v => Number.isInteger(v) && v >= 0 && v <= 5;
  const number = v => Number.isFinite(v) && v >= 0;
  const mapOf = test => v => record(v) && Object.entries(v).every(([k,v]) => id(k) && test(v));
  const uniqueIds = value => ids(value) && new Set(value).size === value.length;
  const planEntries = entries => Array.isArray(entries) && entries.every(e => id(e?.id) &&
    ['pending','seen','again','done'].includes(e.status) &&
    (e.targetStars == null || stars(e.targetStars)) && (e.startStars == null || stars(e.startStars)) &&
    (e.groupStudy == null || typeof e.groupStudy === 'boolean') && (e.newWord == null || typeof e.newWord === 'boolean'));
  const plan = p => record(p) && typeof p.date === 'string' && planEntries(p.entries);
  const modes = ['mixed','match','repair','boss'];
  function validRun(run, pool) {
    if (!run) return true;
    if (!modes.includes(run.mode) || !Array.isArray(run.items) || !run.items.length ||
        !run.items.every(item => pool.has(item?.id) && modes.slice(1).includes(item.mode) && number(item.attempts)) ||
        !['solved','combo','peak','points','ms','enemy'].every(k => number(run[k])) ||
        !Number.isFinite(run.delta) || run.solved !== run.items.filter(item => item.done).length) return false;
    const board = run.board;
    if (!board) return true;
    const index = i => Number.isInteger(i) && i >= 0 && i < run.items.length;
    const indices = a => Array.isArray(a) && a.every(i => Number.isInteger(i) && i >= 0);
    const choices = a => Array.isArray(a) && a.every(c => typeof c?.text === 'string');
    if (board.mode === 'match') return Array.isArray(board.left) && board.left.every(index) &&
      choices(board.right) && board.right.every(c => c.i === -1 || index(c.i));
    if (!index(board.i)) return false;
    if (board.mode === 'boss') return choices(board.options) && indices(board.blocked);
    return board.mode === 'repair' && indices(board.gaps) && indices(board.input) &&
      Array.isArray(board.letters) && Array.isArray(board.keys) &&
      board.keys.every(k => typeof k === 'string' && /^[a-z]$/i.test(k)) &&
      board.gaps.every(i => i < board.letters.length) && board.input.every(i => i < board.keys.length);
  }
  function exam(v) {
    if (!record(v) || !ids(v.ids) || !ids(v.rated) || !record(v.best)) return false;
    const pool = new Set(v.ids);
    return Object.entries(v.best).every(([mode,r]) => modes.includes(mode) &&
      ['SSS','SS','S','A','B','C'].includes(r?.grade) && number(r.hits) && number(r.ms)) &&
      validRun(v.run,pool) && validRun(v.previous,pool);
  }
  const validate = {
    sm_custom_words: a => Array.isArray(a) && a.every(w => id(w?.id) && typeof w.word === 'string' && w.word.trim() &&
      ['synonyms','antonyms'].every(k => w[k] == null || (Array.isArray(w[k]) && w[k].every(t => typeof t === 'string'))) &&
      (w.senses == null || (Array.isArray(w.senses) && w.senses.every(record))) &&
      ['phonetic','meaning','partOfSpeech','forms','root','phrases','example','translation','hook'].every(k =>
        w[k] == null || typeof w[k] === 'string')),
    sm_saved_ids: ids, sm_review_ids: ids, sm_schedule: mapOf(number), sm_activity: mapOf(number),
    sm_word_progress: mapOf(p => record(p) && stars(p.stars) && (p.addedAt == null || number(p.addedAt)) &&
      (p.memoryHook == null || typeof p.memoryHook === 'string')),
    sm_daily_goal: n => Number.isInteger(n) && n > 0 && n <= 1000,
    sm_word_groups_v1: groups => Array.isArray(groups) && groups.every(group => record(group) && id(group.id) &&
      typeof group.name === 'string' && group.name.trim() && group.name.length <= 80 && !/[\x00-\x1f]/.test(group.name) &&
      uniqueIds(group.wordIds)) && new Set(groups.map(group => group.id)).size === groups.length,
    sm_day_plan: p => plan(p) && (p.focusGroup == null || id(p.focusGroup)) &&
      (p.regularPlan == null || plan(p.regularPlan)) && (p.focusHistory == null || planEntries(p.focusHistory)) &&
      (p.creditedIds == null || uniqueIds(p.creditedIds)),
    sm_daily_exam_v1: exam,
    sm_all_exam_v1: exam,
    sm_xp_v1: v => record(v) && Object.keys(v).every(k=>['days','bonus'].includes(k)) &&
      record(v.days) && Object.entries(v.days).every(([day,n])=>/^\d{4}-\d\d-\d\d$/.test(day) && Number.isSafeInteger(n) && n>=0) &&
      record(v.bonus) && Object.entries(v.bonus).every(([k,b])=>/^[a-f0-9]{32}$/.test(k) && record(b) &&
        Object.keys(b).length===2 && [b.pk,b.daily].every(n=>Number.isSafeInteger(n) && n>=0)),
    sm_theme: v => ['dream','soda','tech','starry','christmas'].includes(v),
    sm_reminder: v => record(v) && typeof v.enabled === 'boolean' && /^\d\d:\d\d$/.test(v.time),
    sm_xinggu_sleep: v => typeof v === 'boolean',
    [buddy.key]: buddy.valid,
    sm_learned_v1: a => Array.isArray(a) && a.every(k=>typeof k==='string' && /^[0-9a-f]{32}$/.test(k))
  };
  function check(data) {
    if (!record(data) || !Object.keys(data).every(k => fields.includes(k) && validate[k](data[k]))) {
      throw Error('学习数据格式不兼容，已暂停同步。请保留原始数据并检查应用版本。');
    }
    return data;
  }
  function stats(data) {
    const ids = new Set([...(data.sm_saved_ids || []), ...(data.sm_custom_words || []).map(w => w.id)]);
    const mastered = [...ids].filter(k => data.sm_word_progress?.[k]?.stars === 5).length;
    const entries = data.sm_day_plan?.entries || [];
    return {words:ids.size, mastered, goal:data.sm_daily_goal || 12,
      done:entries.filter(e => e.status === 'done').length, total:entries.length, date:data.sm_day_plan?.date};
  }
  // The app creates an empty daily plan on a brand new profile.
  function fresh(data) {
    return Object.entries(data).every(([key,value]) => {
      if (key === 'sm_day_plan') return !value.entries.length;
      if (key === buddy.key) return !value.hatched;
      if (key === 'sm_xp_v1') return !Object.keys(value.bonus).length && !Object.keys(value.days).length;
      if (key === 'sm_daily_exam_v1' || key === 'sm_all_exam_v1') return !value.ids.length && !value.rated.length && !value.run;
      if (Array.isArray(value)) return !value.length;
      return record(value) && !Object.keys(value).length;
    });
  }
  // A theme, reminder or goal alone should not block an otherwise empty account.
  const preferences = ['sm_theme','sm_daily_goal','sm_reminder','sm_xinggu_sleep'];
  function hasStudy(data) {
    const exam = data.sm_daily_exam_v1;
    return !fresh(Object.fromEntries(Object.entries(data).filter(([key]) => key!==buddy.key && !preferences.includes(key)))) ||
      !!exam?.previous || Object.keys(exam?.best || {}).length > 0;
  }
  function read(store,key = name => name) {
    const data = {};
    for (const field of fields) {
      const text = store.getItem(key(field));
      if (text !== null) data[field] = JSON.parse(text);
    }
    return data;
  }
  function copyGuest(store,key,preview) {
    const guest = check(read(store));
    const target = check(read(store,key));
    if (hasStudy(target) || !hasStudy(guest) ||
        fields.some(field => JSON.stringify(guest[field]) !== JSON.stringify(preview[field])))
      throw Error('词库已发生变化，请重新查看访客和账号数据。');
    if (!guest.sm_schedule && guest.sm_review_ids?.length)
      guest.sm_schedule = Object.fromEntries(guest.sm_review_ids.map(id => [id,0]));
    const undo = new Map();
    try {
      for (const field of fields) {
        if (field===buddy.key && target[field]?.hatched) continue;
        if (!Object.hasOwn(guest,field) || (preferences.includes(field) && Object.hasOwn(target,field))) continue;
        const dest = key(field);
        if (!dest || fields.includes(dest)) throw Error();
        const old = store.getItem(dest);
        store.setItem(dest,JSON.stringify(guest[field]));
        undo.set(dest,old);
      }
    } catch {
      for (const [dest,old] of Array.from(undo).reverse()) {
        if (old === null) store.removeItem(dest);
        else store.setItem(dest,old);
      }
      throw Error('写入失败，已撤回本次导入。请检查本机存储空间。');
    }
  }
  return {fields,check,stats,fresh,hasStudy,read,copyGuest};
})();
if (typeof module !== 'undefined') module.exports = StudySnapshot;
