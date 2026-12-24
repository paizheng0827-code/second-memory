const assert=require('node:assert/strict');
const core=require('../buddy-core');
const art=require('../buddy-art');
const snapshot=require('../sync-data');
const exam=require('../exam-core');

const egg=core.fresh();
assert.notEqual(egg.seed,core.fresh().seed);
const day1=core.advance(egg,'2026-01-22',{},0);
assert.equal(day1.days.length,1);
assert.equal(core.advance(day1,'2026-01-22',{},149),day1);
assert.equal(core.reroll(day1),day1);
const day2=core.advance(day1,'2026-01-24',{},149);
assert(!day2.hatched);
const born=core.advance(day2,'2026-01-28',{},149);
assert(born.hatched);
assert(core.advance(day1,'2026-01-22',{},150).hatched);
assert(core.advance(egg,'2026-01-22',{'2025-08-01':1,'2025-10-27':2},0).hatched);
assert(!core.advance(egg,'2026-01-22',{'3000-01-01':1,'2026-01-22':6,fixture:4,'2026-01-20':0},1).hatched);
assert.equal(core.advance(born,'2026-01-29',{},0),born);
let pet=born;
const original=art.draw(pet),names=new Set();
for (let i=0;i<4;i++) {
  assert.equal(pet.rolls,i);
  names.add(core.name(pet.seed,pet.rolls));
  assert.equal(art.draw(pet),original);
  pet=core.reroll(pet);
}
assert.equal(names.size,4);
assert.equal(pet.rolls,3);
assert(core.valid(pet));
assert(snapshot.fresh({[core.key]:day1}));
assert(!snapshot.hasStudy({[core.key]:pet}));
assert.deepEqual(snapshot.check({[core.key]:pet})[core.key],pet);
for (const bad of [{seed:'<svg>'},{rolls:4},{days:['not a day']},{days:['2026-01-11','2026-01-11']},{extra:1}]) {
  assert.throws(()=>snapshot.check({[core.key]:{...pet,...bad}}));
}
const seen=new Set(),colors=new Set(),glasses=new Set(),lengths=[0,0,0,0,0];
for (let i=0;i<16000;i++) {
  const seed=(i*1234567).toString(16).padStart(32,'0');
  const t=core.traits(seed);
  const label=core.name(seed);
  assert(label.length>=2 && label.length<=4);
  lengths[label.length]++;
  assert.equal(new Set(t.features).size,2);
  for(const type of t.features) seen.add(type);
  colors.add(t.iris);
  assert.equal(t.iris!==t.other,t.features.includes('odd'));
  if(!t.male)assert.equal(t.iris,t.other);
  if(t.glasses)glasses.add(t.glasses);
  if(t.ghost)assert([150,200,333].some(h=>Math.abs(parseInt(t.skin.slice(4))-h)<=12));
  if (i<400) {
    const drawing=art.draw({seed,hatched:true});
    assert.equal((drawing.match(/class="open-eye"/g)||[]).length,t.male?2:1);
    assert(!/NaN|undefined/.test(drawing));
  }
}
assert.equal(seen.size,7);
assert.equal(glasses.size,3);
assert.equal(colors.size,8);
for(const [i,p] of [[2,.25],[3,.7],[4,.05]]) assert(Math.abs(lengths[i]/16000-p)<.02);
for(const n of [1,2,3,4,5,21,100]) {
  const ids=Array.from({length:n},(_,i)=>String(i));
  assert.equal(exam.start('boss',ids,false,false),null);
  for(const practice of [false,true]) {
    const r=exam.start('mixed',ids,practice,false);
    assert(r.items.every(i=>i.mode!=='boss'));
    assert.deepEqual(r.items.map(i=>i.id),ids);
    assert(exam.start('mixed',ids,practice,true).items.some(i=>i.mode==='boss'));
  }
}
console.log('Companion generation, hatching, naming, snapshots and boss gates passed.');
