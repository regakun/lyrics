const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const defaults = {
  window: {
    x: null,
    y: null,
    width: 800,
    height: 160,
    locked: false,
    clickThrough: false,
    visible: true
  },
  appearance: {
    fontSize: 24,
    fontFamily: 'sans-serif',
    activeColor: '#00f2fe',
    inactiveColor: '#a0aec0',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    blurBackground: true,
    transparentBg: false,
    showTwoLines: true,
    alignment: 'center'
  },
  lyrics: {
    offsetMs: 0,
    provider: 'auto', // 'auto', 'lrclib', 'netease'
    autoRecognize: true,
    showFurigana: true
  }
};

class SimpleStore {
  constructor() {
    this.userDataPath = app ? app.getPath('userData') : path.join(process.env.HOME || '.', '.config', 'lyrics-linux');
    this.filePath = path.join(this.userDataPath, 'config.json');
    this.cacheDir = path.join(this.userDataPath, 'cache');
    this.data = this.loadData();
    this.ensureDirs();
  }

  ensureDirs() {
    try {
      if (!fs.existsSync(this.userDataPath)) {
        fs.mkdirSync(this.userDataPath, { recursive: true });
      }
      if (!fs.existsSync(this.cacheDir)) {
        fs.mkdirSync(this.cacheDir, { recursive: true });
      }
    } catch (e) {
      console.error('Failed to create storage directories:', e);
    }
  }

  loadData() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        return { ...defaults, ...JSON.parse(raw) };
      }
    } catch (e) {
      console.error('Failed to load store data:', e);
    }
    return { ...defaults };
  }

  save() {
    try {
      this.ensureDirs();
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (e) {
      console.error('Failed to save store data:', e);
    }
  }

  get(key) {
    const keys = key.split('.');
    let curr = this.data;
    for (const k of keys) {
      if (curr && typeof curr === 'object' && k in curr) {
        curr = curr[k];
      } else {
        return undefined;
      }
    }
    return curr;
  }

  set(key, value) {
    const keys = key.split('.');
    let curr = this.data;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (!(k in curr) || typeof curr[k] !== 'object') {
        curr[k] = {};
      }
      curr = curr[k];
    }
    curr[keys[keys.length - 1]] = value;
    this.save();
  }

  getCacheDir() {
    return this.cacheDir;
  }
}

module.exports = new SimpleStore();
