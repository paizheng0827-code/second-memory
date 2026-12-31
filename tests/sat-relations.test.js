const assert = require('node:assert/strict');
require('../sat-words');
require('../sat-relations');
const Study = require('../study');
const transitions = require('../transitions');

const graph = globalThis.SAT_RELATIONS;
for (const word of globalThis.SAT_WORDS) assert(Object.hasOwn(graph, Study.key(word.word)), word.word);
for (const [word, relations] of Object.entries(graph)) {
  for (const [type, terms] of relations.entries()) {
    assert.equal(terms.length, new Set(terms).size);
    for (const term of terms) {
      assert.notEqual(term, word);
      assert(graph[term][type].includes(word), `${word} ↔ ${term}`);
    }
  }
}
assert(Study.relationLists({ word: 'sparse' }).antonyms.includes('abundant'));
assert(Study.relationLists({ word: 'abundant' }).antonyms.includes('sparse'));
assert(Study.relationLists({ word: 'abstruse' }).antonyms.includes('exoteric'));
assert(Study.relationLists({ word: 'lucid', synonyms: ['original'] }).synonyms.includes('perspicuous'));
assert(Study.relationKeys({ word: 'lucid' }).has('perspicuous'));
assert(Study.relationTerms({ word: 'sparse' }).some(term => term.text === 'abundant' && term.type === 'antonyms'));

assert.deepEqual(transitions.groups.map(group => group.name), ['相似', '对比', '让步', '时间递进', '因果', '解释', '相比较']);
assert(transitions.entries.length >= 250);
const byTerm = new Map();
for (const entry of transitions.entries) {
  assert(entry.term && entry.meaning);
  if (!byTerm.has(entry.term)) byTerm.set(entry.term, []);
  byTerm.get(entry.term).push(entry);
}
for (const uses of byTerm.values()) if (uses.length > 1) {
  assert.equal(new Set(uses.map(use => use.category)).size, uses.length);
  assert(uses.every(use => use.context), uses[0].term);
}
console.log('SAT vocabulary reciprocal links, merged quiz terms, and seven transition categories passed.');
