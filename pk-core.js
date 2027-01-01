// Shared by the Windows client and the study circle. No personal definitions leave the client.
const PK = (() => {
  const modes={duel:'怪兽决斗',teams:'怪兽决斗 · 团队',rush:'极速抢答',tug:'怪兽拔河',week:'七日学习争霸'};
  const team=m=>m==='teams'||m==='tug';
  const duel=m=>m==='duel'||m==='teams';
  const defaults=n=>({n:20,seconds:10,equal:true,solo:40,each:Array(n).fill(0),partial:n>2?10:0,sat:30});
  function parts(c,n) {
    const personal=c.equal?Array(n).fill(c.solo/n):c.each;
    const common=100-c.partial-c.sat-(c.equal?c.solo:personal.reduce((a,b)=>a+b,0));
    return [common,...personal,c.partial,c.sat];
  }
  // Largest remainders keep the total exact even for small rooms and uneven splits.
  function counts(c,n) {
    const exact=parts(c,n).map(p=>p*c.n/100),out=exact.map(Math.floor);
    const order=exact.map((x,i)=>({i,rest:x-out[i]})).sort((a,b)=>b.rest-a.rest);
    for(let i=0,left=c.n-out.reduce((a,b)=>a+b,0);i<left;i++) out[order[i].i]++;
    return out;
  }
  function valid(c,n) {
    return !!c && [5,10,20,30,40,50].includes(c.n) && [8,10,15,20].includes(c.seconds)
      && typeof c.equal==='boolean' && Array.isArray(c.each) && c.each.length===n
      && [c.solo,c.partial,c.sat,...c.each].every(x=>Number.isInteger(x)&&x>=0&&x<=100)
      && (n>2||!c.partial) && parts(c,n)[0]>=0;
  }
  function summary(plan,limit,exam) {
    const fresh=plan.entries.filter(e=>!e.review && e.newWord!==false && e.status==='done').length;
    const reviews=plan.entries.filter(e=>e.review);
    const done=reviews.filter(e=>e.status==='done').length;
    const best=exam?.date===plan.date && exam.ids?.length?Object.values(exam.best||{}):[];
    return {day:plan.date,goal:limit,fresh,review:reviews.length,done,
      exam:best.length?Math.min(100,Math.round(Math.max(...best.map(b=>b.hits))*100/exam.ids.length)):0};
  }
  function points(s) {
    const ratio=Math.min(1,s.fresh/s.goal);
    return Math.round(50*ratio+20*(s.review?s.done/s.review:ratio)+.3*s.exam);
  }
  function weekScore(days) {
    let last,score=0;
    for (const [key,value] of Object.entries(days).sort()) {
      if (!value) continue;
      const d=Date.parse(key);
      score+=value+(d-last===86400000?5:0);
      last=d;
    }
    return score;
  }
  return {modes,team,duel,defaults,parts,counts,valid,summary,points,weekScore};
})();
if(typeof module!=='undefined') module.exports=PK;
