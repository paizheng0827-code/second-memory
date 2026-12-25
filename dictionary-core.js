function createDictionary(queryRows) {
const columns = 'entries.id,entries.word,entries.phonetic,entries.definition,entries.translation,entries.pos,entries.collins,entries.oxford,entries.tag,entries.bnc,entries.frq,entries.exchange,entries.detail,entries.audio,entries.rarity,entries.sat,lexical_extra.sat_json,lexical_extra.roots_json,lexical_extra.senses_json';
const from = ' FROM entries LEFT JOIN lexical_extra ON entries.word_key = lexical_extra.word_key';
const validLevels = new Set(['all', 'common', 'uncommon', 'rare', 'unranked', 'sat']);
let meta;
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
async function suggestionsFor(query, level) {
  const key = query.toLowerCase(); if (key.length < 4 || key.length > 30 || !/^[a-z]+$/.test(key)) return [];
  const limit = key.length >= 8 ? 2 : 1, candidates = new Map();
  const prefixes = [...new Set([key.slice(0, Math.max(2, key.length - 2)), key.slice(0, 2)])];
  for (const prefix of prefixes) {
    const levelClause = level === 'sat' ? ' AND sat = 1' : level === 'all' ? '' : ' AND rarity = ?';
    const args = [prefix, prefix + '\uffff', key.length - limit, key.length + limit]; if (level !== 'sat' && level !== 'all') args.push(level);
    const rows = await queryRows('SELECT word,word_key FROM entries WHERE word_key >= ? AND word_key < ? AND length(word_key) BETWEEN CAST(? AS INTEGER) AND CAST(? AS INTEGER)' + levelClause + ' ORDER BY word_key LIMIT 4000', args);
    for (const row of rows) { if (row.word_key === key || candidates.has(row.word_key)) continue; const distance = distanceWithin(key, row.word_key, limit); if (distance <= limit) candidates.set(row.word_key, { word: row.word, distance }); }
    if (candidates.size >= 5) break;
  }
  return [...candidates.values()].sort((a, b) => a.distance - b.distance || a.word.localeCompare(b.word)).slice(0, 5).map(item => item.word);
}

async function search(payload) {
  meta ??= Object.fromEntries((await queryRows('SELECT key,value FROM meta', [])).map(row => [row.key, Number(row.value)]));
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
  const rows = await queryRows(`SELECT ${columns}${from}${where} ORDER BY entries.word_key,entries.id LIMIT ? OFFSET ?`, [...parameters, limit + 1, page * limit]);
  const exactMatch = rows.some(row => row.word.toLowerCase() === query.toLowerCase());
  return { rows: rows.slice(0, limit).map(enrich), hasMore: rows.length > limit, page, meta, suggestions: query && page === 0 && !exactMatch ? await suggestionsFor(query, level) : [] };
}
async function exact(payload) {
  const query = typeof payload?.query === 'string' ? payload.query.trim().toLowerCase() : '';
  if (!query || query.length > 120) return null;
  return enrich((await queryRows(`SELECT ${columns}${from} WHERE entries.word_key = ? ORDER BY CASE WHEN entries.translation <> '' THEN 0 ELSE 1 END,entries.id LIMIT 1`, [query]))[0]);
}
// Quiz options only need translations. Avoid returning full WordNet senses for each option.
async function translations(terms) {
  if (!Array.isArray(terms) || terms.length > 100) throw new Error('词义查询数量无效。');
  const keys = terms.map(term => typeof term === 'string' && term.length <= 120 ? term.trim().toLowerCase() : '');
  if (!keys.length) return [];
  const rows = await queryRows(`SELECT entries.word_key,entries.translation,lexical_extra.sat_json${from} WHERE entries.word_key IN (${keys.map(() => '?').join(',')}) ORDER BY entries.id`, keys);
  const byKey = new Map();
  for (const row of rows) {
    if (!byKey.has(row.word_key)) byKey.set(row.word_key, JSON.parse(row.sat_json || 'null')?.meaning || row.translation || '');
  }
  return keys.map(key => byKey.get(key) || '');
}
// Look up the whole screenshot in batches, without loading definitions or WordNet records.
async function phrases(keys) {
  if (!Array.isArray(keys) || keys.length > 12000 || keys.some(k => typeof k !== 'string' || k.length > 120)) throw Error('短语数量或长度无效。');
  const hits = [];
  for (let i = 0; i < keys.length; i += 300) {
    const part = keys.slice(i, i + 300);
    const rows = await queryRows(`SELECT DISTINCT word_key FROM entries WHERE word_key IN (${part.map(() => '?').join(',')}) AND translation <> ''`, part);
    for (const row of rows) hits.push(row.word_key);
  }
  return hits;
}
// Only public dictionary ids and glosses participate in multiplayer questions.
async function pkWords({ids,terms}) {
  const byId=Array.isArray(ids), values=byId?ids:terms;
  if(!Array.isArray(values)||values.length>50000||!values.every(v=>byId?Number.isSafeInteger(v):typeof v==='string'&&v.length<=120)) throw Error('对战词表无效。');
  const result=[];
  for(let i=0;i<values.length;i+=400) {
    const part=values.slice(i,i+400);
    const rows=await queryRows(`SELECT entries.id,entries.word,entries.translation,lexical_extra.sat_json${from}
      WHERE entries.${byId?'id':'word_key'} IN (${part.map(()=>'?').join(',')})`,part);
    for (const row of rows) result.push({id:row.id,word:row.word,
      meaning:JSON.parse(row.sat_json||'null')?.meaning||row.translation||''});
  }
  return result;
}
return { search, exact, translations, pkWords, phrases, similar: query => suggestionsFor(query, 'all'), meta: async () => {
  if (!meta) await search({limit: 1});
  return meta;
} };

}
if (typeof module !== 'undefined') module.exports = createDictionary;
