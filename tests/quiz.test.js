const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = vm.createContext({ localStorage: { getItem: () => null, setItem() {} }, console, Date, Intl, Set, Math });
vm.runInContext(fs.readFileSync('sat-words.js', 'utf8'), context);
const code = fs.readFileSync('app.js', 'utf8').replace(/\ninit\(\);\s*$/, '');
vm.runInContext(`${code}\nglobalThis.testAllWords = allWords; globalThis.testQuizMeaning = quizMeaning;`, context);
const words = context.testAllWords();
assert.ok(words.length > 1000);
assert.ok(words.some(word => word.word === 'pharmacy'));
assert.ok(words.every(word => word.id && word.word && context.testQuizMeaning(word)));
for (const count of [3, 4, 5, 6, 7, 8]) {
  for (const word of words.slice(0, 30)) {
    const question = context.makeQuizQuestion(word, words, count);
    assert.ok(question, `missing ${count}-option question for ${word.word}`);
    assert.equal(question.options.length, count);
    assert.equal(question.options.filter(option => option.correct).length, 1);
    assert.equal(new Set(question.options.map(option => option.text)).size, count);
    assert.equal(question.options.find(option => option.correct).text, context.testQuizMeaning(word));
  }
}
const multiSense = { id: 'test', word: 'light', senses: [{ partOfSpeech: 'n', meaning: '光线' }, { partOfSpeech: 'adj', meaning: '轻的' }], synonyms: [] };
const anotherMeaning = { id: 'other', word: 'weightless', meaning: '轻的', synonyms: [] };
assert.equal(context.quizOverlap(multiSense, anotherMeaning), true);
assert.equal(context.makeQuizQuestion(multiSense, [multiSense, anotherMeaning], 3), null);
console.log(`Quiz checks passed for ${words.length} words and option counts 3–8.`);
