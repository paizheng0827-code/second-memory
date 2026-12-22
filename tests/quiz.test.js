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
    assert.equal(question.options.find(option => option.correct).text, context.choiceMeaning(word));
  }
}
const multiSense = { id: 'test', word: 'light', senses: [{ partOfSpeech: 'n', meaning: '光线' }, { partOfSpeech: 'adj', meaning: '轻的' }], synonyms: [] };
const anotherMeaning = { id: 'other', word: 'weightless', meaning: '轻的', synonyms: [] };
assert.equal(context.quizOverlap(multiSense, anotherMeaning), true);
assert.equal(context.makeQuizQuestion(multiSense, [multiSense, anotherMeaning], 3), null);
for (const [raw, expected] of [
  ['vt.vi. 酸处理, 酸化', '酸处理, 酸化'],
  ['n. 手表\nv. 看', '手表；看'],
  ['vi. & vt. 跳跃（jump的三单形式）', '跳跃'],
  ['（名词）火；动词：解雇', '火；解雇'],
  ['adj. 令人吃惊的，惊人的 (amaze 的现在分词)', '令人吃惊的，惊人的'],
  ['名词 苹果（复数）', '苹果'],
  ['v. 相信( believe的过去式和过去分词 ); 认为; 以为; 对…信以为真', '相信；认为；以为；对…信以为真'],
  ['发现, 找到（discover的过去形式）', '发现, 找到'],
  ['v. make 的过去式和过去分词', ''],
  ['run 的过去时态', ''],
  ['be的现在式第三人称\n[计] 加下标次序', ''],
  ['复数的；复数', '复数的；复数'],
  ['n. 过去费用', '过去费用'],
]) assert.equal(context.cleanChoiceText(raw), expected, raw);
const prompt = {id:'w1',word:'walked',meaning:'v. 步行（walk的过去式）'};
const options = [prompt,{id:'w2',word:'desk',meaning:'n. 书桌'}, {id:'w3',word:'read',meaning:'vt. 阅读'},
  {id:'w4',word:'tables',meaning:'n. 书桌（table的复数）'}, {id:'w5',word:'went',meaning:'go的过去式'}];
const quiz = context.makeQuizQuestion(prompt,options,3);
assert.deepEqual(Array.from(quiz.options,o=>o.text).sort(), ['书桌','步行','阅读'].sort());
assert.equal(prompt.meaning,'v. 步行（walk的过去式）');
assert.equal(context.makeQuizQuestion(prompt,options,4), null);
assert.equal(context.choiceMeaning({senses:[{meaning:'run 的过去式'},{meaning:'vi. 跑步'}]}),'跑步');
assert(words.every(word=>context.choiceMeaning(word)));
console.log(`Quiz checks passed for ${words.length} words and option counts 3–8.`);
