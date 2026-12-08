const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyPixels, fromHex, fromCanvas } = require('./files-word-color.js');

test('excludes blue and red ink while retaining black and other colors', () => {
  for (const color of ['#ff0000', '#dc2626', '#0000ff', '#1e3a5f']) {
    assert.equal(fromHex(color), 'excluded', color);
  }
  for (const color of ['#000000', '#555555', '#008000']) {
    assert.equal(fromHex(color), 'included', color);
  }
});

test('reports uncertain ink instead of guessing for mixed or invisible pixels', () => {
  assert.equal(classifyPixels([255, 0, 0, 255, 0, 0, 0, 255]), 'unknown');
  assert.equal(classifyPixels([255, 255, 255, 255, 255, 0, 0, 0]), 'unknown');
  assert.equal(fromHex('invalid'), 'unknown');
  assert.equal(classifyPixels([0, 0, 255, 128, 200, 200, 255, 255]), 'excluded');
});

test('samples only the word bounds and rejects empty regions', () => {
  const calls = [];
  const canvas = {
    width: 100, height: 100,
    getContext: () => ({ getImageData: (...bounds) => {
      calls.push(bounds);
      return { data: [0, 0, 0, 255] };
    } })
  };
  assert.equal(fromCanvas(canvas, { x: 0.1, y: 0.2, width: 0.3, height: 0.1 }), 'included');
  assert.deepEqual(calls, [[10, 20, 30, 11]]);
  assert.equal(fromCanvas(canvas, { x: 1, y: 0, width: 0, height: 0.1 }), 'unknown');
});
