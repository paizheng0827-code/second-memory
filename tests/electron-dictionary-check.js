const { spawnSync } = require('node:child_process');
const path = require('node:path');
const packaged = process.argv.includes('--packaged');
const appRoot = './release-' + require('../package.json').version + '/win-unpacked';
const mac = packaged && process.platform === 'darwin';
const bundle = mac ? path.resolve(process.argv[3], 'Contents') : null;
const exe = mac ? path.join(bundle, 'MacOS', 'Second Memory') : path.join(appRoot, 'Second Memory.exe');
const dataRoot = mac ? path.join(bundle, 'Resources') : packaged ? path.resolve(appRoot, 'resources') : path.resolve('.');
const code = `const { Worker } = require('node:worker_threads');
const worker = new Worker(${JSON.stringify(path.join(dataRoot, 'dictionary-worker.js'))}, { workerData: { dbPath: ${JSON.stringify(path.join(dataRoot, packaged ? 'dictionary.db' : 'dictionary-1.8.db'))} } });
worker.on('message', result => { if (result.value?.word?.toLowerCase() === 'apple' && result.value?.wordnetSenses?.length > 0) { console.log('ELECTRON_DICTIONARY_OK'); worker.terminate(); } else { console.error(result); process.exitCode = 1; worker.terminate(); } });
worker.on('error', error => { console.error(error); process.exitCode = 1; });
worker.postMessage({ id: 1, operation: 'exact', payload: { query: 'apple' } });`;
const result = spawnSync(packaged ? exe : require('electron'), ['-e', code], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', timeout: 20000, windowsHide: true });
if (result.status !== 0 || !result.stdout.includes('ELECTRON_DICTIONARY_OK')) { console.error(result.stderr || result.error || result.stdout); process.exitCode = 1; }
else console.log(result.stdout.trim());
