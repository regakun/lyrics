const lyricsEngine = require('../src/main/lyricsEngine');

async function run() {
  console.log('--- Direct KuGou Test ---');
  const kgRes = await lyricsEngine.fetchFromKuGou('晴天', '周杰伦');
  console.log('KuGou Source:', kgRes?.source);
  console.log('KuGou Synced:', kgRes?.synced);
  console.log('KuGou Track:', kgRes?.trackName, '-', kgRes?.artistName);
  console.log('KuGou Sample lines:\n', kgRes?.raw.slice(0, 150));

  console.log('\n--- Direct Lyrics.ovh Test ---');
  const ovhRes = await lyricsEngine.fetchFromLyricsOvh('Bohemian Rhapsody', 'Queen');
  console.log('OVH Source:', ovhRes?.source);
  console.log('OVH Synced:', ovhRes?.synced);
  console.log('OVH Sample lines:\n', ovhRes?.raw.slice(0, 150));
}

run();
