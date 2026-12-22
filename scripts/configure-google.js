const fs = require('node:fs');
const desktop = process.env.GOOGLE_DESKTOP_CLIENT_ID || '';
if (desktop && !/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(desktop)) throw Error('Invalid Google desktop client ID');
fs.writeFileSync('google-public.json', JSON.stringify({ desktop }));
