const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('dictionary-1.8.db', { readOnly: true });
console.log(db.prepare('select max(frq) maxfrq, max(bnc) maxbnc, count(*) n from entries').get());
console.log(db.prepare('select word,frq,bnc,rarity,translation from entries where word_key in (?,?,?,?,?,?)').all('the','ephemeral','triennial','defenestrate','apple','xyz'));
