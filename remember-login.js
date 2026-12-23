const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

const endpoints={
  github:'https://github.com/login/oauth/access_token',
  google:'https://oauth2.googleapis.com/token'
};
const rejected=()=>Object.assign(Error('请重新登录以验证身份。'),{invalid:true});
const token=v=>typeof v==='string' && v.length>0 && v.length<=8192 && !/\s/.test(v);
function credentials(provider,client,id,reply,prior) {
  if (!token(reply?.access_token) || (provider==='github' && reply.scope)) throw rejected();
  return {provider,client,id,access:reply.access_token,
    refresh:token(reply.refresh_token)?reply.refresh_token:prior?.refresh||'',
    expires:Number.isFinite(reply.expires_in)?Date.now()+reply.expires_in*1000:0};
}
function rememberLogin(directory,safeStorage) {
  const file=path.join(directory,'auto-login.bin');
  const available=()=>!!safeStorage?.isEncryptionAvailable?.();
  async function save(value) {
    if (!available()) throw Error('系统暂时无法加密保存登录信息。');
    const tmp=file+'.'+randomUUID()+'.tmp';
    try {
      await fs.mkdir(directory,{recursive:true});
      await fs.writeFile(tmp,safeStorage.encryptString(JSON.stringify(value)),{flag:'wx',mode:0o600});
      await fs.rename(tmp,file);
    } catch {
      await fs.unlink(tmp).catch(()=>{});
      throw Error('无法保存自动登录设置，请检查本机存储空间。');
    }
  }
  async function forget() {
    try {await fs.unlink(file);}
    catch(e) {if (e.code!=='ENOENT') throw Error('未能清除自动登录信息，请检查文件权限。');}
  }
  async function refresh(session,signal,request) {
    if (!session.refresh) throw rejected();
    const response=await request(endpoints[session.provider],{
      method:'POST',headers:{Accept:'application/json','User-Agent':'Second-Memory'},
      signal,redirect:'error',cache:'no-store',
      body:new URLSearchParams({client_id:session.client,grant_type:'refresh_token',refresh_token:session.refresh})
    });
    const data=await response.json();
    if (response.status===401 || ['invalid_grant','bad_refresh_token','incorrect_client_credentials','invalid_client','refresh_token_expired'].includes(data?.error))
      throw rejected();
    if (!response.ok || data?.error) throw Error('无法续期。');
    const updated=credentials(session.provider,session.client,session.id,data,session);
    // Device-flow refresh tokens rotate. Keep the replacement if verification is interrupted.
    await save(updated);
    return updated;
  }
  async function restore(getClients,providers,request=fetch) {
    let bytes;
    try {bytes=await fs.readFile(file);}
    catch(e) {return e.code==='ENOENT'?{}:{warning:'无法读取自动登录设置。'};}
    if (!available()) return {enabled:true,warning:'系统暂时无法读取加密的登录信息。'};
    let session;
    try {
      session=JSON.parse(safeStorage.decryptString(bytes));
      if (!Object.hasOwn(endpoints,session?.provider) || !token(session.access) || !session.id ||
          !session.client || (session.refresh && !token(session.refresh))) throw rejected();
    } catch {
      await forget();
      return {warning:'已保存的登录信息不可用，请重新登录。'};
    }
    try {
      if ((await getClients())[session.provider]!==session.client) throw rejected();
      const signal=AbortSignal.timeout(8000);
      const verify=async()=>providers[session.provider].verify(session.access,signal,request);
      const expired=session.expires && session.expires<=Date.now()+60000;
      if (expired) session=await refresh(session,signal,request);
      let user;
      try {user=await verify();}
      catch(e) {
        if (expired || e.status!==401) throw e;
        session=await refresh(session,signal,request);
        user=await verify();
      }
      if (user.id!==session.id) throw rejected();
      return {enabled:true,session,user};
    } catch(e) {
      if (e.invalid || e.status===401) {
        await forget();
        return {warning:'登录授权已过期或账号已变化，请重新登录。'};
      }
      return {enabled:true,warning:'暂时无法验证账号，已进入访客模式。联网后可重新登录或重启应用。'};
    }
  }
  return {available,save,forget,restore};
}
module.exports={rememberLogin,credentials};
