const test = require('node:test');
const assert = require('node:assert/strict');
const { select, labelPosition } = require('./files-selection.js');

function word(text, x = 0) {
  const characters = Array.from(text, (char, index) => ({
    text: char, x: x + index, y: 1, width: 1, height: 1
  }));
  return { text, x, y: 1, width: characters.length, height: 1, characters };
}

test('selects only the boxed portion of a token and its focus bounds', () => {
  const result = select([word('PHMNL/MANILA')], { x: 6, y: 0, width: 6, height: 3 });
  assert.equal(result.words[0].text, 'MANILA');
  assert.equal(result.words[0].x, 6);
  assert.equal(result.words[0].width, 6);
  assert.equal(result.uncertain, false);
});

test('excludes the unboxed container prefix', () => {
  const result = select([word('FCL/20GP/3622.700KGS/21.175M3')], { x: 9, y: 0, width: 20, height: 3 });
  assert.equal(result.words[0].text, '3622.700KGS/21.175M3');
});

test('handles separately positioned characters and missing OCR character bounds', () => {
  const source = word('ABCD');
  source.characters[1].x = 10;
  assert.deepEqual(select([source], { x: 0, y: 0, width: 4, height: 3 }).words.map(item => item.text), ['A', 'CD']);
  const ocrWord = { text: 'MANILA', x: 0, y: 1, width: 6, height: 1 };
  assert.equal(select([ocrWord], { x: 0, y: 0, width: 6, height: 3 }).words[0].text, 'MANILA');
  const partial = select([ocrWord], { x: 2, y: 0, width: 4, height: 3 });
  assert.deepEqual(partial.words, []);
  assert.equal(partial.uncertain, true);
  assert.equal(select([ocrWord], { x: 7, y: 0, width: 1, height: 3 }).uncertain, false);
});

test('places box labels outside the selection, including near page edges', () => {
  const box = { x: 0.9, y: 0.2, width: 0.08, height: 0.1 };
  assert.deepEqual(labelPosition(box, 100, 100, 20, 10), { x: 80, y: 10 });
  assert.deepEqual(labelPosition({ ...box, y: 0.03 }, 100, 100, 20, 10), { x: 80, y: 13 });
  const fullHeight = labelPosition({ ...box, y: 0, height: 1 }, 100, 100, 20, 10);
  assert.deepEqual(fullHeight, { x: 70, y: 0 });
  assert.deepEqual(labelPosition({ x: 0, y: 0, width: 0.4, height: 1 }, 100, 100, 20, 10), { x: 40, y: 0 });
  assert.equal(labelPosition({ x: 0, y: 0, width: 1, height: 1 }, 100, 100, 20, 10).y, -10);
});
