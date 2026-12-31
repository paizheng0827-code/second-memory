const assert=require('node:assert/strict');
const core=require('../buddy-core');
const art=require('../buddy-art');
const snapshot=require('../sync-data');
const exam=require('../exam-core');

const egg=core.fresh();
assert.notEqual(egg.seed,core.fresh().seed);
const day1=core.advance(egg,core.progress(49).level);
assert.equal(day1,egg);
assert.equal(core.reroll(day1,3),day1);
const born=core.advance(day1,core.progress(50).level);
assert(born.hatched);
assert.equal(core.advance(born,0),born);
assert.equal(core.namesLeft(born,1),1);
assert.equal(core.namesLeft(core.reroll(born,1),1),0);
assert.equal(core.namesLeft(born,2),2);
assert.equal(core.namesLeft(born,9),3);
assert.equal(core.rerollPet(born,2),born);
const changed=core.rerollPet(born,3);
assert.notEqual(changed.seed,born.seed);
assert.equal(changed.nameSeed,born.seed);
assert.equal(core.rerollPet(changed,3),changed);
assert(core.valid(changed));
const originalState=core.reroll(changed,3);
for (const form of ['horse','snake','fish']) {
  const draft={...originalState,form,look:'cloud'};
  assert.deepEqual(core.normalize(draft),originalState);
  assert.deepEqual(snapshot.check({[core.key]:draft})[core.key],draft);
  assert.equal(art.draw(core.normalize(draft)),art.draw(originalState));
  assert.equal(core.name(draft.nameSeed,draft.rolls),core.name(originalState.nameSeed,originalState.rolls));
}
assert.equal(core.normalize({...originalState,form:'invalid'}),null);
assert.equal(core.normalize(originalState),originalState);
assert.deepEqual(core.thresholds,[50,100,200,500,1000,2000,10000,20000,50000]);
for (const [index,n] of core.thresholds.entries()) {
  assert.equal(core.progress(n-1).level,index);
  assert.equal(core.progress(n).level,index+1);
}
const extra={days:{'2026-12-25':24},bonus:{['a'.repeat(32)]:{pk:20,daily:6}}};
assert.equal(core.progress(24,extra).level,1);
snapshot.check({sm_xp_v1:extra});
assert.throws(()=>snapshot.check({sm_xp_v1:{days:{},bonus:{bad:{pk:-2,daily:4}}}}));
let pet=born;
const original=art.draw(pet),names=new Set();
for (let i=0;i<4;i++) {
  assert.equal(pet.rolls,i);
  names.add(core.name(pet.seed,pet.rolls));
  assert.equal(art.draw(pet),original);
  pet=core.reroll(pet,3);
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
