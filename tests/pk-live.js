// Explicit smoke test on the deployed service. Only temporary, unranked profiles.
const {randomBytes}=require('node:crypto');
const {endpoint}=require('../circle-desktop');
const assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function guest() {
  const key=randomBytes(32).toString('hex');
  return async(action,data={},circle=false)=>{
    const reply=await fetch(circle?endpoint:endpoint.replace('/circle','/pk'),{method:'POST',redirect:'error',
      headers:{'x-sm-key':key,'content-type':'application/json'},body:JSON.stringify({action,...data}),signal:AbortSignal.timeout(18000)});
    const result=await reply.json();
    if(!reply.ok)throw Error(action+' '+reply.status+' '+result.error);
    return result;
  };
}
(async()=>{
  const a=guest(),b=guest();
  try{
    const first=(await a('join',{},true)).me,second=(await b('join',{},true)).me;
    assert(!first.ranked&&!second.share);
    await a('invite',{code:second.code},true);
    await b('accept',{peer:first.handle},true);
    const {code}=await a('create',{mode:'rush'});
    await a('invite',{code,peer:second.handle});
    assert.equal((await b('sync',{},true)).pkInvites,1);
    assert.equal((await b('list')).rooms[0].code,code);
    const {epoch}=await b('join',{code});
    await Promise.all([a,b].map((p,i)=>p('ready',{code,epoch,ready:true,ids:[42432,111463,410582+i]})));
    const offer=await a('start',{code,epoch});
    assert(offer.offer?.shortage);
    const r=await a('start',{code,epoch,confirm:offer.offer.confirm});
    assert.equal(r.status,'play');
    assert.equal((await b('get',{code})).q.id,r.q.id);
    await wait(Math.max(0,r.q.from-r.now)+200);
    await a('answer',{code,index:0,choice:r.q.position});
    const round=await b('answer',{code,index:0,choice:(r.q.position+1)%4});
    assert(round.reveal && round.players[0].score===100 && round.players[1].score===0);
    await b('exit',{code});
    assert.equal((await a('get',{code})).status,'done');
    const rewards=await a('sync',{board:true,period:'day'},true);
    assert.equal(rewards.bonus.pk,20);
    assert.equal(rewards.board.period,'day');
    for(const period of ['week','month','history']){
      const result=await a('sync',{board:true,period},true);
      assert.equal(result.board.period,period);
      assert.equal(result.bonus.pk,20);
    }
    const day=new Date().toISOString().slice(0,10);
    await a('settings',{share:true,ranked:false},true);
    await a('sync',{events:[{day,kind:'goal',value:1000}]},true);
    assert((await b('sync',{},true)).feed.some(e=>e.kind==='goal'&&e.value===1000));
    const week=await a('create',{mode:'week'});
    const joined=await b('join',{code:week.code});
    const match={code:week.code,epoch:joined.epoch};
    for(const player of [a,b]) await player('ready',{...match,ready:true,zone:0,ids:[]});
    assert.equal((await a('start',match)).status,'play');
    const score=await a('week',{...match,summary:{day,goal:1000,fresh:1000,review:0,done:0,exam:100}});
    assert.equal(score.players[0].score,100);
    await b('exit',match);
    console.log('LIVE_PK_OK: invitation, rush round, 1000-word friend notification and weekly score');
  }finally{
    for(const p of [a,b]){
      try{await p('leave',{},true);}catch{await p('leave',{},true);}
    }
    console.log('Temporary study profiles removed');
  }
})().catch(e=>{console.error(e.message);process.exitCode=1});
