const Pronunciation = (() => {
  const label = '播放美式发音';
  const icon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 5.8 8.4H3a1 1 0 0 0-1 1v5.2a1 1 0 0 0 1 1h2.8L11 20Z" fill="currentColor" stroke-width="1.3"/><path d="M15 8a5.6 5.6 0 0 1 0 8"/><path d="M18 4.6a10.3 10.3 0 0 1 0 14.8"/></svg>';
  const sounds = new Map();
  let current = null, audioContext;
  function button(text) {
    const value = String(text).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    return `<button type="button" class="speech-btn" data-speak-word="${value}" title="${label}" aria-label="${label}：${value}">${icon}</button>`;
  }

  function finish(request) {
    clearTimeout(request.timer);
    if (current !== request) return;
    request.control.classList.remove('speaking');
    request.control.removeAttribute('aria-busy');
    current = null;
  }

  function cancel() {
    const request = current;
    if (!request) return;
    finish(request);
    if (request.native) window.desktop.stopSpeech();
    if (request.utterance) window.speechSynthesis.cancel();
    if (request.source) request.source.stop();
  }

  async function playLocal(request) {
    if (current !== request || request.fallback) return;
    request.fallback = true;
    clearTimeout(request.timer);
    if (request.utterance) window.speechSynthesis.cancel();
    try {
      audioContext ??= new AudioContext();
      await audioContext.resume();
      let buffer = sounds.get(request.text);
      if (!buffer) {
        const bytes = await window.desktop.pronunciationAudio(request.text);
        if (current !== request) return;
        buffer = await audioContext.decodeAudioData(new Uint8Array(bytes).buffer);
        if (sounds.size >= 20) sounds.delete(sounds.keys().next().value);
        sounds.set(request.text, buffer);
      }
      if (current !== request) return;
      const source = audioContext.createBufferSource();
      request.source = source;
      source.buffer = buffer;
      source.connect(audioContext.destination);
      source.onended = () => finish(request);
      source.start();
    } catch {
      if (current !== request) return;
      finish(request);
      const message = '无法朗读，请检查音频输出并在系统中安装英语（美国）语音。';
      const dialog = request.control.closest('dialog');
      if (dialog) {
        const note = dialog.querySelector('.speech-note') || dialog.appendChild(document.createElement('p'));
        note.className = 'speech-note'; note.textContent = message;
      } else if (typeof showToast === 'function') showToast(message);
      else document.querySelector('#status').textContent = message;
    }
  }

  function play(text, control) {
    cancel();
    if (!text || !/[a-z]/i.test(text)) return;
    const request = { text, control };
    current = request;
    control.classList.add('speaking');
    control.setAttribute('aria-busy', 'true');
    control.closest('dialog')?.querySelector('.speech-note')?.remove();
    try {
      if (window.desktop?.speakUS) {
        request.native = true;
        window.desktop.speakUS(text).catch(() => {
          if (current === request) showToast('请在系统中安装英语（美国）语音，并检查音量。');
        }).finally(() => finish(request));
        return;
      }
      const synth = window.speechSynthesis;
      const voice = synth?.getVoices().find(v => v.localService && /^en[-_]US$/i.test(v.lang));
      if (!voice) return playLocal(request);
      const utterance = new SpeechSynthesisUtterance(text);
      request.utterance = utterance;
      utterance.lang = 'en-US';
      utterance.voice = voice;
      utterance.rate = 0.86;
      utterance.onstart = () => clearTimeout(request.timer);
      utterance.onend = () => { if (!request.fallback) finish(request); };
      utterance.onerror = () => playLocal(request);
      request.timer = setTimeout(() => playLocal(request), 1800);
      synth.speak(utterance);
    } catch { return playLocal(request); }
  }

  document.querySelectorAll('[data-speak-target]').forEach(control => {
    control.innerHTML = icon;
    control.classList.add('speech-btn');
    control.title = label;
    control.setAttribute('aria-label', label);
  });
  document.addEventListener('click', event => {
    const control = event.target.closest('.speech-btn');
    if (!control || control.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    const text = control.dataset.speakWord || document.getElementById(control.dataset.speakTarget)?.textContent;
    play(text?.trim(), control);
  }, true);
  window.addEventListener('pagehide', cancel);
  return { button, cancel };
})();
