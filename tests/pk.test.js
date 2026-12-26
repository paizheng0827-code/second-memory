const assert=require('node:assert/strict');
const {memoryDB}=require('./circle-service.test');
const PK=require('../pk-core');
const {randomBytes}=require('node:crypto');
async function run(){
  const worker=(await import('../community/worker.mjs')).default;
  const DB=memoryDB();
  let time=Date.UTC(2026,10,12,9);
  const clock=Date.now; Date.now=()=>time;
  const keys=Array.from({length:9},()=>randomBytes(32).toString('hex'));
  async function call(i,action,args={},expected=200,path='pk'){
    const req=new Request('https://test.invalid/v1/'+path,{method:'POST',
      headers:{'Content-Type':'application/json','X-SM-Key':keys[i]},body:JSON.stringify({action,...args})});
    const res=await worker.fetch(req,{DB}),data=await res.json();
    assert.equal(res.status,expected,action+' '+JSON.stringify(data).slice(0,180));
    assert(!JSON.stringify(data).includes(keys[i]));
    return data;
  }
  const circle=(i,action,body)=>call(i,action,body,200,'circle');
  const people=[];
  await call(0,'list',{},401);
  for(let i=0;i<9;i++) {
    const {me}=await circle(i,'join');
    people.push(me);
    if(i&&i!==8){
      await circle(i,'invite',{code:people[0].code});
      await circle(0,'accept',{peer:me.handle});
    }
  }
  for(let n=2;n<=8;n++){
    const config=PK.defaults(n);
    assert(PK.valid(config,n));
    assert.equal(PK.counts(config,n).reduce((a,b)=>a+b,0),20);
  }
  let r;
  const room=(i,action,body={},status)=>call(i,action,{code:r.code,epoch:r.epoch,...body},status);
  const ready=async n=>{
    for(let i=0;i<n;i++)r=await room(i,'ready',{ready:true,zone:0,ids:[42432,100+i,...(i<2?[1040]:[])],pet:'e'.repeat(32)});
    r=await room(0,'start');
    if(r.offer)r=await room(0,'start',{confirm:r.offer.confirm});
    assert.equal(r.status,'play');
  };
  const create=async(mode,n)=>{
    r=await call(0,'create',{mode});
    for(let i=1;i<n;i++) r=await room(i,'join');
  };
  await create('rush',1);
  await room(8,'join',{},403);
  await room(0,'invite',{peer:people[1].handle});
  assert.equal((await circle(1,'sync')).pkInvites,1);
  assert.equal((await call(1,'list')).rooms[0].invited,true);
  await room(1,'decline');
  assert.equal((await call(1,'list')).rooms.length,0);
  for(let i=1;i<4;i++)r=await room(i,'join');
  await room(1,'start',{},403);
  await room(1,'ready',{epoch:r.epoch-1,ready:true,ids:[]},409);
  await room(0,'config',{config:{...r.config,sat:90}},400);
  await room(0,'ready',{ready:true,ids:[1]});
  r=await room(0,'config',{config:{n:10,seconds:8,solo:0,equal:false,partial:10,sat:40,each:[10,10,10,10]}});
  assert(!r.players.some(p=>p.ready));
  await ready(4);
  assert.deepEqual(r.actual,[1,1,1,1,1,1,4]);
  assert.equal(DB.raw.prepare('SELECT count(*) n FROM pk_slots WHERE deck IS NOT NULL').get().n,0);
  const good=r.q.position,bad=(good+1)%4;
  const answer=(i,choice,target,status)=>room(i,'answer',{index:r.index,choice,target},status);
  assert(!(await answer(0,good)).answered);
  time+=4600;
  await answer(0,good);
  time+=200;
  assert.equal((await answer(0,bad)).received,1);
  await Promise.all([answer(1,good),answer(2,bad),answer(3,good)]);
  r=await room(0,'get');
  assert(r.reveal && r.players[0].score===100 && r.players[2].score===0);
  time+=300000;
  r=await room(2,'get');
  assert.equal(r.status,'done');
  assert.equal(new Set(r.played).size,10);
  assert.equal(r.miss.length,10);
  assert.deepEqual(r.winner,[people[0].handle]);
  const rewards=async i=>(await circle(i,'sync')).bonus.pk;
  assert.equal(await rewards(0),40);
  await Promise.all([room(2,'get'),room(0,'get')]);
  assert.equal(await rewards(0),40);
  assert.equal(await rewards(2),0);
  await create('teams',4);
  await room(0,'ready',{ready:true,ids:[]},400);
  await ready(4);
  time+=4600;
  await answer(0,r.q.position,people[2].handle,400);
  await answer(0,r.q.position,people[1].handle);
  await answer(1,r.q.position,'guard');
  await answer(2,r.q.position,people[1].handle);
  r=await answer(3,(r.q.position+1)%4,people[2].handle);
  assert.equal(r.players[1].hp,95);
  await room(1,'exit');await room(3,'exit');
  assert.deepEqual((await room(0,'get')).winner,[0]);
  assert.equal(await rewards(0),80);
  assert.equal(await rewards(2),40);
  assert.equal(await rewards(1),0);
  await create('duel',2);await ready(2);
  assert(!r.players.some(p=>p.id||p.deck||p.miss));
  await room(1,'exit');
  await create('tug',8);
  await ready(8);time+=4600;
  for(let i=0;i<8;i++)await answer(i,(r.q.position+i%2)%4);
  time+=2900;
  r=await room(1,'get');
  assert.deepEqual(r.winner,[0]);
  assert.equal(r.rope,8);
  await create('week',2);await ready(2);
  assert.deepEqual((await circle(1,'sync')).pkWeeks,[r.code]);
  const day=()=>new Date(time).toISOString().slice(0,10);
  const post=(fresh,exam,goal=20,status=200)=>room(0,'week',{summary:{day:day(),goal,fresh,review:5,done:5,exam}},status);
  for(const goal of [0,1001,500.5]) await post(1000,100,goal,400);
  assert.equal((await post(500,100,1000)).players[0].score,75);
  assert.equal((await post(1000,100,1000)).players[0].score,100);
  assert.equal((await post(5,5)).players[0].score,100);
  time+=86400000;
  assert.equal((await post(20,100)).players[0].score,205);
  time+=86400000*6;
  r=await post(20,100);
  assert.equal(r.status,'done');
  assert.equal(r.players[0].score,205);
  assert.equal(r.winner[0],people[0].handle);
  assert.equal(await rewards(0),200);
  await create('week',3);await ready(3);
  await room(2,'exit');
  assert.deepEqual((await circle(2,'sync')).pkWeeks,[]);
  Date.now=clock;
  console.log('PK_SERVICE_OK: friend-only rooms, splits, timers, races, teams, ties and weekly scores');
}
run().catch(e=>{console.error(e);process.exitCode=1});
