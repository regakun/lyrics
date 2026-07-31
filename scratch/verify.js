const lyricsEngine = require('../src/main/lyricsEngine');

// 1. Test LRC Parser
const sampleLRC = `
[00:12.34]First line of lyrics
[00:18.50]Second line of lyrics
[00:25.00]Third line of lyrics
`;

const parsed = lyricsEngine.parseLRC(sampleLRC);
console.log('--- LRC Parser Verification Test ---');
console.log('Parsed count:', parsed.length);
console.log('Line 1:', parsed[0]);
console.log('Line 2:', parsed[1]);
console.log('Line 3:', parsed[2]);

if (parsed.length === 3 && parsed[0].time === 12340 && parsed[1].time === 18500 && parsed[2].time === 25000) {
  console.log('[PASSED] LRC Parser Test Passed!');
} else {
  console.error('[FAILED] LRC Parser Test Failed!');
  process.exit(1);
}

// 2. Test Title Cleaner
const rawTitle = "Starboy (Official Music Video) ft. Daft Punk";
const clean = lyricsEngine.cleanTrackTitle(rawTitle);
console.log('\n--- Title Cleaning Test ---');
console.log('Raw Title:', rawTitle);
console.log('Clean Title:', clean);

if (clean === "Starboy ft. Daft Punk") {
  console.log('[PASSED] Title Cleaner Test Passed!');
} else {
  console.log('[WARNING] Title Cleaner Output:', clean);
}
