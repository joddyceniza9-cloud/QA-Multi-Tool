const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('./files-box-history.js');

test('undoes and redoes additions and removals across sides and comparisons', () => {
  const history = create();
  const first = { original: [], changed: [] };
  const second = { original: [], changed: [] };
  const a = { page: 1 }, b = { page: 2 }, c = { page: 1 };
  history.add(first, 'original', a);
  history.add(first, 'original', b);
  history.add(second, 'changed', c);
  history.remove(first, 'original', 0);
  assert.deepEqual(first.original, [b]);
  assert.equal(history.undo().box, a);
  assert.deepEqual(first.original, [a, b]);
  assert.equal(history.undo().box, c);
  assert.deepEqual(second.changed, []);
  assert.equal(history.redo().box, c);
  assert.equal(history.redo().box, a);
  assert.deepEqual(first.original, [b]);
  assert.deepEqual(second.changed, [c]);
});

test('clears redo on a new edit and discards history for replaced files and removed comparisons', () => {
  const history = create();
  const first = { original: [], changed: [] };
  const second = { original: [], changed: [] };
  const a = {}, b = {}, c = {};
  history.add(first, 'original', a);
  history.add(first, 'changed', b);
  history.undo();
  history.add(second, 'changed', c);
  assert.equal(history.redo(), null);
  history.discardPair(second);
  history.discardSide('original');
  first.original = [];
  assert.equal(history.undo(), null);
  assert.equal(history.redo(), null);
  history.add(first, 'changed', b);
  history.clear();
  assert.equal(history.undo(), null);
});
