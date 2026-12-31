const { execFileSync } = require('node:child_process');
for (const suite of ['study', 'sat-relations', 'exam', 'buddy', 'pk', 'word-progress', 'quiz', 'manual-word', 'dictionary',
  'dictionary-integration', 'personal-dictionary', 'lookup', 'capture-main', 'capture-batch', 'generate-word', 'pronunciation', 'google', 'account', 'remember-login', 'sync', 'guest-import','circle-core','circle-service']) {
  execFileSync(process.execPath, ['tests/' + suite + '.test.js'], { stdio: 'inherit' });
}
