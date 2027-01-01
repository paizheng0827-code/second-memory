const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const target = process.argv[2];
if (!['ios','android'].includes(target)) throw Error('Use npm run mobile -- android or npm run mobile -- ios');
const out = target === 'ios' ? 'mobile/ios/Resources' : 'mobile/android/app/src/main/assets';
const dir = path.join(out, 'www');
fs.mkdirSync(dir, {recursive:true});
fs.mkdirSync(path.join(dir,'assets'), {recursive:true});
for (const file of ['starry.css','christmas.css','assets/snow-globe.svg','assets/holiday-lights.svg','assets/santas-sleigh.svg','assets/snowflakes.svg','mascot.css','mascot.js','buddy-core.js','buddy-art.js','assets/starry-night.png','assets/xinggu.png','circle.js','circle-core.js','circle.css','personal.css','tour.js']) {
  fs.copyFileSync(file, path.join(dir,file));
}
for (const file of ['styles.css','study.css','pronunciation.css','account.css','account.js','sync-data.js','sync-ui.js','ai.js','app.js','today.js',
  'daily-quiz.js','exam.js','exam-core.js','exam.css','dictionary-core.js','sat-words.js','sat-relations.js','transitions.js','transitions.css','study.js','word-groups.js','pronunciation.js','THIRD_PARTY_NOTICES.txt','pk-core.js','pk.js','pk.css']) {
  fs.copyFileSync(file, path.join(dir,file));
}
for (const file of ['mobile.css','mobile.js']) fs.copyFileSync('mobile/'+file, path.join(dir,file));
let html = fs.readFileSync('index.html','utf8')
  .replace('initial-scale=1.0','initial-scale=1.0, viewport-fit=cover')
  .replace("connect-src 'none'", "connect-src https://api.openai.com; frame-src 'none'; object-src 'none'; base-uri 'none'")
  .replace('</head>', '<link rel="stylesheet" href="mobile.css"></head>')
  .replace('<script src="account.js">','<script src="dictionary-core.js"></script><script src="ai.js"></script><script src="mobile.js"></script><script src="account.js">')
  .replace('我们会请求浏览器通知权限。','请允许系统通知。提醒时间按此设备设置。')
  .replace('应用运行时会在设定时间提醒你。','即使关闭应用也能收到系统提醒。')
  .replace('<span>按住空格</span> 或点击，揭开单词的全部记忆', '<span>轻点展开</span>');
fs.writeFileSync(path.join(dir,'index.html'),html);
const dbFile = path.join(out,'dictionary.db');
fs.copyFileSync('dictionary-1.8.db',dbFile);
const db = new DatabaseSync(dbFile);
// Some older Android devices lack the SQLite JSON extension.
db.exec("CREATE TABLE mobile_meaning AS SELECT word_key, json_extract(sat_json,'$.meaning') AS meaning FROM lexical_extra WHERE sat_json <> 'null'; CREATE UNIQUE INDEX mobile_key ON mobile_meaning(word_key)");
db.close();
if (target === 'ios') {
  const id = process.env.GOOGLE_IOS_CLIENT_ID || '';
  if (id && !/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(id)) throw Error('Invalid iOS client ID');
  fs.writeFileSync('mobile/ios/Google.generated.xcconfig',
    'APP_VERSION = ' + require('../package.json').version + '\nAPP_BUILD_NUMBER = ' + (process.env.GITHUB_RUN_NUMBER || '1') + '\nGOOGLE_CLIENT_ID = ' + id + '\nGOOGLE_CALLBACK = ' + (id ? id.split('.').reverse().join('.') : 'com.secondmemory.mobile') + '\n');
}
console.log('Offline mobile resources ready for ' + target);
