const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const handlers = {};
let response;
let calls = 0;
const electron = {
  app: { whenReady: () => ({ then() {} }), on() {} },
  BrowserWindow: {}, shell: {},
  ipcMain: { handle: (name, callback) => { handlers[name] = callback; }, on() {} }
};
const context = {
  require: name => name === 'electron' ? electron : name === './ai.js' ? require('../ai.js') : require(name),
  __dirname: process.cwd(), process: { platform: process.platform }, AbortSignal,
  fetch: async (_url, options) => { calls++; assert.equal(options.headers.Authorization, 'Bearer test-key'); return response; }
};
vm.runInNewContext(fs.readFileSync('main.js', 'utf8'), context);
const entry = { partOfSpeech: 'noun', phonetic: '/ˈæpəl/', meaning: '苹果', root: '暂无可靠信息', hook: '一颗苹果', synonyms: [], antonyms: [], forms: '复数 apples', phrases: 'apple tree', example: 'I ate an apple.', translation: '我吃了一个苹果。' };
const success = value => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }) });

(async () => {
  response = success(entry);
  const result = await handlers['generate-word'](null, { key: 'test-key', word: 'apple' });
  assert.equal(result.meaning, '苹果');
  assert.equal(result.forms, '复数 apples');
  assert.equal(calls, 1);
  await assert.rejects(handlers['generate-word'](null, { key: 'test-key', word: 'apple pie' }), /请输入一个英文单词/);
  assert.equal(calls, 1, 'invalid input must not reach the API');
  response = success({ meaning: '苹果' });
  await assert.rejects(handlers['generate-word'](null, { key: 'test-key', word: 'apple' }), /词条不完整/);
  response = { ok: false, status: 401, json: async () => ({ error: { message: 'Invalid API key' } }) };
  await assert.rejects(handlers['generate-word'](null, { key: 'test-key', word: 'apple' }), /Invalid API key/);
  console.log('Word generation checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
