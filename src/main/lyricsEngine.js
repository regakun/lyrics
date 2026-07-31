const axios = require('axios');
const fs = require('fs');
const path = require('path');
const store = require('./store');
const furigana = require('./furigana');

class LyricsEngine {
  constructor() {
    this.cacheDir = store.getCacheDir();
    this.userAgent = 'LinuxFloatingLyrics/1.0 (https://github.com/regakun/lyrics)';
  }

  /**
   * Parse LRC format string into structured lines:
   * [{ time: 12340, text: 'Hello world' }, ...]
   */
  parseLRC(lrcContent) {
    if (!lrcContent || typeof lrcContent !== 'string') return [];

    const lines = lrcContent.split(/\r?\n/);
    const result = [];
    const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]/g;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Extract all timestamp tags in line (handles multiple timestamp lines like [01:12.30][02:15.40]Some lyrics)
      const matches = [...trimmed.matchAll(timeRegex)];
      const text = trimmed.replace(timeRegex, '').trim();

      if (matches.length > 0) {
        for (const match of matches) {
          const minutes = parseInt(match[1], 10);
          const seconds = parseInt(match[2], 10);
          const msStr = match[3] || '0';
          const ms = msStr.length === 2 ? parseInt(msStr, 10) * 10 : parseInt(msStr.padEnd(3, '0').slice(0, 3), 10);
          const totalMs = (minutes * 60 + seconds) * 1000 + ms;

          result.push({ time: totalMs, text });
        }
      }
    }

    result.sort((a, b) => a.time - b.time);
    return result;
  }

  /**
   * Build cache key from title & artist
   */
  getCacheFileName(title, artist) {
    const safeTitle = (title || 'unknown').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const safeArtist = (artist || 'unknown').toLowerCase().replace(/[^a-z0-9]/g, '_');
    return `${safeTitle}__${safeArtist}.json`;
  }

  /**
   * Read cached lyric if exists
   */
  getCachedLyrics(title, artist) {
    try {
      const fileName = this.getCacheFileName(title, artist);
      const filePath = path.join(this.cacheDir, fileName);
      if (fs.existsSync(filePath)) {
        const data = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(data);
      }
    } catch (e) {
      console.warn('Cache read error:', e.message);
    }
    return null;
  }

  /**
   * Save lyrics to disk cache
   */
  saveCachedLyrics(title, artist, lyricObject) {
    try {
      const fileName = this.getCacheFileName(title, artist);
      const filePath = path.join(this.cacheDir, fileName);
      fs.writeFileSync(filePath, JSON.stringify(lyricObject, null, 2), 'utf8');
    } catch (e) {
      console.warn('Cache write error:', e.message);
    }
  }

  /**
   * Clean track title (strip "(Official Music Video)", "ft.", etc.)
   */
  cleanTrackTitle(title) {
    if (!title) return '';
    return title
      .replace(/[\(\[\{].*?(official|video|audio|remastered|lyric|mv|hd|4k).*?[\)\]\}]/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Fetch lyrics from LRCLIB API
   */
  async fetchFromLRCLIB(title, artist, durationSec = 0) {
    try {
      const cleanTitle = this.cleanTrackTitle(title);
      const cleanArtist = artist ? artist.split(',')[0].trim() : '';

      const params = {
        track_name: cleanTitle,
        artist_name: cleanArtist
      };
      if (durationSec > 0) {
        params.duration = Math.round(durationSec);
      }

      const res = await axios.get('https://lrclib.net/api/get', {
        params,
        headers: { 'User-Agent': this.userAgent },
        timeout: 5000
      });

      if (res.data && (res.data.syncedLyrics || res.data.plainLyrics)) {
        return {
          source: 'LRCLIB',
          synced: Boolean(res.data.syncedLyrics),
          raw: res.data.syncedLyrics || res.data.plainLyrics,
          parsed: this.parseLRC(res.data.syncedLyrics || res.data.plainLyrics),
          trackName: res.data.trackName,
          artistName: res.data.artistName
        };
      }
    } catch (e) {
      // If direct GET 404s, try LRCLIB search
      try {
        const searchRes = await axios.get('https://lrclib.net/api/search', {
          params: { q: `${title} ${artist}` },
          headers: { 'User-Agent': this.userAgent },
          timeout: 5000
        });
        if (searchRes.data && Array.isArray(searchRes.data) && searchRes.data.length > 0) {
          const match = searchRes.data.find(item => item.syncedLyrics) || searchRes.data[0];
          if (match && (match.syncedLyrics || match.plainLyrics)) {
            return {
              source: 'LRCLIB Search',
              synced: Boolean(match.syncedLyrics),
              raw: match.syncedLyrics || match.plainLyrics,
              parsed: this.parseLRC(match.syncedLyrics || match.plainLyrics),
              trackName: match.trackName,
              artistName: match.artistName
            };
          }
        }
      } catch (searchErr) {
        // Silently continue to fallback
      }
    }
    return null;
  }

  /**
   * Fetch lyrics from NetEase Cloud Music API
   */
  async fetchFromNetEase(title, artist) {
    try {
      const query = `${this.cleanTrackTitle(title)} ${artist || ''}`.trim();
      const searchRes = await axios.get('https://music.163.com/api/search/get/web', {
        params: { s: query, type: 1, offset: 0, total: true, limit: 5 },
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
          'Referer': 'https://music.163.com/'
        },
        timeout: 5000
      });

      const songs = searchRes.data?.result?.songs;
      if (songs && songs.length > 0) {
        const songId = songs[0].id;
        const lyricRes = await axios.get('https://music.163.com/api/song/lyric', {
          params: { id: songId, lv: 1, kv: 1, tv: -1 },
          headers: { 'Referer': 'https://music.163.com/' },
          timeout: 5000
        });

        const lrc = lyricRes.data?.lrc?.lyric;
        if (lrc) {
          return {
            source: 'NetEase',
            synced: true,
            raw: lrc,
            parsed: this.parseLRC(lrc),
            trackName: songs[0].name,
            artistName: songs[0].artists?.map(a => a.name).join(', ')
          };
        }
      }
    } catch (e) {
      // Silently ignore NetEase errors
    }
    return null;
  }

  /**
   * Primary method: Get lyrics with auto-recognition & caching
   */
  async getLyrics(title, artist, durationSec = 0) {
    if (!title) return null;

    // Check disk cache first
    const cached = this.getCachedLyrics(title, artist);
    if (cached) {
      return cached;
    }

    // Try LRCLIB
    let lyrics = await this.fetchFromLRCLIB(title, artist, durationSec);

    // If not found or unsynced, try NetEase
    if (!lyrics || !lyrics.synced) {
      const neteaseLyrics = await this.fetchFromNetEase(title, artist);
      if (neteaseLyrics && neteaseLyrics.synced) {
        lyrics = neteaseLyrics;
      }
    }

    // Default empty lyric if none found
    if (!lyrics) {
      lyrics = {
        source: 'None',
        synced: false,
        raw: '',
        parsed: [{ time: 0, text: `No lyrics found for "${title}"` }],
        trackName: title,
        artistName: artist
      };
    }

    // Enrich with Furigana annotations
    if (lyrics && lyrics.parsed && lyrics.parsed.length > 0) {
      lyrics = await this.enrichWithFurigana(lyrics);
    }

    // Cache result
    this.saveCachedLyrics(title, artist, lyrics);
    return lyrics;
  }

  async enrichWithFurigana(lyrics) {
    if (!lyrics || !Array.isArray(lyrics.parsed)) return lyrics;

    const enrichedLines = await Promise.all(
      lyrics.parsed.map(async line => {
        const res = await furigana.processText(line.text);
        return {
          ...line,
          furiganaHtml: res.furiganaHtml
        };
      })
    );

    return {
      ...lyrics,
      parsed: enrichedLines
    };
  }
}

module.exports = new LyricsEngine();
