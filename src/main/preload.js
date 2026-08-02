const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getStore: () => ipcRenderer.invoke('get-store'),
  updateStore: (key, value) => ipcRenderer.invoke('update-store', { key, value }),
  toggleClickThrough: val => ipcRenderer.invoke('toggle-click-through', val),
  toggleLock: val => ipcRenderer.invoke('toggle-lock', val),
  setIgnoreMouse: ignore => ipcRenderer.invoke('set-ignore-mouse', ignore),
  searchLyrics: (title, artist, duration) => ipcRenderer.invoke('search-lyrics', { title, artist, duration }),
  applyLyrics: (lyrics) => ipcRenderer.invoke('apply-lyrics', lyrics),
  searchLyricsCandidates: (title, artist) => ipcRenderer.invoke('search-lyrics-candidates', { title, artist }),
  previewLyricsCandidate: (candidate) => ipcRenderer.invoke('preview-lyrics-candidate', { candidate }),
  applyLyricsCandidate: (candidate) => ipcRenderer.invoke('apply-lyrics-candidate', { candidate }),
  getCurrentTrack: () => ipcRenderer.invoke('get-current-track'),
  openControlPanel: () => ipcRenderer.invoke('open-control'),
  moveWindow: (deltaX, deltaY) => ipcRenderer.invoke('move-window', { deltaX, deltaY }),
  resizeWindow: (width, height) => ipcRenderer.invoke('resize-window', { width, height }),

  onTrackUpdate: callback => {
    ipcRenderer.on('track-update', (event, data) => callback(data));
  },
  onPositionUpdate: callback => {
    ipcRenderer.on('position-update', (event, data) => callback(data));
  },
  onStoreUpdated: callback => {
    ipcRenderer.on('store-updated', (event, data) => callback(data));
  }
});
