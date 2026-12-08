(function (root) {
  'use strict';

  function header(line) {
    const spans = line.spans;
    const code = spans.find(span => /^CODE$/i.test(span.word.text));
    const tariff = spans.find(span => /^TARIFF$/i.test(span.word.text));
    const exchange = spans.find(span => /^EXCHANGE$/i.test(span.word.text));
    const rate = exchange && spans.find(span => span.word.x > exchange.word.x && /^RATE$/i.test(span.word.text));
    if (!code || !tariff || !exchange || !rate ||
        !(code.word.x < tariff.word.x && tariff.word.x < exchange.word.x)) return null;
    return {
      codeX: code.word.x,
      codeTolerance: Math.max(0.006, code.word.width * 0.3),
      exchangeX: exchange.word.x - Math.max(0.008, exchange.word.width / 8 * 1.5)
    };
  }

  function find(lines) {
    const matches = [];
    let foundTable = false;
    let foundRows = false;
    let missingCode = false;
    let ocr = false;
    for (let index = 0; index < lines.length; index++) {
      const columns = header(lines[index]);
      if (!columns) continue;
      foundTable = true;
      ocr = ocr || lines[index].spans.some(span => Boolean(span.word.ocrLine));
      let sawRow = false;
      let sawSeparator = false;
      for (let rowIndex = index + 1; rowIndex < lines.length; rowIndex++) {
        const line = lines[rowIndex];
        if (header(line) || /^\s*TOTAL\b/i.test(line.text)) break;
        if (/^[\s-]{10,}$/.test(line.text)) {
          if (sawRow || sawSeparator) break;
          sawSeparator = true;
          continue;
        }
        const exchangeSpans = line.spans.filter(span => span.word.x >= columns.exchangeX);
        if (!exchangeSpans.length) continue;
        let text = '';
        const spans = exchangeSpans.map(span => {
          if (text) text += ' ';
          const start = text.length;
          text += span.word.text;
          return { word: span.word, start, end: text.length };
        });
        if (/\b[A-Z]{3}\s*\/\s*\d/i.test(text)) {
          sawRow = true;
          foundRows = true;
        }
        const pattern = /\b(JPY|USD)\s*\/\s*0\.000000(?![\d.])/gi;
        let match;
        while ((match = pattern.exec(text))) {
          const fragments = spans.filter(span => span.start < pattern.lastIndex && span.end > match.index)
            .map(span => ({
              word: span.word,
              start: Math.max(match.index, span.start) - span.start,
              end: Math.min(pattern.lastIndex, span.end) - span.start
            }));
          const isOcr = fragments.some(fragment => Boolean(fragment.word.ocrLine));
          if (!isOcr && /[\w.]/.test(text[pattern.lastIndex] || '')) continue;
          const codes = line.spans.filter(span => Math.abs(span.word.x - columns.codeX) <= columns.codeTolerance &&
            /^[A-Z][A-Z0-9-]{0,15}$/i.test(span.word.text));
          if (codes.length !== 1) {
            missingCode = true;
            continue;
          }
          ocr = ocr || isOcr || Boolean(codes[0].word.ocrLine);
          matches.push({ code: codes[0].word, currency: match[1].toUpperCase(), fragments });
        }
      }
    }
    return { matches, foundTable, foundRows, missingCode, ocr };
  }

  root.filesExchangeRate = { find };
  if (typeof module !== 'undefined') module.exports = root.filesExchangeRate;
})(typeof window !== 'undefined' ? window : globalThis);
