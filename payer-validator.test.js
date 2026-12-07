const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./payer-validator-core');

function line(y, items) {
  return items.map(([text, x]) => ({ text, x0: x, x1: x + text.length * 7, y0: y, y1: y + 12 }));
}

test('abbreviation-only name differences match, real differences are described', () => {
  assert.equal(core.compareNames('LX RAKROS CO., LTD, INC', 'LX RAKROS COMPANY LIMITED INCORPORATED').status, 'match');
  assert.equal(core.compareNames('ABC INTL CORP', 'ABC International Corporation').status, 'match');
  const result = core.compareNames('LX RAKROS JAPAN INC.', 'LX RAKROS JAPAN LTD');
  assert.equal(result.status, 'mismatch');
  assert.match(result.note, /"INCORPORATED" vs "LIMITED"/);
  assert.match(core.compareNames('ACME TRADING LIMITED', 'ACME LIMITED').note, /missing "TRADING"/);
});

test('extracts booking payers and compares them with the charge tab', () => {
  const booking = core.extractBooking([
    ...line(10, [['SHPR:', 10], ['JP', 60], ['209435', 90], ['P', 140], ['LX', 160], ['RAKROS', 180], ['JAPAN', 230], ['INC.', 270], ['Filer:', 520]]),
    ...line(40, [['CNEE:', 10], ['CN', 60], ['109000', 90], ['P', 140], ['LX', 160], ['RAKROS', 180], ['CO.,', 230], ['LTD,', 260], ['INC', 290]])
  ]);
  assert.equal(booking.shpr.country, 'JP');
  assert.equal(booking.shpr.code, '209435');
  assert.equal(booking.shpr.name, 'LX RAKROS JAPAN INC.');
  assert.ok(booking.shpr.nameBox && booking.shpr.payerBox);
  assert.equal(booking.cnee.code, '109000');
  const charge = core.extractCharge([
    ...line(300, [['Prepaid', 60], ['Invoice', 140], ['Collect', 400], ['3rd', 700]]),
    ...line(330, [['TYOEIM', 20], ['JP', 70], ['209435', 100], ['KE', 380], ['CN', 420], ['109000', 450]])
  ]);
  assert.deepEqual([charge.prepaid.country, charge.prepaid.code, charge.collect.country, charge.collect.code], ['JP', '209435', 'CN', '109000']);
  const ok = core.validate({ booking, charge, customer: {} });
  assert.deepEqual(ok.slice(0, 2).map(item => item.status), ['match', 'match']);
  charge.collect.code = '999999';
  const bad = core.validate({ booking, charge, customer: {} });
  assert.equal(bad[1].status, 'mismatch');
  assert.match(bad[1].note, /check the correct payer for collect charges/);
});

test('payer rule only applies to Japanese shippers', () => {
  const result = core.validate({
    booking: { shpr: { country: 'US', code: '1' }, cnee: { country: 'CN', code: '2' } },
    charge: { prepaid: { code: '9' }, collect: { code: '8' } }
  });
  assert.deepEqual(result.slice(0, 2).map(item => item.status), ['na', 'na']);
});

test('compares the Opus name beside each party label with the ESI Name field', () => {
  const words = [
    ...line(10, [['Shipper', 10], ['JP', 80], ['208435', 110], ['LX', 190], ['PANTOS', 210], ['JAPAN', 270], ['INC.', 320], ['B', 420]]),
    ...line(40, [['Name', 10], ['LX', 80], ['PANTOS', 100], ['JAPAN', 160], ['INCORPORATED', 210]]),
    ...line(120, [['Consignee', 10], ['KR', 80], ['108083', 110], ['LX', 190], ['PANTOS', 210], ['CO.,', 270], ['LTD.', 300]]),
    ...line(150, [['Name', 10], ['LX', 80], ['PANTOS', 100], ['KOREA', 160], ['LTD.', 210]]),
    ...line(150, [['Name', 500], ['&', 540], ['Address', 560], ['SHOULD', 620], ['IGNORE', 680]])
  ];
  const customer = core.extractCustomer(words);
  assert.equal(customer.shipper.opusName, 'LX PANTOS JAPAN INC.');
  assert.equal(customer.shipper.name, 'LX PANTOS JAPAN INCORPORATED');
  assert.ok(customer.shipper.opusBox && customer.shipper.nameBox);
  const results = core.validate({ booking: {}, charge: {}, customer });
  const byId = Object.fromEntries(results.map(item => [item.id, item]));
  assert.equal(byId['name-shipper'].status, 'match');
  assert.equal(byId['name-consignee'].status, 'mismatch');
  assert.match(byId['name-consignee'].note, /"CO\.,?" vs "KOREA"|KOREA/);
  assert.equal(byId['name-notify'].status, 'missing');
});

test('notify "SAME AS CONSIGNEE" compares Opus notify against Opus consignee', () => {
  const same = core.validate({ customer: {
    consignee: { opusName: 'ACME TRADING LTD', name: 'ACME TRADING LIMITED' },
    notify: { opusName: 'Acme Trading Ltd.', name: 'SAME AS CONSIGNEE' }
  } }).find(r => r.id === 'name-notify');
  assert.equal(same.status, 'match');
  const diff = core.validate({ customer: {
    consignee: { opusName: 'ACME TRADING LTD', name: 'ACME TRADING LIMITED' },
    notify: { opusName: 'BETA LOGISTICS CO', name: 'SAME AS CONSIGNEE' }
  } }).find(r => r.id === 'name-notify');
  assert.equal(diff.status, 'mismatch');
});

test('charge payers ignore weight/CMDT codes above the header and the US badge row', () => {
  const w = (text, x, y) => ({ text, x0: x, y0: y, x1: x + 40, y1: y + 9 });
  const out = core.extractCharge([w('4374000', 130, 165), w('999087', 720, 207), w('Prepaid', 166, 582), w('Collect', 601, 582), w('3rd', 1068, 582),
    w('US', 604, 658), w('108344', 655, 658), w('JP', 172, 658), w('106467', 223, 658)]);
  assert.equal(out.prepaid.code, '106467');
  assert.equal(out.collect.code, '108344');
});
