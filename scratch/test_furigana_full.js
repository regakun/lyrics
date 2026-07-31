const furigana = require('../src/main/furigana');

async function verifyFurigana() {
  console.log('--- Japanese Furigana Test ---');

  // Test 1: Pre-annotated LRC notation
  const line1 = '漢字(かんじ)のテスト';
  const res1 = await furigana.processText(line1);
  console.log('Test 1 (Pre-annotated):');
  console.log('  Original:', line1);
  console.log('  Furigana HTML:', res1.furiganaHtml);

  // Test 2: Auto Kuroshiro conversion
  const line2 = '夜にかける';
  const res2 = await furigana.processText(line2);
  console.log('\nTest 2 (Auto Kuroshiro):');
  console.log('  Original:', line2);
  console.log('  Furigana HTML:', res2.furiganaHtml);

  if (res1.furiganaHtml.includes('<ruby>') && res2.furiganaHtml.includes('<ruby>')) {
    console.log('\n[PASSED] Japanese Furigana Engine Test Passed!');
  } else {
    console.error('\n[FAILED] Furigana Test Failed!');
    process.exit(1);
  }
}

verifyFurigana().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
