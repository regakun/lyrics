const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, screen } = require('electron');
const path = require('path');
const store = require('./store');
const lyricsEngine = require('./lyricsEngine');
const mpris = require('./mpris');
const HTTPBridge = require('./httpBridge');

let floatingWindow = null;
let controlWindow = null;
let tray = null;
let httpBridgeInstance = null;
let currentTrackState = null;
let currentLyrics = null;

// Prevent multiple instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
}

function createFloatingWindow() {
  const winState = store.get('window');

  floatingWindow = new BrowserWindow({
    width: winState.width || 800,
    height: winState.height || 160,
    x: winState.x,
    y: winState.y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    type: 'utility',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  floatingWindow.loadFile(path.join(__dirname, '../renderer/floating/index.html'));

  // Floating window settings
  floatingWindow.setAlwaysOnTop(true, 'screen-saver');
  floatingWindow.setVisibleOnAllWorkspaces(true, { visibleOnAllWorkspaces: true });
  if (winState.clickThrough) {
    floatingWindow.setIgnoreMouseEvents(true, { forward: true });
  }

  floatingWindow.on('moved', () => {
    if (!floatingWindow) return;
    const [x, y] = floatingWindow.getPosition();
    store.set('window.x', x);
    store.set('window.y', y);
  });

  floatingWindow.on('resized', () => {
    if (!floatingWindow) return;
    const [width, height] = floatingWindow.getSize();
    store.set('window.width', width);
    store.set('window.height', height);
  });

  floatingWindow.on('closed', () => {
    floatingWindow = null;
  });
}

function createControlWindow() {
  if (controlWindow) {
    controlWindow.focus();
    return;
  }

  controlWindow = new BrowserWindow({
    width: 900,
    height: 650,
    title: 'Lyrics - Control Panel & Settings',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  controlWindow.loadFile(path.join(__dirname, '../renderer/control/index.html'));

  controlWindow.on('closed', () => {
    controlWindow = null;
  });
}

function createTray() {
  // Simple solid 16x16 icon SVG buffer
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="#00f2fe"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;
  const icon = nativeImage.createFromBuffer(Buffer.from(svg));

  tray = new Tray(icon);
  tray.setToolTip('Linux Floating Lyrics (YouTube Music)');

  updateTrayMenu();
}

function updateTrayMenu() {
  if (!tray) return;

  const isClickThrough = store.get('window.clickThrough');
  const isLocked = store.get('window.locked');
  const isFurigana = store.get('lyrics.showFurigana') !== false;
  const isTransparentBg = store.get('appearance.transparentBg') === true;

  const contextMenu = Menu.buildFromTemplate([
    {
      label: currentTrackState ? `${currentTrackState.title} - ${currentTrackState.artist}` : 'No Track Playing',
      enabled: false
    },
    { type: 'separator' },
    {
      label: '100% Transparent Background',
      type: 'checkbox',
      checked: isTransparentBg,
      click: () => toggleTransparentBg()
    },
    {
      label: 'Japanese Furigana (ルビ表示)',
      type: 'checkbox',
      checked: isFurigana,
      click: () => toggleFurigana()
    },
    {
      label: isClickThrough ? 'Disable Click-Through (Interactive)' : 'Enable Click-Through (Pass-through)',
      type: 'checkbox',
      checked: isClickThrough,
      click: () => toggleClickThrough()
    },
    {
      label: isLocked ? 'Unlock Position' : 'Lock Position',
      type: 'checkbox',
      checked: isLocked,
      click: () => toggleLockPosition()
    },
    { type: 'separator' },
    {
      label: 'Control Panel & Settings',
      click: () => createControlWindow()
    },
    {
      label: 'Quit',
      click: () => app.quit()
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function toggleTransparentBg(forceVal) {
  const current = store.get('appearance.transparentBg') === true;
  const next = forceVal !== undefined ? forceVal : !current;
  store.set('appearance.transparentBg', next);

  const updatedData = store.loadData();
  if (floatingWindow) floatingWindow.webContents.send('store-updated', updatedData);
  if (controlWindow) controlWindow.webContents.send('store-updated', updatedData);
  updateTrayMenu();
}

function toggleFurigana(forceVal) {
  const current = store.get('lyrics.showFurigana') !== false;
  const next = forceVal !== undefined ? forceVal : !current;
  store.set('lyrics.showFurigana', next);

  const updatedData = store.loadData();
  if (floatingWindow) floatingWindow.webContents.send('store-updated', updatedData);
  if (controlWindow) controlWindow.webContents.send('store-updated', updatedData);
  updateTrayMenu();
}

function toggleClickThrough(forceVal) {
  const current = store.get('window.clickThrough');
  const next = forceVal !== undefined ? forceVal : !current;
  store.set('window.clickThrough', next);

  if (floatingWindow) {
    if (next) {
      floatingWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      floatingWindow.setIgnoreMouseEvents(false);
    }
    floatingWindow.webContents.send('store-updated', store.loadData());
  }
  updateTrayMenu();
}

function toggleLockPosition(forceVal) {
  const current = store.get('window.locked');
  const next = forceVal !== undefined ? forceVal : !current;
  store.set('window.locked', next);

  if (floatingWindow) {
    floatingWindow.setMovable(!next);
    floatingWindow.webContents.send('store-updated', store.loadData());
  }
  updateTrayMenu();
}

// Handle IPC Messages
function setupIPC() {
  ipcMain.handle('get-store', () => store.loadData());

  ipcMain.handle('update-store', (event, { key, value }) => {
    store.set(key, value);
    if (floatingWindow) floatingWindow.webContents.send('store-updated', store.loadData());
    if (controlWindow) controlWindow.webContents.send('store-updated', store.loadData());
  });

  ipcMain.handle('toggle-click-through', (event, val) => {
    toggleClickThrough(val);
  });

  ipcMain.handle('toggle-lock', (event, val) => {
    toggleLockPosition(val);
  });

  ipcMain.handle('set-ignore-mouse', (event, ignore) => {
    if (floatingWindow && store.get('window.clickThrough')) {
      floatingWindow.setIgnoreMouseEvents(ignore, { forward: true });
    }
  });

  ipcMain.handle('search-lyrics', async (event, { title, artist, duration }) => {
    return await lyricsEngine.getLyrics(title, artist, duration);
  });

  ipcMain.handle('apply-lyrics', async (event, lyrics) => {
    if (currentTrackState && currentTrackState.title) {
      // Cache this lyric under the current track's name and artist
      lyricsEngine.saveCachedLyrics(currentTrackState.title, currentTrackState.artist, lyrics);

      // Update local state and broadcast
      currentLyrics = lyrics;
      const payload = {
        track: currentTrackState,
        lyrics: currentLyrics
      };

      if (floatingWindow) floatingWindow.webContents.send('track-update', payload);
      if (controlWindow) controlWindow.webContents.send('track-update', payload);
      return true;
    }
    return false;
  });

  ipcMain.handle('search-lyrics-candidates', async (event, { title, artist }) => {
    return await lyricsEngine.searchLyricsCandidates(title, artist);
  });

  ipcMain.handle('preview-lyrics-candidate', async (event, { candidate }) => {
    return await lyricsEngine.getLyricsForCandidate(candidate);
  });

  ipcMain.handle('apply-lyrics-candidate', async (event, { candidate }) => {
    if (currentTrackState && currentTrackState.title) {
      let lyrics = await lyricsEngine.getLyricsForCandidate(candidate);
      if (lyrics) {
        // Process with furigana if needed
        lyrics = await lyricsEngine.enrichWithFurigana(lyrics);

        lyricsEngine.saveCachedLyrics(currentTrackState.title, currentTrackState.artist, lyrics);

        currentLyrics = lyrics;
        const payload = {
          track: currentTrackState,
          lyrics: currentLyrics
        };

        if (floatingWindow) floatingWindow.webContents.send('track-update', payload);
        if (controlWindow) controlWindow.webContents.send('track-update', payload);
        return true;
      }
    }
    return false;
  });

  ipcMain.handle('get-current-track', () => {
    return {
      track: currentTrackState,
      lyrics: currentLyrics
    };
  });

  ipcMain.handle('open-control', () => {
    createControlWindow();
  });

  ipcMain.handle('move-window', (event, { deltaX, deltaY }) => {
    if (!floatingWindow) return;
    const [x, y] = floatingWindow.getPosition();
    floatingWindow.setPosition(x + deltaX, y + deltaY);
  });

  ipcMain.handle('resize-window', (event, { width, height }) => {
    if (!floatingWindow) return;
    const newWidth = Math.max(300, Math.round(width));
    const newHeight = Math.max(80, Math.round(height));
    floatingWindow.setSize(newWidth, newHeight);
  });
}

// App lifecycle
app.whenReady().then(async () => {
  createFloatingWindow();
  createTray();
  setupIPC();

  // Start HTTP Bridge
  httpBridgeInstance = new HTTPBridge(16123);

  // Monitor MPRIS Track changes
  mpris.on('track-changed', async track => {
    currentTrackState = track;
    updateTrayMenu();

    if (track.title) {
      currentLyrics = await lyricsEngine.getLyrics(track.title, track.artist, track.duration);
    } else {
      currentLyrics = null;
    }

    const payload = {
      track: currentTrackState,
      lyrics: currentLyrics
    };

    if (floatingWindow) floatingWindow.webContents.send('track-update', payload);
    if (controlWindow) controlWindow.webContents.send('track-update', payload);
  });

  mpris.on('position-update', track => {
    currentTrackState = track;
    if (floatingWindow) floatingWindow.webContents.send('position-update', track);
    if (controlWindow) controlWindow.webContents.send('position-update', track);
  });

  // Start MPRIS Monitor after listeners are registered to avoid race conditions
  mpris.init();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (mpris) mpris.destroy();
  if (httpBridgeInstance) httpBridgeInstance.destroy();
});
