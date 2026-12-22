const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  askAI: request => ipcRenderer.invoke('ask-ai', request),
  generateWord: request => ipcRenderer.invoke('generate-word', request),
  pronunciationAudio: text => ipcRenderer.invoke('pronunciation-audio', text),
  startCapture: () => ipcRenderer.invoke('capture-start'),
  shortcutStatus: () => ipcRenderer.invoke('capture-shortcut-status'),
  getCaptureSettings: () => ipcRenderer.invoke('capture-settings-get'),
  saveCaptureSettings: settings => ipcRenderer.invoke('capture-settings-save', settings),
  onCaptureSettingsStatus: callback => ipcRenderer.on('capture-settings-status', (_event, status) => callback(status)),
  cancelCapture: () => ipcRenderer.send('capture-cancel'),
  selectCapture: rectangle => ipcRenderer.send('capture-selection', rectangle),
  lookupInitial: () => ipcRenderer.invoke('lookup-initial'),
  onOcrResult: callback => ipcRenderer.on('lookup-ocr-result', (_event, result) => callback(result)),
  queryDictionary: term => ipcRenderer.invoke('lookup-query', term),
  saveLookup: payload => ipcRenderer.invoke('lookup-save', payload),
  searchLargeDictionary: payload => ipcRenderer.invoke('dictionary-search', payload),
  exactLargeDictionary: query => ipcRenderer.invoke('dictionary-exact', query),
  dictionaryTranslations: terms => ipcRenderer.invoke('dictionary-translations', terms),
  closeLookup: () => ipcRenderer.send('lookup-close'),
  onDictionaryRequest: callback => ipcRenderer.on('dictionary-request', (_event, request) => callback(request)),
  dictionaryReply: reply => ipcRenderer.send('dictionary-reply', reply)
});
