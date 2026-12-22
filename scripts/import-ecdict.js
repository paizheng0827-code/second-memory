// Build a local, indexed dictionary from the MIT-licensed ECDICT CSV.
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const vm = require('node:vm');
const file = require('node:path').join(process.env.DICT_BUILD_DIR || '.', 'dictionary.db');
if (fs.existsSync(file)) throw new Error('dictionary.db already exists; refusing to overwrite it.');
const csv = require('./read-data')('ecdict-source.csv');
const sandbox = {}; vm.runInNewContext(fs.readFileSync('sat-words.js', 'utf8'), sandbox);
const sat = new Set(sandbox.SAT_WORDS.map(item => item.word.toLowerCase()));
const db = new DatabaseSync(file);
db.exec(`PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
  CREATE TABLE entries (id INTEGER PRIMARY KEY, word TEXT NOT NULL, word_key TEXT NOT NULL, phonetic TEXT, definition TEXT, translation TEXT, pos TEXT, collins INTEGER, oxford INTEGER, tag TEXT, bnc INTEGER, frq INTEGER, exchange TEXT, detail TEXT, audio TEXT, rarity TEXT NOT NULL, sat INTEGER NOT NULL);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL); BEGIN;`);
const insert = db.prepare('INSERT INTO entries (word,word_key,phonetic,definition,translation,pos,collins,oxford,tag,bnc,frq,exchange,detail,audio,rarity,sat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const counts = { total: 0, common: 0, uncommon: 0, rare: 0, unranked: 0, sat: 0 };
function accept(row) {
  if (row[0] === 'word' || !row[0]?.trim()) return;
  const [word, phonetic, definition, translation, pos, collins, oxford, tag, bnc, frq, exchange, detail, audio] = row;
  const clean = value => String(value || '').replace(/\\n/g, '\n').trim();
  const ranks = [Number(frq), Number(bnc)].filter(value => Number.isFinite(value) && value > 0);
  const rank = ranks.length ? Math.min(...ranks) : 0;
  const rarity = !rank ? 'unranked' : rank <= 5000 ? 'common' : rank <= 20000 ? 'uncommon' : 'rare';
  const isSat = sat.has(word.trim().toLowerCase()) ? 1 : 0;
  insert.run(word.trim(), word.trim().toLowerCase(), clean(phonetic), clean(definition), clean(translation), clean(pos), Number(collins) || 0, Number(oxford) || 0, clean(tag), Number(bnc) || 0, Number(frq) || 0, clean(exchange), clean(detail), clean(audio), rarity, isSat);
  counts.total++; counts[rarity]++; counts.sat += isSat;
}
let row = [], field = '', quoted = false;
for (let i = 0; i < csv.length; i++) {
  const char = csv[i];
  if (quoted) { if (char === '"') { if (csv[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += char; }
  else if (char === '"' && field === '') quoted = true;
  else if (char === ',') { row.push(field); field = ''; }
  else if (char === '\n') { row.push(field.replace(/\r$/, '')); accept(row); row = []; field = ''; }
  else field += char;
}
if (quoted) throw new Error('Unterminated quoted CSV field.');
if (field || row.length) { row.push(field.replace(/\r$/, '')); accept(row); }
if (counts.total < 100000) throw new Error(`Unexpectedly few dictionary entries: ${counts.total}`);
const meta = db.prepare('INSERT INTO meta VALUES (?,?)');
for (const [key, value] of Object.entries(counts)) meta.run(key, String(value));
db.exec('COMMIT; CREATE INDEX idx_word_key ON entries(word_key); CREATE INDEX idx_rarity_key ON entries(rarity,word_key); CREATE INDEX idx_sat_key ON entries(sat,word_key); ANALYZE;');
db.close(); console.log(JSON.stringify(counts));
