const assert=require('node:assert/strict');
const {tokenize,spans,queue,matchPhrases,limit}=require('../capture-batch');
const createDictionary=require('../dictionary-core');
const {DatabaseSync}=require('node:sqlite');
const sample=(texts, width=1000)=>({width,height:Math.max(500,Math.ceil(texts.length/10)*22+20),words:texts.map((text,i)=>({
  text,x:10+(i%10)*90,y:10+Math.floor(i/10)*22,width:75,height:18,line:Math.floor(i/10)
}))});
async function test(){
  assert.deepEqual(tokenize(sample([])),{words:[],truncated:false});
  const terms=tokenize(sample(['“Take','off,','apple','apple','he’s','well-known','...','a/b'])).words;
  assert.deepEqual(terms.map(t=>t.text),['Take','off','apple','apple',"he's",'well-known','a','b']);
  assert(terms[0].x>0.01 && terms[6].x<terms[7].x);
  const keys=spans(terms).map(t=>t.key);
  assert(keys.includes('take off'));
  assert(!keys.includes('off apple') && !keys.includes('a b'));
  const input=sample(['go','on','a','trip','on','a','trip']);
  const words=tokenize(input).words;
  const q=queue(words,['go on','go on a trip','on a trip']);
  assert.deepEqual(q.options(0).map(s=>s.key),['go on a trip','go on','go']);
  assert.equal(q.finish(q.options(0)[0],'saved'),4);
  assert.deepEqual(q.counts(),{saved:1,skipped:0,pending:3});
  assert.throws(()=>q.finish(q.options(0)[0],'saved'));
  assert.equal(q.finish(q.options(4).at(-1),'skipped'),5);
  assert.equal(q.finish(q.options(5)[0],'saved'),6);
  assert.equal(q.finish(q.options(6)[0],'saved'),-1);
  assert.equal(q.counts().pending,0);
  const across=sample(['take','off']);
  Object.assign(across.words[1],{x:10,y:32,line:1});
  assert.equal(spans(tokenize(across).words)[0].key,'take off');
  across.words[1].y=180;
  assert.equal(spans(tokenize(across).words).length,0);
  assert.equal(limit,1000);
  for (const count of [1,20,200,201,999,1000,1001,1300]) {
    const result=tokenize(sample(Array(count).fill('apple')));
    assert.equal(result.truncated,count>1000);
    assert.equal(result.words.length,Math.min(count,1000));
    const repeated=queue(result.words,[]);
    for (let i=0;i<result.words.length;i++) {
      assert.equal(repeated.finish(repeated.options(i)[0],'saved'),i===result.words.length-1?-1:i+1);
    }
    assert.deepEqual(repeated.counts(),{pending:0,saved:1,skipped:0});
  }
  const db=new DatabaseSync('dictionary-1.8.db',{readOnly:true});
  try {
    const lexicon=createDictionary((sql,args)=>db.prepare(sql).all(...args));
    const dense=tokenize(sample([...Array.from({length:998},(_,i)=>String.fromCharCode(97+Math.floor(i/676),97+Math.floor(i/26)%26,97+i%26)),'take','off'])).words;
    const chunks=[];
    const matched=await matchPhrases(dense,async()=>['aaa aab'],keys=>{
      chunks.push(keys.length);return lexicon.phrases(keys);
    });
    assert(chunks.length>=3 && chunks.every(n=>n<=12000));
    assert(!matched.partial && matched.matches.includes('take off') && matched.matches.includes('aaa aab'));
    assert.equal(queue(dense,matched.matches).options(998)[0].key,'take off');
    const many=Array.from({length:1234},(_,i)=>'unknown phrase '+i);
    assert((await lexicon.phrases([...many,'take off'])).includes('take off'));
    assert((await lexicon.similar('trienniall')).some(t=>t.toLowerCase()==='triennial'));
    await assert.rejects(lexicon.phrases(['x'.repeat(121)]));
  } finally {db.close();}
  console.log('Screenshot positions, 1-1000 terms, phrase batches, duplicates, corrections and overflow passed.');
}
test().catch(error=>{console.error(error);process.exitCode=1});
