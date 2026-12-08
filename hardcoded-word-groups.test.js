const test = require('node:test');
const assert = require('node:assert/strict');

global.window = global;
let enabled = [];
global.localStorage = { getItem: () => JSON.stringify(enabled) };
require('./sanctions-data.js');
require('./hardcoded-word-groups.js');
require('./word-finder-search.js');

function find(text, groups = []) {
  return buildWordFinderSearch(groups, false).find(text);
}

test('results stay grouped, with all sanctions and overlapping sanctions groups last', () => {
  const match = (groupId, text) => ({ info: { groupId }, text });
  const groups = groupWordFinderMatches([
    match('sanctions:2', 's1'), match('a', 'a1'), match('b', 'b1'),
    match('a', 'a2'), match('b+sanctions:3', 'overlap'), match('sanctions:2', 's2')
  ]);
  assert.deepEqual(groups.map(group => group.map(item => item.text)), [
    ['a1', 'a2'], ['b1'], ['s1', 's2'], ['overlap']
  ]);
  assert.deepEqual(groupWordFinderMatches([]), []);
});

test('filtering before combining keeps unrelated matching groups outside restricted fields', () => {
  enabled = ['japan-prohibited', 'japan-st001'];
  const search = buildWordFinderSearch([{ id: 'custom', name: 'Custom', color: '#fde047', keywords: 'TRANSHIPMENT' }], false);
  const [outside] = search.find('TRANSHIPMENT', match => !match.info.hardcoded);
  assert.equal(outside.info.groupName, 'Custom');
  const [inside] = search.find('TRANSHIPMENT');
  assert.match(inside.info.groupName, /Custom/);
  assert.equal(inside.info.color, '#006400');
});

test('groups are disabled until selected and overlap uses both reasons and dark green', () => {
  enabled = [];
  assert.deepEqual(find('TRANSHIPMENT'), []);
  enabled = ['japan-prohibited'];
  assert.equal(find('TRANSHIPMENT')[0].info.color, '#ff0000');
  enabled = ['japan-st001'];
  assert.equal(find('TRANSHIPMENT')[0].info.color, '#0000ff');
  enabled = ['japan-prohibited', 'japan-st001'];
  const [match] = find('TRANSHIPMENT');
  assert.equal(match.info.color, '#006400');
  assert.match(match.info.tooltip, /Prohibited Words & Phrase/);
  assert.match(match.info.tooltip, /ST001/);
});

test('shipping examples, variable values and reminders are recognized', () => {
  enabled = ['japan-prohibited', 'japan-st001'];
  for (const text of [
    'CARGO VALUE USD: 800.00', '20MT X 05 CONTAINER',
    'FREIGHT COLLECT BY ABC', 'NON-HAZARDOUS CARGO',
    'FHD (DUTY & TAX)SHOULD BE PAID BY ACME',
    'IMPORT ORDER NO.123', 'CIP PORT RIGA (INCOTERMS 2010)',
    'IN TRANSIT CARGO FROM OSAKA TO TOKYO', 'CARGO\nVALUE USD 800'
  ]) assert.ok(find(text).length, text);
  assert.match(find('IN TRANSIT CARGO FROM OSAKA TO TOKYO')[0].info.tooltip, /Final Dest/);
  assert.match(find('CONSOLIDATED SHIPMENT')[0].info.tooltip, /onshore/);
  assert.match(find('RETURNABLE GOODS')[0].info.tooltip, /packing materials/);
  assert.match(find('HOUSE B/L NO.123')[0].info.tooltip, /India and Romania/);
  assert.match(find('SHIPPED ON BOARD')[0].info.tooltip, /ON BOARD NOTATION STAMP/);
});

test('XX and XXX represent variable information rather than fixed text', () => {
  enabled = ['japan-prohibited'];
  for (const text of [
    'B/L TO BE ISSUED AT NEW YORK',
    'DETENTION CHARGE SHALL BE PAID BY ACME SHIPPING IF IT OCCURS',
    'FREIGHT COLLECT BY ACME LOGISTICS',
    'INLAND FREIGHT CHARGE FROM NEW YORK TO LOS ANGELES AT ACME’S ACCOUNT',
    'INTENDED TRANSIT PORT ROTTERDAM - HAMBURG - TOKYO',
    'C-TPAT TIER GOLD CERTIFIED',
    '20MT X TWO HUNDRED CONTAINER',
    '40 MT × 2.5 CONTAINERS'
  ]) assert.ok(find(text).length, text);
  assert.equal(find('20MT X CONTAINER').length, 0);
  enabled = ['japan-st001'];
  for (const text of ['NEW MACHINERY', 'UNUSED AUTOMOBILE PARTS', 'OLD CARS', 'BRAND NEW RACKS']) {
    assert.ok(find(text).length, text);
  }
});

test('MH Release is opt-in and recognizes all supplied phrases in yellow', () => {
  const phrases = [
    'Container Release', 'Freistellung', 'Freistellorder', 'Container Release Request',
    'Release Inquiry', 'Freistellauftrag', 'Release Request', 'Release Order',
    'Sendungsverfügung', 'Freistellungsinstruktion', 'Full Release Order',
    'Containerfreistellung', 'Merchant Haulage Release', 'Pick Up Referenz',
    'Abnahmereferenz', 'Pick Up Request', 'PIN-Anfrage', 'PIN-Request',
    'Acceptance Reference', 'FREISTELLEN'
  ];
  enabled = [];
  assert.equal(find('Container Release').length, 0);
  enabled = ['mh-release'];
  for (const phrase of phrases) {
    const matches = find(phrase.toLocaleLowerCase('de-DE'));
    assert.equal(matches.length, 1, phrase);
    assert.equal(matches[0].info.color, '#fde047', phrase);
    assert.match(matches[0].info.tooltip, /For MH Release \(Nort Europe Import\)/, phrase);
  }
  assert.equal(find('Containerfreistellungen').length, 0);
});

test('the dark-green overlap is specific to the two Japan Export groups', () => {
  const info = (groupId, color) => ({ groupId, groupName: groupId, color, hardcoded: true });
  const first = { index: 0, end: 4, info: info('japan-prohibited', '#ff0000') };
  const second = { index: 0, end: 4, info: info('mh-release', '#fde047') };
  const third = { index: 0, end: 4, info: info('japan-st001', '#0000ff') };
  assert.notEqual(hardcodedWordGroups.combine('test', [first, second])[0].info.color, '#006400');
  assert.equal(hardcodedWordGroups.combine('test', [first, second, third])[0].info.color, '#006400');
});

test('IMO vessel numbers are detected without flagging DG classes or longer numbers', () => {
  enabled = ['japan-prohibited'];
  assert.match(find('IMO 9298648')[0].info.tooltip, /IMO Class 2\.2/);
  assert.equal(find('IMO NO: 9298648').length, 1);
  for (const text of ['IMO Class 2.2', 'IMO: 3', 'IMO 92986480']) assert.deepEqual(find(text), []);
});

test('representative phrases from both supplied lists remain detectable', () => {
  const examples = [
    ['japan-prohibited', [
      'MEMO B/L', 'EXPRESS B/L', 'THROUGH BILL OF LADING', 'B/L TO BE ISSUED AT TOKYO',
      'FULL SET OF B/L FREIGHT PREPAID AS ARRANGED', 'SHOULD MENTION FOLLOWING ITEMS ON THE WAYBILL BODY OR WAYBILL ATTACHED SHEET',
      'CONFERENCE LINE', 'VENTILATION: CLOSE', 'REEFER AS DRY', 'ONE DOOR OFF (NO SEAL)',
      '40MT X 03 CONTAINER', 'NON HAZARDOUS CHEMICAL', 'FREE HOUSE DELIVERY',
      'DETENTION CHARGE SHALL BE PAID BY ABC IF IT OCCURS', '21 DAYS FREE CONTAINER DEMURRAGE',
      'INLAND FREIGHT CHARGE FROM TOKYO TO OSAKA AT ABC ACCOUNT',
      'JOHANNESBURG VIA DURBAN', 'ALL CHARGES PREPAID INCLUDING DUTY,EXCLUDING TAX V.A.T.',
      'PRODUCTION DATE: 2026', 'NO RIGHT OF CONTROL', 'PARTIAL SHIPMENT PROHIBITED',
      'NOT SUBJECT TO IMDG RESTRICTIONS', 'DO NOT X-RAY INSPECTIONS',
      'INTENDED TRANSIT PORT TOKYO - OSAKA', 'FOREIGN TRADE POLICY 2023',
      'C-TPAT TIER 2 CERTIFIED', 'FSC MIX CREDIT', 'STRONG SEAWORTHY CARTONS',
      'PALLETS ARE HEAT TREATED (HT)AND BARK FREE (ISPM-15)',
      'THIS SHIPMENT CONTAINS PLYWOOD PALLETS', 'PREPAID:CHEQUE PAYMENT',
      'SHIPMENT BY REEFER CONTAINER (-18C)20 FT', 'KEEP COOL',
      'RETURN CARGO DUE TO DAMAGE', 'ON BOARD IN TOKYO',
      'UNDER DECK STOWAGE REQUIRED', 'STOW BELOW THE WATERLINE'
    ]],
    ['japan-st001', [
      'IMPORT REFERENCE', 'COUNTRY OF MERCHANDISE-JAPAN', 'IMPORT LICENSE',
      'IMPORT REGISTRATION', 'IMPORT CLEARANCE CODE', 'C.C.I. & E REGISTRATION',
      "IMPORTER'S CODE", 'JAPANESE ORIGIN', 'IMPORTERS N. TIN', 'IEC CODE',
      'L/C NO.123', 'L/C ISSUE DATE', 'STANDBY LC NO.', 'IMPORT PERMIT NO.',
      'PROFORMA INVOICE NO.', 'SHIPPING INVOICE NO.', 'C.E. REGN #123',
      'D/C NUMBER', 'PO NUMBER', 'DELIVERY NOTE NO.', 'SALES CONTRACT NO.',
      'T.T. REMITTANCE', 'PAYMENT T.T.', 'IN-TRANSIT SHIPMENT VIA TOKYO TO MANILA',
      'TRANSITED CARGO', 'IN TRANSIT TO FINAL DESTINATION', 'MANUFACTURE NAME',
      'NO COMMERCIAL VALUE', 'UNUSED MACHINERY', 'HOUSE B/L DATE',
      'NEW BAG', 'CLEAN ON BOARD', 'TRADE TERMS:CFR OSAKA (INCOTERMS 2020)'
    ]]
  ];
  for (const [group, phrases] of examples) {
    enabled = [group];
    for (const phrase of phrases) assert.ok(find(phrase).length, `${group}: ${phrase}`);
  }
});

test('existing editable groups still match and retain their color', () => {
  enabled = [];
  const [match] = find('hello WORLD', [{ id: 'custom', name: 'Custom', color: '#123456', keywords: 'world' }]);
  assert.equal(match.text, 'WORLD');
  assert.equal(match.info.color, '#123456');
  assert.equal(match.info.groupName, 'Custom');
});

test('sanctions mappings are opt-in, preserve groups, and match document text', () => {
  enabled = [];
  assert.equal(find('North Korea').length, 0);
  enabled = ['sanctions'];
  assert.equal(buildWordFinderSearch([], false).hasTerms, true);
  const [country] = find('NORTH\n KOREA');
  assert.equal(country.text, 'NORTH\n KOREA');
  assert.equal(country.info.groupName, 'Sanction - Stop Process');
  assert.equal(country.info.color, '#ff9800');
  assert.match(country.info.tooltip, /Sanction - Stop Process/);
  assert.equal(find('my@mail.ru')[0].info.groupName, 'Sanction - Russian Email Domains - Stop Process');
  assert.equal(find('CAMU1234567')[0].info.groupName, 'Sanction - Container Prefix - Stop Process');
  assert.equal(find('SCAMU1234567').length, 0);
  assert.ok(!hardcodedWordGroups.find('North Koreax').some(match => match.text === 'North Korea'));
  const vessel = 'Vessel Name: ANSHUN II, IMO: 9253117, Flag: Panama, Type: Crude Oil Tanker';
  assert.ok(hardcodedWordGroups.find(vessel).some(match => match.info.groupName === 'Sanction - Vessel - Stop Process' && match.text === vessel));
  assert.ok(hardcodedWordGroups.find('372').some(match => match.info.groupName === 'Due Diligence - Area code of Estonia'));
  assert.ok(!hardcodedWordGroups.find('1372').some(match => match.info.groupName === 'Due Diligence - Area code of Estonia'));
  enabled = [];
  assert.equal(find('North Korea').length, 0);
});

test('sanctions retain multiple group names for the same keyword', () => {
  enabled = ['sanctions'];
  const byKeyword = new Map();
  let duplicate;
  for (const [keyword, groupIndex] of sanctionsData.rows) {
    const key = keyword.trim().toLowerCase();
    if (byKeyword.has(key) && byKeyword.get(key) !== groupIndex) {
      duplicate = [keyword.trim(), byKeyword.get(key), groupIndex];
      break;
    }
    byKeyword.set(key, groupIndex);
  }
  assert.ok(duplicate, 'expected a keyword mapped to multiple groups');
  const matches = hardcodedWordGroups.find(duplicate[0]);
  const names = new Set(matches.filter(m => m.index === 0 && m.end === duplicate[0].length).map(m => m.info.groupName));
  assert.ok(names.has(sanctionsData.groups[duplicate[1]]));
  assert.ok(names.has(sanctionsData.groups[duplicate[2]]));
  const combined = hardcodedWordGroups.combine(duplicate[0], matches)[0];
  assert.ok(combined.info.tooltip.includes(sanctionsData.groups[duplicate[1]]));
  assert.ok(combined.info.tooltip.includes(sanctionsData.groups[duplicate[2]]));
});
