const { spawnSync } = require('node:child_process');
const result = spawnSync(require('electron'), ['-e', "try { require('node:sqlite'); console.log('NODE_SQLITE_OK', process.versions.node); } catch (error) { console.log('NODE_SQLITE_FAIL', error.message); }"], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', timeout: 10000, windowsHide: true });
console.log(JSON.stringify({ status: result.status, stdout: result.stdout, stderr: result.stderr, error: result.error?.message }));
