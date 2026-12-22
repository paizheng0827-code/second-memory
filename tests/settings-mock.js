let testCaptureSettings = { screenshotEnabled: true, selectionEnabled: false, shortcut: 'CommandOrControl+Shift+X', shortcutRegistered: true, selectionState: 'off', supported: true };
window.desktop = {
  onDictionaryRequest() {}, dictionaryReply() {}, onCaptureSettingsStatus(callback) { window.__captureSettingsCallback = callback; },
  getCaptureSettings: async () => ({ ...testCaptureSettings }),
  saveCaptureSettings: async value => { testCaptureSettings = { ...testCaptureSettings, ...value, shortcutRegistered: value.screenshotEnabled, selectionState: value.selectionEnabled ? 'running' : 'off' }; window.__captureSettingsCallback(testCaptureSettings); return { ...testCaptureSettings }; },
  startCapture: async () => ({ ok: true })
};
