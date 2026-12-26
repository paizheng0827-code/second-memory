const assert=require('node:assert/strict');
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');

function memoryDB() {
  const db=new DatabaseSync(':memory:');
  for (const file of fs.readdirSync('community/drizzle').filter(name=>name.endsWith('.sql')).sort())
    db.exec(fs.readFileSync('community/drizzle/'+file,'utf8'));
  return {
    raw:db,
    prepare(sql){
      const stmt=db.prepare(sql);
      return {bind(...args) {
        return {first:()=>stmt.get(...args), run:()=>({meta:stmt.run(...args)}),
          all:()=>({results:stmt.all(...args)})};
      }};
    },
    batch(queries) {
      db.exec('BEGIN');
      try {const rows=queries.map(q=>q.all()); db.exec('COMMIT');return rows;}
      catch(err){db.exec('ROLLBACK');console.error(err);throw err;}
    }
  };
}
module.exports={memoryDB};
async function go() {
  const worker=(await import('../community/worker.mjs')).default;
  const DB=memoryDB();
  const create=()=>{
    const key=randomBytes(32).toString('hex');
    return async(action,body={},status=200)=>{
      const request=new Request('https://example.com/v1/circle',{method:'POST',
        headers:{'content-type':'application/json','x-sm-key':key},body:JSON.stringify({action,board:true,...body})});
      const r=await worker.fetch(request,{DB});
      const data=await r.json();
      assert.equal(r.status,status,JSON.stringify(data));
      assert(!JSON.stringify(data).includes(key));
      return data;
    };
  };
  const a=create(),b=create(),c=create();
  await a('sync',{},401);
  const first=(await a('join')).me, second=(await b('join')).me;
  assert.equal(first.avatar,0);
  const mine=(await a('profile',{nickname:'  小鹿  7 ',avatar:8,peer:second.handle})).me;
  assert.equal(mine.nickname,'小鹿 7');
  assert.equal(mine.code,first.code);
  assert.equal(mine.avatar,8);
  assert.equal((await b('sync')).me.nickname,'');
  for (const nickname of ['<img>','abc\n123','--','a'.repeat(17),'隐\u202E藏']) await a('profile',{nickname,avatar:1},400);
  await a('profile',{nickname:'abc',avatar:12},400);
  await c('join');
  assert(!(await c('sync')).board.rows.length);
  await a('settings',{share:true,ranked:true,learned:20});
  await b('settings',{share:false,ranked:true,learned:20});
  const {board}=await c('sync');
  assert.equal(board.total,2);
  assert.deepEqual(board.rows.map(x=>x.place),[1,1]);
  assert(!JSON.stringify(board).includes(first.code));
  assert.equal(board.rows.find(r=>r.handle===first.handle).nickname,mine.nickname);
  await a('invite',{code:second.code});
  assert.equal((await b('sync')).people[0].state,'received');
  await a('accept',{peer:second.handle},400);
  await c('accept',{peer:first.handle},400);
  const day=new Date().toISOString().slice(0,10);
  await a('sync',{events:[{day,kind:'exam',value:150}]});
  assert(!(await b('sync')).feed.length);
  await b('accept',{peer:first.handle});
  await new Promise(r=>setTimeout(r,10));
  for(const value of [0,1001,500.5]) await a('sync',{events:[{day,kind:'goal',value}]},400);
  const events=[{day,kind:'goal',value:1000},{day,kind:'exam',value:450}];
  await a('sync',{events,learned:21});
  const result=await b('sync');
  assert.equal(result.board.place,2);
  assert.equal(result.feed.length,2);
  assert.equal(result.feed.find(e=>e.kind==='goal').value,1000);
  assert.equal(result.feed[0].avatar,8);
  assert.equal(result.people[0].nickname,mine.nickname);
  assert(!(await c('sync')).feed.length);
  await a('sync',{events});
  assert.deepEqual((await b('sync')).feed,result.feed);
  await a('profile',{nickname:'',avatar:0});
  assert.equal((await b('sync')).feed[0].nickname,'');
  await a('sync',{events:[{day,kind:'exam',value:-50}]},400);
  await a('sync',{events:[{day,kind:'exam',value:500}]});
  assert.equal((await b('sync')).feed.find(e=>e.kind==='exam').value,500);
  await a('settings',{ranked:false,share:false});
  assert.equal((await b('sync')).board.total,1);
  assert(!(await b('sync')).feed.length);
  await b('block',{peer:first.handle});
  assert(!(await a('sync')).people.length);
  await a('unblock',{peer:second.handle},400);
  await b('unblock',{peer:first.handle});
  await b('invite',{code:first.code});
  await a('remove',{peer:second.handle});
  assert.equal((await b('sync')).people.length,0);
  const many=Array.from({length:26},()=>create());
  for (const [index,participant] of many.entries()) {
    await participant('join');
    await participant('settings',{share:false,ranked:true,learned:100+index});
  }
  const front=(await b('sync')).board,tail=(await b('sync',{page:1})).board;
  assert.equal(front.total,27);
  assert.equal(front.place,27);
  assert.equal(front.rows.length,25);
  assert.equal(tail.rows.length,2);
  assert.equal(tail.rows[1].handle,second.handle);
  assert.equal(new Set([...front.rows,...tail.rows].map(row=>row.handle)).size,27);
  for (const participant of many) await participant('leave');
  const realTime=Date.now;
  // Sunday and Monday straddle both a month and a week boundary, in UTC+8.
  let clock=Date.parse('2026-05-31T15:59:58Z');
  Date.now=()=>clock;
  try {
    const rank=(client,words)=>client('settings',{ranked:true,share:false,learned:100,period:'day',
      daily:{day:new Date(clock+28800000).toISOString().slice(0,10),words}});
    await rank(a,12); await rank(b,12); await rank(c,5);
    const tied=(await rank(c,2)).board;
    assert.deepEqual(tied.rows.map(r=>[r.learned,r.place]),[[12,1],[12,1],[5,3]]);
    assert.equal(tied.place,3);
    await b('sync',{learned:10,daily:{day:'2026-05-31',words:11}},400);
    await b('sync',{period:'other'},400);
    const board=async period=>(await a('sync',{period})).board;
    assert.equal((await board('week')).total,3);
    assert.equal((await board('month')).total,3);
    assert.equal((await a('sync')).bonus.daily,0);
    clock+=3000;
    await Promise.all([a('sync'),b('sync')]);
    for(const c1 of [a,b,c])assert.equal((await c1('sync')).bonus.daily,c1===c?1:3);
    for(const period of ['day','week','month'])assert.equal((await board(period)).total,0);
    await a('sync',{learned:100,daily:{day:'2026-05-31',words:90}});
    assert.equal((await a('sync')).bonus.daily,3);
    await rank(a,8);
    clock+=7*86400000;
    await rank(a,4);
    assert.equal((await board('month')).rows[0].learned,12);
    assert.equal((await board('week')).rows[0].learned,4);
    assert.equal((await board('history')).rows[0].learned,100);
    await a('settings',{share:false,ranked:false});
    assert.equal((await board('day')).total,0);
    assert.equal((await a('sync')).bonus.daily,4);
  }finally{Date.now=realTime;}
  await Promise.all([a('leave'),b('leave'),c('leave')]);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM study_days').get().n,0);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS total FROM members').get().total,0);
  console.log('Circle registration, permissions, friendships, event isolation, rankings and removal OK');
}
if (require.main===module) go().catch(e=>{console.error(e);process.exitCode=1;});
