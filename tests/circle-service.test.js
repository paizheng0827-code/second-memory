const assert=require('node:assert/strict');
const fs=require('node:fs');
const {randomBytes}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');

function memoryDB() {
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync('community/drizzle/0000_circle.sql','utf8'));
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
  await c('join');
  assert(!(await c('sync')).board.rows.length);
  await a('settings',{share:true,ranked:true,learned:20});
  await b('settings',{share:false,ranked:true,learned:20});
  const {board}=await c('sync');
  assert.equal(board.total,2);
  assert.deepEqual(board.rows.map(x=>x.place),[1,1]);
  assert(!JSON.stringify(board).includes(first.code));
  await a('invite',{code:second.code});
  assert.equal((await b('sync')).people[0].state,'received');
  await a('accept',{peer:second.handle},400);
  await c('accept',{peer:first.handle},400);
  const day=new Date().toISOString().slice(0,10);
  await a('sync',{events:[{day,kind:'exam',value:150}]});
  assert(!(await b('sync')).feed.length);
  await b('accept',{peer:first.handle});
  await new Promise(r=>setTimeout(r,10));
  const events=[{day,kind:'goal',value:12},{day,kind:'exam',value:450}];
  await a('sync',{events,learned:21});
  const result=await b('sync');
  assert.equal(result.board.place,2);
  assert.equal(result.feed.length,2);
  assert(!(await c('sync')).feed.length);
  await a('sync',{events});
  assert.deepEqual((await b('sync')).feed,result.feed);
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
  await Promise.all([a('leave'),b('leave'),c('leave')]);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS total FROM members').get().total,0);
  console.log('Circle registration, permissions, friendships, event isolation, rankings and removal OK');
}
if (require.main===module) go().catch(e=>{console.error(e);process.exitCode=1;});
