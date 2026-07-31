const axios = require('axios');

async function fetchFromKuGou(title, artist, durationSec = 0) {
  try {
    const cleanTitle = title.replace(/[\(\[\{].*?(official|video|audio|remastered|lyric|mv|hd|4k).*?[\)\]\}]/gi, '').replace(/\s+/g, ' ').trim();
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

    console.log(`Search V2 response for query "${query}":`, searchRes.data?.data?.lists?.length || 0, 'results found');
    const lists = searchRes.data?.data?.lists;
    if (!lists || lists.length === 0) return null;

    // Pick the best matched candidate
    let bestSong = lists[0];
    if (durationMs > 0) {
      const matched = lists.find(s => Math.abs((s.Duration || 0) * 1000 - durationMs) < 5000);
      if (matched) bestSong = matched;
    }

    const hash = bestSong.FileHash || bestSong.HQFileHash;
    if (!hash) return null;

    console.log('Best match song:', bestSong.SongName, 'by', bestSong.SingerName, 'with hash:', hash);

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
      console.log('Found lyric candidate:', bestCandidate);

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
        return {
          source: 'KuGou',
          synced: lrc.includes('['),
          raw: lrc,
          trackName: bestSong.SongName,
          artistName: bestSong.SingerName
        };
      }
    }
  } catch (e) {
    console.error('KuGou error:', e.message);
  }
  return null;
}

async function fetchFromLyricsOvh(title, artist) {
  try {
    const cleanTitle = title.replace(/[\(\[\{].*?(official|video|audio|remastered|lyric|mv|hd|4k).*?[\)\]\}]/gi, '').replace(/\s+/g, ' ').trim();
    const res = await axios.get(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist || '')}/${encodeURIComponent(cleanTitle)}`, {
      timeout: 5000
    });
    if (res.data && res.data.lyrics) {
      return {
        source: 'Lyrics.ovh',
        synced: false,
        raw: res.data.lyrics,
        trackName: title,
        artistName: artist
      };
    }
  } catch (e) {
    console.error('Lyrics.ovh error:', e.message);
  }
  return null;
}

async function test() {
  console.log('Testing KuGou with "Stay" (no artist)...');
  const res1 = await fetchFromKuGou('Stay', '');
  if (res1) {
    console.log('Successfully fetched Stay:', res1.trackName, 'by', res1.artistName);
    console.log('Sample lyrics:\n', res1.raw.slice(0, 300));
  }

  console.log('\nTesting KuGou with "晴天" (Jay Chou)...');
  const res2 = await fetchFromKuGou('晴天', '周杰伦');
  if (res2) {
    console.log('Successfully fetched 晴天:', res2.trackName, 'by', res2.artistName);
    console.log('Sample lyrics:\n', res2.raw.slice(0, 300));
  }
}

test();
