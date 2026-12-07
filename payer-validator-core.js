(function (root) {
  'use strict';

  const ABBREVIATIONS = {
    LTD: 'LIMITED', LID: 'LIMITED', LTDA: 'LIMITED', CORP: 'CORPORATION', CORPN: 'CORPORATION', INTL: 'INTERNATIONAL',
    INTNL: 'INTERNATIONAL', INC: 'INCORPORATED', CO: 'COMPANY', CIE: 'COMPANY', MFG: 'MANUFACTURING',
    MFR: 'MANUFACTURER', MFRS: 'MANUFACTURERS', IND: 'INDUSTRIES', INDS: 'INDUSTRIES', INDL: 'INDUSTRIAL',
    ENT: 'ENTERPRISES', ENTPR: 'ENTERPRISES', TRDG: 'TRADING', TRD: 'TRADING', LOG: 'LOGISTICS',
    LOGIS: 'LOGISTICS', SVC: 'SERVICES', SVCS: 'SERVICES', SERV: 'SERVICES', GRP: 'GROUP', HLDG: 'HOLDINGS',
    HLDGS: 'HOLDINGS', ASSOC: 'ASSOCIATES', ASSN: 'ASSOCIATION', DEPT: 'DEPARTMENT', DIV: 'DIVISION',
    ELEC: 'ELECTRIC', CHEM: 'CHEMICAL', CHEMS: 'CHEMICALS', PHARM: 'PHARMACEUTICAL', TECH: 'TECHNOLOGY',
    TECHS: 'TECHNOLOGIES', ENG: 'ENGINEERING', MGMT: 'MANAGEMENT', DIST: 'DISTRIBUTION', EXP: 'EXPORT',
    IMP: 'IMPORT', NATL: 'NATIONAL', AMER: 'AMERICA', PTE: 'PRIVATE', PVT: 'PRIVATE', PTY: 'PROPRIETARY',
    COMP: 'COMPANY', SHPG: 'SHIPPING', FWDG: 'FORWARDING', FRT: 'FREIGHT', TRANSP: 'TRANSPORT',
    TRANS: 'TRANSPORT', SYS: 'SYSTEMS', LAB: 'LABORATORY', LABS: 'LABORATORIES', PROD: 'PRODUCTS',
    EQUIP: 'EQUIPMENT', MACH: 'MACHINERY', MAT: 'MATERIALS', MATL: 'MATERIALS', WHSE: 'WAREHOUSE',
    COOP: 'COOPERATIVE', UNIV: 'UNIVERSITY', GEN: 'GENERAL', MKTG: 'MARKETING', ASIA: 'ASIA', '&': 'AND'
  };

  function normalizeName(value) {
    const tokens = String(value || '')
      .toUpperCase()
      .replace(/&/g, ' AND ')
      .replace(/['\u2019`]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return tokens.map(token => ABBREVIATIONS[token] || token);
  }

  function plainTokens(value) {
    return String(value || '').toUpperCase().replace(/&/g, ' AND ').replace(/['\u2019`]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  }

  function editDistance(a, b) {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let previous = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const current = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
        previous = current;
      }
    }
    return row[b.length];
  }

  function diffTokens(a, b) {
    const table = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }
    const ops = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; }
      else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) ops.push({ del: a[i++] });
      else ops.push({ ins: b[j++] });
    }
    const messages = [];
    for (let k = 0; k < ops.length; k++) {
      const op = ops[k], next = ops[k + 1];
      if (op.del !== undefined && next && next.ins !== undefined) {
        const typo = op.del.length >= 4 && editDistance(op.del, next.ins) <= 1;
        messages.push(`"${op.del}" vs "${next.ins}"${typo ? ' (possible misread)' : ''}`);
        k++;
      } else if (op.del !== undefined) messages.push(`missing "${op.del}"`);
      else if (op.ins !== undefined) messages.push(`extra "${op.ins}"`);
    }
    return messages;
  }

  function compareNames(first, second) {
    if (!String(first || '').trim() || !String(second || '').trim()) {
      return { status: 'missing', note: 'Not enough information to compare.' };
    }
    const a = normalizeName(first), b = normalizeName(second);
    if (a.join(' ') === b.join(' ')) {
      const changed = plainTokens(first).join(' ') !== plainTokens(second).join(' ');
      return { status: 'match', note: changed ? 'Matches (abbreviation difference only).' : 'Matches.' };
    }
    const messages = diffTokens(a, b);
    // The Opus field is narrow and cuts long names off, so a name that is the beginning of the ESI name still matches.
    const cut = a.length <= b.length && a.join(' ').length >= 18 && a.every((token, i) => i === a.length - 1 ? b[i].startsWith(token) : b[i] === token);
    if (cut) return { status: 'match', note: 'Matches (the Opus name is cut off by the field width).' };
    const ja = a.join(''), jb = b.join('');
    if (ja.length >= 12 && jb.length >= 12) {
      const whole = editDistance(ja, jb) <= Math.floor(Math.max(ja.length, jb.length) * 0.14);
      let near = false;
      if (ja.length >= 18 && ja.length <= jb.length) {
        for (let len = ja.length - 2; len <= ja.length + 2 && !near; len++) near = editDistance(ja, jb.slice(0, len)) <= Math.floor(ja.length * 0.2);
      }
      if (whole || near) return { status: 'match', note: 'Matches; the text is nearly identical (small OCR differences or a cut-off Opus field). Please verify on the image.' };
    }
    // Screenshots are low resolution; when every difference is a one-letter slip, treat it as an OCR misread rather than a real discrepancy.
    if (messages.every(message => message.endsWith('(possible misread)'))) {
      return { status: 'match', note: `Matches; OCR may have misread ${messages.map(message => message.replace(' (possible misread)', '')).join(', ')}. Please verify on the image.` };
    }
    return { status: 'mismatch', note: `Difference: ${messages.slice(0, 3).join('; ')}${messages.length > 3 ? '; …' : ''}` };
  }

  function comparePayer(rule, shipper, payer, label) {
    if (!shipper || !shipper.code) return { status: 'missing', note: `${rule} not found in Booking Creation image.` };
    if (!payer || !payer.code) return { status: 'missing', note: `${label} payer not found in Charge image.` };
    const sameCode = String(shipper.code).trim() === String(payer.code).trim();
    const sameCountry = !shipper.country || !payer.country ||
      String(shipper.country).trim().toUpperCase() === String(payer.country).trim().toUpperCase();
    // The payer code identifies the party; the 2-letter country is the part OCR misreads most, so a code match is enough.
    if (sameCode) return { status: 'match', note: `${label} payer matches ${rule}.` };
    return { status: 'mismatch', note: `Please check the correct payer for ${label.toLowerCase()} charges. ${rule} is ${shipper.country || '?'} ${shipper.code} but the ${label.toLowerCase()} payer is ${payer.country || '?'} ${payer.code}.` };
  }

  function validate(model) {
    const booking = model.booking || {}, charge = model.charge || {}, customer = model.customer || {};
    const results = [];
    const country = String((booking.shpr && booking.shpr.country) || '').trim().toUpperCase();
    const applies = country === 'JP';
    const payerRule = (id, label, rule, party, payer) => {
      let result;
      if (!booking.shpr || !booking.shpr.code) result = { status: 'missing', note: 'Shipper not found in Booking Creation image.' };
      else if (!country) result = { status: 'missing', note: 'Shipper country code is not readable.' };
      else if (!applies) result = { status: 'na', note: `Shipper country is ${country}; payer rule applies only to JP.` };
      else result = comparePayer(rule, party, payer, label);
      results.push({ id, group: 'Charge Tab', label: `${label} payer = ${rule}`, ...result });
    };
    // When the contract party (CNPT) is in Japan it pays the prepaid charges instead of the shipper.
    const cnptJapan = !!(booking.notify && booking.notify.code && String(booking.notify.country || '').trim().toUpperCase() === 'JP');
    if (cnptJapan) {
      const result = comparePayer('CNPT', booking.notify, charge.prepaid, 'Prepaid');
      results.push({ id: 'prepaid', group: 'Charge Tab', label: 'Prepaid payer = CNPT', ...result });
    } else payerRule('prepaid', 'Prepaid', 'SHPR', booking.shpr, charge.prepaid);
    payerRule('collect', 'Collect', 'CNEE', booking.cnee, charge.collect);
    // Customer tab: the name beside the party label (Opus System B/L Customer) must match the Name field (ESI Image).
    const parties = [['shipper', 'Shipper'], ['consignee', 'Consignee'], ['notify', 'Notify']];
    const describe = comparison => comparison.status === 'mismatch'
      ? { ...comparison, note: `Opus System B/L Customer and ESI Image names differ. ${comparison.note}` }
      : comparison.status === 'match'
        ? { ...comparison, note: `Opus System B/L Customer matches ESI Image${/abbreviation/.test(comparison.note) ? ' (abbreviation difference only)' : ''}.` }
        : comparison;
    const sameAsConsignee = party => /\bsame\s*as\s*c[o0]ns?[il1]gnee\b/i.test(String((party && party.name) || '')) || /\bsame\s*as\s*cnee\b/i.test(String((party && party.name) || ''));
    parties.forEach(([key, label]) => {
      const party = customer[key] || {};
      if (key === 'notify' && sameAsConsignee(party)) {
        const consignee = customer.consignee || {};
        const comparison = compareNames(party.opusName, consignee.opusName);
        const note = comparison.status === 'match'
          ? 'ESI Image says SAME AS CONSIGNEE; Notify Opus System B/L Customer matches Consignee Opus System B/L Customer.'
          : comparison.status === 'mismatch'
            ? `ESI Image says SAME AS CONSIGNEE, but Notify and Consignee Opus System B/L Customer differ. ${comparison.note}`
            : comparison.note;
        results.push({ id: 'name-notify', group: 'Customer Tab', label: `${label} name`, ...comparison, note, sameAs: true });
        return;
      }
      results.push({ id: `name-${key}`, group: 'Customer Tab', label: `${label} name`, ...describe(compareNames(party.opusName, party.name)) });
    });
    (customer.alsoNotify || []).forEach((party, i) => {
      results.push({ id: `name-also-${i}`, group: 'Customer Tab', label: `Also Notify ${i + 1} name`, ...describe(compareNames(party.opusName, party.name)) });
    });
    return results;
  }

  // ---- OCR word geometry helpers ----
  function cleanText(text) {
    return String(text || '').replace(/^[|\[\]{}()_~'"`]+|[|\[\]{}_~]+$/g, '').trim();
  }
  function prepareWords(words) {
    const out = [];
    (words || []).forEach(word => {
      const text = String(word.text || '');
      const parts = text.split('|').map(cleanText).filter(Boolean);
      const width = (word.x1 - word.x0) / Math.max(1, parts.length);
      parts.forEach((part, index) => out.push({
        text: part, x0: word.x0 + width * index, x1: word.x0 + width * (index + 1), y0: word.y0, y1: word.y1
      }));
    });
    return out;
  }
  const height = word => Math.max(1, word.y1 - word.y0);
  const centerY = word => (word.y0 + word.y1) / 2;
  const sameRow = (a, b) => Math.abs(centerY(a) - centerY(b)) <= Math.max(height(a), height(b)) * 0.6;
  const rowAfter = (anchor, words) => words
    .filter(word => word !== anchor && sameRow(anchor, word) && word.x0 >= anchor.x1 - 2)
    .sort((a, b) => a.x0 - b.x0);
  const isLabelToken = text => /:$/.test(text);

  function unionBox(tokens) {
    const list = tokens.filter(Boolean);
    if (!list.length) return null;
    return {
      x0: Math.min(...list.map(t => t.x0)), y0: Math.min(...list.map(t => t.y0)),
      x1: Math.max(...list.map(t => t.x1)), y1: Math.max(...list.map(t => t.y1))
    };
  }

  function runTokens(tokens, start, limit) {
    const used = [];
    let previous = null;
    for (let i = start; i < tokens.length; i++) {
      const token = tokens[i];
      if (previous && token.x0 - previous.x1 > limit) break;
      if (isLabelToken(token.text) && used.length) break;
      used.push(token);
      previous = token;
    }
    return used;
  }

  function textRun(tokens, start, limit) {
    return runTokens(tokens, start, limit).map(token => token.text).join(' ').trim();
  }

  function countryOf(text) {
    const value = String(text || '');
    if (/^<[A-Za-z]$/.test(value)) return `K${value[1].toUpperCase()}`;
    const stripped = value.replace(/^[\u00ab<\[(|]+/, '');
    return /^[A-Za-z]{2}$/.test(stripped) ? stripped.toUpperCase() : '';
  }

  // Codes are 6 digits; OCR often glues a stray digit from a nearby icon onto the end.
  function codeOf(text) {
    const value = String(text || '').replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, '');
    return /^\d{4,8}$/.test(value) ? value.slice(0, 6) : '';
  }

  function parsePartyRow(anchor, words, gapFactor = 2.6) {
    const tokens = rowAfter(anchor, words);
    const limit = height(anchor) * gapFactor;
    let countryIndex = -1, codeIndex = -1;
    for (let i = 0; i < tokens.length && i < 6; i++) {
      if (codeOf(tokens[i].text)) { codeIndex = i; break; }
    }
    if (codeIndex > 0 && countryOf(tokens[codeIndex - 1].text)) countryIndex = codeIndex - 1;
    let start = 0;
    if (codeIndex >= 0) {
      start = codeIndex + 1;
      while (start < tokens.length && tokens[start].text.length <= 1) start++;
    }
    const nameTokens = runTokens(tokens, start, limit);
    return {
      country: countryIndex >= 0 ? countryOf(tokens[countryIndex].text) : '',
      code: codeIndex >= 0 ? codeOf(tokens[codeIndex].text) : '',
      name: nameTokens.map(token => token.text).join(' ').trim(),
      nameBox: unionBox(nameTokens),
      payerBox: unionBox([countryIndex >= 0 ? tokens[countryIndex] : null, codeIndex >= 0 ? tokens[codeIndex] : null])
    };
  }

  function findAnchors(words, pattern) {
    return words.filter(word => pattern.test(word.text)).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  }

  // Every "country + code" pair in the image, used when the row labels are misread.
  function codePairs(words) {
    const pairs = [];
    words.forEach(word => {
      if (!codeOf(word.text)) return;
      const before = words.filter(item => item !== word && sameRow(word, item) && item.x1 <= word.x0 + 2 && word.x0 - item.x1 < height(word) * 3 && countryOf(item.text))
        .sort((a, b) => b.x1 - a.x1)[0];
      if (before) pairs.push({ country: before, code: word });
      // The country badge is often hidden by an annotation box, so a lone 6-digit code still counts as a party row.
      else if (/^\d{6}$/.test(word.text.replace(/^[^0-9]+|[^0-9]+$/g, ''))) pairs.push({ country: null, code: word });
    });
    return pairs.sort((a, b) => centerY(a.code) - centerY(b.code) || a.code.x0 - b.code.x0);
  }

  function extractBooking(rawWords) {
    const words = prepareWords(rawWords);
    const result = { alsoNotify: [] };
    const ys = {};
    const single = (key, pattern) => {
      const anchor = findAnchors(words, pattern)[0];
      if (!anchor) return;
      result[key] = parsePartyRow(anchor, words);
      ys[key] = centerY(anchor);
    };
    single('shpr', /^(SHPR|SHPF|SPR|SHFR|SHP)[:.;|]?$/i);
    single('cnee', /^(CNEE|CNE|CNFE|CNEF|ONEE)[:.;|]?$/i);
    single('notify', /^(NTFY|NOTIFY|NTF|NFY|CNPT|ONPT|CNFT)[:.;|]?$/i);
    findAnchors(words, /^(ANTF|ANTFY|ANFY)[:.;]?$/i).forEach(anchor => {
      result.alsoNotify.push(parsePartyRow(anchor, words));
    });
    const order = ['shpr', 'cnee', 'notify'];
    const used = Object.values(ys);
    const rows = codePairs(words).filter(pair => !used.some(y => Math.abs(y - centerY(pair.code)) < height(pair.code) * 0.4));
    order.forEach((key, index) => {
      if (result[key]) return;
      const lower = Math.max(-Infinity, ...order.slice(0, index).filter(name => ys[name] !== undefined).map(name => ys[name]));
      const upper = Math.min(Infinity, ...order.slice(index + 1).filter(name => ys[name] !== undefined).map(name => ys[name]));
      const pair = rows.find(item => centerY(item.code) > lower && centerY(item.code) < upper);
      if (!pair) return;
      rows.splice(rows.indexOf(pair), 1);
      ys[key] = centerY(pair.code);
      result[key] = parsePartyRow({ x1: (pair.country || pair.code).x0 - 1, y0: pair.code.y0, y1: pair.code.y1 }, words);
    });
    return result;
  }

  function extractCharge(rawWords) {
    const words = prepareWords(rawWords);
    const result = {};
    // Payer codes are 6 digits; country badges are often unreadable, so the code alone identifies the payer.
    // Invoice totals can be read as a 6-digit number, so numbers on the same row as "Total"/USD are not payer codes. The "US" country badge is not a currency here.
    const amountWords = words.filter(word => /^(total|usd|uso|usb|krw|jpy|eur|cny)$/i.test(word.text));
    const find = pattern => words.filter(word => pattern.test(word.text)).sort((a, b) => b.y0 - a.y0)[0];
    const prepaid = find(/^pre?pai?d$/i);
    const collect = find(/^(collect|oflect|c[o0]llect)$/i);
    const third = find(/^3rd$/i);
    // Weight and CMDT code fields (6-7 digits) sit above the Prepaid/Collect section, so only codes below its header count.
    const headerY = Math.min(...[prepaid, collect, third].filter(Boolean).map(word => word.y1));
    const codes = words.filter(word => /^\d{6,7}$/.test(word.text.replace(/^[^0-9]+|[^0-9]+$/g, '')) && !amountWords.some(item => Math.abs(centerY(item) - centerY(word)) < Math.max(14, height(word) * 1.2)) &&
      (!Number.isFinite(headerY) || word.y0 > headerY));
    if (!codes.length) return result;
    const center = word => (word.x0 + word.x1) / 2;
    const left = Math.min(...words.map(word => word.x0));
    const right = Math.max(...words.map(word => word.x1));
    const columnWidth = third && collect ? center(third) - center(collect) : prepaid && collect ? center(collect) - center(prepaid) : 0;
    // Prepaid, Collect and 3rd Party are equal-width columns, so any two readable headers locate the boundaries.
    const split = prepaid && collect ? (center(prepaid) + center(collect)) / 2
      : collect && columnWidth ? center(collect) - columnWidth / 2
      : prepaid && third ? (center(prepaid) + center(third)) / 2 - (center(third) - center(prepaid)) / 4
      : (left + right) / 2;
    const limit = third ? (center(collect || third) + center(third)) / 2 : Infinity;
    const pick = list => list.sort((a, b) => centerY(b) - centerY(a) || a.x0 - b.x0)[0];
    const build = code => {
      const badge = words.filter(item => item !== code && sameRow(code, item) && item.x1 <= code.x0 + 2 && code.x0 - item.x1 < height(code) * 3 && countryOf(item.text))
        .sort((a, b) => b.x1 - a.x1)[0];
      return { country: badge ? countryOf(badge.text) : '', code: codeOf(code.text), payerBox: unionBox([badge, code]) };
    };
    const first = pick(codes.filter(word => center(word) < split));
    const second = pick(codes.filter(word => center(word) >= split && center(word) < limit));
    if (first) result.prepaid = build(first);
    if (second) result.collect = build(second);
    return result;
  }

  function isNameToken(token) {
    return /[A-Za-z0-9]/.test(token.text) && !/^[a-z]{1,2}$/.test(token.text);
  }

  function cleanName(text) {
    return text.split(/\s+/).filter(part => isNameToken({ text: part })).join(' ');
  }

  const PARTY_LABELS = [['shipper', 'shipper'], ['consignee', 'consignee'], ['notify', 'notify']];

  // Small screenshots make OCR garble the party labels ("Conmgnee", "Nouty"), so labels are matched loosely.
  // Labels in the left column are Shipper / Consignee / Notify; a Notify-like label in the right column is the Also Notify (A/Notify) party.
  function partyKey(text, leftColumn) {
    const letters = String(text || '').replace(/[^a-z]/gi, '').toLowerCase();
    if (letters.length < 4) return '';
    if (letters.length >= 6 && letters[0] === 'a' && editDistance(letters, 'anotify') <= 2) return 'alsoNotify';
    if (!leftColumn) {
      return letters.length >= 5 && (editDistance(letters, 'anotify') <= 2 || editDistance(letters, 'notify') <= 2) ? 'alsoNotify' : '';
    }
    const hit = PARTY_LABELS.find(([, target]) => editDistance(letters, target) <= (target.length >= 6 ? 2 : 1) ||
      (letters.length >= 5 && letters[0] === target[0] && letters.slice(-1) === target.slice(-1) && editDistance(letters, target) <= 3));
    return hit ? hit[0] : '';
  }

  // Labels may be readable in only some OCR passes, so anchors are collected from all passes.
  function findCustomerAnchors(passes) {
    const anchors = [];
    (passes || []).map(prepareWords).forEach(words => {
      if (!words.length) return;
      const leftEdge = Math.min(...words.map(word => word.x0));
      const widest = Math.max(...words.map(word => word.x1), 1);
      const also = new Set();
      words.forEach(word => {
        if (!/^also$/i.test(word.text)) return;
        const next = words.find(item => item !== word && sameRow(word, item) && item.x0 >= word.x1 - 2 && /^notify$/i.test(item.text));
        if (next) also.add(next);
      });
      words.forEach(word => {
        const left = word.x0 <= leftEdge + widest * 0.1;
        const key = also.has(word) ? 'alsoNotify' : partyKey(word.text, left);
        if (!key) return;
        const duplicate = anchors.some(item => item.key === key && (key !== 'alsoNotify' || Math.abs(centerY(item.word) - centerY(word)) < height(word) * 1.5));
        if (duplicate) return;
        anchors.push({ key, word });
      });
    });
    return anchors.sort((a, b) => centerY(a.word) - centerY(b.word));
  }

  // The two areas to re-read at high zoom: the Opus row beside the label and the ESI name field below it.
  function partyRegions(key, anchor) {
    const h = height(anchor);
    const cy = centerY(anchor);
    const opus = { x0: anchor.x1 + h * 2, y0: cy - h * 0.9, x1: anchor.x0 + h * 30, y1: cy + h * 0.9 };
    const esi = key === 'alsoNotify'
      ? { x0: anchor.x0 + h * 2, y0: cy + h * 3.6, x1: anchor.x0 + h * 40, y1: cy + h * 9 }
      : { x0: anchor.x0 + h * 1.5, y0: cy + h * 1.4, x1: anchor.x0 + h * 30, y1: cy + h * 3.6 };
    return [opus, esi];
  }

  // Reads one pass at a known label position: Opus name is on the label row, ESI name is in the Name field below it.
  function readParty(anchor, key, words) {
    const h = height(anchor);
    const bound = anchor.x0 + h * 30;
    const row = words.filter(word => sameRow(anchor, word) && word.x0 >= anchor.x1 - 2 && word.x0 < bound).sort((a, b) => a.x0 - b.x0);
    const codeAt = row.findIndex(word => /^\d{5,8}$/.test(word.text));
    const trimTail = tokens => (tokens.length > 2 && tokens[tokens.length - 1].text.length === 1 ? tokens.slice(0, -1) : tokens);
    const opusTokens = trimTail(runTokens((codeAt >= 0 ? row.slice(codeAt + 1) : row.filter(word => word.x0 >= anchor.x1 + h * 7))
      .filter(word => isNameToken(word) && !/^\d+$/.test(word.text)), 0, h * 2));
    const top = centerY(anchor);
    let esiTokens = [];
    if (key === 'alsoNotify') {
      // Name & Address is a multi-line box: the name is on its first lines, before the street address starts.
      const inBlock = words.filter(word => centerY(word) > top + h * 3.6 && word.x0 >= anchor.x0 + h * 2 && word.x0 < anchor.x0 + h * 40 && isNameToken(word) && !/^(tax|payer|id)$/i.test(word.text))
        .sort((a, b) => centerY(a) - centerY(b) || a.x0 - b.x0);
      const rows = [];
      inBlock.forEach(word => {
        const last = rows[rows.length - 1];
        if (last && sameRow(last[0], word)) last.push(word); else rows.push([word]);
      });
      if (rows.length > 1 && rows[0].length <= 2 && rows[0].every(word => word.text.length <= 3)) rows.shift();
      let previous = null;
      for (const line of rows) {
        line.sort((a, b) => a.x0 - b.x0);
        if (previous && centerY(line[0]) - centerY(previous[0]) > h * 2.6) break;
        if (rows.indexOf(line) >= 3 || (esiTokens.length && /^\d/.test(line[0].text))) break;
        esiTokens = esiTokens.concat(runTokens(line, 0, h * 2));
        previous = line;
      }
    } else {
      const below = words.filter(word => centerY(word) > top + h * 1.4 && centerY(word) < top + h * 3.8 && word.x0 >= anchor.x0 + h * 1.5 && word.x0 < bound && !/^name:?$/i.test(word.text))
        .sort((a, b) => centerY(a) - centerY(b) || a.x0 - b.x0);
      const firstRow = below[0] ? below.filter(word => sameRow(below[0], word)).sort((a, b) => a.x0 - b.x0) : [];
      esiTokens = runTokens(firstRow.filter(isNameToken), 0, h * 2);
    }
    return {
      opusName: cleanName(opusTokens.map(token => token.text).join(' ')), opusBox: unionBox(opusTokens),
      name: cleanName(esiTokens.map(token => token.text).join(' ')), nameBox: unionBox(esiTokens)
    };
  }

  // Names are read from every pass (plus any high-zoom re-reads of the name areas) and the Opus/ESI pair that agrees best is reported.
  function extractCustomerPasses(passes, refined) {
    const anchors = findCustomerAnchors(passes);
    const prepared = [...(passes || []).map(words => ({ words: prepareWords(words), refined: false })), ...(refined || []).map(words => ({ words: prepareWords(words), refined: true }))];
    const result = { alsoNotify: [] };
    const plausible = text => normalizeName(text).join('').length >= 3;
    anchors.forEach(({ key, word }) => {
      if (key !== 'alsoNotify' && result[key]) return;
      const reads = prepared.map(pass => ({ ...readParty(word, key, pass.words), refined: pass.refined }));
      const opus = reads.filter(read => plausible(read.opusName));
      const esi = reads.filter(read => plausible(read.name));
      const norm = text => normalizeName(text).join(' ');
      // A read that agrees with the other passes is more trustworthy than a lone lucky match, so agreement counts too.
      const consensus = (list, text, field) => {
        const x = norm(text);
        if (list.length < 2) return 0;
        return list.reduce((sum, item) => sum + editDistance(x, norm(item[field])) / Math.max(x.length, norm(item[field]).length, 1), 0) / (list.length - 1);
      };
      let best = null, bestScore = Infinity;
      opus.forEach(a => esi.forEach(b => {
        const x = norm(a.opusName), y = norm(b.name);
        const score = editDistance(x, y) / Math.max(x.length, y.length, 1) + 0.6 * (consensus(opus, a.opusName, 'opusName') + consensus(esi, b.name, 'name')) - (a.refined ? 0.002 : 0) - (b.refined ? 0.002 : 0) - (a === b ? 0.001 : 0);
        if (score < bestScore) { best = { opusName: a.opusName, opusBox: a.opusBox, name: b.name, nameBox: b.nameBox }; bestScore = score; }
      }));
      if (!best && reads.length) {
        const only = reads.sort((a, b) => (b.opusName + b.name).length - (a.opusName + a.name).length)[0];
        if (only.opusName || only.name) best = { opusName: only.opusName, opusBox: only.opusBox, name: only.name, nameBox: only.nameBox };
      }
      if (!best) return;
      if (key === 'alsoNotify') result.alsoNotify.push(best);
      else result[key] = best;
    });
    return result;
  }

  const extractCustomer = words => extractCustomerPasses([words]);

  function mergeExtracted(list) {
    const merged = { alsoNotify: [] };
    list.forEach(item => Object.entries(item || {}).forEach(([key, value]) => {
      if (key === 'alsoNotify') merged.alsoNotify.push(...value);
      else if (!merged[key]) merged[key] = value;
    }));
    return merged;
  }

  // Several OCR passes read the same image slightly differently; keep the answer most passes agree on.
  function voteExtracted(list) {
    const passes = (list || []).filter(Boolean);
    const voted = { alsoNotify: [] };
    const keys = new Set(passes.flatMap(item => Object.keys(item)).filter(key => key !== 'alsoNotify'));
    keys.forEach(key => {
      const candidates = passes.map(item => item[key]).filter(Boolean);
      const signature = value => value.code ? value.code : `${normalizeName(value.opusName).join(' ')}|${normalizeName(value.name).join(' ')}`;
      const counts = new Map();
      candidates.forEach(value => counts.set(signature(value), (counts.get(signature(value)) || 0) + 1));
      const best = Math.max(...counts.values());
      const winners = candidates.filter(value => counts.get(signature(value)) === best);
      winners.sort((a, b) => String(b.name || '').length - String(a.name || '').length);
      const complete = winners.find(value => value.country || !value.code) || winners[0];
      if (!complete) return;
      voted[key] = complete;
      if (complete.code) {
        const tally = new Map();
        candidates.filter(value => value.code === complete.code && value.country)
          .forEach(value => tally.set(value.country, (tally.get(value.country) || 0) + 1));
        const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0];
        if (top) voted[key] = { ...complete, country: top[0] };
      }
    });
    voted.alsoNotify = passes.map(item => item.alsoNotify || []).sort((a, b) => b.length - a.length)[0] || [];
    return voted;
  }

  const api = { normalizeName, compareNames, comparePayer, validate, extractBooking, extractCharge, extractCustomer, extractCustomerPasses, findCustomerAnchors, partyRegions, mergeExtracted, voteExtracted };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.payerValidatorCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
