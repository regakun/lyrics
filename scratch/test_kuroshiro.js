const Kuroshiro = require('kuroshiro').default || require('kuroshiro');
const KuromojiAnalyzer = require('kuroshiro-analyzer-kuromoji');

const kuroshiro = new Kuroshiro();

async function test() {
  console.log('Initializing Kuromoji analyzer...');
  await kuroshiro.init(new KuromojiAnalyzer());

  const text = '感じ取れたら手を繋ごう、言葉を無くした夜の向こうへ。';
  console.log('Original Text:', text);

  // Convert to Furigana HTML (<ruby>...</ruby>)
  const furiganaHtml = await kuroshiro.convert(text, {
    mode: 'furigana',
    to: 'hiragana'
  });

  console.log('Furigana HTML Result:');
  console.log(furiganaHtml);
}

test().catch(err => {
  console.error('Kuroshiro error:', err);
});
