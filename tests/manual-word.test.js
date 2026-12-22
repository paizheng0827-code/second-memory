const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const saved = new Map();
const localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
const code = fs.readFileSync('app.js', 'utf8').replace(/\ninit\(\);\s*$/, '');
const context = vm.createContext({ localStorage, console, Date, Intl, Set });
vm.runInContext(`${code}\nglobalThis.senseMeanings = senseMeanings; globalThis.senseParts = senseParts;`, context);
const make = (data, senses, existing = []) => context.buildManualEntry(data, senses, existing, 123);

const entry = make({ word: ' light ', phonetic: '/laɪt/', root: '根', synonyms: 'bright, luminous', antonyms: 'dark，heavy', forms: 'lit, lighting', phrases: 'turn on the light', example: 'Turn on the light.', translation: '打开灯。' }, [
  { partOfSpeech: 'noun', meaning: '光；光线' },
  { partOfSpeech: 'adjective', meaning: '轻的；明亮的' },
  { partOfSpeech: 'verb', meaning: '点燃' }
]);
assert.equal(entry.word, 'light');
assert.equal(entry.senses.length, 3);
assert.equal(entry.translation, '打开灯。');
assert.deepEqual(Array.from(entry.synonyms), ['bright', 'luminous']);
assert.deepEqual(Array.from(entry.antonyms), ['dark', 'heavy']);
assert.equal(context.senseMeanings(entry), 'noun：光；光线\nadjective：轻的；明亮的\nverb：点燃');
assert.equal(context.senseParts(entry), 'noun / adjective / verb');
assert.equal(context.senseMeanings({ partOfSpeech: 'noun', meaning: '苹果' }), '苹果');
assert.equal(context.senseParts({ partOfSpeech: 'noun', meaning: '苹果' }), 'noun');
localStorage.setItem('sm_custom_words', JSON.stringify([entry]));
assert.equal(JSON.parse(localStorage.getItem('sm_custom_words'))[0].senses[2].meaning, '点燃');
assert.throws(() => make({ word: 'light' }, [{ partOfSpeech: 'noun', meaning: '光' }], [entry]), /已经在自建词库/);
assert.throws(() => make({ word: 'moon' }, [{ partOfSpeech: 'noun', meaning: ' ' }]), /填写每组/);
assert.throws(() => make({ word: 'two words' }, [{ partOfSpeech: 'noun', meaning: '词' }]), /英文单词/);
console.log('Manual entry, multiple meanings, storage, and legacy word checks passed.');
