const test = require('node:test');
const assert = require('node:assert/strict');
const { getPackageType, parseAmount, formatAmount, prorate } = require('./piece-counting.js');

test('package names, common plurals and codes resolve without conflating different types', () => {
  assert.deepEqual(getPackageType(' carton '), { code: 'CT', name: 'CARTON' });
  assert.equal(getPackageType('CARTONS').code, 'CT');
  assert.equal(getPackageType('boxes').code, 'BX');
  assert.equal(getPackageType('4g').name, 'FIBREBOARD BOX');
  assert.notEqual(getPackageType('WOODEN PALLET').code, getPackageType('PALLET, WOODEN').code);
  assert.equal(getPackageType('unknown'), null);
});

test('numeric input is exact and rejects incomplete or invalid data', () => {
  assert.equal(parseAmount('').state, 'empty');
  assert.equal(parseAmount('-2').state, 'invalid');
  assert.equal(parseAmount('1.234').state, 'invalid');
  assert.equal(parseAmount('1e3').state, 'invalid');
  assert.equal(parseAmount('5.25').value, 525n);
  assert.equal(formatAmount(parseAmount('5.25').value, true), '5.25');
  assert.equal(formatAmount(parseAmount('10').value), '10');
});

test('container counts are prorated as a share of Total Outer PKG', () => {
  const result = prorate(6300n, 1000n, [500n, 300n, 200n]);
  assert.deepEqual(result.values.map(value => formatAmount(value, true)), ['31.50', '18.90', '12.60']);
  assert.equal(result.values.reduce((a, b) => a + b, 0n), 6300n);
  assert.deepEqual(prorate(6300n, 5000n, [500n]).values, [630n]);
  assert.throws(() => prorate(6300n, 0n, [500n]), RangeError);
});

test('complete allocations add up exactly despite rounding', () => {
  const result = prorate(100n, 10000n, [3333n, 3333n, 3334n]);
  assert.deepEqual(result.values, [33n, 33n, 34n]);
  assert.equal(result.values.reduce((a, b) => a + b, 0n), 100n);
  const adjusted = prorate(100n, 10000n, [2500n, 2500n, 2500n, 2500n]);
  assert.deepEqual(adjusted.values, [25n, 25n, 25n, 25n]);
  const tiny = prorate(1n, 1000n, [500n, 500n]);
  assert.deepEqual(tiny.values, [1n, 0n]);
  assert.equal(tiny.adjusted, true);
});

test('partial counts use the outer total and round individually', () => {
  assert.deepEqual(prorate(6300n, 1000n, [500n, 300n]).values, [3150n, 1890n]);
  assert.deepEqual(prorate(1n, 3n, [1n]).values, [0n]);
  assert.deepEqual(prorate(1n, 3n, [2n]).values, [1n]);
});
