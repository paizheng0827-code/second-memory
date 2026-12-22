// Make a new database; never overwrite the prior version or user data.
const fs = require('node:fs');
const vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const work = process.env.DICT_BUILD_DIR || '.';
const output = path.join(work, 'dictionary-1.8.db');
fs.copyFileSync(path.join(work, 'dictionary.db'), output, fs.constants.COPYFILE_EXCL);
const db = new DatabaseSync(output);
db.exec('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; BEGIN; CREATE TABLE lexical_extra (word_key TEXT PRIMARY KEY, sat_json TEXT NOT NULL, roots_json TEXT NOT NULL, senses_json TEXT NOT NULL);');
const records = new Map();
function record(word) { const key = word.toLowerCase().trim(); if (!records.has(key)) records.set(key, { sat: null, roots: [], senses: [] }); return records.get(key); }
const satContext = {}; vm.runInNewContext(fs.readFileSync('sat-words.js', 'utf8'), satContext);
const addMissing = db.prepare('INSERT INTO entries (word,word_key,phonetic,definition,translation,pos,collins,oxford,tag,bnc,frq,exchange,detail,audio,rarity,sat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
const exists = db.prepare('SELECT id FROM entries WHERE word_key = ? LIMIT 1');
let satAdded = 0;
for (const word of satContext.SAT_WORDS) {
  const key = word.word.toLowerCase(); record(key).sat = word;
  if (!exists.get(key)) { addMissing.run(word.word, key, word.phonetic.replace(/^\//, '').replace(/\/$/, ''), '', word.meaning, '', 0, 0, '', 0, 0, '', '', '', 'unranked', 1); satAdded++; }
}
const roots = JSON.parse(fs.readFileSync('ecdict-wordroot.json', 'utf8'));
for (const [name, root] of Object.entries(roots)) {
  const info = { root: root.root || name, kind: root.class || '', meaning: root.meaning || '', origin: root.origin || '' };
  for (const word of root.example || []) {
    if (typeof word !== 'string' || !/^[a-z]+(?:[-' ][a-z]+)*$/i.test(word)) continue;
    record(word).roots.push(info);
  }
}
const synsets = new Map();
for (const [file, category] of [['noun', 'n'], ['verb', 'v'], ['adj', 'a'], ['adv', 'r']]) {
  const lines = require('./read-data')(`wordnet-source/dict/data.${file}`).split(/\r?\n/);
  for (const line of lines) {
    if (!/^\d{8} /.test(line)) continue;
    const divider = line.indexOf(' | '); if (divider < 0) continue;
    const fields = line.slice(0, divider).trim().split(/\s+/), gloss = line.slice(divider + 3).trim();
    const offset = fields[0], type = fields[2], count = parseInt(fields[3], 16), words = [];
    let cursor = 4;
    for (let i = 0; i < count; i++) { words.push(fields[cursor].replace(/\((?:a|p|ip)\)$/, '').replace(/_/g, ' ')); cursor += 2; }
    const pointerCount = Number(fields[cursor++]), pointers = [];
    for (let i = 0; i < pointerCount; i++) { const symbol = fields[cursor++], target = fields[cursor++], pos = fields[cursor++], sourceTarget = parseInt(fields[cursor++], 16); if (symbol === '!' && sourceTarget) pointers.push({ target, pos: pos === 's' ? 'a' : pos, source: (sourceTarget >> 8) - 1, index: (sourceTarget & 255) - 1 }); }
    const examples = [...gloss.matchAll(/"([^"]+)"/g)].map(match => match[1]);
    synsets.set(`${category}:${offset}`, { pos: type === 's' ? 'a' : type, words, gloss, examples, pointers });
  }
}
for (const synset of synsets.values()) {
  synset.words.forEach((word, index) => {
    if (!/^[a-z]+(?:[-' ][a-z]+)*$/i.test(word)) return;
    const synonyms = synset.words.filter((other, i) => i !== index && other.toLowerCase() !== word.toLowerCase());
    const antonyms = synset.pointers.filter(pointer => pointer.source === index && pointer.index >= 0).map(pointer => synsets.get(`${pointer.pos}:${pointer.target}`)?.words[pointer.index]).filter(Boolean);
    record(word).senses.push({ pos: synset.pos, gloss: synset.gloss, synonyms, antonyms, examples: synset.examples });
  });
}
const insert = db.prepare('INSERT INTO lexical_extra (word_key,sat_json,roots_json,senses_json) VALUES (?,?,?,?)');
let withRoots = 0, withSenses = 0, withExamples = 0, withAntonyms = 0, wordnetAdded = 0;
for (const [key, value] of records) {
  if (value.roots.length) withRoots++;
  if (value.senses.length) withSenses++;
  if (value.senses.some(sense => sense.examples.length)) withExamples++;
  if (value.senses.some(sense => sense.antonyms.length)) withAntonyms++;
  if (value.senses.length && !exists.get(key)) {
    addMissing.run(key, key, '', value.senses[0].gloss, '', '', 0, 0, '', 0, 0, '', '', '', 'unranked', value.sat ? 1 : 0);
    wordnetAdded++;
  }
  insert.run(key, JSON.stringify(value.sat), JSON.stringify(value.roots), JSON.stringify(value.senses));
}
const meta = db.prepare('INSERT OR REPLACE INTO meta (key,value) VALUES (?,?)');
for (const [key, value] of Object.entries({ total: db.prepare('SELECT count(*) AS n FROM entries').get().n, unranked: db.prepare("SELECT count(*) AS n FROM entries WHERE rarity='unranked'").get().n, sat: db.prepare('SELECT count(*) AS n FROM entries WHERE sat=1').get().n, enrichmentRoots: withRoots, enrichmentSenses: withSenses, enrichmentExamples: withExamples, enrichmentAntonyms: withAntonyms })) meta.run(key, String(value));
db.exec('COMMIT; ANALYZE;'); db.close();
console.log(JSON.stringify({ satAdded, wordnetAdded, wordsWithRoots: withRoots, wordsWithSenses: withSenses, wordsWithExamples: withExamples, wordsWithAntonyms: withAntonyms }));
