const assert = require('node:assert/strict');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
require('../sat-words.js');
const worker = new Worker(path.resolve('dictionary-worker.js'), { workerData: { dbPath: path.resolve('dictionary-1.8.db') } });
let sequence = 0;
function request(operation, payload) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    function onMessage(message) { if (message.id !== id) return; worker.off('message', onMessage); message.error ? reject(Error(message.error)) : resolve(message.value); }
    worker.on('message', onMessage); worker.postMessage({ id, operation, payload });
  });
}
(async () => {
  const db = new DatabaseSync(path.resolve('dictionary-1.8.db'), { readOnly: true });
  const check = db.prepare('SELECT 1 AS present FROM entries WHERE word_key = ? LIMIT 1');
  const missing = globalThis.SAT_WORDS.filter(word => !check.get(word.word.toLowerCase())); db.close();
  assert.equal(missing.length, 0, 'all pre-existing SAT words must be available in the dictionary');
  const first = await request('search', { query: '', level: 'all', limit: 10 });
  assert.ok(first.meta.total > 700000); assert.ok(first.meta.rare > 0); assert.ok(first.meta.sat > 1000);
  assert.equal(first.rows.length, 10); assert.equal(first.hasMore, true);
  const second = await request('search', { query: '', level: 'all', limit: 10, page: 1 });
  assert.ok(!first.rows.some(row => second.rows.some(other => other.id === row.id)));
  const apple = await request('exact', { query: 'APPLE' }); assert.equal(apple.word.toLowerCase(), 'apple'); assert.match(apple.translation, /苹果/); assert.equal(apple.rarity, 'common');
  const ephemeral = await request('exact', { query: 'ephemeral' }); assert.ok(ephemeral.satExtra); assert.ok(ephemeral.wordnetSenses.length); assert.ok(ephemeral.wordnetSenses.some(sense => sense.synonyms.length));
  const able = await request('exact', { query: 'able' }); assert.ok(able.wordnetSenses.some(sense => sense.antonyms.includes('unable')));
  const restrict = await request('exact', { query: 'restrict' }); assert.ok(restrict.roots.some(root => /strict/i.test(root.root)));
  const prefix = await request('search', { query: 'trienn', level: 'sat' }); assert.ok(prefix.rows.some(row => row.word.toLowerCase() === 'triennial'));
  const chinese = await request('search', { query: '苹果', level: 'all' }); assert.ok(chinese.rows.some(row => row.translation.includes('苹果')));
  const unranked = await request('search', { query: 'defenestrate', level: 'unranked' }); assert.ok(unranked.rows.some(row => row.word === 'defenestrate'));
  const typo = await request('search', { query: 'trienniall', level: 'all' }); assert.ok(typo.suggestions.some(word => word.toLowerCase() === 'triennial'));
  const escaped = await request('search', { query: '苹果%_', level: 'all' }); assert.ok(escaped.rows.every(row => row.translation.includes('苹果%_')));
  await assert.rejects(request('search', { query: '', level: 'invalid' }), /无效/);
  console.log(`Dictionary checks passed: ${first.meta.total} entries, bilingual search, categories and pagination.`);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => worker.terminate());
