const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('SecondMemory', {
  post(message) { ipcRenderer.send('mobile', message); }
});
