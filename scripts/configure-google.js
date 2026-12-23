const fs = require('node:fs');
const {google:desktop,github} = require('../login-config').fromEnvironment(process.env);
fs.writeFileSync('google-public.json', JSON.stringify({desktop,github}));
