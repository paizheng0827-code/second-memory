const path = require('node:path');
const fs = require('node:fs/promises');

function validate(data) {
  const result = {};
  for (const provider of ['google','github']) {
    const value = data?.[provider] ?? '';
    if (typeof value !== 'string') throw Error('客户端 ID 必须是文本。');
    result[provider] = value.trim();
  }
  if (result.google && !/^\d{1,30}-[\w-]{1,128}\.apps\.googleusercontent\.com$/.test(result.google)) {
    throw Error('请填写 Google 桌面应用的公开客户端 ID，结尾为 .apps.googleusercontent.com。');
  }
  if (result.github && !/^(?:[a-zA-Z0-9]{20}|Iv1\.[a-fA-F0-9]{16})$/.test(result.github)) {
    throw Error('请填写 GitHub 的公开 Client ID，通常为 20 位字母和数字。请勿使用密钥或令牌。');
  }
  return result;
}

function fromEnvironment(env) {
  return validate({google:env.GOOGLE_DESKTOP_CLIENT_ID, github:env.SM_GITHUB_CLIENT_ID});
}

async function read(file) {
  try { return JSON.parse(await fs.readFile(file,'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

async function configuration(directory, env = process.env, base = __dirname) {
  const provided = fromEnvironment(env);
  const bundled = await read(path.join(base,'google-public.json'));
  const fixed = validate({google:provided.google || bundled.desktop, github:provided.github || bundled.github});
  const githubName = fixed.github && fixed.github === bundled.github && typeof bundled.githubName === 'string'
    ? bundled.githubName.trim() : '';
  const file = path.join(directory,'login-public.json');
  async function settings(input) {
    let writable, repair = false;
    if (input === undefined) {
      try { writable = validate(await read(file)); }
      catch (err) {
        if (err.code) throw err;
        writable = validate({});
        repair = true;
      }
    } else writable = validate({google:fixed.google ? '' : input.google, github:fixed.github ? '' : input.github});
    if (input !== undefined) {
      await fs.mkdir(directory,{recursive:true});
      const tmp = file + '.' + process.pid + '.tmp';
      await fs.writeFile(tmp, JSON.stringify(writable), {encoding:'utf8', mode:0o600});
      await fs.rename(tmp,file);
    }
    return {
      ...(repair ? {repair} : {}),
      ...(githubName ? {githubName} : {}),
      google:fixed.google || writable.google, github:fixed.github || writable.github,
      locked:{google:!!fixed.google, github:!!fixed.github}
    };
  }
  return {get:() => settings(), save:input => settings(input)};
}
module.exports = {validate,fromEnvironment,configuration};
