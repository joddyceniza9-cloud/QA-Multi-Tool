const test = require('node:test');
const assert = require('node:assert/strict');
const { find } = require('./files-exchange-rate.js');

function line(entries, ocr = false) {
  let text = '';
  const spans = entries.map(([value, x]) => {
    if (text) text += ' ';
    const start = text.length;
    text += value;
    return { start, end: text.length, word: { text: value, x, width: 0.04, ocrLine: ocr ? {} : undefined } };
  });
  return { text, spans };
}
const header = () => line([['CODE', 0.05], ['TARIFF', 0.12], ['COLLECT', 0.59],
  ['EXCHANGE', 0.73], ['RATE', 0.81]]);
const row = (code, rate, ocr = false) => line([[code, 0.05], ['ITEM', 0.12], [rate, 0.73]], ocr);

test('reports only zero JPY and USD rates in the charges exchange column with their row codes', () => {
  const result = find([
    row('OUT', 'JPY/0.000000'), header(),
    row('THD', 'JPY/0.000000'), row('DOC', 'USD/0.000000'),
    row('DOC', 'JPY/0.000000'), row('OTHER', 'PHP/0.000000'),
    row('NONZERO', 'JPY/1.000000'), row('LONG', 'USD/0.0000001'),
    line([['JPY/0.000000', 0.59], ['PHP/0.000000', 0.73], ['WRONG', 0.05]]),
    line([['TOTAL', 0.4]]), row('AFTER', 'JPY/0.000000')
  ]);
  assert.deepEqual(result.matches.map(match => [match.code.text, match.currency]),
    [['THD', 'JPY'], ['DOC', 'USD'], ['DOC', 'JPY']]);
  assert.equal(result.foundTable, true);
  assert.equal(result.foundRows, true);
  assert.equal(result.missingCode, false);
});

test('handles split rate tokens and stops at the closing table separator', () => {
  const result = find([
    header(), line([['--------------------', 0.02]]),
    line([['TMS', 0.05], ['ITEM', 0.12], ['JPY', 0.73], ['/', 0.77], ['0.000000', 0.78]]),
    line([['--------------------', 0.02]]), row('AFTER', 'USD/0.000000')
  ]);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].code.text, 'TMS');
  assert.equal(result.matches[0].fragments.length, 3);
});

test('skips missing or ambiguous codes and avoids accepting a longer native value', () => {
  const result = find([
    header(), line([['ITEM', 0.12], ['JPY/0.000000', 0.73]]),
    row('DOC', 'JPY/0.000000X')
  ]);
  assert.equal(result.matches.length, 0);
  assert.equal(result.missingCode, true);
});

test('reports OCR use and handles arrow noise attached to the rate', () => {
  const result = find([header(), row('THD', 'JPY/0.000000w', true)]);
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].code.text, 'THD');
  assert.equal(result.matches[0].fragments[0].end, 'JPY/0.000000'.length);
  assert.equal(result.ocr, true);
});

test('distinguishes an empty or unreadable table from one with no zero rates', () => {
  const empty = find([header()]);
  assert.equal(empty.foundTable, true);
  assert.equal(empty.foundRows, false);
  const closed = find([header(), line([['--------------------', 0.02]]),
    line([['--------------------', 0.02]]), row('AFTER', 'JPY/0.000000')]);
  assert.equal(closed.matches.length, 0);
  const nonzero = find([header(), row('OTF', 'JPY/1.000000')]);
  assert.equal(nonzero.foundRows, true);
  assert.equal(nonzero.matches.length, 0);
});

test('finds the exchange rate column when its title is on the line above CODE / TARIFF', () => {
  const at = (entries, y) => {
    const result = line(entries);
    result.spans.forEach(span => { span.word.y = y; });
    return result;
  };
  const result = find([
    at([['COMMODITY', 0.58], ['CODE', 0.64], ['EXCHANGE', 0.676], ['RATE', 0.724]], 0.69),
    at([['CODE', 0.059], ['TARIFF', 0.131], ['FREIGHTED', 0.233], ['RATE', 0.342], ['COLLECT', 0.579]], 0.714),
    at([['OCEAN', 0.047], ['FREIGHT', 0.106], ['1', 0.184], ['1/20GP', 0.226], ['JPY/0.000000', 0.674]], 0.725),
    at([['OBS', 0.047], ['BUNKER', 0.125], ['JPY/0.000000', 0.674]], 0.74)
  ]);
  assert.deepEqual(result.matches.map(match => match.code.text), ['OCEAN FREIGHT', 'OBS BUNKER']);
});
