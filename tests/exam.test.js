const assert = require('node:assert/strict');
const exam = require('../exam-core');
for (const size of [1,2,3,5,20,21,100,216]) {
  const ids = Array.from({length:size},(_,i) => 'word' + i);
  for (const mode of [...exam.modes, 'mixed']) {
    const run = exam.start(mode,ids);
    assert.deepEqual(run.items.map(i => i.id), ids);
    assert.equal(new Set(run.items.map(i => i.mode)).size,mode === 'mixed' ? Math.min(size,3) : 1);
    const day = {run,rated:[],best:{}};
    const rate = (id,correct) => ({before:3,after:correct ? 4 : 2});
    for (let i=0;i<size;i++) {
      if (i===0) {
        exam.answer(day,i,false,rate);
        assert.equal(run.solved,0);
        exam.answer(day,i,false,assert.fail);
      }
      exam.answer(day,i,true,i ? rate : assert.fail);
      exam.answer(day,i,true,assert.fail);
    }
    assert.equal(run.solved,size);
    assert.equal(run.peak,size-1);
    assert.equal(run.delta,size-2);
    assert.equal(run.points,30+(size-1)*100+Math.floor((size-1)/3)*50);
    assert.equal(exam.report(run).missed[0].attempts,3);
    assert.deepEqual(day.rated,ids);
    exam.finish(day);
    assert.equal(day.best[mode].hits,size-1);
    day.run=exam.start(mode,ids);
    for (let i=0;i<size;i++) exam.answer(day,i,true,assert.fail);
    assert.equal(day.run.delta,0);
    exam.finish(day);
    assert.equal(day.best[mode].grade,'SSS');
    day.run=exam.start(mode,[ids[0]],true);
    exam.answer(day,0,true,assert.fail);
    exam.finish(day);
    assert.equal(day.best[mode].hits,size);
  }
}
const items=exam.start('match',[1,2,3,4,5,6,7,8]).items;
items[0].done=true;
assert.deepEqual(exam.matchBatch(items,i=>i!==2),[1,3,4,5,6]);
for (const value of ['A','add','A-b c','balloon','it’s','apple','look up']) {
  let prior=0;
  for (let level=0;level<=5;level++) {
    const b=exam.puzzle(value,level,arr=>arr.slice().reverse());
    assert(b.gaps.length>=prior && b.gaps.length>0);
    prior=b.gaps.length;
    assert(!exam.restored(b));
    for (const i of b.gaps) {
      const pos=b.keys.findIndex((ch,k)=>ch===b.letters[i].toLowerCase()&&!b.input.includes(k));
      assert(pos>=0);
      b.input.push(pos);
    }
    assert(exam.restored(b));
  }
}
console.log('Daily exam coverage, rating, streaks, records and spelling passed.');
