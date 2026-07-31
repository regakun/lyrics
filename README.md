# Linux Floating Lyrics for YouTube Music (LyricsX-inspired)

A modern, high-performance Linux desktop floating lyrics application auto-recognizing songs playing from **YouTube Music** (and standard Linux MPRIS media players).

![Linux Floating Lyrics](https://img.shields.io/badge/Platform-Linux-orange.svg)
![Electron](https://img.shields.io/badge/Framework-Electron-blue.svg)
![License](https://img.shields.io/badge/License-MIT-green.svg)

---

## Key Features

- :musical_note: **Auto-Recognition**: Automatically tracks song changes and playback position from YouTube Music playing in Chrome, Brave, Firefox, Edge, or dedicated YouTube Music desktop clients via Linux **MPRIS2 D-Bus**.
- :globe_with_meridians: **Local Web Bridge**: Built-in HTTP/WebSocket bridge (`http://127.0.0.1:16123`) allowing web extensions or browser userscripts to report YouTube Music playback status directly.
- :zap: **Multi-Source Lyric Engine**: Fetches synchronized `.lrc` lyrics from **LRCLIB** (free open-source lyrics API) and **NetEase Cloud Music**, with offline disk caching and plain-text fallback.
- :font: **Japanese Furigana (ルビ表示)**: Automatic Kanji-to-Hiragana Furigana annotations rendered using HTML `<ruby>` elements above Japanese text, plus support for pre-annotated LRC notation `漢字(かんじ)`.
- :art: **Floating Desktop Overlay**:
  - Transparent, always-on-top, borderless floating overlay window with glassmorphism aesthetics.
  - Active line gradient glow (`#00f2fe` → `#4facfe`) and smooth animated lyric transitions.
  - **Click-Through Mode**: Click through the lyrics window onto underlying applications.
  - **Position Lock**: Prevent accidental dragging while working.
- :control_knobs: **Control Panel & Fine-Tuner**:
  - Live millisecond offset fine-tuner (`-1s`, `-0.1s`, `+0.1s`, `+1s`).
  - Manual lyrics search engine.
  - Customizable font sizes and window colors.
  - System Tray integration.

---

## Project Structure

```
lyrics/
├── package.json               # Node.js dependencies and build scripts
├── src/
│   ├── main/
│   │   ├── index.js           # Electron main process & tray menu
│   │   ├── mpris.js           # Linux MPRIS D-Bus auto-recognition listener
│   │   ├── lyricsEngine.js    # LRCLIB & NetEase LRC lyric engine & cache
│   │   ├── httpBridge.js      # Local REST/WebSocket bridge (port 16123)
│   │   ├── store.js           # Configuration and cache store
│   │   └── preload.js         # IPC security bridge
│   └── renderer/
│       ├── floating/          # Transparent Floating Overlay UI
│       │   ├── index.html
│       │   ├── style.css
│       │   └── app.js
│       └── control/           # Settings & Control Panel UI
│           ├── index.html
│           ├── style.css
│           └── app.js
└── browser-extension/
    └── ytm-bridge.user.js     # Tampermonkey userscript for YouTube Music fallback
```

---

## Getting Started

### Requirements
- Node.js (v18+) & `npm`
- Linux OS (Ubuntu, Fedora, Arch Linux, Debian, etc.) with `playerctl` installed (`sudo apt install playerctl` or `sudo dnf install playerctl`)

### Development & Execution

```bash
# 1. Install dependencies
npm install

# 2. Run app in development mode
npm run dev

# 3. Start standard Electron app
npm start
```

### Packaging for Linux (.AppImage / .deb)

```bash
# Build Linux AppImage / deb executable packages
npm run build
```

---

## Optional: Browser Tampermonkey Userscript

If your browser disables MPRIS permissions, you can install the included userscript `browser-extension/ytm-bridge.user.js` in Tampermonkey / Violentmonkey on `https://music.youtube.com/*`. It automatically sends playback status to `http://127.0.0.1:16123/ytm/update`.

---

## License

MIT License. Inspired by [LyricsX](https://github.com/ddddxxx/LyricsX).