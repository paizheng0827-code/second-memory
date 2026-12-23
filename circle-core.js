// Shared, deterministic rules for milestones, friend events and anonymous display names.
const CircleCore = (() => {
  function steps(count) {
    const levels=[];
    for (let unit=10;unit<=10000000;unit*=10) {
      for (const n of [2,5,10]) levels.push(n*unit);
      if (unit>=1000 && unit*10>count) break;
    }
    return levels;
  }
  const normalize = word => String(word||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
  function goal(plan,limit) {
    const fresh=plan.entries.filter(e=>!e.review && e.status==='done');
    return limit>0 && fresh.length>=limit ? {day:plan.date,kind:'goal',value:limit} : null;
  }
  function exam(day,run) {
    if (run.practice || !run.items.length || run.solved!==run.items.length || !run.points) return null;
    return {day,kind:'exam',value:run.points};
  }
  function queue(list,event) {
    const current=list.filter(e=>e.day===event.day);
    const existing=current.find(e=>e.kind===event.kind);
    if (!existing) return current.concat(event);
    if (event.kind==='exam' && event.value>existing.value) return current.map(e=>e===existing?event:e);
    return current;
  }
  function alias(handle) {
    if (!/^[0-9A-F]{10}$/.test(handle)) return '学习伙伴';
    const mood=['薄荷','橘子','蓝莓','松露','柚子','柠檬','桃子','奶油','香草','可可','云朵','泡泡','草莓','葡萄','乌龙','西瓜'];
    const pet=['小鹿','水獭','企鹅','海獭','小熊','海豹','小猫','雪貂','小羊','鲸鱼','海豚','小狗','兔子','仓鼠','树懒','松鼠'];
    return mood[parseInt(handle[0],16)]+pet[parseInt(handle[1],16)]+' · '+handle.slice(-4);
  }
  const displayName = person => typeof person.nickname==='string' && person.nickname.trim() || alias(person.handle);
  const message = event => displayName(event)+(event.kind==='goal'
    ? ' 完成了今天的 '+event.value+' 个新词目标。' : ' 在每日大考拿到了 '+event.value+' 分。');
  return {steps,normalize,goal,exam,queue,alias,displayName,message};
})();
if (typeof module!=='undefined') module.exports=CircleCore;
