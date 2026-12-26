import {playPK} from './pk.mjs';
// Anonymous study profiles. Public aliases are distinct from private invitation codes.
const hour = 3600000;
const pageSize = 25;
const json = (data, status=200) => Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
}});
const hex = bytes => Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const random = size => hex(crypto.getRandomValues(new Uint8Array(size))).toUpperCase();
const hash = async s => hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const validInt = (n,min,max) => Number.isSafeInteger(n) && n>=min && n<=max;
const fail = (message='请求格式有误。',status=400) => { throw json({error:message},status); };
function validEvent(event,now) {
  if (!event || typeof event.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(event.day)) return false;
  const start = Date.parse(event.day+'T00:00:00Z');
  if (!(start <= now+14*hour && start >= now-38*hour) || new Date(start).toISOString().slice(0,10)!==event.day) return false;
  return event.kind==='goal' ? validInt(event.value,1,1000) :
    event.kind==='exam' && validInt(event.value,1,15000000);
}

// All clients compete in the same calendar. Weeks start on Monday in UTC+8.
function periods(now) {
  const d=new Date(now+8*hour),day=d.toISOString().slice(0,10);
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return {day,week:d.toISOString().slice(0,10),month:day.slice(0,7)+'-01'};
}
async function settle(db,sql,today) {
  if (!await sql('SELECT 1 FROM study_days WHERE paid=0 AND day<? LIMIT 1',today).first()) return;
  // An atomic batch also serializes simultaneous first logins after midnight.
  await db.batch([
    sql(`WITH results AS (
      SELECT member,COUNT(*) OVER(PARTITION BY day)+1-RANK() OVER(PARTITION BY day ORDER BY words DESC) AS points
      FROM study_days WHERE paid=0 AND day<?)
      UPDATE members SET rank_xp=rank_xp+rewards.xp FROM
        (SELECT member,SUM(points) AS xp FROM results GROUP BY member) rewards
      WHERE members.id=rewards.member`,today),
    sql('UPDATE study_days SET paid=1 WHERE paid=0 AND day<?',today),
    sql("DELETE FROM study_days WHERE day<date(?, '-35 days')",today)
  ]);
}

async function processRequest(request,db) {
  const url=new URL(request.url);
  if (url.pathname==='/' && request.method==='GET') return json({service:'Second Memory · 学习圈',version:1});
  const pk=url.pathname==='/v1/pk';
  if ((!pk && url.pathname!=='/v1/circle') || request.method!=='POST') return json({},404);
  const size=pk?360000:2048;
  const key=request.headers.get('x-sm-key');
  if (!key || !/^[a-f0-9]{64}$/.test(key)) fail('学习圈凭据无效。',401);
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
      Number(request.headers.get('content-length'))>size) fail();
  const raw=await request.text();
  if (raw.length>size) fail();
  let body;
  try {body=JSON.parse(raw);} catch { fail(); }
  if (!body || typeof body.action!=='string') fail();
  const sql=(query,...args)=>db.prepare(query).bind(...args);
  const now=Date.now();
  const auth=await hash(key);
  const find=()=>sql('SELECT id,handle,code,ranked,share,learned,nickname,avatar FROM members WHERE auth=?',auth).first();
  let me=await find();
  if(pk) {
    if(!me) fail('请先加入学习圈。',401);
    return json(await playPK(db,me,body,now));
  }
  const {action,peer,page=0,period='history'}=body;
  const starts=periods(now);
  if (!['history','month','week','day'].includes(period)) fail();
  if (me) await settle(db,sql,starts.day);
  const dailyScore=(batch)=>{
    if(body.daily===undefined)return;
    const {day,words}=body.daily||{};
    if(!validInt(body.learned,0,1000000)||!validInt(words,0,body.learned)||typeof day!=='string')fail();
    // Ignore clock skew and stale retries. A closed day cannot be rewritten.
    if(day!==starts.day || !words)return;
    batch.push(sql(`INSERT INTO study_days(day,member,words)
      SELECT ?,id,? FROM members WHERE id=? AND ranked=1
      ON CONFLICT(day,member) DO UPDATE SET words=excluded.words
      WHERE study_days.paid=0 AND excluded.words>study_days.words`,day,words,me.id));
  };
  if (!validInt(page,0,1000000)) fail();
  if (!me && action==='join') {
    // Limit registration bursts without storing an IP address.
    const bucket=await hash(Math.floor(now/hour)+'|'+(request.headers.get('cf-connecting-ip')||'local'));
    const [,limit]=await db.batch([
      sql('DELETE FROM joins WHERE expires<?',now),
      sql(`INSERT INTO joins VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`,bucket,now+hour)
    ]);
    if (limit.results[0].attempts>60) fail('请稍后再加入学习圈。',429);
    await sql('INSERT INTO members(auth,handle,code) VALUES(?,?,?) ON CONFLICT(auth) DO NOTHING',auth,random(5),random(6)).run();
    me=await find();
  }
  if (action==='leave') {
    if (me) await db.batch([
      sql('DELETE FROM pk_rooms WHERE code IN (SELECT room FROM pk_slots WHERE member=? AND invited=0)',me.id),
      sql('DELETE FROM members WHERE id=?',me.id)]);
    return json({removed:true});
  }
  if (!me) fail('请先加入学习圈。',401);
  const id=me.id;
  if (action==='profile') {
    if (typeof body.nickname!=='string' || !validInt(body.avatar,0,11)) fail();
    const nickname=body.nickname.normalize('NFKC').trim().replace(/ +/g,' ');
    if (nickname && (!/^[\p{L}\p{N} _·-]+$/u.test(nickname) || !/[\p{L}\p{N}]/u.test(nickname) || [...nickname].length>16))
      fail('昵称限 1 到 16 个字，可用文字、数字、空格、间隔号、短横线和下划线。');
    await sql('UPDATE members SET nickname=?,avatar=? WHERE id=?',nickname,body.avatar,id).run();
    me=await find();
  } else if (action==='settings') {
    if (typeof body.share!=='boolean' || typeof body.ranked!=='boolean' ||
        (body.ranked && !validInt(body.learned,0,1000000))) fail();
    const batch=[sql('UPDATE members SET share=?,ranked=?,learned=? WHERE id=?',
      +body.share,+body.ranked,body.ranked?body.learned:0,id)];
    if (body.ranked) dailyScore(batch);
    else batch.push(sql('DELETE FROM study_days WHERE member=?',id));
    if (!body.share) batch.push(sql('DELETE FROM achievements WHERE member=?',id));
    await db.batch(batch);
    me=await find();
  } else if (action==='sync') {
    const events=body.events || [];
    if (!Array.isArray(events) || events.length>2 || events.some(e=>!validEvent(e,now))) fail();
    const batch=[];
    if (me.ranked && body.learned!==undefined && body.learned!==me.learned) {
      if (!validInt(body.learned,0,1000000)) fail();
      batch.push(sql('UPDATE members SET learned=? WHERE id=? AND ranked=1',body.learned,id));
    }
    if (me.ranked) dailyScore(batch);
    if (me.share && events.length) {
      batch.push(sql('DELETE FROM achievements WHERE sent<?',now-48*hour));
      for (const e of events) batch.push(sql(`INSERT INTO achievements(member,day,kind,value,sent)
        SELECT id,?,?,?,? FROM members WHERE id=? AND share=1
        ON CONFLICT(member,day,kind) DO UPDATE SET value=excluded.value,sent=excluded.sent
        WHERE excluded.kind='exam' AND excluded.value>achievements.value`,e.day,e.kind,e.value,now,id));
    }
    if (batch.length) await db.batch(batch);
  } else if (action==='invite') {
    if (typeof body.code!=='string' || !/^[A-F0-9]{12}$/.test(body.code)) fail('请填写 12 位好友码。');
    if (body.code===me.code) fail('这是你自己的好友码。');
    const throttle=await sql('UPDATE members SET last_request=? WHERE id=? AND last_request<=? RETURNING id',now,id,now-2500).first();
    if (!throttle) fail('操作太快，请稍等几秒。',429);
    const other=await sql('SELECT id FROM members WHERE code=?',body.code).first();
    if (!other) fail('请核对好友码。');
    const a=Math.min(id,other.id),b=Math.max(id,other.id);
    const result=await sql(`INSERT OR IGNORE INTO links(a,b,initiator,state,since)
      SELECT ?,?,?,'pending',? WHERE (SELECT COUNT(*) FROM links WHERE a=? OR b=?)<200
      AND (SELECT COUNT(*) FROM links WHERE a=? OR b=?)<200`,a,b,id,now,id,id,other.id,other.id).run();
    if (!result.meta.changes) fail('无法发送申请。请检查好友列表和待处理申请。');
  } else if (['accept','remove','block','unblock'].includes(action)) {
    if (typeof peer!=='string' || !/^[A-F0-9]{10}$/.test(peer)) fail();
    const other=await sql('SELECT id FROM members WHERE handle=?',peer).first();
    if (!other || other.id===id) fail();
    const a=Math.min(id,other.id),b=Math.max(id,other.id);
    const op={
      accept:()=>sql("UPDATE links SET state='friend',since=? WHERE a=? AND b=? AND initiator<>? AND state='pending'",now,a,b,id),
      remove:()=>sql("DELETE FROM links WHERE a=? AND b=? AND state<>'blocked'",a,b),
      block:()=>sql("UPDATE links SET initiator=?,state='blocked' WHERE a=? AND b=? AND state<>'blocked'",id,a,b),
      unblock:()=>sql("DELETE FROM links WHERE a=? AND b=? AND state='blocked' AND initiator=?",a,b,id)
    };
    if (!(await op[action]().run()).meta.changes) fail('好友关系已变更，请刷新。');
    if(action==='block'||action==='remove') await sql(`DELETE FROM pk_rooms WHERE code IN
      (SELECT x.room FROM pk_slots x JOIN pk_slots y ON x.room=y.room WHERE
      x.member=? AND y.member=? AND x.invited=0 AND y.invited=0)`,id,other.id).run();
  } else if (action!=='join') fail();

  const queries=[
    sql(`SELECT m.handle,m.nickname,m.avatar,CASE WHEN l.state='pending' THEN CASE WHEN l.initiator=? THEN 'sent' ELSE 'received' END
      ELSE l.state END AS state FROM links l JOIN members m ON m.id=CASE WHEN l.a=? THEN l.b ELSE l.a END
      WHERE (l.a=? OR l.b=?) AND (l.state<>'blocked' OR l.initiator=?) ORDER BY l.since DESC`,id,id,id,id,id),
    sql(`SELECT m.handle,m.nickname,m.avatar,e.day,e.kind,e.value,e.sent FROM links l
      JOIN members m ON m.id=CASE WHEN l.a=? THEN l.b ELSE l.a END JOIN achievements e ON e.member=m.id
      WHERE (l.a=? OR l.b=?) AND l.state='friend' AND m.share=1 AND e.sent>l.since AND e.sent>?
      ORDER BY e.sent DESC LIMIT 60`,id,id,id,now-36*hour)
  ];
  if (body.board===true) {
    const history=period==='history';
    const source=history?'SELECT id,handle,nickname,avatar,learned FROM members WHERE ranked=1':
      `SELECT m.id,m.handle,m.nickname,m.avatar,SUM(d.words) AS learned
        FROM study_days d JOIN members m ON d.member=m.id
        WHERE m.ranked=1 AND d.day BETWEEN ? AND ? GROUP BY m.id`;
    const args=history?[]:[starts[period],starts.day];
    const ranking=`WITH totals AS (${source}), ranked_words AS
      (SELECT *,RANK() OVER (ORDER BY learned DESC) AS place FROM totals)`;
    queries.push(sql(`${ranking} SELECT handle,nickname,avatar,learned,place FROM ranked_words
      ORDER BY learned DESC,id LIMIT ? OFFSET ?`,...args,pageSize,page*pageSize));
    queries.push(sql(`${ranking} SELECT COUNT(*) AS total,MAX(CASE WHEN id=? THEN place END) AS place FROM ranked_words`,...args,id));
  }
  const [people,feed,board,counts]=await db.batch(queries);
  const bonus=await sql('SELECT pk_xp AS pk,rank_xp AS daily FROM members WHERE id=?',id).first();
  const pendingPk=await sql(`SELECT COUNT(*) AS n FROM pk_slots s JOIN pk_rooms r ON r.code=s.room
    JOIN links l ON l.a=min(r.host,s.member) AND l.b=max(r.host,s.member)
    WHERE s.member=? AND r.expires>? AND s.invited=1 AND l.state='friend'`,id,now).first();
  const weeks=await sql(`SELECT r.code FROM pk_slots s JOIN pk_rooms r ON r.code=s.room
    WHERE s.member=? AND s.invited=0 AND json_extract(r.body,'$.mode')='week'
    AND EXISTS(SELECT 1 FROM json_each(r.body,'$.players') p WHERE json_extract(p.value,'$.id')=s.member
      AND coalesce(json_extract(p.value,'$.out'),0)=0)
    AND json_extract(r.body,'$.status')='play' AND r.expires>? LIMIT 40`,id,now).all();
  const data={pkWeeks:weeks.results.map(x=>x.code),pkInvites:pendingPk.n,me:{handle:me.handle,code:me.code,share:!!me.share,ranked:!!me.ranked,
    nickname:me.nickname,avatar:me.avatar},people:people.results,feed:feed.results};
  data.bonus=bonus;
  if (board) data.board={period,page,pageSize,rows:board.results,total:counts.results[0].total,place:me.ranked?counts.results[0].place:null};
  return json(data);
}

export default {
  async fetch(request,env) {
    try { return await processRequest(request,env.DB); }
    catch (error) { return error instanceof Response ? error : json({error:'学习圈暂时无法连接，请稍后重试。'},503); }
  }
};
