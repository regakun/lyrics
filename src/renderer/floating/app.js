// Floating Lyrics Renderer Logic

let currentLyrics = null;
let currentTrack = null;
let currentStore = null;
let activeLineIndex = -1;
let animFrameId = null;

let lastPositionMs = 0;
let lastUpdateTimestamp = 0;
let isPlaying = false;

// DOM Elements
const elTrackInfo = document.getElementById('track-title-info');
const elLinePrev = document.getElementById('line-prev');
const elLineActive = document.getElementById('line-active');
const elLineNext = document.getElementById('line-next');
const elOffsetBadge = document.getElementById('offset-badge');
const elBtnOffsetMinus = document.getElementById('btn-offset-minus');
const elBtnOffsetPlus = document.getElementById('btn-offset-plus');
const elBtnLock = document.getElementById('btn-lock');
const elBtnSettings = document.getElementById('btn-settings');
const elContainer = document.getElementById('app');

// Initialize
async function init() {
  currentStore = await window.api.getStore();
  applyStoreSettings(currentStore);

  // Set up IPC Listeners
  window.api.onTrackUpdate(data => {
    currentTrack = data.track;
    currentLyrics = data.lyrics;
    updateTrackHeader();
    resetActiveLine();
  });

  window.api.onPositionUpdate(track => {
    currentTrack = track;
    lastPositionMs = track.position || 0;
    lastUpdateTimestamp = performance.now();
    isPlaying = track.status === 'Playing';
  });

  window.api.onStoreUpdated(store => {
    currentStore = store;
    applyStoreSettings(store);
  });

  // Query current track state on startup to prevent race conditions
  try {
    const initialData = await window.api.getCurrentTrack();
    if (initialData && initialData.track) {
      currentTrack = initialData.track;
      currentLyrics = initialData.lyrics;
      updateTrackHeader();
      resetActiveLine();

      // Update playback position
      lastPositionMs = currentTrack.position || 0;
      lastUpdateTimestamp = performance.now();
      isPlaying = currentTrack.status === 'Playing';
    }
  } catch (e) {
    // Ignore
  }

  // Action Buttons
  elBtnOffsetMinus.addEventListener('click', async () => {
    const currOffset = currentStore?.lyrics?.offsetMs || 0;
    const newOffset = currOffset - 500;
    await window.api.updateStore('lyrics.offsetMs', newOffset);
  });

  elBtnOffsetPlus.addEventListener('click', async () => {
    const currOffset = currentStore?.lyrics?.offsetMs || 0;
    const newOffset = currOffset + 500;
    await window.api.updateStore('lyrics.offsetMs', newOffset);
  });

  elBtnLock.addEventListener('click', async () => {
    const currLocked = currentStore?.window?.locked || false;
    await window.api.toggleLock(!currLocked);
  });

  elBtnSettings.addEventListener('click', () => {
    window.api.openControlPanel();
  });

  // Setup Window Drag & Resize Handlers
  setupWindowControls();

  // Start Animation Loop
  startAnimationLoop();
}

function setupWindowControls() {
  const elDragHandle = document.getElementById('drag-handle');
  const elResizeHandle = document.getElementById('resize-handle');

  let isDragging = false;
  let dragScreenX = 0;
  let dragScreenY = 0;

  if (elDragHandle) {
    elDragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('.control-actions')) return;
      if (currentStore?.window?.locked) return;
      isDragging = true;
      dragScreenX = e.screenX;
      dragScreenY = e.screenY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const deltaX = e.screenX - dragScreenX;
      const deltaY = e.screenY - dragScreenY;
      dragScreenX = e.screenX;
      dragScreenY = e.screenY;
      if (deltaX !== 0 || deltaY !== 0) {
        window.api.moveWindow(deltaX, deltaY);
      }
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
    });
  }

  let isResizing = false;
  let startX = 0;
  let startY = 0;
  let startW = 0;
  let startH = 0;

  if (elResizeHandle) {
    elResizeHandle.addEventListener('mousedown', (e) => {
      if (currentStore?.window?.locked) return;
      isResizing = true;
      startX = e.clientX;
      startY = e.clientY;
      startW = window.innerWidth;
      startH = window.innerHeight;
      e.preventDefault();
      e.stopPropagation();
    });

    window.addEventListener('mousemove', (e) => {
      if (!isResizing) return;
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;
      const newW = startW + deltaX;
      const newH = startH + deltaY;
      window.api.resizeWindow(newW, newH);
    });

    window.addEventListener('mouseup', () => {
      isResizing = false;
    });
  }
}

function hexToRgba(hex, opacity) {
  if (!hex) return 'transparent';
  let cleanHex = hex.replace('#', '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex[0] + cleanHex[0] + cleanHex[1] + cleanHex[1] + cleanHex[2] + cleanHex[2];
  }
  const r = parseInt(cleanHex.slice(0, 2), 16);
  const g = parseInt(cleanHex.slice(2, 4), 16);
  const b = parseInt(cleanHex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

function applyStoreSettings(store) {
  if (!store) return;

  const app = store.appearance || {};
  const win = store.window || {};
  const lyr = store.lyrics || {};

  const root = document.documentElement;

  // Custom Font Size & Colors
  if (app.fontSize) {
    elLineActive.style.fontSize = `${app.fontSize}px`;
    elLinePrev.style.fontSize = `${Math.round(app.fontSize * 0.65)}px`;
    elLineNext.style.fontSize = `${Math.round(app.fontSize * 0.65)}px`;
  }

  if (app.fontFamily) {
    root.style.setProperty('--font-family', app.fontFamily);
  }

  // Background
  const bgColor = app.bgColor || '#0f172a';
  const bgOpacity = app.bgOpacity !== undefined ? app.bgOpacity : 0.75;
  root.style.setProperty('--bg-color', hexToRgba(bgColor, bgOpacity));

  // Active Gradient
  root.style.setProperty('--active-color-1', app.activeColor1 || '#00f2fe');
  root.style.setProperty('--active-color-2', app.activeColor2 || '#4facfe');

  // Inactive Text
  const inactiveColor = app.inactiveColor || '#ffffff';
  const inactiveOpacity = app.inactiveOpacity !== undefined ? app.inactiveOpacity : 0.5;
  root.style.setProperty('--inactive-color', hexToRgba(inactiveColor, inactiveOpacity));

  // Glow
  const glowColor = app.glowColor || '#00f2fe';
  const glowBlur = app.glowBlur !== undefined ? app.glowBlur : 12;
  const glowOpacity = app.glowOpacity !== undefined ? app.glowOpacity : 0.45;
  root.style.setProperty('--glow-blur', `${glowBlur}px`);
  root.style.setProperty('--glow-color', hexToRgba(glowColor, glowOpacity));

  // Furigana
  root.style.setProperty('--furigana-color', app.furiganaColor || '#38bdf8');

  // Transparent Background Mode
  if (app.transparentBg) {
    elContainer.classList.add('is-transparent-bg');
  } else {
    elContainer.classList.remove('is-transparent-bg');
  }

  // One-Line Mode
  if (app.oneLineMode) {
    elContainer.classList.add('is-one-line');
  } else {
    elContainer.classList.remove('is-one-line');
  }

  // Offset badge
  const offsetSec = (lyr.offsetMs || 0) / 1000;
  elOffsetBadge.textContent = `${offsetSec > 0 ? '+' : ''}${offsetSec}s`;

  // Lock visual state
  if (win.locked) {
    elContainer.classList.add('is-locked');
  } else {
    elContainer.classList.remove('is-locked');
  }
}

function updateTrackHeader() {
  if (currentTrack && currentTrack.title) {
    elTrackInfo.textContent = `${currentTrack.title} — ${currentTrack.artist || 'Unknown Artist'}`;
  } else {
    elTrackInfo.textContent = 'Waiting for YouTube Music...';
  }
}

function resetActiveLine() {
  activeLineIndex = -1;
  renderLyricLines();
}

function getCurrentPlaybackTimeMs() {
  if (!isPlaying) return lastPositionMs;
  const now = performance.now();
  const elapsed = now - lastUpdateTimestamp;
  const offset = currentStore?.lyrics?.offsetMs || 0;
  return lastPositionMs + elapsed + offset;
}

function startAnimationLoop() {
  function loop() {
    if (currentLyrics && currentLyrics.parsed && currentLyrics.parsed.length > 0) {
      const currentMs = getCurrentPlaybackTimeMs();
      const lines = currentLyrics.parsed;

      let matchedIndex = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].time <= currentMs) {
          matchedIndex = i;
        } else {
          break;
        }
      }

      if (matchedIndex !== activeLineIndex) {
        activeLineIndex = matchedIndex;
        renderLyricLines();
      }
    }

    animFrameId = requestAnimationFrame(loop);
  }

  loop();
}

function renderLyricLines() {
  if (!currentLyrics || !currentLyrics.parsed || currentLyrics.parsed.length === 0) {
    elLinePrev.textContent = '';
    elLineActive.textContent = currentTrack?.title ? `No synced lyrics for "${currentTrack.title}"` : 'Waiting for YouTube Music...';
    elLineNext.textContent = '';
    return;
  }

  const lines = currentLyrics.parsed;
  const curr = lines[activeLineIndex];
  const prev = lines[activeLineIndex - 1];
  const next = lines[activeLineIndex + 1];

  setLineElement(elLinePrev, prev);
  setLineElement(elLineActive, curr);
  setLineElement(elLineNext, next);
}

function setLineElement(el, line) {
  if (!el) return;
  if (!line) {
    el.innerHTML = '';
    return;
  }
  const showFurigana = currentStore?.lyrics?.showFurigana !== false;
  if (showFurigana && line.furiganaHtml) {
    el.innerHTML = line.furiganaHtml;
  } else {
    el.textContent = line.text || '';
  }
}

document.addEventListener('DOMContentLoaded', init);
