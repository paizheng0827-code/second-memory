const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const Study = require('../study.js');
const data = new Map();
const localStorage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
const code = fs.readFileSync('app.js', 'utf8').replace(/\ninit\(\);\s*$/, '');
function openApp() {
  const context = vm.createContext({ localStorage, console, Date, Intl, Math, Study, window: {} });
  vm.runInContext(code + '\nglobalThis.getStars=starsFor; globalThis.group=memoryGroup;', context);
  context.renderCounts = context.renderLibrary = () => {};
  return context;
}
let app = openApp();
const now = 1800000000000;
app.ensureWordProgress([{id:'lucid'}, {id:'dict:42'}, {id:'apple-1700000000000'},
  {id:'lookup:1711111111111-abc123'}, {id:'older', addedAt: 1650000000000}], true, now);
const saved = () => JSON.parse(data.get('sm_word_progress'));
assert.equal(saved().lucid.addedAt, null);
assert.equal(saved()['dict:42'].addedAt, null);
assert.equal(saved().older.addedAt, 1650000000000);
assert.equal(saved()['apple-1700000000000'].addedAt, 1700000000000);
assert.equal(saved()['lookup:1711111111111-abc123'].addedAt, 1711111111111);
assert.equal(saved()['apple-1700000000000'].estimated, true);
app.ensureWordProgress([{id:'new'}], false, now);
assert.equal(saved().new.addedAt, now);
assert.equal(app.scoreWord('new', false).after, 0);
for (const [i, group] of ['weak','weak','weak','learning','learning','mastered'].entries()) {
  assert.equal(app.getStars('new'), i);
  assert.equal(app.group(i), group);
  app.scoreWord('new', true);
}
assert.equal(saved().new.stars, 5);
assert.equal(app.scoreWord('new', false).after, 4);
app.savePersonalId('new');
assert.equal(saved().new.addedAt, now);
app = openApp();
assert.equal(app.getStars('new'), 4);
const hint = {id:'new',word:'test',hook:'original'};
app.saveMemoryHook(hint,' my note\n<example> ');
assert.equal(app.memoryHookFor(hint),'my note\n<example>');
assert.equal(saved().new.addedAt,now);
assert.equal(saved().new.stars,4);
app = openApp();
assert.equal(app.memoryHookFor(hint),'my note\n<example>');
const write = localStorage.setItem;
localStorage.setItem = () => { throw Error('quota'); };
assert.throws(()=>app.saveMemoryHook(hint,'no space'),/quota/);
localStorage.setItem = write;
assert.equal(app.memoryHookFor(hint),'my note\n<example>');
app.saveMemoryHook(hint,'  ');
assert.equal(app.memoryHookFor(hint),'original');
assert.equal(saved().new.memoryHook,undefined);
assert.equal(app.scoreWord('outside', true), null);
app.saveLookupEntry({term: 'example of something', meaning: '某事的例子'});
const added = JSON.parse(data.get('sm_custom_words'))[0];
assert(saved()[added.id].addedAt > 0);
assert.equal(saved()[added.id].stars, 0);
assert.equal(app.scoreWord(added.id, true).after, 1);
app.saveLookupEntry({term: 'example of something', meaning: '某事的例子'});
assert.equal(saved()[added.id].stars, 1);

// Ensure both directions and different senses are checked before a word becomes a distractor.
vm.runInContext(fs.readFileSync('daily-quiz.js','utf8'), app);
app.studyReference = async term => term === 'reverse' ? {wordnetSenses:[{antonyms:['bright']}]} : null;
const head = {word:'bright',meaning:'明亮的',synonyms:['shiny','ambiguous'],antonyms:['dark','ambiguous']};
const pool = ['shiny','dark','ambiguous','bright','brighter','reverse','desk','chair'].map(word => ({word,meaning:'其他中文'}));
app.distractorsFor(head,{word:'bright',exchange:'r:brighter'},null,pool,8).then(options => {
  assert.deepEqual(Array.from(options,o=>o.text).sort(), ['chair','desk']);
  assert(options.every(o=>o.type===null));
  assert(Study.evaluate(options,[]).every(Boolean));
  assert.equal(Study.evaluate(options,['synonyms'])[0],false);
  console.log('Star boundaries, legacy timestamps, duplicate saves, reload and distractor filtering passed.');
}).catch(error=>{console.error(error);process.exitCode=1;});
