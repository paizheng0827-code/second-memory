const assert=require('node:assert/strict');
const Snapshot=require('../sync-data');
assert.equal(Snapshot.check({sm_theme:'christmas'}).sm_theme,'christmas');
const map=new Map();
const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
const key=k=>'google:42:'+k;
const guest={
  sm_saved_ids:['lucid','apple'], sm_custom_words:[{id:'apple',word:'apple',meaning:'苹果'}],
  sm_word_progress:{apple:{stars:3,addedAt:null,memoryHook:'红苹果'},lucid:{stars:5,addedAt:1700000000000}},
  sm_schedule:{apple:1790000000000}, sm_activity:{'2026-12-20':2},sm_daily_goal:21,
  sm_word_groups_v1:[{id:'group:reading',name:'阅读词汇',wordIds:['lucid','apple']}],
  sm_learned_v1:['b'.repeat(32),'c'.repeat(32)],
  sm_companion_v1:{seed:'e'.repeat(32),hatched:true,days:['2026-12-20'],rolls:2},
  sm_day_plan:{date:'2026-12-20',entries:[{id:'lucid',status:'done'}]},
  sm_daily_exam_v1:{date:'2026-12-20',ids:['lucid'],rated:['lucid'],best:{}},
  sm_reminder:{enabled:true,time:'20:20'},sm_theme:'starry',sm_xinggu_sleep:true
};
for(const [k,v] of Object.entries(guest)) map.set(k,JSON.stringify(v));
map.set('sm_cloud_v1','{"enabled":true}');
map.set('sm_circle_local','{"joined":true,"ranked":true}');
map.set('github:42:sm_saved_ids','["other"]');
map.set(key('sm_theme'),'"dream"');
map.set(key('sm_day_plan'),'{"date":"today","entries":[]}');
map.set(key('sm_daily_exam_v1'),'{"ids":[],"rated":[],"best":{}}');
assert(!Snapshot.hasStudy(Snapshot.read(store,key)));
assert(Snapshot.hasStudy({sm_activity:{yesterday:1}}));
assert(Snapshot.hasStudy({sm_daily_exam_v1:{ids:[],rated:[],best:{match:{grade:'S'}}}}));
const original=new Map(map);
assert.throws(()=>Snapshot.copyGuest(store,key,{...guest,sm_daily_goal:42}),/变化/);
assert.throws(()=>Snapshot.copyGuest({...store,setItem:(k,v)=>{
  if(k===key('sm_daily_exam_v1')) throw Error('quota');
  store.setItem(k,v);
}},key,guest),/撤回/);
assert.deepEqual(map,original);
Snapshot.copyGuest(store,key,guest);
assert.deepEqual(Snapshot.read(store,key),{...guest,sm_theme:'dream'});
assert.deepEqual(Snapshot.read(store),guest);
assert(!map.has(key('sm_cloud_v1')));
assert(!map.has(key('sm_circle_local')));
assert.equal(map.get('github:42:sm_saved_ids'),'["other"]');
assert.throws(()=>Snapshot.check({sm_word_groups_v1:[{id:'group:reading',name:'',wordIds:['lucid']}]}),/格式/);
assert.throws(()=>Snapshot.check({sm_word_groups_v1:[{id:'group:reading',name:'阅读',wordIds:['lucid','lucid']}]}),/格式/);
assert.throws(()=>Snapshot.copyGuest(store,key,guest),/变化/);
const second=k=>'google:73:'+k;
const existing={...guest.sm_companion_v1,seed:'f'.repeat(32),rolls:3};
map.set(second('sm_companion_v1'),JSON.stringify(existing));
Snapshot.copyGuest(store,second,guest);
assert.deepEqual(Snapshot.read(store,second).sm_companion_v1,existing);
console.log('Guest import, preferences, isolation, duplicate prevention and rollback OK');
