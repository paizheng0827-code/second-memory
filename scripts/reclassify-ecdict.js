const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('dictionary.db');
db.exec(`BEGIN;
UPDATE entries SET rarity = CASE
 WHEN frq <= 0 AND bnc <= 0 THEN 'unranked'
 WHEN (frq > 0 AND frq <= 5000) OR (bnc > 0 AND bnc <= 5000) THEN 'common'
 WHEN (frq > 0 AND frq <= 20000) OR (bnc > 0 AND bnc <= 20000) THEN 'uncommon'
 ELSE 'rare' END;
UPDATE meta SET value = (SELECT count(*) FROM entries WHERE rarity = meta.key) WHERE key IN ('common','uncommon','rare','unranked');
COMMIT; ANALYZE;`);
console.log(db.prepare('SELECT * FROM meta').all()); db.close();
