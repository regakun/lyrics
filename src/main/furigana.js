const Kuroshiro = require('kuroshiro').default || require('kuroshiro');
const KuromojiAnalyzer = require('kuroshiro-analyzer-kuromoji');

class FuriganaEngine {
  constructor() {
    this.kuroshiro = new Kuroshiro();
    this.analyzer = new KuromojiAnalyzer();
    this.isInitialized = false;
    this.initPromise = null;
  }

  async init() {
    if (this.isInitialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        await this.kuroshiro.init(this.analyzer);
        this.isInitialized = true;
      } catch (err) {
        console.warn('Failed to initialize Kuroshiro Japanese analyzer:', err.message);
      }
    })();

    return this.initPromise;
  }

  /**
   * Check if text contains Japanese Kanji (\u4e00-\u9faf)
   */
  hasKanji(text) {
    if (!text || typeof text !== 'string') return false;
    return /[\u4e00-\u9faf]/.test(text);
  }

  /**
   * Convert pre-annotated lyrics notation into HTML ruby tags
   * Supports:
   *  - {漢字|かんじ} or [漢字|かんじ]
   *  - 漢字(かんじ) or 漢字（かんじ）
   */
  parseAnnotatedNotation(text) {
    if (!text) return text;

    let processed = text;

    // Pattern 1: {漢字|かんじ} or [漢字|かんじ]
    processed = processed.replace(/[\{\[]([^\}\]|]+)\|([^\}\]]+)[\}\]]/g, (match, kanji, kana) => {
      return `<ruby>${kanji}<rt>${kana}</rt></ruby>`;
    });

    // Pattern 2: 漢字(かんじ) or 漢字（かんじ）
    processed = processed.replace(/([\u4e00-\u9faf]+)[\(（]([\u3040-\u309f\u30a0-\u30ff]+)[\)）]/g, (match, kanji, kana) => {
      return `<ruby>${kanji}<rt>${kana}</rt></ruby>`;
    });

    return processed;
  }

  /**
   * Process lyric line and attach furigana HTML if Japanese Kanji is present
   */
  async processText(text) {
    if (!text || typeof text !== 'string') return { text, furiganaHtml: text };

    // 1. Try parsing pre-annotated inline notation first
    const annotated = this.parseAnnotatedNotation(text);
    if (annotated !== text) {
      return {
        text,
        furiganaHtml: annotated
      };
    }

    // 2. If it contains Japanese Kanji and not annotated, convert via Kuroshiro
    if (this.hasKanji(text)) {
      try {
        await this.init();
        if (this.isInitialized) {
          const converted = await this.kuroshiro.convert(text, {
            mode: 'furigana',
            to: 'hiragana'
          });
          return {
            text,
            furiganaHtml: converted
          };
        }
      } catch (e) {
        console.warn('Furigana conversion error:', e.message);
      }
    }

    return {
      text,
      furiganaHtml: text
    };
  }
}

module.exports = new FuriganaEngine();
