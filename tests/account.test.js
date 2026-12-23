const assert = require('node:assert/strict');
const {mkdtemp,readFile,writeFile} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const github = require('../github-desktop');
const {configuration,validate,fromEnvironment} = require('../login-config');

const id='Ov23li12345678901234';
const google='1234-test.apps.googleusercontent.com';
const challenge={user_code:'ABCD-EFGH',device_code:'internal-only',expires_in:900,interval:5,verification_uri:github.verificationPage};
const ok = {access_token:'one-use-test',scope:''};
const now = 1000000;

async function simulate(replies,options={}) {
  let elapsed=0, notice;
  const waits=[], controller=new AbortController();
  const steps=[options.challenge||challenge,...replies];
  const user = await github.signIn(id,info=>{
    notice=info;
    assert.deepEqual(Object.keys(info).sort(),['code','expiresAt']);
    if (options.abort) controller.abort();
  },controller.signal,{
    wait:async ms=>{elapsed+=ms;waits.push(ms);},
    now:()=>now+elapsed,
    request:async(url,params)=>{
      assert.equal(params.redirect,'error');
      if (url==='https://api.github.com/user') {
        assert.equal(params.headers.Authorization,'Bearer '+ok.access_token);
        return {ok:true,json:async()=>options.user||{id:42,login:'learner',name:null,email:'unused',token:'never-returned'}};
      }
      assert.equal(params.method,'POST');
      assert.equal(params.body.get('client_id'),id);
      assert(!params.body.has('client_secret'));
      if (url==='https://github.com/login/device/code') assert.equal(params.body.get('scope'),'');
      else {
        assert.equal(url,'https://github.com/login/oauth/access_token');
        assert.equal(params.body.get('device_code'),challenge.device_code);
        assert.equal(params.body.get('grant_type'),'urn:ietf:params:oauth:grant-type:device_code');
      }
      assert(steps.length,'unexpected extra request');
      return {ok:true,json:async()=>steps.shift()};
    }
  });
  return {user,notice,waits};
}
(async()=>{
  assert.deepEqual(await simulate([{error:'authorization_pending'},{error:'slow_down'},ok]),{
    user:{id:'42',login:'learner',name:'learner'},notice:{code:challenge.user_code,expiresAt:now+900000},waits:[5000,5000,10000]
  });
  await assert.rejects(simulate([{error:'access_denied'}]),/取消/);
  await assert.rejects(simulate([{error:'expired_token'}]),/过期/);
  await assert.rejects(simulate([],{challenge:{...challenge,expires_in:3}}),/过期/);
  await assert.rejects(simulate([],{challenge:{error:'device_flow_disabled'}}),/Device Flow/);
  await assert.rejects(simulate([],{challenge:{...challenge,verification_uri:'https://example.org'}}),/无效/);
  await assert.rejects(simulate([],{abort:true}),/abort/i);
  await assert.rejects(simulate([{...ok,scope:'repo'}]),/额外权限/);
  await assert.rejects(simulate([ok],{user:{login:'learner'}}),/无效/);
  assert.throws(()=>validate({github:'bad_token'}),/Client ID/);
  assert.throws(()=>validate({google:'not-a-client'}),/Google/);
  assert.deepEqual(fromEnvironment({SM_GITHUB_CLIENT_ID:id,GOOGLE_DESKTOP_CLIENT_ID:google}),{github:id,google});
  const dir=await mkdtemp(path.join(tmpdir(),'sm-client-test-'));
  const config=await configuration(dir,{},dir);
  assert.equal((await config.get()).github,'');
  await config.save({github:id,google:'',extra:'not-to-be-saved'});
  assert.deepEqual(JSON.parse(await readFile(path.join(dir,'login-public.json'),'utf8')),{github:id,google:''});
  await writeFile(path.join(dir,'google-public.json'),JSON.stringify({desktop:google}));
  const mixed=await configuration(dir,{},dir);
  assert.deepEqual(await mixed.get(),{github:id,google,locked:{github:false,google:true}});
  assert.equal((await mixed.save({google:'',github:''})).google,google);
  assert.equal((await mixed.get()).github,'');
  await writeFile(path.join(dir,'login-public.json'),'{');
  assert.equal((await mixed.get()).repair,true);
  assert.equal((await mixed.save({github:id})).github,id);
  await writeFile(path.join(dir,'google-public.json'),JSON.stringify({github:id,githubName:'Second Memory SAT'}));
  const official = await configuration(dir,{},dir);
  assert.equal((await official.get()).githubName,'Second Memory SAT');
  const different = await configuration(dir,{SM_GITHUB_CLIENT_ID:'Iv23li12345678901234'},dir);
  assert.equal((await different.get()).githubName,undefined);
  console.log('Login client settings, GitHub identity, cancellation, permissions, expiry and polling passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
