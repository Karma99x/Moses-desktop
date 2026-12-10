const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moses', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  onSettingsChanged: (cb) => ipcRenderer.on('settings-changed', (_event, s) => cb(s))
});
