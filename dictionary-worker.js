const { parentPort, workerData } = require('node:worker_threads');
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(workerData.dbPath, { readOnly: true });
const operations = require('./dictionary-core.js')((sql, args) => db.prepare(sql).all(...args));
parentPort.on('message', async message => {
  try {
    if (!Object.hasOwn(operations, message.operation)) throw new Error('不支持的词典查询。');
    const value = await operations[message.operation](message.payload);
    parentPort.postMessage({ id: message.id, value });
  } catch (error) { parentPort.postMessage({ id: message.id, error: error.message || '词典查询失败。' }); }
});
