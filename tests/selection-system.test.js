const { spawn } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert/strict');
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const options = { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] };
const monitor = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'selection-monitor.ps1', '-OwnerPid', String(process.pid)], options);
let fixture, output = '', error = '', timeout;
function stop() { clearTimeout(timeout); if (fixture && !fixture.killed) fixture.kill(); if (!monitor.killed) monitor.kill(); }
timeout = setTimeout(() => { console.error('Timed out waiting for a Windows UI Automation selection event.', error); stop(); process.exitCode = 1; }, 15000);
monitor.stderr.on('data', chunk => { error += chunk; });
monitor.stdout.on('data', chunk => {
  output += chunk;
  if (output.includes('READY') && !fixture) { fixture = spawn(powershell, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'tests/selection-fixture.ps1'], options); fixture.stdout.on('data', chunk => { error += chunk; }); fixture.stderr.on('data', chunk => { error += chunk; }); }
  const match = output.match(/TEXT\|-?\d+\|-?\d+\|([A-Za-z0-9+/=]+)/);
  if (match) {
    try { assert.equal(Buffer.from(match[1], 'base64').toString('utf8'), 'trienniall'); console.log('Windows accessibility selection event received.'); clearTimeout(timeout); if (!monitor.killed) monitor.kill(); }
    catch (failure) { console.error(failure); stop(); process.exitCode = 1; }
  }
});
monitor.on('error', failure => { console.error(failure); stop(); process.exitCode = 1; });
