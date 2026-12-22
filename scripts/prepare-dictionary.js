// Rebuild from the checked-in offline sources without modifying an existing database.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const name = 'dictionary-1.8.db';
const destination = path.join(root, name);
if (!fs.existsSync(destination)) {
  const work = fs.mkdtempSync(path.join(root, '.local-dictionary-'));
  const options = { cwd: root, stdio: 'inherit', env: { ...process.env, DICT_BUILD_DIR: work } };
  try {
    execFileSync(process.execPath, ['scripts/import-ecdict.js'], options);
    execFileSync(process.execPath, ['scripts/enrich-dictionary.js'], options);
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(work, name), { readOnly: true });
    const { total } = db.prepare('SELECT count(*) AS total FROM entries').get();
    db.close();
    if (total !== 772486) throw Error('Unexpected dictionary size: ' + total);
    fs.copyFileSync(path.join(work, name), destination, fs.constants.COPYFILE_EXCL);
  } finally {
    for (const db of ['dictionary.db', name]) {
      const file = path.join(work, db);
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    fs.rmdirSync(work);
  }
}
