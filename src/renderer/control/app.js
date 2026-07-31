// Control Panel Renderer Logic

let currentStore = null;
let currentTrack = null;
let currentLyrics = null;
let latestSearchResult = null;

// DOM Elements
const elTabs = document.querySelectorAll('.nav-item');
const elPanes = document.querySelectorAll('.tab-pane');

const elPlayerBadge = document.getElementById('player-badge');
const elCurrentTitle = document.getElementById('current-title');
const elCurrentArtist = document.getElementById('current-artist');
const elLyricSource = document.getElementById('lyric-source');
const elLyricSynced = document.getElementById('lyric-synced');
const elOffsetValue = document.getElementById('offset-display-value');
const elFullLyricsBox = document.getElementById('full-lyrics-box');

// Offset Buttons
const btnOffsetDownSec = document.getElementById('btn-offset-down-sec');
const btnOffsetDownMs = document.getElementById('btn-offset-down-ms');
const btnOffsetUpMs = document.getElementById('btn-offset-up-ms');
const btnOffsetUpSec = document.getElementById('btn-offset-up-sec');
const btnOffsetReset = document.getElementById('btn-offset-reset');

// Search Elements
const inputSearchTitle = document.getElementById('search-title-input');
const inputSearchArtist = document.getElementById('search-artist-input');
const btnSearch = document.getElementById('btn-search');
const elSearchResultsList = document.getElementById('search-results-list');

// Settings Elements
const inputFontSize = document.getElementById('setting-font-size');
const valFontSize = document.getElementById('val-font-size');
const inputFontFamily = document.getElementById('setting-font-family');

const inputBgColor = document.getElementById('setting-bg-color');
const inputBgOpacity = document.getElementById('setting-bg-opacity');
const valBgOpacity = document.getElementById('val-bg-opacity');

const inputActiveColor1 = document.getElementById('setting-active-color-1');
const inputActiveColor2 = document.getElementById('setting-active-color-2');

const inputInactiveColor = document.getElementById('setting-inactive-color');
const inputInactiveOpacity = document.getElementById('setting-inactive-opacity');
const valInactiveOpacity = document.getElementById('val-inactive-opacity');

const inputGlowColor = document.getElementById('setting-glow-color');
const inputGlowBlur = document.getElementById('setting-glow-blur');
const valGlowBlur = document.getElementById('val-glow-blur');
const inputGlowOpacity = document.getElementById('setting-glow-opacity');
const valGlowOpacity = document.getElementById('val-glow-opacity');

const inputFuriganaColor = document.getElementById('setting-furigana-color');

const inputOneLine = document.getElementById('setting-one-line');
const inputTransparentBg = document.getElementById('setting-transparent-bg');
const inputShowFurigana = document.getElementById('setting-show-furigana');
const inputClickThrough = document.getElementById('setting-click-through');
const inputLockPos = document.getElementById('setting-lock-pos');

// Initialize
async function init() {
  currentStore = await window.api.getStore();
  applyStoreValues(currentStore);

  // Tab switching
  elTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.dataset.tab;
      elTabs.forEach(t => t.classList.remove('active'));
      elPanes.forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(targetId).classList.add('active');
    });
  });

  // Track Update Listeners
  window.api.onTrackUpdate(data => {
    currentTrack = data.track;
    currentLyrics = data.lyrics;
    updateTrackInfo();
  });

  window.api.onStoreUpdated(store => {
    currentStore = store;
    applyStoreValues(store);
  });

  // Query current track state on startup to prevent race conditions
  try {
    const initialData = await window.api.getCurrentTrack();
    if (initialData && initialData.track) {
      currentTrack = initialData.track;
      currentLyrics = initialData.lyrics;
      updateTrackInfo();
    }
  } catch (e) {
    // Ignore
  }

  // Offset Event Handlers
  btnOffsetDownSec.addEventListener('click', () => adjustOffset(-1000));
  btnOffsetDownMs.addEventListener('click', () => adjustOffset(-100));
  btnOffsetUpMs.addEventListener('click', () => adjustOffset(100));
  btnOffsetUpSec.addEventListener('click', () => adjustOffset(1000));
  btnOffsetReset.addEventListener('click', () => setOffset(0));

  // Search Event Handler
  btnSearch.addEventListener('click', handleSearch);

  // Settings Handlers
  inputFontSize.addEventListener('input', e => {
    valFontSize.textContent = `${e.target.value}px`;
    window.api.updateStore('appearance.fontSize', parseInt(e.target.value, 10));
  });

  inputFontFamily.addEventListener('change', e => {
    window.api.updateStore('appearance.fontFamily', e.target.value);
  });

  inputBgColor.addEventListener('input', e => {
    window.api.updateStore('appearance.bgColor', e.target.value);
  });

  inputBgOpacity.addEventListener('input', e => {
    valBgOpacity.textContent = `${e.target.value}%`;
    window.api.updateStore('appearance.bgOpacity', parseFloat(e.target.value) / 100);
  });

  inputActiveColor1.addEventListener('input', e => {
    window.api.updateStore('appearance.activeColor1', e.target.value);
  });

  inputActiveColor2.addEventListener('input', e => {
    window.api.updateStore('appearance.activeColor2', e.target.value);
  });

  inputInactiveColor.addEventListener('input', e => {
    window.api.updateStore('appearance.inactiveColor', e.target.value);
  });

  inputInactiveOpacity.addEventListener('input', e => {
    valInactiveOpacity.textContent = `${e.target.value}%`;
    window.api.updateStore('appearance.inactiveOpacity', parseFloat(e.target.value) / 100);
  });

  inputGlowColor.addEventListener('input', e => {
    window.api.updateStore('appearance.glowColor', e.target.value);
  });

  inputGlowBlur.addEventListener('input', e => {
    valGlowBlur.textContent = `${e.target.value}px`;
    window.api.updateStore('appearance.glowBlur', parseInt(e.target.value, 10));
  });

  inputGlowOpacity.addEventListener('input', e => {
    valGlowOpacity.textContent = `${e.target.value}%`;
    window.api.updateStore('appearance.glowOpacity', parseFloat(e.target.value) / 100);
  });

  inputFuriganaColor.addEventListener('input', e => {
    window.api.updateStore('appearance.furiganaColor', e.target.value);
  });

  inputOneLine.addEventListener('change', e => {
    window.api.updateStore('appearance.oneLineMode', e.target.checked);
  });

  inputTransparentBg.addEventListener('change', e => {
    window.api.updateStore('appearance.transparentBg', e.target.checked);
  });

  inputShowFurigana.addEventListener('change', e => {
    window.api.updateStore('lyrics.showFurigana', e.target.checked);
  });

  inputClickThrough.addEventListener('change', e => {
    window.api.toggleClickThrough(e.target.checked);
  });

  inputLockPos.addEventListener('change', e => {
    window.api.toggleLock(e.target.checked);
  });

  inputSearchTitle.addEventListener('input', () => {
    inputSearchTitle.dataset.autoPrefilled = 'false';
  });
  inputSearchArtist.addEventListener('input', () => {
    inputSearchArtist.dataset.autoPrefilled = 'false';
  });
}

function applyStoreValues(store) {
  if (!store) return;

  const lyr = store.lyrics || {};
  const win = store.window || {};
  const app = store.appearance || {};

  // Offset display
  const offsetSec = ((lyr.offsetMs || 0) / 1000).toFixed(1);
  elOffsetValue.textContent = `${offsetSec > 0 ? '+' : ''}${offsetSec}s`;

  // Settings controls
  if (app.fontSize) {
    inputFontSize.value = app.fontSize;
    valFontSize.textContent = `${app.fontSize}px`;
  }

  if (app.fontFamily) {
    inputFontFamily.value = app.fontFamily;
  }

  // Background
  inputBgColor.value = app.bgColor || '#0f172a';
  const bgOpacityPct = Math.round((app.bgOpacity !== undefined ? app.bgOpacity : 0.75) * 100);
  inputBgOpacity.value = bgOpacityPct;
  valBgOpacity.textContent = `${bgOpacityPct}%`;

  // Active Gradient
  inputActiveColor1.value = app.activeColor1 || '#00f2fe';
  inputActiveColor2.value = app.activeColor2 || '#4facfe';

  // Inactive Text
  inputInactiveColor.value = app.inactiveColor || '#ffffff';
  const inactiveOpacityPct = Math.round((app.inactiveOpacity !== undefined ? app.inactiveOpacity : 0.5) * 100);
  inputInactiveOpacity.value = inactiveOpacityPct;
  valInactiveOpacity.textContent = `${inactiveOpacityPct}%`;

  // Glow
  inputGlowColor.value = app.glowColor || '#00f2fe';
  
  const glowBlur = app.glowBlur !== undefined ? app.glowBlur : 12;
  inputGlowBlur.value = glowBlur;
  valGlowBlur.textContent = `${glowBlur}px`;

  const glowOpacityPct = Math.round((app.glowOpacity !== undefined ? app.glowOpacity : 0.45) * 100);
  inputGlowOpacity.value = glowOpacityPct;
  valGlowOpacity.textContent = `${glowOpacityPct}%`;

  // Furigana
  inputFuriganaColor.value = app.furiganaColor || '#38bdf8';

  inputOneLine.checked = Boolean(app.oneLineMode);
  inputTransparentBg.checked = Boolean(app.transparentBg);
  inputShowFurigana.checked = lyr.showFurigana !== false;
  inputClickThrough.checked = Boolean(win.clickThrough);
  inputLockPos.checked = Boolean(win.locked);
}

function adjustOffset(deltaMs) {
  const curr = currentStore?.lyrics?.offsetMs || 0;
  setOffset(curr + deltaMs);
}

async function setOffset(newMs) {
  await window.api.updateStore('lyrics.offsetMs', newMs);
}

function updateTrackInfo() {
  if (currentTrack && currentTrack.title) {
    elPlayerBadge.textContent = currentTrack.player || 'MPRIS';
    elCurrentTitle.textContent = currentTrack.title;
    elCurrentArtist.textContent = currentTrack.artist || 'Unknown Artist';

    // Prefill search inputs on track change if they haven't been edited manually
    if (!inputSearchTitle.value || inputSearchTitle.dataset.autoPrefilled === 'true') {
      inputSearchTitle.value = currentTrack.title;
      inputSearchTitle.dataset.autoPrefilled = 'true';
    }
    if (!inputSearchArtist.value || inputSearchArtist.dataset.autoPrefilled === 'true') {
      inputSearchArtist.value = currentTrack.artist || '';
      inputSearchArtist.dataset.autoPrefilled = 'true';
    }
  } else {
    elPlayerBadge.textContent = 'MPRIS';
    elCurrentTitle.textContent = 'No Track Playing';
    elCurrentArtist.textContent = 'Connect YouTube Music or playing media';
  }

  if (currentLyrics) {
    elLyricSource.textContent = currentLyrics.source || 'Unknown';
    elLyricSynced.textContent = currentLyrics.synced ? 'Yes (LRC)' : 'No (Plain Text)';

    if (currentLyrics.parsed && currentLyrics.parsed.length > 0) {
      elFullLyricsBox.innerHTML = currentLyrics.parsed
        .map(line => `<div>[${formatTimeMs(line.time)}] ${line.text}</div>`)
        .join('');
    } else {
      elFullLyricsBox.innerHTML = `<p class="placeholder-text">No lyric lines available.</p>`;
    }
  } else {
    elLyricSource.textContent = 'None';
    elLyricSynced.textContent = 'No';
    elFullLyricsBox.innerHTML = `<p class="placeholder-text">Lyrics will appear here when a track is playing...</p>`;
  }
}

function formatTimeMs(ms) {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

async function handleSearch() {
  const title = inputSearchTitle.value.trim();
  const artist = inputSearchArtist.value.trim();

  if (!title) {
    alert('Please enter a song title to search.');
    return;
  }

  elSearchResultsList.innerHTML = `<p class="placeholder-text">Searching lyrics databases...</p>`;

  try {
    const result = await window.api.searchLyrics(title, artist, 0);
    if (result && (result.parsed?.length > 0 || result.raw)) {
      latestSearchResult = result;
      elSearchResultsList.innerHTML = `
        <div class="card" style="background:#0b0f19; gap: 8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
            <h4 style="margin:0; text-align:left; font-size:14px; font-weight:600;">${result.trackName || title} — ${result.artistName || artist}</h4>
            <button id="btn-apply-lyrics" class="btn btn-primary" style="padding: 6px 12px; font-size: 11px; white-space: nowrap;">
              Use These Lyrics
            </button>
          </div>
          <p class="subtext" style="margin:0;">Source: ${result.source} | Synced: ${result.synced ? 'Yes' : 'No'}</p>
          <div class="lyrics-scroll-box" style="margin-top:10px;">
            ${result.parsed.map(l => `<div>[${formatTimeMs(l.time)}] ${l.text}</div>`).join('')}
          </div>
        </div>
      `;

      document.getElementById('btn-apply-lyrics').addEventListener('click', handleApplyLyrics);
    } else {
      elSearchResultsList.innerHTML = `<p class="placeholder-text">No lyrics found for "${title}".</p>`;
    }
  } catch (e) {
    elSearchResultsList.innerHTML = `<p class="placeholder-text" style="color:#ef4444;">Search failed: ${e.message}</p>`;
  }
}

async function handleApplyLyrics() {
  if (!currentTrack || !currentTrack.title) {
    alert('No track is currently playing. Please start playing a song first.');
    return;
  }

  if (!latestSearchResult) return;

  try {
    const success = await window.api.applyLyrics(latestSearchResult);
    if (success) {
      alert(`Applied lyrics to "${currentTrack.title}"!`);
    } else {
      alert('Failed to apply lyrics.');
    }
  } catch (e) {
    alert('Error applying lyrics: ' + e.message);
  }
}

document.addEventListener('DOMContentLoaded', init);
