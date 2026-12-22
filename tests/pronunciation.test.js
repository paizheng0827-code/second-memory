const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { renderUSAudio } = require('../speech-audio');

async function run() {
  let onClick, utterance, fallbackText, played = 0, message;
  const classes = new Set();
  const control = { dataset: { speakWord: 'take off' }, classList: { add: c => classes.add(c), remove: c => classes.delete(c) },
    closest: s => s === '.speech-btn' ? control : null, setAttribute() {}, removeAttribute() {} };
  const voices = [{ lang: 'en-GB', localService: true }, { lang: 'en-US', localService: false }, { lang: 'en-US', localService: true }];
  const context = vm.createContext({
    document: { querySelectorAll: () => [], addEventListener(type, handler, capture) {
      assert.equal(type, 'click'); assert.equal(capture, true); onClick = handler;
    } },
    window: { addEventListener() {}, desktop: { async pronunciationAudio(text) { fallbackText = text; return [1, 2]; } },
      speechSynthesis: { getVoices: () => voices, cancel() {}, speak(u) { utterance = u; u.onstart(); } } },
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    AudioContext: class {
      async resume() {}
      async decodeAudioData(buffer) { assert.equal(buffer.byteLength, 2); return {}; }
      createBufferSource() { return { connect() {}, start() { played++; this.onended(); } }; }
    },
    showToast: text => { message = text; }, clearTimeout, setTimeout
  });
  const api = vm.runInContext(fs.readFileSync('pronunciation.js', 'utf8') + '\nPronunciation', context);
  assert.match(api.button('a" <b>&'), /data-speak-word="a&quot; &lt;b&gt;&amp;"/);
  function click() {
    let stopped = false, prevented = false;
    onClick({ target: control, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
    assert(stopped && prevented);
  }
  click();
  assert.equal(utterance.voice, voices[2]);
  assert.equal(utterance.lang, 'en-US');
  assert.equal(utterance.text, 'take off');
  assert(classes.has('speaking'));
  const old = utterance;
  control.dataset.speakWord = 'apple';
  click();
  old.onend();
  assert(classes.has('speaking'));
  utterance.onerror();
  await new Promise(setImmediate);
  assert.equal(fallbackText, 'apple');
  assert.equal(played, 1);
  assert(!classes.has('speaking'));
  voices.pop();
  context.window.desktop.pronunciationAudio = async () => { throw Error('No local voice'); };
  click(); // Replay cached American audio even when only British and remote voices remain.
  await new Promise(setImmediate);
  assert.equal(played, 2);
  control.dataset.speakWord = 'believed';
  click();
  await new Promise(setImmediate);
  assert.match(message, /英语（美国）/);
  assert(!classes.has('speaking'));
  for (const term of [null, {}, '', '123', 'a\nb', 'x'.repeat(161)]) await assert.rejects(renderUSAudio(term), /英文/);
  console.log('PRONUNCIATION_OK');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
