const test = require('node:test');
const assert = require('node:assert/strict');
const { weight } = require('./files-word-font.js');

test('identifies bold and regular fonts using their metadata', () => {
  assert.equal(weight({ name: 'PEXPAA+Arial-BoldMT,Bold' }), 'bold');
  assert.equal(weight({ name: 'Helvetica-Bold' }), 'bold');
  assert.equal(weight({ name: 'PEXPAB+CourierNewPSMT' }), 'normal');
  assert.equal(weight({ name: 'PEXPAC+ArialMT' }), 'normal');
  assert.equal(weight({ name: 'Unknown', cssFontInfo: { fontWeight: 700 } }), 'bold');
  assert.equal(weight({ name: 'Unknown', cssFontInfo: { fontWeight: 400 } }), 'normal');
});

test('does not guess when font weight is unavailable', () => {
  assert.equal(weight(null), 'unknown');
  assert.equal(weight({ name: 'Unknown' }), 'unknown');
  assert.equal(weight({ name: 'BoldFont', isType3Font: true }), 'unknown');
});
