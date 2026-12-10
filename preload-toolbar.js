const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moses', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  zoomIn: () => ipcRenderer.send('zoom-in'),
  zoomOut: () => ipcRenderer.send('zoom-out'),
  zoomReset: () => ipcRenderer.send('zoom-reset'),
  reloadContent: () => ipcRenderer.send('reload-content'),
  openSettings: () => ipcRenderer.send('open-settings'),
  onSettingsChanged: (cb) => ipcRenderer.on('settings-changed', (_event, s) => cb(s))
});
