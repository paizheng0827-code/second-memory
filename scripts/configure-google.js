const fs = require('node:fs');
const {google:desktop,github} = require('../login-config').fromEnvironment(process.env);
const githubName = github ? (process.env.SM_GITHUB_APP_NAME || '').trim() : '';
fs.writeFileSync('google-public.json', JSON.stringify({desktop,github,githubName}));
