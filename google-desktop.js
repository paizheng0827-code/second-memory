const http = require('node:http');
const crypto = require('node:crypto');
const endpoint = 'https://accounts.google.com/o/oauth2/v2/auth';
let active = false;

async function signIn(openBrowser, id, request = fetch, timeout = 180000, signal = new AbortController().signal, options={}) {
  signal.throwIfAborted();
  if (!id) throw Error('此版本尚未配置 Google 登录。');
  if (active) throw Error('请先完成已打开的 Google 登录。');
  active = true;
  const verifier = crypto.randomBytes(48).toString('base64url');
  const state = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const server = http.createServer();
  let timer, cancel;
  try {
    const { code, redirect } = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('登录已超时，请重试。')), timeout);
      cancel = () => reject(Error('登录已取消。'));
      signal.addEventListener('abort',cancel,{once:true});
      server.once('error', reject);
      server.listen({port:0,host:'127.0.0.1',signal}, () => {
        if (signal.aborted) return;
        const host = '127.0.0.1:' + server.address().port;
        const redirect = 'http://' + host + '/oauth2callback';
        const auth = new URL(endpoint);
        auth.search = new URLSearchParams({ client_id:id, redirect_uri:redirect, response_type:'code',
          scope:'openid email profile', state, code_challenge:challenge, code_challenge_method:'S256', prompt:'select_account' });
        if (options.onVerified) auth.searchParams.set('access_type','offline');
        if (options.remember) auth.searchParams.set('prompt','select_account consent');
        server.on('request', (req, res) => {
          if (!req.url?.startsWith('/oauth2callback?')) { res.writeHead(404); res.end(); return; }
          const url = new URL(req.url, redirect);
          res.setHeader('Content-Type','text/plain; charset=utf-8');
          res.setHeader('Cache-Control','no-store');
          res.setHeader('Referrer-Policy','no-referrer');
          if (req.method !== 'GET' || req.headers.host !== host || url.origin !== 'http://' + host ||
            url.pathname !== '/oauth2callback' || url.searchParams.get('state') !== state) {
            res.writeHead(400); res.end('无效的登录请求。'); return;
          }
          const code = url.searchParams.get('code');
          res.end('请返回 Second Memory 查看登录结果，可以关闭此页面。');
          if (!code || url.searchParams.has('error')) reject(Error('登录已取消。'));
          else resolve({code, redirect});
        });
        Promise.resolve().then(() => openBrowser(auth.href)).catch(reject);
      });
    });
    clearTimeout(timer);
    server.close();
    const reply = await request('https://oauth2.googleapis.com/token', {
      method:'POST', signal: AbortSignal.any([signal,AbortSignal.timeout(20000)]), redirect:'error',
      body:new URLSearchParams({client_id:id, code, code_verifier:verifier, redirect_uri:redirect, grant_type:'authorization_code'})
    });
    if (!reply.ok) throw Error('Google 未完成授权，请检查桌面客户端配置并重试。');
    const tokens = await reply.json();
    const token = tokens.access_token;
    if (!token || typeof token !== 'string') throw Error('Google 授权结果无效。');
    const identity=await verify(token,signal,request);
    options.onVerified?.(identity,token,tokens);
    return identity;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort',cancel);
    if (server.listening) server.close();
    server.closeAllConnections?.();
    active = false;
  }
}
async function verify(token,signal,request=fetch) {
  const user = await request('https://openidconnect.googleapis.com/v1/userinfo', {
    signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]), redirect:'error', headers:{ Authorization:'Bearer ' + token }
  });
  if (!user.ok) throw Object.assign(Error('无法验证 Google 账号。'),{status:user.status});
  const info = await user.json();
  if (typeof info.sub !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(info.sub)
    || typeof info.email !== 'string' || !info.email.includes('@') || info.email_verified !== true) throw Error('请使用已验证的 Google 账号。');
  return { id:info.sub, email:info.email, name:typeof info.name === 'string' && info.name || info.email };
}
module.exports = { signIn,verify };
