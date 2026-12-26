const fs=require('node:fs/promises');
const path=require('node:path');
const {randomBytes,createHash}=require('node:crypto');
const {message}=require('./circle-core');
const endpoint='https://second-memory-circle.stoutabbey129.chatgpt.site/v1/circle';

function registerCircle({app,safeStorage,Notification},handle,profile,getWindow) {
  const owner=()=>{const p=profile();return p?p.provider+':'+p.id:'guest';};
  const fileFor = who => path.join(app.getPath('userData'),'circle',createHash('sha256').update(who).digest('hex')+'.bin');
  const alerts=new Set();
  handle('pk-request',async (_,who,input)=>{
    if(who!==owner() || !input)throw Error('请先加入学习圈。');
    const fields={list:[],create:['mode'],get:[],join:[],decline:[],invite:['peer'],team:[],exit:[],
      ready:['ready','zone','pet','ids'],config:['config'],start:['confirm'],answer:['index','choice','target'],week:['summary']};
    if(!Object.hasOwn(fields,input.action))throw Error('未知对战操作。');
    const body={action:input.action,code:input.code,epoch:input.epoch};
    for(const k of fields[input.action])body[k]=input[k];
    if(body.ids && (!Array.isArray(body.ids)||body.ids.length>50000||!body.ids.every(Number.isSafeInteger)))
      throw Error('请检查词库大小。');
    const key=await getKey(fileFor(who),false);
    if(who!==owner())throw Error('账号已切换。');
    let res,data;
    try {
      res=await fetch(endpoint.replace('/circle','/pk'),{method:'POST',cache:'no-store',redirect:'error',
        headers:{'Content-Type':'application/json','X-SM-Key':key},signal:AbortSignal.timeout(9500),body:JSON.stringify(body)});
      data=await res.json();
    }catch{throw Error('对战连接中断，正在尝试恢复。');}
    if(who!==owner())throw Error('账号已切换。');
    if(!res.ok)throw Error(data?.error||'无法连接对战房间。');
    return data;
  });
  let flight=false;
  async function getKey(file,join) {
    if (!safeStorage?.isEncryptionAvailable()) throw Error('系统暂时无法保护学习圈凭据。');
    try {
      const key=safeStorage.decryptString(await fs.readFile(file));
      if (/^[0-9a-f]{64}$/.test(key)) return key;
      throw Error();
    } catch(e) {
      if (e.code!=='ENOENT' || !join) throw Error('学习号无法读取，请检查本机账号。');
      const key=randomBytes(32).toString('hex');
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.writeFile(file,safeStorage.encryptString(key),{flag:'wx',mode:0o600});
      return key;
    }
  }
  handle('circle-request',async (_,who,input)=>{
    if (who!==owner() || flight || !input) throw Error('学习圈正在切换，请稍后重试。');
    const {action,code,peer,ranked,share,learned,page,board}=input;
    if (!['join','sync','settings','profile','invite','accept','remove','block','unblock','leave'].includes(action))
      throw Error('不支持的学习圈操作。');
    // The community uses a dedicated opaque device key, never a login token.
    const body={action,board:board===true,page:Number.isSafeInteger(page)?page:0};
    if (['history','month','week','day'].includes(input.period)) body.period=input.period;
    if (action==='profile') {
      if (typeof input.nickname!=='string' || input.nickname.length>48 ||
          !Number.isInteger(input.avatar) || input.avatar<0 || input.avatar>11) throw Error('请检查昵称和头像。');
      Object.assign(body,{nickname:input.nickname,avatar:input.avatar});
    }
    if (action==='invite') body.code=String(code).toUpperCase().replace(/[\s-]/g,'');
    if (['accept','remove','block','unblock'].includes(action)) body.peer=String(peer);
    if (action==='settings') Object.assign(body,{ranked:ranked===true,share:share===true});
    if (action==='sync' || action==='settings') {
      if (Number.isSafeInteger(learned)) body.learned=learned;
      if (Number.isSafeInteger(learned) && Number.isSafeInteger(input.daily?.words) &&
          /^\d{4}-\d\d-\d\d$/.test(input.daily.day)) {
        body.daily={day:input.daily.day,words:input.daily.words};
      }
      if (action==='sync' && Array.isArray(input.events)) body.events=input.events.map(({day,kind,value})=>({day,kind,value}));
    }
    const file=fileFor(who);
    flight=true;
    try {
      const key=await getKey(file,action==='join');
      if (owner()!==who) throw Error('账号已切换。');
      let res,data;
      try {
        res=await fetch(endpoint,{method:'POST',cache:'no-store',redirect:'error',
          headers:{'Content-Type':'application/json','X-SM-Key':key},signal:AbortSignal.timeout(14000),
          body:JSON.stringify(body)});
        data=await res.json();
      } catch {throw Error('暂时无法连接学习圈，学习进度仍保存在本机。');}
      if (!res.ok) throw Error(data?.error||'学习圈连接失败。');
      if (owner()!==who) throw Error('账号已切换。');
      if (action==='leave' && data.removed) await fs.unlink(file);
      return data;
    } finally {flight=false;}
  });
  handle('circle-notify',(_,who,entry,more)=>{
    if (owner()!==who || !Notification?.isSupported() || !/^[0-9A-F]{10}$/.test(entry?.handle) ||
        !Number.isSafeInteger(entry.value) || !['goal','exam'].includes(entry.kind)) return false;
    const notification=new Notification({title:'Second Memory · 好友动态',
      body:message(entry)+(Number.isInteger(more)&&more>0?' 另有 '+more+' 条新动态。':' 一起来学几个词吧！'),
      icon:path.join(__dirname,'assets','xinggu.png')});
    alerts.add(notification);
    notification.once('close',()=>alerts.delete(notification));
    notification.once('click',()=>{
      alerts.delete(notification);
      const win=getWindow();
      if (!win || win.isDestroyed() || owner()!==who) return;
      if (win.isMinimized()) win.restore();
      win.show(); win.focus(); win.webContents.send('circle-open');
    });
    notification.show();
    return true;
  });
}
module.exports={registerCircle,endpoint};
