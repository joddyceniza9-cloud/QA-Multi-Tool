(function (root) {
  'use strict';

  function exchangeColumn(spans) {
    const exchange = spans.find(span => /^EXCHANGE$/i.test(span.word.text) &&
      spans.some(other => other.word.x > span.word.x && other.word.x - span.word.x < 0.12 && /^RATE$/i.test(other.word.text)));
    return exchange && exchange.word;
  }

  function header(lines, index) {
    const spans = lines[index].spans;
    const code = spans.find(span => /^CODE$/i.test(span.word.text));
    const tariff = spans.find(span => /^TARIFF$/i.test(span.word.text));
    if (!code || !tariff || !(code.word.x < tariff.word.x)) return null;
    let exchange = exchangeColumn(spans);
    // The column title can sit on a separate line just above the CODE / TARIFF line
    for (let back = 1; !exchange && back <= 3 && index - back >= 0; back++) {
      exchange = exchangeColumn(lines[index - back].spans);
      if (exchange && Math.abs(exchange.y - code.word.y) > 0.08) exchange = null;
    }
    if (!exchange || !(tariff.word.x < exchange.x)) return null;
    const freighted = spans.find(span => /^FREIGHTED$/i.test(span.word.text) && span.word.x > tariff.word.x);
    return {
      codeX: code.word.x,
      codeLeft: Math.max(0.03, code.word.width),
      // Code text can be wider than the CODE title, up to the next column
      codeEnd: freighted ? freighted.word.x - 0.015 : tariff.word.x - 0.005,
      exchangeX: exchange.x - Math.max(0.008, exchange.width / 8 * 1.5)
    };
  }

  function find(lines) {
    const matches = [];
    let foundTable = false;
    let foundRows = false;
    let missingCode = false;
    let ocr = false;
    for (let index = 0; index < lines.length; index++) {
      const columns = header(lines, index);
      if (!columns) continue;
      foundTable = true;
      ocr = ocr || lines[index].spans.some(span => Boolean(span.word.ocrLine));
      let sawRow = false;
      let sawSeparator = false;
      for (let rowIndex = index + 1; rowIndex < lines.length; rowIndex++) {
        const line = lines[rowIndex];
        if (header(lines, rowIndex) || /^\s*TOTAL\b/i.test(line.text)) break;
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
          const codes = line.spans.filter(span => span.word.x >= columns.codeX - columns.codeLeft &&
            span.word.x < columns.codeEnd && !/^[\s\W]*$/.test(span.word.text));
          // The tariff item (a bare number) trails the code in the same column
          while (codes.length > 1 && /^[\d.]+$/.test(codes[codes.length - 1].word.text)) codes.pop();
          const first = codes[0];
          const last = codes[codes.length - 1];
          const valid = first && codes.every(span => /^[A-Z0-9][A-Z0-9&./-]{0,24}$/i.test(span.word.text)) &&
            codes.length <= 4;
          if (!valid) {
            missingCode = true;
            continue;
          }
          const code = codes.length === 1 ? first.word : {
            ...first.word,
            text: codes.map(span => span.word.text).join(' '),
            width: last.word.x + last.word.width - first.word.x,
            characters: undefined
          };
          ocr = ocr || isOcr || codes.some(span => Boolean(span.word.ocrLine));
          matches.push({ code, currency: match[1].toUpperCase(), fragments });
        }
      }
    }
    return { matches, foundTable, foundRows, missingCode, ocr };
  }

  root.filesExchangeRate = { find };
  if (typeof module !== 'undefined') module.exports = root.filesExchangeRate;
})(typeof window !== 'undefined' ? window : globalThis);
