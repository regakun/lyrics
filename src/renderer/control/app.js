// Control Panel Renderer Logic

let currentStore = null;
let currentTrack = null;
let currentLyrics = null;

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
const inputBgColor = document.getElementById('setting-bg-color');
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

  elSearchResultsList.innerHTML = `<p class="placeholder-text">Searching LRCLIB & NetEase databases...</p>`;

  try {
    const result = await window.api.searchLyrics(title, artist, 0);
    if (result && (result.parsed?.length > 0 || result.raw)) {
      elSearchResultsList.innerHTML = `
        <div class="card" style="background:#0b0f19;">
          <h4>${result.trackName || title} — ${result.artistName || artist}</h4>
          <p class="subtext">Source: ${result.source} | Synced: ${result.synced ? 'Yes' : 'No'}</p>
          <div class="lyrics-scroll-box" style="margin-top:10px;">
            ${result.parsed.map(l => `<div>[${formatTimeMs(l.time)}] ${l.text}</div>`).join('')}
          </div>
        </div>
      `;
    } else {
      elSearchResultsList.innerHTML = `<p class="placeholder-text">No lyrics found for "${title}".</p>`;
    }
  } catch (e) {
    elSearchResultsList.innerHTML = `<p class="placeholder-text" style="color:#ef4444;">Search failed: ${e.message}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', init);
