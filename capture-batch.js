// Positions are fractions of the OCR bitmap, independent of display DPI or preview zoom.
const CaptureBatch = (() => {
  const limit = 1000;
  const normalize = value => value.toLowerCase().trim().replace(/\s+/g,' ');
  const clamp = n => Math.max(0, Math.min(1, n));
  function tokenize(ocr) {
    const words = [];
    let boundary = true, previous;
    const width = Number(ocr.width), height = Number(ocr.height);
    for (const raw of ocr.words || []) {
      const value = String(raw.text || '').replace(/[’‘]/g,"'").replace(/[‐‑]/g,'-');
      const line = Number(raw.line);
      const hits = [...value.matchAll(/[a-zA-Z]+(?:[-'][a-zA-Z]+)*/g)];
      if (!hits.length) { boundary = true; continue; }
      const x=Number(raw.x), y=Number(raw.y), w=Number(raw.width), h=Number(raw.height);
      if (![width,height,x,y,w,h].every(Number.isFinite) || Math.min(width,height,w,h)<=0) continue;
      // Allow a normal line wrap, but do not combine different columns or paragraphs.
      if (previous) {
        const unit = Math.max(h,previous.h);
        if (previous.line === line ? x - previous.right > unit * 3 :
            line !== previous.line + 1 || y - previous.y > unit * 2.2 || y <= previous.y) boundary = true;
      }
      for (const hit of hits) {
        const term=hit[0];
        const left=clamp((x+w*hit.index/value.length)/width);
        const right=clamp((x+w*(hit.index+term.length)/value.length)/width);
        const top=clamp(y/height), bottom=clamp((y+h)/height);
        if (right<=left || bottom<=top) continue;
        if (words.length===limit) return {words,truncated:true};
        words.push({text:term, line, x:left,y:top,width:right-left,height:bottom-top,
          breakBefore:boundary || hit.index>0});
        boundary=hit.index+term.length<value.length;
      }
      previous={line,right:x+w,y,h};
    }
    return {words,truncated:false};
  }

  function spans(words) {
    const items = [];
    for (let first=0;first<words.length;first++) {
      let phrase=words[first].text;
      for (let end=first+1;end<words.length && !words[end].breakBefore;end++) {
        phrase+=' '+words[end].text;
        if (phrase.length>120) break;
        items.push({first,end,key:normalize(phrase)});
      }
    }
    return items;
  }

  async function matchPhrases(words, personal, dictionary) {
    const keys = [...new Set(spans(words).map(span => span.key))];
    if (!keys.length) return {matches:[]};
    // A dense crop can have almost 60,000 overlapping phrases. Keep each
    // worker request under the dictionary's 12,000-key limit.
    const requests = [personal(keys)];
    for (let i=0; i<keys.length; i+=10000) requests.push(dictionary(keys.slice(i,i+10000)));
    const results = await Promise.allSettled(requests);
    const hits = results.flatMap(r => r.status==='fulfilled' ? r.value : []);
    return {matches:[...new Set(hits)],partial:results.some(r => r.status==='rejected')};
  }

  function queue(words, matches) {
    const known=new Set(matches);
    const tokens=words.map((word,index)=>({...word,index,choices:[],state:'pending'}));
    for (const span of spans(tokens)) if (known.has(span.key)) tokens[span.first].choices.unshift(span);
    function options(index) {
      const token=tokens[index];
      if (token.state==='saved') return [token.choice];
      const phrases=token.choices.filter(span=>tokens.slice(index,span.end+1).every(t=>t.state==='pending'));
      return [...phrases, {first:index,end:index,key:token.text}];
    }
    function next(index) {
      for (let i=1; i<=tokens.length; i++) {
        const pos=(index+i)%tokens.length;
        if (tokens[pos].state==='pending') return pos;
      }
      return -1;
    }
    function finish(choice, state) {
      if (!['saved','skipped'].includes(state)) throw Error('无效操作');
      const covered=tokens.slice(choice.first,choice.end+1);
      if (!covered.length || covered.some(t=>t.state!=='pending')) throw Error('这些词已经处理过。');
      for (const token of covered) { token.state=state; token.choice=choice; }
      return next(choice.end);
    }
    function counts() {
      const pending=tokens.filter(t=>t.state==='pending').length;
      const saved=new Set(tokens.filter(t=>t.state==='saved').map(t=>normalize(t.choice.key))).size;
      const skipped=tokens.filter(t=>t.state==='skipped').length;
      return {pending,saved,skipped};
    }
    return {tokens,options,next,finish,counts};
  }
  return {tokenize,spans,queue,matchPhrases,limit};
})();
if (typeof module !== 'undefined') module.exports=CaptureBatch;
