// Moses 1.1.0 — shell desktop per l'app web di Muse (https://muse.ai).
// La chat resta quella web: l'utente fa login con il suo account Muse
// dentro la finestra. La shell non salva credenziali e non inietta
// nulla nella pagina web: personalizza solo la cornice (finestra
// frameless, HUD in vetro, pannello laterale, avatar animato, zoom,
// tema e accento) e gestisce gli aggiornamenti automatici via GitHub.

const { app, BrowserWindow, WebContentsView, Menu, ipcMain, dialog, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const MUSE_URL = 'https://muse.ai';
const REPO_URL = 'https://github.com/Karma99x/Moses-desktop';
const PANEL_WIDTH = 360;
const SMOKE_TEST = process.argv.includes('--smoke-test');

let autoUpdater = null;
if (app.isPackaged) {
  try {
    autoUpdater = require('electron-updater').autoUpdater;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
  } catch (e) {
    console.error('[Moses] electron-updater non disponibile:', e.message);
  }
}

const DEFAULT_SETTINGS = {
  zoom: 1.0,        // 0.8 - 2.0  (80% - 200%)
  hudScale: 1.0,    // 0.8 - 1.5  (scala della barra/HUD della shell)
  theme: 'dark',    // 'dark' | 'light'
  accent: 'purple', // purple | pink | cyan | green | orange
  avatarSize: 56,   // 40 - 120 px (dimensione dell'avatar animato nella HUD)
  showAvatar: true, // mostra l'avatar animato di Moses nella HUD
  randomPhrases: true, // l'avatar mostra frasi casuali
  autoUpdate: true, // aggiorna automaticamente all'avvio (se disponibile)
  checkUpdatesOnStartup: true,
  window: null
};

const ACCENT_NAMES = ['purple', 'pink', 'cyan', 'green', 'orange'];
const BOOL_KEYS = ['showAvatar', 'randomPhrases', 'autoUpdate', 'checkUpdatesOnStartup'];

let settings = { ...DEFAULT_SETTINGS };
let mainWin = null;
let toolbarView = null;
let contentView = null;
let panelView = null;
let panelOpen = false;
let panelAnimating = false;
let updateState = { status: 'idle', progress: 0, version: null, error: null };
let manualCheck = false; // true se il controllo è stato chiesto dall'utente
let settingsLoaded = false;

function log(...args) { console.log('[Moses]', ...args); }
function slog(...args) { if (SMOKE_TEST) console.log('[smoke]', ...args); }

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
  settings.avatarSize = clamp(settings.avatarSize, 40, 120);
  if (settings.theme !== 'light' && settings.theme !== 'dark') settings.theme = 'dark';
  settings.showAvatar = settings.showAvatar !== false;
  settings.randomPhrases = settings.randomPhrases !== false;
  settings.autoUpdate = settings.autoUpdate !== false;
  settings.checkUpdatesOnStartup = settings.checkUpdatesOnStartup !== false;
  if (!ACCENT_NAMES.includes(settings.accent)) settings.accent = 'purple';
  settingsLoaded = true;
}

// Scrittura sicura: prima su un file temporaneo, poi lo si rinomina.
// Se il PC si spegne a metà, settings.json non resta a metà.
function saveSettings() {
  try {
    const file = settingsPath();
    const tmp = file + '.tmp';
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf-8');
    fs.renameSync(tmp, file);
  } catch (e) {
    console.error('Impossibile salvare le impostazioni:', e);
  }
}

// Salvataggio ritardato: muovendo uno slider arrivano decine di modifiche,
// scriviamo sul disco una volta sola, poco dopo l'ultima.
let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; saveSettings(); }, 400);
}
function flushSave() {
  if (!settingsLoaded) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveSettings();
}

// Altezza della barra: almeno 48px, ma se l'avatar è visibile cresce con lui
// (avatar + 10px di margine per le animazioni), altrimenti verrebbe tagliato.
// Tutto va moltiplicato per la scala HUD, perché la barra usa lo stesso zoom.
function toolbarHeight() {
  const base = 48;
  const forAvatar = settings.showAvatar ? settings.avatarSize + 10 : 0;
  return Math.round(Math.max(base, forAvatar) * settings.hudScale);
}

function layoutViews() {
  if (!mainWin || !toolbarView || !contentView) return;
  const [w, h] = mainWin.getContentSize();
  const th = toolbarHeight();
  toolbarView.setBounds({ x: 0, y: 0, width: w, height: th });
  contentView.setBounds({ x: 0, y: th, width: w, height: Math.max(0, h - th) });
  if (panelView) {
    const pw = panelOpen ? PANEL_WIDTH : 0;
    panelView.setBounds({ x: 0, y: th, width: pw, height: Math.max(0, h - th) });
  }
}

// --- Pannello laterale (slide-in) ---
function setPanelBounds(width) {
  if (!mainWin || !panelView) return;
  const [, h] = mainWin.getContentSize();
  panelView.setBounds({ x: 0, y: toolbarHeight(), width: Math.round(width), height: Math.max(0, h - toolbarHeight()) });
}

function animatePanel(toOpen, done) {
  if (!panelView || panelAnimating) { if (done) done(); return; }
  panelAnimating = true;
  const start = panelOpen ? PANEL_WIDTH : 0;
  const end = toOpen ? PANEL_WIDTH : 0;
  const t0 = Date.now();
  const dur = 200;
  if (toOpen) {
    panelView.setBounds({ x: 0, y: toolbarHeight(), width: 1, height: Math.max(0, mainWin.getContentSize()[1] - toolbarHeight()) });
  }
  const step = () => {
    const p = Math.min(1, (Date.now() - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    setPanelBounds(start + (end - start) * eased);
    if (p < 1) {
      setTimeout(step, 16);
    } else {
      panelOpen = toOpen;
      panelAnimating = false;
      if (!toOpen) setPanelBounds(0);
      layoutViews();
      if (done) done();
    }
  };
  step();
}

function openPanel(section) {
  if (!panelView) return;
  if (section) panelView.webContents.send('panel:show-section', section);
  if (!panelOpen) animatePanel(true);
}

function closePanel() {
  if (panelOpen) animatePanel(false);
}

function togglePanel() {
  if (panelOpen) closePanel();
  else openPanel();
}

// --- Stato finestra (per i pulsanti custom e la HUD) ---
function sendWindowState() {
  if (!mainWin || !toolbarView || toolbarView.webContents.isDestroyed()) return;
  toolbarView.webContents.send('window:state-changed', {
    maximized: mainWin.isMaximized(),
    fullscreen: mainWin.isFullScreen()
  });
}

function broadcastSettings() {
  const payload = { ...settings };
  for (const view of [toolbarView, panelView]) {
    if (view && !view.webContents.isDestroyed()) {
      view.webContents.send('settings-changed', payload);
    }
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
  scheduleSave();
  applyZoom();
}

function changeZoom(delta) {
  setZoom(settings.zoom + delta);
}

// --- Aggiornamenti automatici (solo nell'app installata) ---
function sendUpdateState() {
  const payload = { ...updateState, version: app.getVersion(), autoUpdate: settings.autoUpdate };
  if (panelView && !panelView.webContents.isDestroyed()) {
    panelView.webContents.send('update-status', payload);
  }
  if (toolbarView && !toolbarView.webContents.isDestroyed()) {
    toolbarView.webContents.send('update-status', payload);
  }
}

function setupAutoUpdater() {
  if (!autoUpdater) return;
  autoUpdater.on('checking-for-update', () => {
    updateState = { status: 'checking', progress: 0, version: null, error: null };
    sendUpdateState();
  });
  autoUpdater.on('update-available', (info) => {
    const willDownload = autoUpdater.autoDownload || manualCheck;
    updateState = { status: willDownload ? 'available' : 'found', progress: 0, version: info.version, error: null };
    sendUpdateState();
    // Aggiornamenti automatici spenti: scarichiamo solo se l'utente ha chiesto il controllo.
    if (!autoUpdater.autoDownload && manualCheck) {
      autoUpdater.downloadUpdate().catch((e) => handleUpdateError(e));
    }
    manualCheck = false;
  });
  autoUpdater.on('update-not-available', () => {
    manualCheck = false;
    updateState = { status: 'up-to-date', progress: 0, version: null, error: null };
    sendUpdateState();
  });
  autoUpdater.on('download-progress', (p) => {
    updateState = { status: 'downloading', progress: Math.round(p.percent || 0), version: updateState.version, error: null };
    sendUpdateState();
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateState = { status: 'downloaded', progress: 100, version: info.version, error: null };
    sendUpdateState();
  });
  autoUpdater.on('error', (err) => {
    manualCheck = false;
    handleUpdateError(err);
  });
}

function handleUpdateError(err) {
  updateState = { status: 'error', progress: 0, version: null, error: String((err && err.message) || err) };
  sendUpdateState();
}

// Allinea electron-updater al toggle "Aggiornamenti automatici".
function applyUpdaterSettings() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = settings.autoUpdate;
  autoUpdater.autoInstallOnAppQuit = settings.autoUpdate;
}

function checkForUpdates(userInitiated) {
  if (!autoUpdater) {
    updateState = { status: 'unavailable', progress: 0, version: null, error: 'Aggiornamenti attivi solo nella versione installata.' };
    sendUpdateState();
    return;
  }
  manualCheck = !!userInitiated;
  try {
    const p = autoUpdater.checkForUpdates();
    if (p && typeof p.catch === 'function') {
      p.catch((e) => { manualCheck = false; handleUpdateError(e); });
    }
  } catch (e) {
    manualCheck = false;
    handleUpdateError(e);
  }
  if (userInitiated) log('Controllo aggiornamenti richiesto dall\u2019utente');
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Ricarica', accelerator: 'CommandOrControl+R', click: () => { if (contentView) contentView.webContents.reload(); } },
        { label: 'Impostazioni…', accelerator: 'CommandOrControl+,', click: () => openPanel('impostazioni') },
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
        { label: 'Schermo intero', accelerator: 'F11', click: () => { if (mainWin) { mainWin.setFullScreen(!mainWin.isFullScreen()); sendWindowState(); } } }
      ]
    },
    {
      label: 'Aiuto',
      submenu: [
        { label: 'Controlla aggiornamenti', click: () => { openPanel('aggiornamenti'); checkForUpdates(true); } },
        {
          label: 'Informazioni su Moses',
          click: () => {
            dialog.showMessageBox(mainWin, {
              type: 'info',
              title: 'Moses',
              message: 'Moses ' + app.getVersion() + ' — shell desktop per Muse',
              detail: 'Questa app carica l\u2019app web di Muse (muse.ai) in una finestra personalizzabile. Accedi con il tuo account Muse: la shell non salva credenziali e non modifica la chat web.'
            });
          }
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// La posizione salvata vale solo se la finestra resta visibile su uno schermo
// collegato (es. dopo aver staccato un monitor non deve finire fuori vista).
function savedPositionIsVisible(w) {
  if (!Number.isFinite(w.x) || !Number.isFinite(w.y)) return false;
  try {
    return screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      return w.x + 100 < a.x + a.width && w.x + 100 > a.x && w.y >= a.y - 10 && w.y + 100 < a.y + a.height;
    });
  } catch (_) {
    return false;
  }
}

function createMainWindow() {
  const w = settings.window || {};
  const pos = savedPositionIsVisible(w) ? { x: w.x, y: w.y } : {};
  mainWin = new BrowserWindow({
    width: Number.isFinite(w.width) ? w.width : 1280,
    height: Number.isFinite(w.height) ? w.height : 860,
    ...pos,
    minWidth: 800,
    minHeight: 600,
    title: 'Moses',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    frame: false,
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
  toolbarView.webContents.on('did-finish-load', () => { log('HUD caricata'); slog('toolbar loaded'); sendWindowState(); });
  toolbarView.webContents.on('did-fail-load', (_e, code, desc) => { console.error('[Moses] HUD non caricata:', code, desc); });

  contentView = new WebContentsView({
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  mainWin.contentView.addChildView(contentView);
  contentView.webContents.loadURL(MUSE_URL);
  contentView.webContents.setZoomFactor(settings.zoom);
  contentView.webContents.on('did-finish-load', () => { log('muse.ai caricata'); slog('content loaded'); });
  contentView.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (isMain) console.warn('[Moses] muse.ai non raggiungibile in questo ambiente:', code, desc);
  });

  // Pannello laterale (nascosto, larghezza 0 finché non si apre).
  panelView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-panel.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWin.contentView.addChildView(panelView);
  panelView.webContents.loadFile(path.join(__dirname, 'panel.html'));
  panelView.webContents.on('did-finish-load', () => { log('Pannello caricato'); slog('panel loaded'); sendUpdateState(); });
  panelView.webContents.on('did-fail-load', (_e, code, desc) => { console.error('[Moses] Pannello non caricato:', code, desc); });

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
  mainWin.on('maximize', () => { layoutViews(); sendWindowState(); });
  mainWin.on('unmaximize', () => { layoutViews(); sendWindowState(); });
  mainWin.on('enter-full-screen', () => { layoutViews(); sendWindowState(); });
  mainWin.on('leave-full-screen', () => { layoutViews(); sendWindowState(); });
  mainWin.on('close', () => {
    // getNormalBounds: dimensioni "normali" anche se la finestra è ingrandita
    const bounds = mainWin.getNormalBounds();
    settings.window = { ...bounds, maximized: mainWin.isMaximized() };
    flushSave();
  });
  // La finestra principale non carica nessuna pagina (il contenuto sta
  // nelle WebContentsView figlie), quindi 'ready-to-show' potrebbe non
  // scattare mai: la mostriamo subito e ricalcoliamo il layout.
  mainWin.show();
  layoutViews();
  log('Finestra principale pronta');
  slog('main window visible');
  // Timer di sicurezza: se la finestra risultasse ancora nascosta,
  // forziamo la visualizzazione dopo 3 secondi.
  setTimeout(() => {
    if (mainWin && !mainWin.isDestroyed() && !mainWin.isVisible()) {
      mainWin.show();
    }
  }, 3000);

  // Controllo aggiornamenti all'avvio (solo versione installata).
  if (autoUpdater && settings.autoUpdate && settings.checkUpdatesOnStartup) {
    setTimeout(() => checkForUpdates(false), 8000);
  }

  if (SMOKE_TEST) runSmokeTest();
}

function runSmokeTest() {
  slog('smoke test avviato');
  setTimeout(() => {
    slog('toolbar destroyed=' + toolbarView.webContents.isDestroyed());
    slog('panel destroyed=' + panelView.webContents.isDestroyed());
    openPanel('personalizzazione');
    slog('panel opened');
  }, 2500);
  setTimeout(() => {
    slog('panel open=' + panelOpen);
    closePanel();
    slog('panel closed');
  }, 5000);
  setTimeout(() => {
    slog('fine smoke test, uscita');
    app.quit();
    setTimeout(() => process.exit(0), 500);
  }, 7500);
}

// --- IPC ---
ipcMain.handle('settings:get', () => ({ ...settings }));
// Accetta solo le impostazioni previste, con valori nei limiti consentiti.
function sanitizePatch(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  if ('zoom' in patch) out.zoom = clamp(Math.round(Number(patch.zoom) * 100) / 100, 0.8, 2.0);
  if ('hudScale' in patch) out.hudScale = clamp(patch.hudScale, 0.8, 1.5);
  if ('avatarSize' in patch) out.avatarSize = clamp(Math.round(Number(patch.avatarSize)), 40, 120);
  if (patch.theme === 'light' || patch.theme === 'dark') out.theme = patch.theme;
  if (ACCENT_NAMES.includes(patch.accent)) out.accent = patch.accent;
  for (const k of BOOL_KEYS) {
    if (typeof patch[k] === 'boolean') out[k] = patch[k];
  }
  return out;
}

ipcMain.handle('settings:update', (_event, patch) => {
  settings = { ...settings, ...sanitizePatch(patch) };
  scheduleSave();
  applyUpdaterSettings();
  applyZoom();
  layoutViews();
  return { ...settings };
});
ipcMain.handle('app:get-version', () => app.getVersion());
ipcMain.handle('app:get-update-state', () => ({ ...updateState, version: app.getVersion(), autoUpdate: settings.autoUpdate }));
ipcMain.handle('window:is-maximized', () => (mainWin ? mainWin.isMaximized() : false));
ipcMain.handle('window:is-fullscreen', () => (mainWin ? mainWin.isFullScreen() : false));

ipcMain.on('zoom-in', () => changeZoom(0.1));
ipcMain.on('zoom-out', () => changeZoom(-0.1));
ipcMain.on('zoom-reset', () => setZoom(1.0));
ipcMain.on('reload-content', () => { if (contentView) contentView.webContents.reload(); });
ipcMain.on('panel:toggle', () => togglePanel());
ipcMain.on('panel:open', (_e, section) => openPanel(section || 'impostazioni'));
ipcMain.on('panel:close', () => closePanel());
ipcMain.on('open-external', (_e, url) => { if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('updates:check', () => checkForUpdates(true));
ipcMain.on('updates:install', () => {
  if (autoUpdater) {
    try { autoUpdater.quitAndInstall(); } catch (e) { console.error('[Moses] installazione aggiornamento fallita:', e); }
  }
});
ipcMain.on('window:minimize', () => { if (mainWin) mainWin.minimize(); });
ipcMain.on('window:toggle-maximize', () => {
  if (!mainWin) return;
  if (mainWin.isMaximized()) mainWin.unmaximize();
  else mainWin.maximize();
  sendWindowState();
});
ipcMain.on('window:close', () => { if (mainWin) mainWin.close(); });
ipcMain.on('window:toggle-fullscreen', () => {
  if (!mainWin) return;
  mainWin.setFullScreen(!mainWin.isFullScreen());
  sendWindowState();
});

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
    setupAutoUpdater();
    applyUpdaterSettings();
    buildMenu();
    createMainWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });

  app.on('before-quit', () => { flushSave(); });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
