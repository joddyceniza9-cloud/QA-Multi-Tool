const test = require('node:test');
const assert = require('node:assert/strict');
const { detect, contains, looksLikeSample } = require('./files-word-fields.js');

function line(text, x, y, width = 0.1) {
  const word = { text, x, y: y - 0.005, width, height: 0.01 };
  return { text, spans: [{ word, start: 0, end: text.length }] };
}
function selected(regions, x, y) {
  return regions.some(region => contains(region, { x, y, width: 0.001, height: 0.001 }));
}
const esi = [
  [
    line('e-Shipping Instruction', 0.351, 0.109), line('SHIPPER', 0.063, 0.172),
    line('FORWARDING AGENT REFERENCE', 0.492, 0.172), line('CONSIGNEE', 0.063, 0.275),
    line('NOTIFY PARTY', 0.492, 0.275), line('ALSO NOTIFY', 0.063, 0.378),
    line('SHIPPING MARK', 0.063, 0.727), line('DESCRIPTION OF', 0.305, 0.719)
  ],
  [
    line('CONTAINER NO', 0.091, 0.198), line('REMARK (B/L Handling)', 0.063, 0.251),
    line('C/M (Container Manifest)', 0.064, 0.474)
  ]
];
const draft = [
  [
    line('SHIPPER/EXPORTER', 0.052, 0.083), line('CONSIGNEE', 0.052, 0.174),
    line('NOTIFY PARTY', 0.052, 0.259), line('PRE-CARRIAGE BY', 0.052, 0.344),
    line('MARKS & NUMBERS', 0.104, 0.453), line('DESCRIPTION OF GOODS', 0.477, 0.449),
    line('-'.repeat(100), 0.046, 0.491, 0.9), line('CONTINUED', 0.399, 0.671)
  ],
  [
    line('MARKS & NUMBERS', 0.102, 0.104), line('DESCRIPTION OF GOODS', 0.462, 0.1),
    line('-'.repeat(100), 0.048, 0.199, 0.9)
  ]
];

test('ESI fields include continuation and remarks but exclude unrelated sections', () => {
  const regions = detect('original', esi);
  assert.ok(regions);
  for (const [page, x, y] of [[0, 0.1, 0.2], [0, 0.6, 0.3], [0, 0.1, 0.8], [0, 0.4, 0.8],
    [1, 0.1, 0.1], [1, 0.4, 0.1], [1, 0.1, 0.3]]) assert.ok(selected(regions[page], x, y));
  for (const [page, x, y] of [[0, 0.1, 0.4], [0, 0.5, 0.6], [1, 0.1, 0.21], [1, 0.3, 0.55]]) {
    assert.ok(!selected(regions[page], x, y));
  }
});

test('draft fields include both continuation columns but exclude terms, charges and container rows', () => {
  const regions = detect('changed', draft);
  assert.ok(regions);
  for (const [page, x, y] of [[0, 0.1, 0.12], [0, 0.1, 0.22], [0, 0.1, 0.3],
    [0, 0.1, 0.55], [0, 0.4, 0.55], [1, 0.1, 0.15], [1, 0.4, 0.15]]) {
    assert.ok(selected(regions[page], x, y));
  }
  for (const [page, x, y] of [[0, 0.7, 0.2], [0, 0.1, 0.47], [0, 0.27, 0.55],
    [0, 0.75, 0.55], [1, 0.4, 0.22]]) assert.ok(!selected(regions[page], x, y));
});

test('unverified layouts and missing continuation boundaries are rejected', () => {
  assert.equal(detect('original', [esi[0]]), null);
  assert.equal(detect('changed', [draft[0], draft[1].slice(0, 2)]), null);
  assert.equal(detect('changed', [draft[0], draft[1], []]), null);
  assert.equal(looksLikeSample('original', [esi[0]]), true);
  assert.equal(looksLikeSample('changed', [draft[0]]), true);
  assert.equal(looksLikeSample('original', [[line('OTHER SHIPPING INSTRUCTION', 0.1, 0.1)]]), false);
  assert.equal(looksLikeSample('changed', [[line('OTHER ATTACHMENT', 0.1, 0.1)]]), false);
});
