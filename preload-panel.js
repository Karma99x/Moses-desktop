const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moses', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  getUpdateState: () => ipcRenderer.invoke('app:get-update-state'),
  checkUpdates: () => ipcRenderer.send('updates:check'),
  installUpdate: () => ipcRenderer.send('updates:install'),
  closePanel: () => ipcRenderer.send('panel:close'),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  onSettingsChanged: (cb) => ipcRenderer.on('settings-changed', (_event, s) => cb(s)),
  onShowSection: (cb) => ipcRenderer.on('panel:show-section', (_event, section) => cb(section)),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_event, s) => cb(s))
});
