const test = require('node:test');
const assert = require('node:assert/strict');
const { format, defaultRemoveWords } = require('./seal-formatter-logic.js');

test('cuts a detected-length token into the requested line sizes', () => {
  const result = format({
    text: 'PC29303900004133352233',
    cut: { count: 3, detected: 22, sizes: [8, 7, 7] }
  });
  assert.equal(result.text, 'PC293039\n0000413\n3352233');
  assert.equal(result.warning, '');
});

test('leaves tokens of other lengths uncut and rejects sizes that do not add up', () => {
  assert.equal(format({ text: 'ABC123', cut: { count: 2, detected: 22, sizes: [11, 11] } }).text, 'ABC123');
  const bad = format({ text: 'A'.repeat(22), cut: { count: 2, detected: 22, sizes: [10, 10] } });
  assert.equal(bad.text, 'A'.repeat(22));
  assert.match(bad.warning, /add up to 20/);
});

test('removes only the listed whole words, longest entry first', () => {
  const result = format({ text: 'SEAL NOS: AB1234 / CNTR XY99 KG100 WE 55', removeWords: defaultRemoveWords });
  assert.equal(result.text, 'AB1234\nXY99\nKG100\n55');
  assert.equal(format({ text: 'SEAL AB1', removeWords: [] }).text, 'SEAL\nAB1');
});

test('adds an empty line after every N non-empty lines, counting cut lines', () => {
  const result = format({ text: 'A B C D E', lineLimit: 2 });
  assert.equal(result.text, 'A\nB\n\nC\nD\n\nE');
  const cut = format({ text: 'ABCDEF', lineLimit: 2, cut: { count: 3, detected: 6, sizes: [2, 2, 2] } });
  assert.equal(cut.text, 'AB\nCD\n\nEF');
});
