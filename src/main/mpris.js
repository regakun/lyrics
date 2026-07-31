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
    this.initialized = false;
  }

  async init() {
    if (this.initialized) return;
    this.initialized = true;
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
    // Check for youtube-music, chromium, chrome, brave, firefox, edge, opera, vivaldi or active mpris player
    const cmd = `playerctl metadata --format '{{playerName}}===#==={{status}}===#==={{title}}===#==={{artist}}===#==={{album}}===#==={{position}}===#==={{mpris:length}}' 2>/dev/null`;

    exec(cmd, (err, stdout) => {
      if (err || !stdout.trim()) {
        return;
      }

      try {
        const lines = stdout.trim().split('\n');
        
        // Prefer browsers or YouTube Music if multiple players exist
        const keywords = ['youtube', 'chromium', 'chrome', 'brave', 'firefox', 'opera', 'edge', 'vivaldi'];
        let targetLine = lines.find(l => {
          const lower = l.toLowerCase();
          return keywords.some(kw => lower.includes(kw));
        }) || lines[0];

        if (!targetLine) return;

        const parts = targetLine.split('===#===');
        if (parts.length < 7) return;

        const newTrack = {
          player: parts[0] || 'MPRIS',
          status: parts[1] || 'Stopped',
          title: parts[2] || '',
          artist: parts[3] || '',
          album: parts[4] || '',
          position: parts[5] ? Math.round(Number(parts[5]) / 1000) : 0, // convert microseconds to ms
          duration: parts[6] ? Math.round(Number(parts[6]) / 1000000) : 0 // convert microseconds to seconds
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
