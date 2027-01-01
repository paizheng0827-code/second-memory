const { spawn, execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
if (process.platform !== 'darwin') process.exit(0);

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-native-selection-test-'));
const fixtureFile = path.join(directory, 'selection-fixture');
const helper = path.resolve(process.argv[2] || '.local-mac-capture/mac-capture');
let monitor, fixture, timer, done = false, buffer = '';
function stop(failure) {
  if (done) return;
  done = true;
  clearTimeout(timer);
  if (monitor && !monitor.killed) monitor.kill();
  if (fixture && !fixture.killed) fixture.kill();
  fs.rmSync(directory, {recursive:true,force:true});
  if (failure) { console.error(failure.message); process.exitCode = 1; }
}
try {
  execFileSync('xcrun',['swiftc',path.join(__dirname,'mac-selection-fixture.swift'),'-o',fixtureFile],{stdio:'inherit'});
  monitor = spawn(helper,['selection',String(process.pid)],{stdio:['ignore','pipe','pipe']});
  timer = setTimeout(()=>stop(Error('Synthetic Mac text selection did not reach the monitor.')),25000);
  monitor.stdout.setEncoding('utf8');
  monitor.stdout.on('data',chunk=>{
    if(done)return;
    buffer+=chunk;
    let newline;
    while(!done && (newline=buffer.indexOf('\n'))>=0) {
      const line=buffer.slice(0,newline).trim(); buffer=buffer.slice(newline+1);
      if(line==='PERMISSION') {
        console.log('MAC_SELECTION_SYSTEM_SKIPPED: no accessibility permission in runner.');
        stop();
      } else if(line==='READY' && !fixture) {
        fixture=spawn(fixtureFile,[],{stdio:'ignore'});
        fixture.on('error',()=>stop(Error('Could not open the synthetic selection fixture.')));
        fixture.on('exit',()=>{ if(!done)stop(Error('Synthetic selection fixture exited unexpectedly.')); });
      } else if(line.startsWith('TEXT|')) {
        try {
          const match=line.match(/^TEXT\|-?\d+\|-?\d+\|([A-Za-z0-9+/=]+)$/);
          assert(match,'Invalid selection protocol message.');
          assert(Buffer.from(match[1],'base64').toString('utf8')==='ephemeral','Unexpected text from synthetic selection.');
          console.log('MAC_SELECTION_SYSTEM_OK: real AX selection received.');
          stop();
        } catch(error){stop(error);}
      }
    }
  });
  monitor.stderr.resume();
  monitor.on('error',()=>stop(Error('Could not launch Mac selection helper.')));
  monitor.on('exit',()=>{ if(!done)stop(Error('Mac selection helper exited unexpectedly.')); });
} catch(error){stop(error);}
