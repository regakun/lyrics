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
    const cleanTitle = this.cleanTrackTitle(title);
    const cleanArtist = artist ? artist.split(',')[0].split('feat')[0].split('ft')[0].trim() : '';
    const safeTitle = (cleanTitle || 'unknown').toLowerCase().replace(/[^a-z0-9]/g, '_');
    const safeArtist = (cleanArtist || 'unknown').toLowerCase().replace(/[^a-z0-9]/g, '_');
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
   * Fetch lyrics from KuGou API
   */
  async fetchFromKuGou(title, artist, durationSec = 0) {
    try {
      const cleanTitle = this.cleanTrackTitle(title);
      const cleanArtist = artist ? artist.split(',')[0].split('feat')[0].split('ft')[0].trim() : '';
      const query = `${cleanTitle} ${cleanArtist}`.trim();
      const durationMs = durationSec > 0 ? Math.round(durationSec * 1000) : 0;

      // 1. Search for the song to get the FileHash
      const searchUrl = 'http://songsearch.kugou.com/song_search_v2';
      const searchRes = await axios.get(searchUrl, {
        params: {
          keyword: query,
          page: 1,
          pagesize: 5,
          platform: 'WebFilter',
          userid: '0',
          is_high: '1'
        },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        timeout: 5000
      });

      const lists = searchRes.data?.data?.lists;
      if (!lists || lists.length === 0) return null;

      // Pick the best matched candidate by duration
      let bestSong = lists[0];
      if (durationMs > 0) {
        const matched = lists.find(s => Math.abs((s.Duration || 0) * 1000 - durationMs) < 5000);
        if (matched) bestSong = matched;
      }

      const hash = bestSong.FileHash || bestSong.HQFileHash;
      if (!hash) return null;

      // 2. Query lyrics using the hash
      const lyricSearchUrl = 'http://lyrics.kugou.com/search';
      const lyricSearchRes = await axios.get(lyricSearchUrl, {
        params: {
          ver: 1,
          man: 'yes',
          client: 'pc',
          hash: hash
        },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        timeout: 5000
      });

      const candidates = lyricSearchRes.data?.candidates;
      if (candidates && candidates.length > 0) {
        const bestCandidate = candidates[0];

        // 3. Download the lyric content using id and accesskey
        const downloadUrl = 'http://lyrics.kugou.com/download';
        const downloadRes = await axios.get(downloadUrl, {
          params: {
            ver: 1,
            client: 'pc',
            id: bestCandidate.id,
            accesskey: bestCandidate.accesskey,
            fmt: 'lrc',
            charset: 'utf8'
          },
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          timeout: 5000
        });

        const base64Content = downloadRes.data?.content;
        if (base64Content) {
          const lrc = Buffer.from(base64Content, 'base64').toString('utf8');
          if (lrc && lrc.trim()) {
            return {
              source: 'KuGou',
              synced: lrc.includes('['),
              raw: lrc,
              parsed: this.parseLRC(lrc),
              trackName: bestSong.SongName,
              artistName: bestSong.SingerName
            };
          }
        }
      }
    } catch (e) {
      // Silently ignore KuGou errors
    }
    return null;
  }

  /**
   * Fetch lyrics from Lyrics.ovh API
   */
  async fetchFromLyricsOvh(title, artist) {
    try {
      const cleanTitle = this.cleanTrackTitle(title);
      const cleanArtist = artist ? artist.split(',')[0].split('feat')[0].split('ft')[0].trim() : '';

      const res = await axios.get(`https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`, {
        timeout: 5000
      });
      if (res.data && res.data.lyrics) {
        return {
          source: 'Lyrics.ovh',
          synced: false,
          raw: res.data.lyrics,
          parsed: this.parseLRC(res.data.lyrics),
          trackName: title,
          artistName: artist
        };
      }
    } catch (e) {
      // Silently ignore Lyrics.ovh errors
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

    // If still not found or unsynced, try KuGou
    if (!lyrics || !lyrics.synced) {
      const kugouLyrics = await this.fetchFromKuGou(title, artist, durationSec);
      if (kugouLyrics && (kugouLyrics.synced || !lyrics)) {
        lyrics = kugouLyrics;
      }
    }

    // Last resort: If still absolutely nothing, try Lyrics.ovh for plain text
    if (!lyrics) {
      const ovhLyrics = await this.fetchFromLyricsOvh(title, artist);
      if (ovhLyrics) {
        lyrics = ovhLyrics;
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
  async searchLyricsCandidates(title, artist) {
    const cleanTitle = this.cleanTrackTitle(title);
    const cleanArtist = artist ? artist.split(',')[0].split('feat')[0].split('ft')[0].trim() : '';
    const query = `${cleanTitle} ${cleanArtist}`.trim();
    const candidates = [];

    // 1. Fetch from LRCLIB
    try {
      const lrclibRes = await axios.get('https://lrclib.net/api/search', {
        params: { q: query },
        headers: { 'User-Agent': this.userAgent },
        timeout: 5000
      });
      if (lrclibRes.data && Array.isArray(lrclibRes.data)) {
        lrclibRes.data.slice(0, 5).forEach(item => {
          candidates.push({
            id: `lrclib-${item.id}`,
            title: item.trackName,
            artist: item.artistName,
            album: item.albumName || '',
            duration: item.duration || 0,
            source: 'LRCLIB',
            engineData: {
              type: 'lrclib',
              syncedLyrics: item.syncedLyrics,
              plainLyrics: item.plainLyrics,
              trackName: item.trackName,
              artistName: item.artistName
            }
          });
        });
      }
    } catch (e) {
      // Ignore
    }

    // 2. Fetch from NetEase
    try {
      const neteaseRes = await axios.get('https://music.163.com/api/search/get/web', {
        params: { s: query, type: 1, offset: 0, total: true, limit: 5 },
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36',
          'Referer': 'https://music.163.com/'
        },
        timeout: 5000
      });
      const songs = neteaseRes.data?.result?.songs;
      if (songs && Array.isArray(songs)) {
        songs.forEach(item => {
          candidates.push({
            id: `netease-${item.id}`,
            title: item.name,
            artist: item.artists?.map(a => a.name).join(', ') || '',
            album: item.album?.name || '',
            duration: item.duration ? Math.round(item.duration / 1000) : 0,
            source: 'NetEase',
            engineData: {
              type: 'netease',
              songId: item.id,
              trackName: item.name,
              artistName: item.artists?.map(a => a.name).join(', ') || ''
            }
          });
        });
      }
    } catch (e) {
      // Ignore
    }

    // 3. Fetch from KuGou
    try {
      const kugouRes = await axios.get('http://songsearch.kugou.com/song_search_v2', {
        params: {
          keyword: query,
          page: 1,
          pagesize: 5,
          platform: 'WebFilter',
          userid: '0',
          is_high: '1'
        },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        timeout: 5000
      });
      const lists = kugouRes.data?.data?.lists;
      if (lists && Array.isArray(lists)) {
        lists.forEach(item => {
          candidates.push({
            id: `kugou-${item.FileHash}`,
            title: item.SongName,
            artist: item.SingerName,
            album: item.AlbumName || '',
            duration: item.Duration || 0,
            source: 'KuGou',
            engineData: {
              type: 'kugou',
              hash: item.FileHash || item.HQFileHash,
              trackName: item.SongName,
              artistName: item.SingerName
            }
          });
        });
      }
    } catch (e) {
      // Ignore
    }

    return candidates;
  }

  async getLyricsForCandidate(candidate) {
    if (!candidate || !candidate.engineData) return null;
    const { type } = candidate.engineData;

    try {
      if (type === 'lrclib') {
        const raw = candidate.engineData.syncedLyrics || candidate.engineData.plainLyrics;
        if (raw) {
          return {
            source: 'LRCLIB (Manual)',
            synced: Boolean(candidate.engineData.syncedLyrics),
            raw,
            parsed: this.parseLRC(raw),
            trackName: candidate.title,
            artistName: candidate.artist
          };
        }
      } else if (type === 'netease') {
        const lyricRes = await axios.get('https://music.163.com/api/song/lyric', {
          params: { id: candidate.engineData.songId, lv: 1, kv: 1, tv: -1 },
          headers: { 'Referer': 'https://music.163.com/' },
          timeout: 5000
        });
        const lrc = lyricRes.data?.lrc?.lyric;
        if (lrc) {
          return {
            source: 'NetEase (Manual)',
            synced: true,
            raw: lrc,
            parsed: this.parseLRC(lrc),
            trackName: candidate.title,
            artistName: candidate.artist
          };
        }
      } else if (type === 'kugou') {
        const lyricSearchRes = await axios.get('http://lyrics.kugou.com/search', {
          params: { ver: 1, man: 'yes', client: 'pc', hash: candidate.engineData.hash },
          headers: { 'User-Agent': 'Mozilla/5.0' },
          timeout: 5000
        });
        const candidates = lyricSearchRes.data?.candidates;
        if (candidates && candidates.length > 0) {
          const downloadRes = await axios.get('http://lyrics.kugou.com/download', {
            params: {
              ver: 1,
              client: 'pc',
              id: candidates[0].id,
              accesskey: candidates[0].accesskey,
              fmt: 'lrc',
              charset: 'utf8'
            },
            headers: { 'User-Agent': 'Mozilla/5.0' },
            timeout: 5000
          });
          const base64Content = downloadRes.data?.content;
          if (base64Content) {
            const lrc = Buffer.from(base64Content, 'base64').toString('utf8');
            return {
              source: 'KuGou (Manual)',
              synced: lrc.includes('['),
              raw: lrc,
              parsed: this.parseLRC(lrc),
              trackName: candidate.title,
              artistName: candidate.artist
            };
          }
        }
      }
    } catch (e) {
      console.warn('Failed to fetch lyrics for candidate:', e.message);
    }
    return null;
  }
}

module.exports = new LyricsEngine();
