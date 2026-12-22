const { parentPort, workerData } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(workerData.dbPath, { readOnly: true });
const columns = 'entries.id,entries.word,entries.phonetic,entries.definition,entries.translation,entries.pos,entries.collins,entries.oxford,entries.tag,entries.bnc,entries.frq,entries.exchange,entries.detail,entries.audio,entries.rarity,entries.sat,lexical_extra.sat_json,lexical_extra.roots_json,lexical_extra.senses_json';
const from = ' FROM entries LEFT JOIN lexical_extra ON entries.word_key = lexical_extra.word_key';
const validLevels = new Set(['all', 'common', 'uncommon', 'rare', 'unranked', 'sat']);
const meta = Object.fromEntries(db.prepare('SELECT key,value FROM meta').all().map(row => [row.key, Number(row.value)]));
function enrich(row) {
  if (!row) return null;
  const parse = (text, fallback) => { try { return JSON.parse(text) || fallback; } catch { return fallback; } };
  const satExtra = parse(row.sat_json, null), roots = parse(row.roots_json, []), senses = parse(row.senses_json, []);
  const result = { ...row, satExtra, roots, wordnetSenses: senses };
  delete result.sat_json; delete result.roots_json; delete result.senses_json;
  if (!result.translation && satExtra?.meaning) result.translation = satExtra.meaning;
  if (!result.phonetic && satExtra?.phonetic) result.phonetic = satExtra.phonetic.replace(/^\//, '').replace(/\/$/, '');
  if (!result.definition && senses.length) result.definition = senses.map(sense => `${sense.pos}. ${sense.gloss}`).join('\n');
  return result;
}

function distanceWithin(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) { const row = [i]; let minimum = i; for (let j = 1; j <= b.length; j++) { row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); minimum = Math.min(minimum, row[j]); } if (minimum > limit) return limit + 1; previous = row; }
  return previous[b.length];
}
function suggestionsFor(query, level) {
  const key = query.toLowerCase(); if (key.length < 4 || key.length > 30 || !/^[a-z]+$/.test(key)) return [];
  const limit = key.length >= 8 ? 2 : 1, candidates = new Map();
  const prefixes = [...new Set([key.slice(0, Math.max(2, key.length - 2)), key.slice(0, 2)])];
  for (const prefix of prefixes) {
    const levelClause = level === 'sat' ? ' AND sat = 1' : level === 'all' ? '' : ' AND rarity = ?';
    const args = [prefix, prefix + '\uffff', key.length - limit, key.length + limit]; if (level !== 'sat' && level !== 'all') args.push(level);
    const rows = db.prepare('SELECT word,word_key FROM entries WHERE word_key >= ? AND word_key < ? AND length(word_key) BETWEEN ? AND ?' + levelClause + ' ORDER BY word_key LIMIT 4000').all(...args);
    for (const row of rows) { if (row.word_key === key || candidates.has(row.word_key)) continue; const distance = distanceWithin(key, row.word_key, limit); if (distance <= limit) candidates.set(row.word_key, { word: row.word, distance }); }
    if (candidates.size >= 5) break;
  }
  return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.word.localeCompare(b.word)).slice(0, 5).map(item => item.word);
}

function search(payload) {
  const query = typeof payload?.query === 'string' ? payload.query.trim() : '';
  const level = payload?.level || 'all';
  if (!validLevels.has(level) || query.length > 120) throw new Error('查询条件无效。');
  const limit = Math.max(1, Math.min(40, Math.floor(Number(payload?.limit) || 20)));
  const page = Math.max(0, Math.min(10000, Math.floor(Number(payload?.page) || 0)));
  const clauses = [], parameters = [];
  if (level === 'sat') clauses.push('entries.sat = 1');
  else if (level !== 'all') { clauses.push('entries.rarity = ?'); parameters.push(level); }
  if (query) {
    if (/[\u3400-\u9fff]/.test(query)) { clauses.push("(entries.translation LIKE ? ESCAPE '\\' OR json_extract(lexical_extra.sat_json, '$.meaning') LIKE ? ESCAPE '\\')"); const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%'; parameters.push(pattern, pattern); }
    else { const key = query.toLowerCase(); clauses.push('entries.word_key >= ? AND entries.word_key < ?'); parameters.push(key, key + '\uffff'); }
  }
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
  const rows = db.prepare(`SELECT ${columns}${from}${where} ORDER BY entries.word_key,entries.id LIMIT ? OFFSET ?`).all(...parameters, limit + 1, page * limit);
  const exactMatch = rows.some(row => row.word.toLowerCase() === query.toLowerCase());
  return { rows: rows.slice(0, limit).map(enrich), hasMore: rows.length > limit, page, meta, suggestions: query && page === 0 && !exactMatch ? suggestionsFor(query, level) : [] };
}
function exact(payload) {
  const query = typeof payload?.query === 'string' ? payload.query.trim().toLowerCase() : '';
  if (!query || query.length > 120) return null;
  return enrich(db.prepare(`SELECT ${columns}${from} WHERE entries.word_key = ? ORDER BY CASE WHEN entries.translation <> '' THEN 0 ELSE 1 END,entries.id LIMIT 1`).get(query));
}
// Quiz options only need translations. Avoid returning full WordNet senses for each option.
const translationQuery = db.prepare(`SELECT entries.translation, json_extract(lexical_extra.sat_json, '$.meaning') AS satMeaning${from} WHERE entries.word_key = ? LIMIT 1`);
function translations(terms) {
  if (!Array.isArray(terms) || terms.length > 100) throw new Error('词义查询数量无效。');
  return terms.map(term => {
    if (typeof term !== 'string' || !term.trim() || term.length > 120) return '';
    const row = translationQuery.get(term.trim().toLowerCase());
    return row?.satMeaning || row?.translation || '';
  });
}
const operations = new Map([['search', search], ['exact', exact], ['translations', translations], ['meta', () => meta]]);
parentPort.on('message', message => {
  try {
    const run = operations.get(message.operation);
    if (!run) throw new Error('不支持的词典查询。');
    const value = run(message.payload);
    parentPort.postMessage({ id: message.id, value });
  } catch (error) { parentPort.postMessage({ id: message.id, error: error.message || '词典查询失败。' }); }
});
