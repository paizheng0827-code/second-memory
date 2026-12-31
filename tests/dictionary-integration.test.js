const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const worker = new Worker(path.resolve('dictionary-worker.js'), { workerData: { dbPath: path.resolve('dictionary-1.8.db') } });
let id = 0;
function request(operation, payload) { return new Promise((resolve, reject) => { const current = ++id; function done(message) { if (message.id !== current) return; worker.off('message', done); message.error ? reject(Error(message.error)) : resolve(message.value); } worker.on('message', done); worker.postMessage({ id: current, operation, payload }); }); }
const saved = new Map();
const localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
const window = { desktop: { exactLargeDictionary: query => request('exact', { query }), searchLargeDictionary: payload => request('search', payload) } };
const context = vm.createContext({ localStorage, window, console, Date, Intl, Set, Math });
vm.runInContext(fs.readFileSync('sat-words.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('sat-relations.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('study.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('app.js', 'utf8').replace(/\ninit\(\);\s*$/, ''), context);
context.renderCounts = () => {}; context.renderLibrary = () => {};
(async () => {
  const row = await request('exact', { query: 'apple' });
  const found = await context.queryDictionaryWithFallback('apple');
  assert.equal(found.kind, 'dictionary'); assert.match(found.meaning, /苹果/);
  await context.saveLookupWithDictionary({ kind: 'dictionary', term: 'apple', meaning: found.meaning });
  const entry = JSON.parse(saved.get('sm_custom_words'))[0];
  assert.equal(entry.id, `dict:${row.id}`); assert.equal(entry.word, 'apple'); assert.equal(entry.englishDefinition, row.definition); assert.equal(entry.rarity, 'common');
  assert.match(entry.forms, /apples/); assert.ok(JSON.parse(saved.get('sm_saved_ids')).includes(entry.id));
  console.log('Large dictionary lookup, screen-lookup fallback and saving integration passed.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => worker.terminate());
