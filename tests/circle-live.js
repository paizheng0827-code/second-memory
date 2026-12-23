// Explicit deployment smoke test. Use only temporary profiles, never publish them on the board.
const {endpoint}=require('../circle-desktop');
const {randomBytes}=require('node:crypto');
const assert=require('node:assert/strict');
function temp() {
  const key=randomBytes(32).toString('hex');
  return async(action,opts={})=>{
    const reply=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(16000),
      headers:{'Content-Type':'application/json','X-SM-Key':key},body:JSON.stringify({action,...opts})});
    if (!reply.ok) throw Error(action+' failed with status '+reply.status+' '+(await reply.json()).error);
    return reply.json();
  };
}
(async()=>{
  const a=temp(),b=temp();
  try {
    const [one,two]=await Promise.all([a('join',{board:true}),b('join')]);
    assert(!one.me.ranked && !two.me.share && Array.isArray(one.board.rows));
    assert('avatar' in one.me,'Profile update not yet active');
    const profile=(await a('profile',{nickname:'测试同学',avatar:9})).me;
    assert.equal(profile.code,one.me.code);
    await a('settings',{share:true,ranked:false});
    await a('invite',{code:two.me.code});
    assert((await b('sync')).people.some(p=>p.handle===one.me.handle && p.state==='received'));
    await b('accept',{peer:one.me.handle});
    const day=new Date().toISOString().slice(0,10);
    const events=[{day,kind:'goal',value:12},{day,kind:'exam',value:1000}];
    await a('sync',{events});
    const feed=(await b('sync')).feed;
    assert(feed.length===2 && feed.every(e=>e.handle===one.me.handle && e.avatar===9 && e.nickname==='测试同学'));
    await b('remove',{peer:one.me.handle});
    assert.equal((await b('sync')).feed.length,0);
    console.log('LIVE_CIRCLE_OK - join, board read, invite, accept, goal, score, unfriend');
  } finally {
    const result=await Promise.all([a('leave'),b('leave')]);
    assert(result.every(r=>r.removed));
    console.log('TEMPORARY_PROFILES_REMOVED');
  }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
