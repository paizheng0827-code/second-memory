const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { signIn } = require('../google-desktop');
const client = '1234-test.apps.googleusercontent.com';

async function test() {
  await assert.rejects(signIn(()=>{},''),/尚未配置/);
  let authorize, redirect;
  const open = async href => {
    const url = new URL(href);
    assert.equal(url.origin,'https://accounts.google.com');
    authorize=url.searchParams;
    assert.equal(authorize.get('client_id'),client);
    assert.equal(authorize.get('code_challenge_method'),'S256');
    assert(!authorize.has('client_secret'));
    redirect=authorize.get('redirect_uri');
    assert.match(redirect,/^http:\/\/127\.0\.0\.1:\d+\/oauth2callback$/);
    await assert.rejects(signIn(()=>{},client),/请先完成/);
    assert.equal((await fetch(redirect+'?code=wrong&state=wrong')).status,400);
    const ok=await fetch(redirect+'?code=test-code&state='+authorize.get('state'));
    assert.equal(ok.status,200);
  };
  const stub = async (url, options) => {
    if (url==='https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('redirect_uri'),redirect);
      assert.equal(options.body.get('code'),'test-code');
      assert.equal(crypto.createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),authorize.get('code_challenge'));
      return {ok:true,json:async()=>({access_token:'mock'})};
    }
    assert.equal(url,'https://openidconnect.googleapis.com/v1/userinfo');
    assert.equal(options.headers.Authorization,'Bearer mock');
    return {ok:true,json:async()=>({sub:'123',email:'example@example.org',email_verified:true,name:'S'})};
  };
  assert.deepEqual(await signIn(open,client,stub,5000),{id:'123',email:'example@example.org',name:'S'});
  await assert.rejects(signIn(open,client,async()=>({ok:false}),5000),/Google 未完成授权/);
  await assert.rejects(signIn(()=>{},client,stub,20),/超时/);
  const controller = new AbortController();
  await assert.rejects(signIn(()=>controller.abort(),client,stub,5000,controller.signal),/取消/);
  await assert.rejects(signIn(open,client,async(url,options)=>url.endsWith('/userinfo')
    ? {ok:true,json:async()=>({sub:'123',email:'unverified@example.org',email_verified:false})}
    : stub(url,options),5000),/已验证/);
  console.log('OAuth loopback, verification, cancellation and profile-only response OK');
}
test().catch(e=>{console.error(e);process.exitCode=1});
