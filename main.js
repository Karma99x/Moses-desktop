// Moses — shell desktop per l'app web di Muse (https://muse.ai).
// La chat resta quella web: l'utente fa login con il suo account Muse
// dentro la finestra. La shell non salva credenziali e non inietta
// nulla nella pagina web: personalizza solo la cornice (zoom, scala HUD,
// tema e accento della barra superiore e delle impostazioni).

const { app, BrowserWindow, WebContentsView, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const MUSE_URL = 'https://muse.ai';

const DEFAULT_SETTINGS = {
  zoom: 1.0,        // 0.8 - 2.0  (80% - 200%)
  hudScale: 1.0,    // 0.8 - 1.5  (scala della barra/HUD della shell)
  theme: 'dark',    // 'dark' | 'light'
  accent: 'purple', // purple | pink | cyan | green | orange
  window: null
};

let settings = { ...DEFAULT_SETTINGS };
let mainWin = null;
let toolbarView = null;
let contentView = null;
let settingsWin = null;

function settingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function loadSettings() {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath(), 'utf-8'));
    settings = { ...DEFAULT_SETTINGS, ...parsed };
  } catch (_) {
    settings = { ...DEFAULT_SETTINGS };
  }
  settings.zoom = clamp(settings.zoom, 0.8, 2.0);
  settings.hudScale = clamp(settings.hudScale, 0.8, 1.5);
  if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'dark';
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(settingsPath()), { recursive: true });
    fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf-8');
  } catch (e) {
    console.error('Impossibile salvare le impostazioni:', e);
  }
}

function toolbarHeight() {
  return Math.round(48 * settings.hudScale);
}

function layoutViews() {
  if (!mainWin || !toolbarView || !contentView) return;
  const [w, h] = mainWin.getContentSize();
  const th = toolbarHeight();
  toolbarView.setBounds({ x: 0, y: 0, width: w, height: th });
  contentView.setBounds({ x: 0, y: th, width: w, height: Math.max(0, h - th) });
}

function broadcastSettings() {
  const payload = { ...settings };
  if (toolbarView && !toolbarView.webContents.isDestroyed()) {
    toolbarView.webContents.send('settings-changed', payload);
  }
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.webContents.send('settings-changed', payload);
  }
}

function applyZoom() {
  if (contentView && !contentView.webContents.isDestroyed()) {
    contentView.webContents.setZoomFactor(settings.zoom);
  }
  broadcastSettings();
}

function setZoom(value) {
  settings.zoom = clamp(Math.round(value * 100) / 100, 0.8, 2.0);
  saveSettings();
  applyZoom();
}

function changeZoom(delta) {
  setZoom(settings.zoom + delta);
}

function openSettingsWindow() {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.focus();
    return;
  }
  settingsWin = new BrowserWindow({
    width: 460,
    height: 640,
    minWidth: 400,
    minHeight: 560,
    title: 'Impostazioni — Moses',
    parent: mainWin,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: false,
    backgroundColor: settings.theme === 'light' ? '#ffffff' : '#111827',
    webPreferences: {
      preload: path.join(__dirname, 'preload-settings.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  settingsWin.setMenu(null);
  settingsWin.loadFile(path.join(__dirname, 'settings.html'));
  settingsWin.once('ready-to-show', () => settingsWin.show());
  settingsWin.on('closed', () => { settingsWin = null; });
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Ricarica', accelerator: 'CommandOrControl+R', click: () => { if (contentView) contentView.webContents.reload(); } },
        { label: 'Impostazioni…', accelerator: 'CommandOrControl+,', click: () => openSettingsWindow() },
        { type: 'separator' },
        { label: 'Esci', role: 'quit' }
      ]
    },
    {
      label: 'Visualizza',
      submenu: [
        { label: 'Ingrandisci', accelerator: 'CommandOrControl+Plus', click: () => changeZoom(0.1) },
        { label: 'Ingrandisci', accelerator: 'CommandOrControl+=', visible: false, click: () => changeZoom(0.1) },
        { label: 'Riduci', accelerator: 'CommandOrControl+-', click: () => changeZoom(-0.1) },
        { label: 'Reimposta zoom (100%)', accelerator: 'CommandOrControl+0', click: () => setZoom(1.0) },
        { type: 'separator' },
        { label: 'Schermo intero', accelerator: 'F11', click: () => { if (mainWin) mainWin.setFullScreen(!mainWin.isFullScreen()); } }
      ]
    },
    {
      label: 'Aiuto',
      submenu: [
        {
          label: 'Informazioni su Moses',
          click: () => {
            dialog.showMessageBox(mainWin, {
              type: 'info',
              title: 'Moses',
              message: 'Moses — shell desktop per Muse',
              detail: 'Questa app carica l\u2019app web di Muse (muse.ai) in una finestra personalizzabile. Accedi con il tuo account Muse: la shell non salva credenziali e non modifica la chat web.'
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow() {
  const w = settings.window || {};
  mainWin = new BrowserWindow({
    width: w.width || 1280,
    height: w.height || 860,
    x: typeof w.x === 'number' ? w.x : undefined,
    y: typeof w.y === 'number' ? w.y : undefined,
    minWidth: 800,
    minHeight: 600,
    title: 'Moses',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: true,
    backgroundColor: settings.theme === 'light' ? '#ffffff' : '#111827',
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  if (w.maximized) mainWin.maximize();

  toolbarView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-toolbar.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWin.contentView.addChildView(toolbarView);
  toolbarView.webContents.loadFile(path.join(__dirname, 'toolbar.html'));

  contentView = new WebContentsView({
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  mainWin.contentView.addChildView(contentView);
  contentView.webContents.loadURL(MUSE_URL);
  contentView.webContents.setZoomFactor(settings.zoom);

  // I link esterni si aprono nel browser di sistema; i link di muse.ai
  // restano dentro la shell.
  contentView.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (new URL(url).origin === 'https://muse.ai') {
        contentView.webContents.loadURL(url);
        return { action: 'deny' };
      }
    } catch (_) { /* url non valida: trattata come esterna */ }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWin.on('resize', layoutViews);
  mainWin.on('maximize', layoutViews);
  mainWin.on('unmaximize', layoutViews);
  mainWin.on('close', () => {
    const bounds = mainWin.getBounds();
    settings.window = { ...bounds, maximized: mainWin.isMaximized() };
    saveSettings();
  });
  // La finestra principale non carica nessuna pagina (il contenuto sta
  // nelle WebContentsView figlie), quindi 'ready-to-show' potrebbe non
  // scattare mai: la mostriamo subito e ricalcoliamo il layout.
  mainWin.show();
  layoutViews();
  // Timer di sicurezza: se la finestra risultasse ancora nascosta,
  // forziamo la visualizzazione dopo 3 secondi.
  setTimeout(() => {
    if (mainWin && !mainWin.isDestroyed() && !mainWin.isVisible()) {
      mainWin.show();
    }
  }, 3000);
}

// --- IPC (barra superiore e finestra impostazioni) ---
ipcMain.handle('settings:get', () => ({ ...settings }));
ipcMain.handle('settings:update', (_event, patch) => {
  settings = { ...settings, ...(patch || {}) };
  settings.zoom = clamp(settings.zoom, 0.8, 2.0);
  settings.hudScale = clamp(settings.hudScale, 0.8, 1.5);
  if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'dark';
  saveSettings();
  applyZoom();
  layoutViews();
  return { ...settings };
});
ipcMain.on('zoom-in', () => changeZoom(0.1));
ipcMain.on('zoom-out', () => changeZoom(-0.1));
ipcMain.on('zoom-reset', () => setZoom(1.0));
ipcMain.on('open-settings', () => openSettingsWindow());
ipcMain.on('reload-content', () => { if (contentView) contentView.webContents.reload(); });

// --- Avvio ---
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWin) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.show();
      mainWin.focus();
    }
  });

  app.whenReady().then(() => {
    loadSettings();
    buildMenu();
    createMainWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
