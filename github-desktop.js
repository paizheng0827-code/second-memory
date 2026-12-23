const { setTimeout: delay } = require('node:timers/promises');
const verificationPage = 'https://github.com/login/device';
const headers = { Accept: 'application/json', 'User-Agent': 'Second-Memory' };
const expired = 'GitHub 验证码已过期，请重新登录。';
const errors = {
  access_denied: '你已在 GitHub 取消授权。',
  expired_token: expired,
  token_expired: expired,
  incorrect_client_credentials: 'GitHub 客户端 ID 无效，请核对登录配置。',
  device_flow_disabled: '请在 GitHub 应用设置里勾选 Enable Device Flow 并保存。',
  incorrect_device_code: 'GitHub 验证码无效，请重新登录。'
};

async function signIn(client, notify, signal, { request = fetch, wait = delay, now = Date.now, onVerified } = {}) {
  if (!client) throw Error('请先配置 GitHub 客户端 ID。');
  const post = async (path, params) => {
    const reply = await request('https://github.com/login/' + path, {
      method: 'POST', headers, redirect:'error', signal:AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      body: new URLSearchParams({client_id: client, ...params})
    });
    if (reply.status === 429) throw Error('登录请求过于频繁，请稍后再试。');
    const data = await reply.json().catch(() => null);
    if (data?.error && Object.hasOwn(errors, data.error)) throw Error(errors[data.error]);
    if (!data || !reply.ok) throw Error('GitHub 暂时无法完成授权，请检查网络和客户端 ID。');
    return data;
  };
  // Request no additional scopes. Neither the device code nor the token leaves the main process.
  const info = await post('device/code', {scope:''});
  if (info.verification_uri !== verificationPage || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(info.user_code)
      || typeof info.device_code !== 'string' || !info.device_code
      || !Number.isInteger(info.expires_in) || info.expires_in <= 0) throw Error('GitHub 返回的设备授权信息无效。');
  const deadline = now() + Math.min(info.expires_in,900)*1000;
  let interval = Number.isInteger(info.interval) && info.interval > 0 ? info.interval : 5;
  signal.throwIfAborted();
  notify({code:info.user_code, expiresAt:deadline});
  while (now() < deadline) {
    await wait(Math.min(deadline - now(), interval*1000), undefined, {signal});
    signal.throwIfAborted();
    if (now() >= deadline) break;
    const reply = await post('oauth/access_token', {
      device_code:info.device_code, grant_type:'urn:ietf:params:oauth:grant-type:device_code'
    });
    if (reply.error === 'authorization_pending') continue;
    if (reply.error === 'slow_down') {
      interval = Math.max(interval+5, Number.isInteger(reply.interval) ? reply.interval : 0);
      continue;
    }
    if (reply.error || typeof reply.access_token !== 'string' || !reply.access_token) throw Error('GitHub 授权失败，请重新登录。');
    if (reply.scope) throw Error('此应用曾获得额外权限。请在 GitHub 撤销该应用的授权后重新登录。');
    const identity = await verify(reply.access_token,signal,request);
    signal.throwIfAborted();
    onVerified?.(identity,reply.access_token,reply);
    return identity;
  }
  throw Error(expired);
}
async function verify(token,signal,request=fetch) {
  const response = await request('https://api.github.com/user', {
    headers:{...headers, Authorization:'Bearer ' + token}, redirect:'error',
    signal:AbortSignal.any([signal, AbortSignal.timeout(20000)])
  });
  if (!response.ok) throw Object.assign(Error('无法验证 GitHub 账号，请稍后再试。'),{status:response.status});
  const user = await response.json();
  if (!Number.isSafeInteger(user.id) || user.id <= 0 || typeof user.login !== 'string' || !user.login)
    throw Error('GitHub 账号信息无效。');
  return {id:String(user.id),login:user.login,name:typeof user.name==='string' && user.name || user.login};
}
module.exports = {signIn, verify, verificationPage};
