const EventEmitter = require('events');
const { exec } = require('child_process');

class MPRISMonitor extends EventEmitter {
  constructor() {
    super();
    this.currentTrack = {
      title: '',
      artist: '',
      album: '',
      duration: 0,
      position: 0,
      status: 'Stopped',
      player: ''
    };
    this.bus = null;
    this.pollInterval = null;
    this.init();
  }

  async init() {
    try {
      const dbus = require('dbus-next');
      this.bus = dbus.sessionBus();
      this.startDBusMonitor();
    } catch (e) {
      console.warn('dbus-next native binding not available or error, falling back to playerctl CLI polling:', e.message);
      this.startPlayerctlFallback();
    }
  }

  startDBusMonitor() {
    if (!this.bus) return;
    
    // Poll playerctl / dbus active players every 1 second for smooth cross-platform Linux playback tracking
    this.startPlayerctlFallback();
  }

  startPlayerctlFallback() {
    if (this.pollInterval) clearInterval(this.pollInterval);

    // Initial check
    this.checkPlayerctlStatus();

    // Poll every 1000ms
    this.pollInterval = setInterval(() => {
      this.checkPlayerctlStatus();
    }, 1000);
  }

  checkPlayerctlStatus() {
    // Check for youtube-music, chromium, firefox, brave, or active mpris player
    const cmd = `playerctl metadata --format '{"player":"{{playerName}}","status":"{{status}}","title":"{{title}}","artist":"{{artist}}","album":"{{album}}","position":{{position}},"length":{{mpris:length}}}' 2>/dev/null`;

    exec(cmd, (err, stdout) => {
      if (err || !stdout.trim()) {
        return;
      }

      try {
        const lines = stdout.trim().split('\n');
        // Prefer YouTube Music or Chromium if multiple players exist
        let rawJson = lines.find(l => l.toLowerCase().includes('youtube') || l.toLowerCase().includes('chromium')) || lines[0];
        const data = JSON.parse(rawJson);

        const newTrack = {
          title: data.title || '',
          artist: data.artist || '',
          album: data.album || '',
          duration: data.length ? Math.round(data.length / 1000000) : 0, // convert microseconds to seconds
          position: data.position ? Math.round(data.position / 1000) : 0, // convert microseconds to ms
          status: data.status || 'Stopped',
          player: data.player || 'MPRIS'
        };

        const changed =
          newTrack.title !== this.currentTrack.title ||
          newTrack.artist !== this.currentTrack.artist ||
          newTrack.status !== this.currentTrack.status;

        this.currentTrack = newTrack;

        if (changed) {
          this.emit('track-changed', this.currentTrack);
        }
        this.emit('position-update', this.currentTrack);
      } catch (e) {
        // Parse error ignore
      }
    });
  }

  updateFromBridge(data) {
    // Bridge update from local WebSocket/HTTP (YouTube Music web extension or tampermonkey)
    if (!data || !data.title) return;

    const newTrack = {
      title: data.title,
      artist: data.artist || '',
      album: data.album || '',
      duration: data.duration || 0,
      position: data.position || 0, // in ms
      status: data.status || 'Playing',
      player: 'YouTube Music Web Bridge'
    };

    const changed =
      newTrack.title !== this.currentTrack.title ||
      newTrack.artist !== this.currentTrack.artist ||
      newTrack.status !== this.currentTrack.status;

    this.currentTrack = newTrack;

    if (changed) {
      this.emit('track-changed', this.currentTrack);
    }
    this.emit('position-update', this.currentTrack);
  }

  destroy() {
    if (this.pollInterval) clearInterval(this.pollInterval);
  }
}

module.exports = new MPRISMonitor();
