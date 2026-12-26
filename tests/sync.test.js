const assert = require('node:assert/strict');
const {mkdtemp,readdir,readFile} = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {gunzipSync} = require('node:zlib');
const {createSync} = require('../github-sync');
const Snapshot = require('../sync-data');
for (const goal of [1, 100, 101, 1000]) {
  assert.equal(Snapshot.check({sm_daily_goal:goal}).sm_daily_goal,goal);
}
for (const goal of [0, 1001, 1.5]) {
  assert.throws(()=>Snapshot.check({sm_daily_goal:goal}),/格式/);
}

function mockGitHub() {
  const repo = {id:55, name:'second-memory-data', owner:{id:42,type:'User'}, default_branch:'main',
    private:true,visibility:'private',fork:false};
  const api = 'https://api.github.com/repos/test-learner/second-memory-data';
  const route = '/contents/study-v1.json.gz';
  const state = {repo, file:null, creates:0, writes:0, reads:0, calls:0,installations:[
    {id:123,account:repo.owner,permissions:{contents:'write'}}
  ]};
  state.request = async (url,options) => {
    state.calls++;
    assert.equal(options.headers.Authorization,'Bearer mock-access');
    assert.equal(options.redirect,'error');
    assert(!options.signal.aborted);
    const json = (data,status=200) => ({status,ok:status<300,json:async()=>structuredClone(data)});
    if (state.error) return json({},state.error);
    if (url === 'https://api.github.com/user/installations?per_page=100') {
      assert.equal(options.method,'GET');
      return json({installations:state.installations});
    }
    if (url === 'https://api.github.com/user/repos') {
      state.creates++;
      assert.equal(options.method,'POST');
      assert.deepEqual(JSON.parse(options.body),{name:'second-memory-data',private:true,auto_init:true});
      if (state.createError) return json({},state.createError);
      if (!state.delayed) state.inaccessible=false;
      return json({...repo,...state.created},201);
    }
    if (url === api) {
      state.reads++;
      assert.equal(options.method,'GET');
      if (state.forbidden) return json({},403);
      if (state.inaccessible) return json({},404);
      if (state.switchAt === state.reads) return json({...repo,private:false,visibility:'public'});
      return json(repo);
    }
    if (url === api+route+'?ref=main') {
      if (state.uninitialized && !state.file) return json({message:'Git Repository is empty.'},409);
      if (!state.file) return json({},404);
      if (state.blob) return json({...state.file,encoding:'none',content:''});
      return json(state.file);
    }
    if (state.file && url === api+'/git/blobs/'+state.file.sha) return json(state.file);
    assert.equal(url,api+route);
    assert.equal(options.method,'PUT');
    const body = JSON.parse(options.body);
    if (state.race || state.file?.sha !== body.sha) return json({},409);
    const sha = (++state.writes).toString(16).padStart(40,'0');
    state.file = {sha,type:'file',encoding:'base64',content:body.content,
      size:Buffer.from(body.content,'base64').length,path:'study-v1.json.gz'};
    return json({content:{sha}},201);
  };
  state.data = () => JSON.parse(gunzipSync(Buffer.from(state.file.content,'base64'))).data;
  return state;
}
module.exports = {mockGitHub};

async function testProvisioning(dir) {
  const missing = () => {
    const state = mockGitHub();
    state.inaccessible = true;
    const [installation] = state.installations;
    installation.permissions.repository_creation = 'write';
    const client = createSync({id:'42',login:'test-learner'},'mock-access',dir,state.request);
    const run = (action='connect',args={}) => client.sync({owner:'42',data:{},action,...args});
    return {state,installation,client,run};
  };
  const {state,installation,run} = missing();
  for (const action of ['sync','probe']) await assert.rejects(run(action),/读写/);
  assert.equal((await run('inspect')).kind,'unconfigured');
  assert.equal((await run('access')).reason,'select');
  assert.equal((await run('connect',{base:{repository:55}})).reason,'select');
  await assert.rejects(run('connect',{owner:'43'}),/登录/);
  state.installations = [{...installation,account:{id:42,type:'Organization'}},
    {...installation,account:{id:25,type:'User'}}];
  assert.equal((await run()).reason,'install');
  state.installations = [installation];
  installation.suspended_at='2026-01-01';
  assert.equal((await run()).reason,'suspended');
  installation.suspended_at=null;
  installation.permissions.contents='read';
  assert.equal((await run()).reason,'contents');
  installation.permissions.contents='write';
  installation.permissions.repository_creation='read';
  assert.equal((await run()).reason,'permission');
  installation.permissions.repository_creation='write';
  state.forbidden=true;
  assert.equal((await run()).reason,'select');
  state.forbidden=false;
  assert.equal(state.creates,0);
  assert.equal((await run('connect',{name:'wrong',private:false,data:{token:'never send'}})).kind,'ready');
  assert.equal((await run()).kind,'ready');
  assert.equal(state.creates,1);
  assert.equal(state.writes,0);
  assert.equal((await run('sync',{data:{sm_saved_ids:['lucid']}})).kind,'upload');
  assert.equal(state.writes,1);
  for (const [status,reason] of [[422,'unavailable'],[409,'unavailable'],[403,'denied'],[404,'denied']]) {
    const other = missing();
    other.state.createError=status;
    for (let i=0;i<3;i++) assert.equal((await other.run()).reason,reason);
    assert.equal(other.state.creates,1);
    other.state.inaccessible=false;
    assert.equal((await other.run()).kind,'ready');
    assert.equal(other.state.writes,0);
  }
  for (const [status,message] of [[429,/频率/],[401,/过期/],[503,/暂时无法/]]) {
    const other = missing();
    other.state.createError=status;
    await assert.rejects(other.run(),message);
    assert.equal(other.state.writes,0);
  }
  const denied = missing();
  denied.state.createError=403;
  assert.equal((await denied.run()).reason,'denied');
  denied.state.createError=0;
  assert.equal((await denied.run()).reason,'denied');
  assert.equal((await denied.run('connect',{retry:true})).kind,'ready');
  assert.equal(denied.state.creates,2);
  for (const patch of [{private:false},{owner:{id:3,type:'User'}},{fork:true},{id:67}]) {
    const other = missing();
    other.state.created=patch;
    await assert.rejects(other.run(),/私有仓库|发生变化/);
    assert.equal(other.state.writes,0);
  }
  const delayed = missing();
  delayed.state.delayed=true;
  assert.equal((await delayed.run()).reason,'creating');
  assert.equal((await delayed.run()).reason,'creating');
  delayed.state.inaccessible=false;
  assert.equal((await delayed.run()).kind,'ready');
  assert.equal(delayed.state.creates,1);
  const cancelled = missing();
  const pending = cancelled.run();
  cancelled.client.close();
  await assert.rejects(pending);
  assert.equal(cancelled.state.creates,0);
  console.log('Opt-in private repository creation, authorization, collision and delayed visibility passed.');
}

async function test() {
  const dir = await mkdtemp(path.join(os.tmpdir(),'sm-sync-test-'));
  await testProvisioning(dir);
  const state = mockGitHub();
  const connect = () => createSync({id:'42',login:'test-learner'},'mock-access',dir,state.request);
  const device = connect();
  const sync = (data,base,action='sync',expected) => device.sync({owner:'42',data,base,action,expected});
  const access = () => device.sync({owner:'42',action:'access'});
  assert.equal(device.createUrl(),'https://github.com/new?owner=test-learner&name=second-memory-data&visibility=private');
  assert.equal((await access()).kind,'ready');
  assert.equal(device.installUrl(),'https://github.com/settings/installations/123');
  const [install] = state.installations;
  state.installations=[{...install,id:222,account:{id:9,type:'Organization'}}];
  state.inaccessible=true;
  assert.deepEqual(await access(),{kind:'setup',installed:false,reason:'install'});
  assert.equal(device.installUrl(),'https://github.com/apps/second-memory-sat/installations/new');
  state.installations.push(install);
  assert.deepEqual(await access(),{kind:'setup',installed:true,reason:'select'});
  state.inaccessible=false;
  install.permissions.contents='read';
  assert.deepEqual(await access(),{kind:'setup',installed:true,reason:'contents'});
  install.permissions.contents='write';
  assert.equal(state.writes,0);
  const data = {sm_saved_ids:['lucid','dict:1'],sm_custom_words:[{id:'dict:1',word:'apple',meaning:'苹果'}],
    sm_word_progress:{lucid:{stars:5,addedAt:null}},sm_schedule:{lucid:10000},sm_daily_goal:20,
    sm_day_plan:{date:'2026-06-12',entries:[{id:'dict:1',status:'seen'}]},sm_theme:'soda',
    sm_daily_exam_v1:{ids:['lucid'],rated:['lucid'],best:{match:{grade:'S',hits:1,ms:500}}},
    sm_activity:{'2026-06-12':1},sm_reminder:{enabled:true,time:'08:15'},sm_xinggu_sleep:true};
  assert.deepEqual(Snapshot.stats(data),{words:2,mastered:1,goal:20,done:0,total:1,date:'2026-06-12'});
  assert.equal((await sync({},null,'probe')).kind,'off');
  assert.equal((await sync({},null,'inspect')).kind,'empty');
  state.error=404;
  assert.equal((await sync({},null,'inspect')).kind,'unconfigured');
  state.error=0;
  assert.equal((await sync({})).kind,'empty');
  state.uninitialized=true;
  assert.equal((await sync({})).kind,'empty');
  state.uninitialized=false;
  await assert.rejects(sync({...data,apiKey:'must-not-leave'}),/格式/);
  await assert.rejects(sync({sm_word_progress:{x:{stars:9}}}),/格式/);
  await assert.rejects(sync({sm_word_progress:{x:{stars:2,memoryHook:{}}}}),/格式/);
  await assert.rejects(device.sync({owner:'999',data}),/登录/);
  for (const patch of [{private:false},{visibility:'public'},{owner:{id:9,type:'User'}},
    {owner:{id:42,type:'Organization'}},{fork:true},{name:'second-memory'}]) {
    const prior = {...state.repo};
    Object.assign(state.repo,patch);
    await assert.rejects(sync(data),/私有仓库/);
    Object.assign(state.repo,prior);
  }
  state.switchAt = state.reads+2;
  await assert.rejects(sync(data),/可见性/);
  assert.equal(state.writes,0);
  const first = await sync(data);
  assert.equal((await sync({},null,'inspect')).kind,'occupied');
  assert.equal(first.kind,'upload');
  assert.deepEqual(state.data(),data);
  assert.equal((await sync(data,first.base)).kind,'same');
  assert.equal((await sync({},first.base)).kind,'conflict');
  state.blob = true;
  const newDevice = await connect().sync({owner:'42',action:'probe',data:{sm_day_plan:{date:'today',entries:[]}}});
  assert.equal(newDevice.kind,'download');
  assert.deepEqual(newDevice.data,data);
  assert.equal(state.writes,1);
  state.blob = false;
  const edit = {...data,sm_daily_goal:45};
  state.race = true;
  await assert.rejects(sync(edit,first.base),/发生变化/);
  state.race = false;
  const second = await sync(edit,first.base);
  assert.equal(second.kind,'upload');
  assert.equal(state.writes,2);
  assert.equal((await sync(data,first.base)).kind,'download');
  const other = {...data,sm_daily_goal:60};
  const conflict = await sync(other,first.base);
  assert.equal(conflict.kind,'conflict');
  assert.deepEqual(conflict.differences,['sm_daily_goal']);
  assert.equal(state.writes,2);
  await assert.rejects(sync(data,first.base,'local',conflict.expected),/发生变化/);
  assert.deepEqual((await sync(other,first.base,'cloud',conflict.expected)).data,edit);
  const replaced = await sync(other,first.base,'local',conflict.expected);
  assert.equal(replaced.kind,'upload');
  const folder = path.join(dir,'sync-backups','github-42');
  const copies = await Promise.all((await readdir(folder)).map(async f => JSON.parse(await readFile(path.join(folder,f),'utf8')).data));
  assert(copies.some(copy => copy.sm_daily_goal === 45));
  await assert.rejects(sync(edit,first.base,'cloud',{...conflict.expected,local:second.base.digest}),/发生变化/);
  const good = state.file;
  state.file = {...good,content:'broken'};
  await assert.rejects(sync({},null,'probe'),/损坏/);
  state.file = null;
  assert.equal((await sync(other,replaced.base)).kind,'conflict');
  assert.equal(state.writes,3);
  for (const [status,pattern] of [[401,/过期/],[403,/读写/],[429,/频率/],[503,/暂不可用/]]) {
    state.error=status;
    await assert.rejects(sync(data),pattern);
  }
  device.close();
  await assert.rejects(sync(data),/登录/);
  console.log('Private sync, profile isolation, restore, conflict checks and backups passed.');
}
if (require.main === module) test().catch(e=>{console.error(e);process.exitCode=1;});
