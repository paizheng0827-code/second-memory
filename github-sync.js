const path = require('node:path');
const fs = require('node:fs/promises');
const {createHash, randomUUID} = require('node:crypto');
const {promisify} = require('node:util');
const {gzip, gunzip} = require('node:zlib');
const pack = promisify(gzip), unpack = promisify(gunzip);
const Snapshot = require('./sync-data');

const repoName = 'second-memory-data';
const installations = 'https://api.github.com/user/installations?per_page=100';
const createEndpoint = 'https://api.github.com/user/repos';
const missing = Symbol('repository missing or hidden');
const forbidden = Symbol('repository access denied');
const installPage = 'https://github.com/apps/second-memory-sat/installations/new';
const filename = 'study-v1.json.gz';
const maxBytes = 16 * 1024 * 1024;
const maxPacked = 8 * 1024 * 1024;
const setup = '请检查 Second Memory SAT 对私有仓库 second-memory-data 的 Contents 读写权限。';
const changed = '云端在同步期间发生变化，已停止覆盖。请重新同步。';
const invalid = '云端文件损坏、版本不兼容或账号不符。已停止同步，本机数据保留。';
const isSha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);
const digest = data => createHash('sha256').update(JSON.stringify(
  Snapshot.fields.filter(k => Object.hasOwn(data,k)).map(k => [k,data[k]])
)).digest('hex');

async function encode(owner, data) {
  const json = JSON.stringify({version:1, owner, updated:Date.now(), digest:digest(data), data});
  if (Buffer.byteLength(json) > maxBytes) throw Error('词库超过 16 MB 同步上限，本机数据保留。');
  const bytes = await pack(json);
  if (bytes.length > maxPacked) throw Error('压缩后的词库超过 8 MB 同步上限。');
  return bytes.toString('base64');
}

async function decode(owner, blob) {
  try {
    if (blob.encoding !== 'base64' || typeof blob.content !== 'string' ||
        blob.content.length > maxPacked * 1.5) throw Error();
    const bytes = Buffer.from(blob.content, 'base64');
    if (!bytes.length || bytes.length > maxPacked || bytes.length !== blob.size) throw Error();
    const json = await unpack(bytes,{maxOutputLength:maxBytes});
    const file = JSON.parse(json.toString('utf8'));
    if (file.version !== 1 || file.owner !== owner || !Number.isSafeInteger(file.updated) ||
        file.digest !== digest(Snapshot.check(file.data))) throw Error();
    return file;
  } catch { throw Error(invalid); }
}

// Only explicit conflict resolution and a restore can replace a differing copy.
function direction(local, remote, base, revision, action, expected) {
  const hash = digest(local);
  if (remote && hash === remote.digest) return 'same';
  if (action === 'probe') return remote && Snapshot.fresh(local) ? 'download' : 'off';
  if (action === 'local' || action === 'cloud') {
    if (expected?.repository !== revision.repository || expected.sha !== revision.sha ||
        expected.local !== hash || (!remote && action === 'cloud')) throw Error(changed);
    return action === 'local' ? 'upload' : 'download';
  }
  if (action !== 'sync') throw Error('未知的同步请求。');
  if (!base) {
    if (!remote) return Snapshot.fresh(local) ? 'empty' : 'upload';
    return Snapshot.fresh(local) ? 'download' : 'conflict';
  }
  if (base.repository !== revision.repository || !remote) return 'conflict';
  if (base.digest === hash) {
    if (Snapshot.stats(local).words && !Snapshot.stats(remote.data).words) return 'conflict';
    return 'download';
  }
  if (base.sha !== revision.sha || base.digest !== remote.digest) return 'conflict';
  // A cleared profile must never silently erase a non-empty backup.
  if (!Snapshot.stats(local).words && Snapshot.stats(remote.data).words) return 'conflict';
  return 'upload';
}

async function backup(directory, owner, data) {
  try {
    const dir = path.join(directory,'sync-backups','github-'+owner);
    await fs.mkdir(dir,{recursive:true});
    const file = Date.now() + '-' + randomUUID() + '.json';
    await fs.writeFile(path.join(dir,file),JSON.stringify({version:1,owner,data}),{flag:'wx', mode:0o600});
    const files = (await fs.readdir(dir)).filter(f => /^\d{13}-[a-f0-9-]{36}\.json$/.test(f)).sort();
    for (const old of files.slice(0,-5)) {
      if (old !== file) await fs.unlink(path.join(dir,old)).catch(()=>{});
    }
  } catch { throw Error('无法保存替换前的本机备份，已停止同步。请检查磁盘空间。'); }
}

function createSync(user, token, directory, request = fetch) {
  if (!token || !/^\d+$/.test(user.id) || !/^[a-z0-9-]{1,39}$/i.test(user.login)) throw Error('GitHub 账号不可用。');
  const root = 'https://api.github.com/repos/' + user.login + '/' + repoName;
  const content = '/contents/' + filename;
  const session = new AbortController();
  const {signal} = session;
  let busy = false, installationId, creation;
  async function send(route, payload) {
    let reply;
    try {
      const create = route === createEndpoint;
      reply = await request(create || route === installations ? route : root + route, {
        method:create ? 'POST' : payload ? 'PUT' : 'GET', redirect:'error', cache:'no-store',
        signal:AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        headers:{Accept:route.startsWith(content+'?') ? 'application/vnd.github.object+json' : 'application/vnd.github+json',
          'User-Agent':'Second-Memory',
          Authorization:'Bearer '+token, 'Content-Type':'application/json'},
        body: payload ? JSON.stringify(payload) : undefined
      });
    } catch { throw Error('无法连接 GitHub。本机进度已保留，联网后将重试。'); }
    if (reply.status === 401) throw Error('登录授权已过期，请退出后重新登录 GitHub。');
    if (reply.status === 429 || !reply.ok && (reply.headers?.get('x-ratelimit-remaining') === '0' ||
        reply.headers?.get('retry-after')))
      throw Error('GitHub 请求频率受限，请稍后重试。');
    return reply;
  }
  async function api(route, payload, checkMode = '') {
    const reply = await send(route,payload);
    if (reply.status === 404 && !payload && route.startsWith(content+'?')) return null;
    if (reply.status === 404 && checkMode && !route) return missing;
    if (reply.status === 403 && checkMode === 'access' && !route) return forbidden;
    // GitHub can report an uninitialized repository while awaiting its first file.
    if (reply.status === 409 && route.startsWith(content+'?') && !payload) {
      const details = await reply.json().catch(()=>null);
      if (/^(?:git )?repository is empty\.?$/i.test(details?.message || '')) return null;
    }
    if (reply.status === 403 || reply.status === 404) throw Error(setup);
    if (reply.status === 409 || reply.status === 422) throw Error(changed);
    if (!reply.ok) throw Error('GitHub 同步暂不可用，本机数据保留。');
    return reply.json().catch(() => {throw Error('无法读取 GitHub 的响应。');});
  }
  function validateRepository(repo) {
    if (repo?.private !== true || repo.visibility !== 'private' || String(repo.owner?.id) !== user.id ||
        repo.owner.type !== 'User' || repo.name !== repoName || !Number.isSafeInteger(repo.id) ||
        repo.id <= 0 || repo.archived || repo.disabled || repo.fork || !repo.default_branch) {
      throw Error('仅支持当前账号本人拥有的独立私有仓库 second-memory-data。请检查仓库归属和可见性。');
    }
    return repo;
  }
  async function repository(checkMode = '') {
    const repo = await api('',undefined,checkMode);
    if (repo === missing || repo === forbidden) return repo;
    validateRepository(repo);
    if (creation?.id && creation.id !== repo.id) throw Error(changed);
    return repo;
  }
  async function createPrivateRepo() {
    signal.throwIfAborted();
    // Never send study data during setup. Only the signed-in user's personal
    // namespace and the fixed, private repository name are used.
    const reply = await send(createEndpoint,{name:repoName,private:true,auto_init:true});
    if (reply.status === 403 || reply.status === 404) return {reason:'denied'};
    if (reply.status === 422 || reply.status === 409) return {reason:'unavailable'};
    if (reply.status !== 201) throw Error('GitHub 暂时无法创建私有仓库。请稍后重试。');
    const created = validateRepository(await reply.json().catch(()=>null));
    return {reason:'creating',id:created.id};
  }
  async function access(allowCreate,retry) {
    // An inaccessible private repository and a missing one can both return 404.
    // Only a verified personal installation is eligible for the Configure link.
    const repo = await repository('access');
    const list = await api(installations);
    const installed = list.installations?.find(item =>
      String(item.account?.id) === user.id && item.account.type === 'User' &&
      Number.isSafeInteger(item.id) && item.id > 0);
    installationId = installed?.id;
    const setupResult = reason => ({kind:'setup',installed:!!installed,reason});
    if (!installed) return setupResult('install');
    if (installed.suspended_at) return setupResult('suspended');
    if (installed.permissions?.contents !== 'write') return setupResult('contents');
    if (repo !== missing && repo !== forbidden) return {kind:'ready'};
    // A 403 is not evidence of a missing repository. A previous sync must
    // reconnect to its original backup instead of silently creating another.
    if (!allowCreate || repo === forbidden) return setupResult('select');
    if (installed.permissions.repository_creation !== 'write') return setupResult('permission');
    // A 404 may hide a private repository. Never rename or overwrite it on
    // collision, and never repeat a rejected POST on each polling interval.
    if (creation?.installationId !== installationId || (retry && creation.reason === 'denied')) {
      creation = {installationId,...await createPrivateRepo()};
      const check = await repository('access');
      if (check !== missing && check !== forbidden) return {kind:'ready'};
    }
    return setupResult(creation.reason);
  }
  async function run({data,base,action,expected,retry}) {
    if (action === 'access' || action === 'connect') return access(action === 'connect' && !base,retry === true);
    const local = Snapshot.check(data);
    const repo = await repository(action === 'inspect' ? 'inspect' : '');
    if (repo === missing) return {kind:'unconfigured'};
    const entry = await api(content+'?ref='+encodeURIComponent(repo.default_branch));
    let remote = null;
    if (entry) {
      if (entry.type !== 'file' || entry.path !== filename || !isSha(entry.sha) ||
          entry.size > maxPacked || entry.symlink || entry.target) throw Error(invalid);
      const blob = entry.encoding === 'none' ? await api('/git/blobs/'+entry.sha) : entry;
      if (blob.sha !== entry.sha || blob.size !== entry.size) throw Error(invalid);
      remote = await decode(user.id,blob);
    }
    // Read-only check for guest import. Never send guest data to the service.
    if (action === 'inspect') return {kind:remote && Snapshot.hasStudy(remote.data) ? 'occupied' : 'empty'};
    const revision = {repository:repo.id, sha:entry?.sha || null};
    const result = direction(local,remote,base,revision,action,expected);
    if (result === 'off' || result === 'empty') return {kind:result};
    const compare = {local:Snapshot.stats(local),cloud:remote && Snapshot.stats(remote.data),
      differences:remote && Snapshot.fields.filter(key => JSON.stringify(local[key]) !== JSON.stringify(remote.data[key])),
      updated:remote?.updated, expected:{...revision,local:digest(local)}};
    if (result === 'conflict') return {kind:result,...compare};
    if (result === 'download') {
      if (!Snapshot.fresh(local)) await backup(directory,user.id,local);
      return {kind:result,...compare,data:remote.data,base:{...revision,digest:remote.digest}};
    }
    if (result === 'upload') {
      if (remote && action === 'local') await backup(directory,user.id,remote.data);
      const body = {message:'Sync Second Memory',content:await encode(user.id,local)};
      if (entry) Object.assign(body,{sha:entry.sha,branch:repo.default_branch});
      // Recheck privacy and ownership immediately before sending any learning data.
      const current = await repository();
      if (repo.id !== current.id || repo.default_branch !== current.default_branch) throw Error(changed);
      signal.throwIfAborted();
      const saved = await api(content,body);
      if (!isSha(saved.content?.sha)) throw Error('GitHub 未返回保存结果，请重新同步以核对。');
      revision.sha = saved.content.sha;
    }
    return {kind:result,base:{...revision,digest:digest(local)}};
  }
  return {
    close:()=>session.abort(),
    installUrl:()=>installationId ? 'https://github.com/settings/installations/'+installationId : installPage,
    createUrl:()=> 'https://github.com/new?' + new URLSearchParams({owner:user.login,name:repoName,visibility:'private'}),
    async sync(input) {
      if (busy || signal.aborted || input?.owner !== user.id) throw Error('请检查 GitHub 登录和同步状态。');
      busy = true;
      try {
        const response = await run(input);
        signal.throwIfAborted();
        return response;
      } finally { busy = false; }
    }
  };
}
module.exports = {createSync, direction, digest, installPage};
