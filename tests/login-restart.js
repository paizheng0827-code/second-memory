// Run separate, fully closed Electron processes against one temporary profile.
const {execFileSync}=require('node:child_process');
const {mkdtempSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const dir=mkdtempSync(path.resolve(tmpdir(),'sm-login-restart-'));
for (const phase of ['first','restored','disabled']) {
  execFileSync(require('electron'),[path.join(__dirname,'login-flow-desktop.js'),...process.argv.slice(2)],{
    stdio:'inherit', windowsHide:true, timeout:75000,
    env:{...process.env,SM_TEST_PROFILE:dir,SM_TEST_RESTART:phase}
  });
}
console.log('LOGIN_RESTART_OK');
