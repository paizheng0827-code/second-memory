const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os'),path=require('node:path');
const {rememberLogin,credentials}=require('../remember-login');
const providers={github:require('../github-desktop'),google:require('../google-desktop')};
const clients=async()=>({github:'clientId',google:'clientId'});
const json=(data,status=200)=>({ok:status===200,status,json:async()=>data});
(async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'sm-session-'));
  const values=new Map();
  const stub={isEncryptionAvailable:()=>true,
    encryptString:s=>{const k='key-'+values.size;values.set(k,s);return Buffer.from(k);},
    decryptString:b=>values.get(b.toString())};
  const vault=rememberLogin(directory,stub);
  const file=path.join(directory,'auto-login.bin');
  const load=request=>rememberLogin(directory,stub).restore(clients,providers,request);
  assert.deepEqual(await load(),{});
  for (const provider of ['github','google']) {
    let renewed=0,reads=0;
    const fresh=credentials(provider,'clientId','42',{access_token:'sample',refresh_token:'older',expires_in:300});
    const user=provider==='github'?{id:42,login:'reader'}:{sub:'42',email:'test@example.com',email_verified:true};
    const verify=async(url,opts)=>{
      assert.equal(opts.redirect,'error');
      if (opts.method==='POST') {
        assert.equal(url,provider==='github'?'https://github.com/login/oauth/access_token':'https://oauth2.googleapis.com/token');
        assert.equal(opts.body.get('grant_type'),'refresh_token');
        assert.equal(opts.body.get('refresh_token'),'older');
        assert.equal(opts.body.get('client_id'),'clientId');
        assert(!opts.body.has('client_secret'));
        renewed++;
        return json({access_token:'current',expires_in:500,...provider==='github'?{refresh_token:'newer'}:{}});
      }
      assert.equal(url,provider==='github'?'https://api.github.com/user':'https://openidconnect.googleapis.com/v1/userinfo');
      assert.equal(opts.headers.Authorization,'Bearer '+(renewed?'current':'sample'));
      reads++;
      return json(user);
    };
    await vault.save(fresh);
    assert(!(await fs.readFile(file)).includes('sample'));
    assert.equal((await load(verify)).user.id,'42');
    assert.equal(renewed,0);
    assert.equal(reads,1);
    await vault.save({...fresh,expires:1});
    const restored=await load(verify);
    assert.equal(restored.user.id,'42');
    assert.equal(renewed,1);
    assert.equal(restored.session.refresh,provider==='github'?'newer':'older');
    assert.equal((await load(verify)).session.access,'current');
    assert.equal(renewed,1);
    assert.equal((await load(()=>{throw Error('offline');})).enabled,true);
    assert.equal((await load(verify)).user.id,'42');
    user.id=43;user.sub='43';
    assert(!(await load(verify)).user);
    assert.deepEqual(await load(),{});
    await vault.save({...fresh,expires:1});
    assert(!(await load(()=>json({error:'invalid_grant'},400))).user);
    assert.deepEqual(await load(),{});
    await vault.save(fresh);
    assert(!(await vault.restore(async()=>({[provider]:'changed'}),providers,verify)).user);
    assert.deepEqual(await load(),{});
  }
  await fs.writeFile(file,'unreadable');
  assert((await load()).warning);
  assert.deepEqual(await load(),{});
  await assert.rejects(rememberLogin(directory,{}).save({}),/加密/);
  console.log('Encrypted login store, identity checks, expiration, refresh rotation, offline and revocation OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
