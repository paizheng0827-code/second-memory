// A native permission/lifecycle smoke test. It never requests permission or
// selects any text, and stops the helper immediately after its status message.
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
if (process.platform !== 'darwin') process.exit(0);

const executable = path.resolve(process.argv[2] || '.local-mac-capture/mac-capture');
const child = spawn(executable, ['selection', String(process.pid)], { stdio: ['ignore','pipe','pipe'] });
let buffer = '', status, stopped = false, failure;
const timeout = setTimeout(() => {
  failure = Error('Mac selection helper did not report its permission state.');
  child.kill();
}, 12000);
child.stdout.setEncoding('utf8');
child.stdout.on('data', chunk => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (!status && ['READY','PERMISSION'].includes(line)) {
      status = line;
      setTimeout(() => { stopped = child.kill(); }, 300);
    } else if (line.startsWith('TEXT|')) {
      failure = Error('Unexpected text during the permission smoke test.');
      child.kill();
    }
  }
});
child.stderr.resume();
child.on('error', () => { clearTimeout(timeout); console.error('Could not start the Mac selection helper.'); process.exitCode = 1; });
child.on('exit', () => {
  clearTimeout(timeout);
  try {
    if (failure) throw failure;
    assert(status && stopped, 'The selection helper did not stay alive until stopped.');
    console.log('MAC_SELECTION_START_OK', status);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
});
