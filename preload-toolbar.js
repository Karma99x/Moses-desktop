const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('moses', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  zoomIn: () => ipcRenderer.send('zoom-in'),
  zoomOut: () => ipcRenderer.send('zoom-out'),
  zoomReset: () => ipcRenderer.send('zoom-reset'),
  reloadContent: () => ipcRenderer.send('reload-content'),
  togglePanel: () => ipcRenderer.send('panel:toggle'),
  openPanel: (section) => ipcRenderer.send('panel:open', section),
  toggleFullscreen: () => ipcRenderer.send('window:toggle-fullscreen'),
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  isFullscreen: () => ipcRenderer.invoke('window:is-fullscreen'),
  onSettingsChanged: (cb) => ipcRenderer.on('settings-changed', (_event, s) => cb(s)),
  onWindowStateChanged: (cb) => ipcRenderer.on('window:state-changed', (_event, s) => cb(s)),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_event, s) => cb(s))
});
