import PK from '../pk-core.js';
import {satIds} from './sat-ids.mjs';
const dayMs=86400000;
const rand=()=>crypto.getRandomValues(new Uint32Array(1))[0];
const token=()=>crypto.randomUUID();
const codeOf=()=>String(100000+rand()%900000);
const reject=(message,status=400)=>{throw Response.json({error:message},{status,headers:{'Cache-Control':'no-store'}});};
const int=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const shufflePK=xs=>{
  for(let i=xs.length-1;i>0;i--){const j=rand()%(i+1);[xs[i],xs[j]]=[xs[j],xs[i]];}
  return xs;
};
const member=(m,team)=>({id:m.id,handle:m.handle,nickname:m.nickname,avatar:m.avatar,team,ready:false,score:0,hits:0,
  hp:100,combo:0,miss:[],days:{}});
function resetLobby(r,resize) {
  r.epoch++;
  for (const p of r.players) p.ready=false;
  if(resize) r.config={...PK.defaults(r.players.length),n:r.config.n,seconds:r.config.seconds};
}
function chooseDeck(r,slots) {
  const n=r.players.length,owner=new Map(),piles=Array.from({length:n+3},()=>[]);
  r.players.forEach((p,i)=>{
    const slot=slots.find(s=>s.member===p.id);
    if(!slot?.deck) reject('词库已过期，请重新准备。');
    for (const k of JSON.parse(slot.deck)) owner.set(k,(owner.get(k)||0)|(1<<i));
  });
  for (const [k,m] of owner) {
    if (m===(1<<n)-1) piles[0].push(k);
    else if ((m&(m-1))===0) piles[Math.log2(m)+1].push(k);
    else piles[n+1].push(k);
  }
  piles[n+2]=satIds.filter(id=>!owner.has(id));
  const want=PK.counts(r.config,n);
  const actual=want.map((k,i)=>Math.min(k,piles[i].length));
  let left=r.config.n-actual.reduce((a,b)=>a+b,0);
  const shortage=left;
  for (const i of [n+2,0,n+1,...Array.from({length:n},(_,i)=>i+1)]) {
    const more=Math.min(piles[i].length-actual[i],left);
    actual[i]+=more;
    left-=more;
  }
  if(left) reject('可出题的词不够，请减少题数。');
  const deck=[];
  for(const [i,list] of piles.entries()) {
    for(let k=0;k<actual[i];k++) {
      const j=k+rand()%(list.length-k);
      [list[k],list[j]]=[list[j],list[k]];
      deck.push(list[k]);
    }
  }
  return {deck:shufflePK(deck),shortage,actual,want};
}
function newQuestion(r,time) {
  const id=r.deck[r.index], pool=new Set();
  while(pool.size<10) {
    const x=satIds[rand()%satIds.length];
    if(x!==id) pool.add(x);
  }
  r.q={id,others:[...pool],position:rand()%4,from:time,until:time+r.config.seconds*1000};
  r.answers={};r.reveal=0;
}
const living=r=>r.players.filter(p=>!p.out && p.hp>0);
const side=(r,p)=>PK.team(r.mode)?p.team:p.handle;
function finish(r,now,reason) {
  r.status='done'; r.ended=now;r.reason=reason;
  let eligible=r.players.filter(p=>!p.out);
  const team=PK.team(r.mode);
  if(team){
    const total=s=>eligible.filter(p=>p.team===s).reduce((a,p)=>a+p.hp,0);
    const difference=r.mode==='tug'?r.rope:total(0)-total(1);
    const remaining=new Set(eligible.map(p=>p.team));
    if(remaining.size===1)r.winner=[...remaining];
    else r.winner=difference===0?[]:[difference>0?0:1];
  } else {
    const value=p=>r.mode==='duel'?p.hp:p.score;
    const best=Math.max(...eligible.map(value));
    r.winner=eligible.filter(p=>value(p)===best).map(p=>p.handle);
  }
}
function tally(r,now) {
  const live=living(r),hits=live.filter(p=>r.answers[p.handle]?.right)
    .sort((a,b)=>r.answers[a.handle].at-r.answers[b.handle].at);
  const attacks=[];
  r.news=[];
  for(const p of live) {
    const ans=r.answers[p.handle],rank=hits.indexOf(p);
    p.last=rank<0?(ans?'答错':'超时'):'答对';
    if(rank<0) {p.miss.push(r.q.id);p.combo=0;}
    else {p.hits++;p.combo++;}
    const burst=p.combo>0&&p.combo%3===0;
    if(r.mode==='rush') {
      const pts=rank===0?100:rank>0?Math.round(50*(live.length-rank)/(live.length-1)):0;
      p.score+=pts;
      if(pts) p.last='第 '+(rank+1)+' 名 +'+pts;
    } else if(r.mode==='tug') {
      const step=rank<0?-1:burst?2:1;
      r.rope+=(p.team===0?step:-step);p.score+=step;
      p.last+=(step<0?' −1':burst?' +2':' +1');
    } else if(rank>=0) {
      const pts=10+(rank===0?5:0)+(burst?10:0);
      if(ans.target==='guard') {
        p.guard=20;p.last='防御 +20';
      } else {
        attacks.push([p,ans.target,pts]);p.score+=pts;
        p.last=(burst?'必杀 ':'攻击 ')+pts;
      }
      if(burst && r.mode==='teams') {
        for(const mate of live)if(mate.team===p.team) mate.guard=(mate.guard||0)+5;
      }
    }
  }
  for(const [p,target,damage] of attacks) {
    const victim=live.find(t=>t.handle===target&&side(r,t)!==side(r,p));
    if(!victim) continue;
    const dealt=Math.max(0,damage-(victim.guard||0));
    victim.guard=Math.max(0,(victim.guard||0)-damage);
    victim.hp=Math.max(0,victim.hp-dealt);
    r.news.push({from:p.handle,to:target,dealt});
  }
  for(const p of live) delete p.guard;
  r.reveal=now+(r.mode==='rush'?3000:2800);
}
function advancePK(r,now) {
  if (r.status!=='play')return;
  if (r.mode==='week') {
    if(now>=r.end) finish(r,r.end,'七日赛结束');
    return;
  }
  // Resolve simultaneous actions together. Deadlines advance even when nobody polls.
  while(r.status==='play') {
    if (!r.reveal) {
      if(now<r.q.until && !living(r).every(p=>r.answers[p.handle]))break;
      tally(r,Math.min(now,r.q.until));
    }
    if (now<r.reveal)break;
    if (r.mode==='tug' && Math.abs(r.rope)>=6) finish(r,r.reveal,'绳结越过终点');
    else if(PK.duel(r.mode)&&new Set(living(r).map(p=>side(r,p))).size<=1) finish(r,r.reveal,'决斗结束');
    else if(r.index+1>=r.deck.length) finish(r,r.reveal,'全部答完');
    else { r.index++;newQuestion(r,r.reveal); }
  }
}
function postWeekly(p,s,r,now) {
  const date=Date.parse(s?.day+'T00:00:00Z');
  if(typeof s?.day!=='string'||!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==s.day||
    date>now+14*3600000||date<now-38*3600000||!int(s.goal,1000)||s.goal<1||!int(s.fresh,1000000)
    ||!int(s.review,1000000)||!int(s.done,s.review)||!int(s.exam,100)) reject('学习记录无效，请检查日期。');
  // Exactly seven consecutive local study dates for each participant.
  if(!p.firstDay) {
    if(Math.abs(date-r.start)>38*3600000) return;
    p.firstDay=date;
  }
  if(date<p.firstDay||date>=p.firstDay+7*dayMs) return;
  const points=PK.points(s);
  if(points>(p.days[s.day]||0)) {
    p.days[s.day]=points;p.score=PK.weekScore(p.days);
  }
}
function viewPK(r,me,now,extra={}) {
  const self=r.players.find(p=>p.id===me.id);
  const done=r.status==='done';
  const out={now,code:r.code,host:r.host,mode:r.mode,status:r.status,epoch:r.epoch,config:r.config,actual:r.actual,
    players:r.players.map(({id,miss,firstDay,zone,...p})=>p),rope:r.rope,index:r.index,reason:r.reason,winner:r.winner,
    start:r.start,end:r.end,ended:r.ended,news:r.news,...extra};
  if(r.q && !done) {
    const own=r.answers[self.handle];
    out.q=r.q;out.reveal=r.reveal;out.answered=!!own;
    out.received=Object.keys(r.answers).length;
    if(r.reveal)out.choice=own?.choice;
  }
  if(done && r.deck){
    out.played=r.deck.slice(0,r.index+1);out.miss=self.miss;
  }
  return out;
}

export async function playPK(db,me,b,now) {
  const sql=(q,...args)=>db.prepare(q).bind(...args);
  const op=b.action,id=me.id;
  if(op==='list') {
    const res=await sql(`SELECT s.invited,s.stamp,r.code,r.body FROM pk_slots s JOIN pk_rooms r ON s.room=r.code
      WHERE s.member=? AND r.expires>? AND (s.invited=0 OR (json_extract(r.body,'$.status')='lobby' AND
      EXISTS(SELECT 1 FROM links WHERE a=min(r.host,?) AND b=max(r.host,?) AND state='friend')))
      ORDER BY s.invited DESC,s.stamp DESC LIMIT 60`,id,now,id,id).all();
    return {now,rooms:res.results.map(row=>{
      const r=JSON.parse(row.body);
      return {code:r.code,mode:r.mode,invited:!!row.invited,status:r.status,host:r.players[0].nickname,
        handle:r.host,n:r.players.length,end:r.end,ended:r.ended,stamp:row.stamp};
    })};
  }
  if(op==='create') {
    if(!Object.hasOwn(PK.modes,b.mode)||typeof b.mode!=='string')reject();
    await sql('DELETE FROM pk_rooms WHERE expires<?',now).run();
    const limit=await sql('SELECT COUNT(*) AS n FROM pk_rooms WHERE host=? AND expires>? AND json_extract(body,\'$.status\')<>\'done\'',id,now).first();
    if(limit.n>=5)reject('最多同时主持 5 个进行中的房间。请先结束旧房间。');
    let code=codeOf();
    while(await sql('SELECT code FROM pk_rooms WHERE code=?',code).first())code=codeOf();
    const r={code,mode:b.mode,status:'lobby',host:me.handle,players:[member(me,0)],config:PK.defaults(1),epoch:1};
    await db.batch([sql('INSERT INTO pk_rooms VALUES(?,?,?,?,?)',code,id,token(),now+(b.mode==='week'?7*dayMs:2*3600000),JSON.stringify(r)),
      sql('INSERT INTO pk_slots VALUES(?,?,0,?,NULL)',id,code,now)]);
    return viewPK(r,me,now);
  }
  if(typeof b.code!=='string'||!/^\d{6}$/.test(b.code))reject('请输入六位房间号。');
  const code=b.code;
  for(let attempt=0;attempt<10;attempt++){
    const row=await sql('SELECT * FROM pk_rooms WHERE code=? AND expires>?',code,now).first();
    if(!row)reject('房间已过期或已解散。',404);
    const r=JSON.parse(row.body),host=row.host===id,mode=r.mode;
    const p=r.players.find(x=>x.id===id);
    const friends=(a,c)=>sql("SELECT a FROM links WHERE a=? AND b=? AND state='friend'",Math.min(a,c),Math.max(a,c)).first();
    if(op==='decline'){
      await sql('DELETE FROM pk_slots WHERE member=? AND room=? AND invited=1',id,code).run();
      return {left:true};
    }
    if(!p && op!=='join')reject('请先加入房间。',403);
    if(!host && !await friends(row.host,id))reject('只有房主的好友能加入。',403);
    const before=r.status;
    const prev=r.index,prevReveal=r.reveal;
    advancePK(r,now);
    let change=before!==r.status||prev!==r.index||prevReveal!==r.reveal;
    const version=token();
    // Write membership and decks in the same atomic batch as the versioned state.
    const more=[];
    const guard=' EXISTS(SELECT 1 FROM pk_rooms WHERE code=? AND version=?)';
    const after=(query,...args)=>more.push(sql(query+guard,...args,code,version));
    const clear=()=>after('UPDATE pk_slots SET deck=NULL WHERE room=? AND',code);
    const lobby=()=>{if(r.status!=='lobby')reject('这场比赛已开始。');};
    const owner=()=>{if(!host)reject('只有房主可以修改。',403);};
    const fresh=()=>{if(b.epoch!==r.epoch)reject('房间配置有变化，请刷新后重新确认。',409);};
    if(op==='invite') {
      lobby();owner();
      if(typeof b.peer!=='string'||!/^[A-F0-9]{10}$/.test(b.peer))reject();
      const peer=await sql('SELECT id FROM members WHERE handle=?',b.peer).first();
      if(!peer || !await friends(id,peer.id))reject('只能邀请已互加的好友。');
      if(r.players.length>=8||r.players.some(x=>x.id===peer.id))reject('好友已在房间中或房间已满。');
      const result=await sql(`INSERT INTO pk_slots(member,room,invited,stamp) VALUES(?,?,1,?)
        ON CONFLICT(member,room) DO UPDATE SET stamp=excluded.stamp WHERE invited=1 AND stamp<?`,peer.id,code,now,now-60000).run();
      if(!result.meta.changes)reject('已经发过邀请，请稍等。');
      return viewPK(r,me,now,{sent:true});
    }
    if(op==='join'&&!p) {
      lobby();
      if(r.players.length>=8)reject('房间已满。');
      const ids=r.players.map(x=>x.id);
      const blocked=await sql(`SELECT 1 FROM links WHERE state='blocked' AND
        (CASE WHEN a=? THEN b WHEN b=? THEN a END) IN (${ids.map(()=>'?').join(',')})`,id,id,...ids).first();
      if(blocked)reject('无法加入此房间。');
      r.players.push(member(me,r.players.filter(x=>x.team===0).length>r.players.length/2?1:0));
      resetLobby(r,true);clear();
      more.push(sql(`INSERT INTO pk_slots(member,room,invited,stamp) SELECT ?,?,0,? WHERE ${guard}
        ON CONFLICT(member,room) DO UPDATE SET invited=0,stamp=excluded.stamp,deck=NULL`,id,code,now,code,version));
      change=true;
    } else if(op==='exit') {
      if(host&&r.status==='lobby') {
        if((await sql('DELETE FROM pk_rooms WHERE code=? AND version=?',code,row.version).run()).meta.changes)return {left:true};
        continue;
      }
      if(r.status==='lobby') {
        r.players=r.players.filter(x=>x!==p);resetLobby(r,true);clear();
        after('DELETE FROM pk_slots WHERE room=? AND member=? AND',code,id);
      } else if(r.status==='play'&&!p.out) {
        p.out=true;p.hp=0;
        if(new Set(living(r).map(x=>side(r,x))).size<=1)finish(r,now,'对手已退出');
      }
      change=true;
    } else if(op==='config') {
      owner();lobby();fresh();
      if(!PK.valid(b.config,r.players.length))reject('请检查比例和题量。');
      const {n,seconds,equal,solo,partial,each,sat}=b.config;
      r.config={n,seconds,equal,solo,partial,each,sat};
      resetLobby(r,false);clear();change=true;
    } else if(op==='team') {
      lobby();fresh();
      if(!PK.team(mode))reject();
      p.team=1-p.team;resetLobby(r,false);clear();change=true;
    } else if(op==='ready') {
      lobby();fresh();
      if(typeof b.ready!=='boolean')reject();
      p.ready=b.ready;
      let deck=null;
      if(p.ready && mode!=='week') {
        if(PK.duel(mode)||(mode==='tug'&&b.pet)){
          if(typeof b.pet!=='string'||!/^[a-f0-9]{32}$/.test(b.pet))reject('需要已孵化的伙伴。');
          p.pet=b.pet;
        }
        if(mode==='tug'&&!b.pet)delete p.pet;
        if(!Array.isArray(b.ids)||b.ids.length>50000||!b.ids.every(k=>int(k,772486)&&k>0))reject('请检查对战词库。');
        deck=JSON.stringify([...new Set(b.ids)]);
      }
      if(p.ready && mode==='week'){
        if(!int(b.zone+840,1680))reject('请检查电脑时区。');
        p.zone=b.zone;
      }
      after('UPDATE pk_slots SET deck=? WHERE room=? AND member=? AND',deck,code,id);
      change=true;
    } else if(op==='start') {
      lobby();owner();fresh();
      if(r.players.length<2 || !r.players.every(x=>x.ready))reject('至少两人，且所有人都需要准备。');
      if(PK.team(mode)&&r.players.filter(x=>x.team===0).length*2!==r.players.length)reject('请先分成两支人数相等的队伍。');
      const slots=(await sql(`SELECT s.member,s.deck FROM pk_slots s WHERE s.room=? AND s.invited=0 AND
        (s.member=? OR EXISTS(SELECT 1 FROM links WHERE a=min(?,s.member) AND b=max(?,s.member) AND state='friend'))`,
        code,id,id,id).all()).results;
      if(!r.players.every(x=>slots.some(s=>s.member===x.id)))reject('有成员已离开好友列表，请重新组队。');
      r.start=now+(mode==='week'?0:4500);
      if(mode==='week'){
        r.end=now+7*dayMs;
        for(const player of r.players) {
          player.firstDay=Math.floor((now-player.zone*60000)/dayMs)*dayMs;
          delete player.zone;
        }
      }else{
        const {deck,actual,shortage,want}=chooseDeck(r,slots);
        if(shortage&&b.confirm!==row.version)return viewPK(r,me,now,{offer:{actual,want,shortage,confirm:row.version}});
        r.deck=deck;r.actual=actual;r.rope=0;r.index=0;
        newQuestion(r,r.start);
      }
      r.status='play';clear();
      after('DELETE FROM pk_slots WHERE room=? AND invited=1 AND',code);
      change=true;
    } else if(op==='answer'){
      if(r.status==='play'&&mode!=='week'&&!r.reveal&&now>=r.q.from && b.index===r.index &&
          int(b.choice,3)&&!r.answers[p.handle]&&p.hp>0&&!p.out){
        if(PK.duel(mode)&&b.target!=='guard'&&!living(r).some(x=>x.handle===b.target&&side(r,p)!==side(r,x)))reject('请选一个可攻击的对手。');
        r.answers[p.handle]={at:now,choice:b.choice,right:b.choice===r.q.position,target:PK.duel(mode)?b.target:null};
        advancePK(r,now);change=true;
      }
    } else if(op==='week'&&mode==='week') {
      if(r.status==='play'&&!p.out){
        const points=p.score;postWeekly(p,b.summary,r,now);
        change=change||points!==p.score;
      }
    } else if(op!=='get'&&op!=='join') reject('无效的对战操作。');
    if(change) {
      // Only the writer that transitions this exact room version to done can pay its winners.
      if (before==='play' && r.status==='done') {
        const winners=r.players.filter(player=>!player.out && r.winner.includes(side(r,player)));
        if (winners.length < r.players.length) {
          for (const winner of winners) after('UPDATE members SET pk_xp=pk_xp+? WHERE id=? AND',10*r.players.length,winner.id);
        }
      }
      const expires=r.status==='done'?r.ended+7*dayMs:r.status==='play'?(r.end||r.start+2*3600000)+7*dayMs:row.expires;
      const [result]=await db.batch([sql('UPDATE pk_rooms SET body=?,version=?,expires=? WHERE code=? AND version=? RETURNING code',
        JSON.stringify(r),version,expires,code,row.version),...more]);
      if(!result.results.length)continue;
    }
    return op==='exit'?{left:true}:viewPK(r,me,now);
  }
  reject('多人正在同时操作，请再试一次。',409);
}
