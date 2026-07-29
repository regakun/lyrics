// ==UserScript==
// @name         YouTube Music Linux Floating Lyrics Bridge
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Sends YouTube Music track metadata and playback position to Linux Floating Lyrics desktop app
// @match        https://music.youtube.com/*
// @grant        GM_xmlhttpRequest
// ==/UserScript==

(function () {
  'use strict';

  const BRIDGE_URL = 'http://127.0.0.1:16123/ytm/update';

  function getPlaybackState() {
    const player = document.querySelector('ytmusic-player-bar');
    if (!player) return null;

    const titleEl = player.querySelector('.title.ytmusic-player-bar');
    const bylineEl = player.querySelector('.byline.ytmusic-player-bar');
    const video = document.querySelector('video');

    if (!titleEl || !video) return null;

    const title = titleEl.textContent ? titleEl.textContent.trim() : '';
    const artist = bylineEl ? bylineEl.textContent.trim().split('•')[0].trim() : '';
    const duration = Math.round(video.duration || 0);
    const position = Math.round((video.currentTime || 0) * 1000); // ms
    const status = video.paused ? 'Paused' : 'Playing';

    return { title, artist, duration, position, status };
  }

  function sendUpdate() {
    const state = getPlaybackState();
    if (!state || !state.title) return;

    if (typeof GM_xmlhttpRequest !== 'undefined') {
      GM_xmlhttpRequest({
        method: 'POST',
        url: BRIDGE_URL,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify(state),
        onerror: () => {}
      });
    } else {
      fetch(BRIDGE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      }).catch(() => {});
    }
  }

  // Poll state every 500ms
  setInterval(sendUpdate, 500);
})();
