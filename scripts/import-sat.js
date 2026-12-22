// Convert the upstream SAT JSONL into the app's offline word format.
const fs = require('node:fs');
const source = require('./read-data')('sat-source.jsonl');
const entries = [];
const seen = new Set();
for (const line of source.split(/\r?\n/)) {
  if (!line.trim()) continue;
  const item = JSON.parse(line);
  const word = (item.headWord || '').trim();
  const key = word.toLowerCase();
  if (!/^[a-z]+(?:[-'][a-z]+)*$/i.test(word) || seen.has(key)) continue;
  const detail = item.content?.word?.content || {};
  const senses = (detail.trans || []).filter(t => typeof t.tranCn === 'string' && /[\u3400-\u9fff]/.test(t.tranCn)).map(t => ({ partOfSpeech: (t.pos || '词义').trim(), meaning: t.tranCn.trim() }));
  if (!senses.length) continue;
  seen.add(key);
  const synonyms = [...new Set((detail.syno?.synos || []).flatMap(s => (s.hwds || []).map(x => x.w).filter(Boolean)))].slice(0, 6);
  const phrases = (detail.phrase?.phrases || []).slice(0, 4).map(p => `${p.pContent || ''}${p.pCn ? '（' + p.pCn + '）' : ''}`).filter(Boolean).join(' · ');
  const sentence = detail.sentence?.sentences?.find(s => s.sContent) || {};
  entries.push({ id: `sat:${key}`, word, partOfSpeech: [...new Set(senses.map(s => s.partOfSpeech))].join(' / '), meaning: senses.map(s => s.meaning).join('；'), senses,
    phonetic: detail.usphone ? `/${detail.usphone}/` : detail.ukphone ? `/${detail.ukphone}/` : '', root: '',
    hook: (detail.remMethod?.val || '').trim(), synonyms, antonyms: [], forms: '', phrases,
    example: sentence.sContent || '', translation: sentence.sCn || '' });
}
if (entries.length < 1000) throw new Error(`Not enough usable entries: ${entries.length}`);
fs.writeFileSync('sat-words.js', `// Derived from KyleBing/english-vocabulary; see THIRD_PARTY_NOTICES.txt.\nglobalThis.SAT_WORDS = ${JSON.stringify(entries)};\n`, 'utf8');
console.log(`Imported ${entries.length} unique SAT-list words with Chinese translations.`);
