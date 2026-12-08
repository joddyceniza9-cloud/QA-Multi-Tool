(function (root) {
  'use strict';

  function anchor(lines, pattern, x, y, tolerance = 0.035) {
    for (const line of lines) {
      const match = pattern.exec(line.text);
      if (!match) continue;
      const span = line.spans.find(item => item.start <= match.index && item.end > match.index);
      if (!span) continue;
      const word = span.word;
      const centerY = word.y + word.height / 2;
      if (Math.abs(word.x - x) <= tolerance && Math.abs(centerY - y) <= tolerance) {
        return centerY;
      }
    }
    return null;
  }

  function separator(lines, from, to) {
    const candidates = lines.flatMap(line => line.spans.map(span => span.word))
      .filter(word => /^-{20,}$/.test(word.text) && word.width > 0.7)
      .map(word => word.y + word.height / 2)
      .filter(y => y > from && y < to);
    return candidates.length ? Math.min(...candidates) : null;
  }

  function box(left, top, right, bottom) {
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  function detect(side, pages) {
    if (pages.length !== 2) return null;
    const [first, second] = pages;
    if (side === 'original') {
      const shipper = anchor(first, /\bSHIPPER\b/i, 0.063, 0.172);
      const forwarding = anchor(first, /\bFORWARDING\s+AGENT\s+REFERENCE\b/i, 0.492, 0.172);
      const consignee = anchor(first, /\bCONSIGNEE\b/i, 0.063, 0.275);
      const notify = anchor(first, /\bNOTIFY\s+PARTY\b/i, 0.492, 0.275);
      const endParties = anchor(first, /\bALSO\s+NOTIFY\b/i, 0.063, 0.378);
      const marks = anchor(first, /\bSHIPPING\s+MARK\b/i, 0.063, 0.727);
      const description = anchor(first, /\bDESCRIPTION\s+OF\b/i, 0.305, 0.719);
      const container = anchor(second, /\bCONTAINER\s+NO\b/i, 0.091, 0.198, 0.045);
      const remark = anchor(second, /\bREMARK\s*\(B\/L\s+Handling\)/i, 0.063, 0.251, 0.045);
      const manifest = anchor(second, /\bC\/M\s*\(Container\s+Manifest\)/i, 0.064, 0.474, 0.08);
      const title = anchor(first, /\be-Shipping\s+Instruction\b/i, 0.351, 0.109);
      if ([shipper, forwarding, consignee, notify, endParties, marks, description, container, remark, manifest, title].some(value => value === null) ||
          !(shipper < consignee && consignee < endParties && container < remark && remark < manifest)) return null;
      return [
        [
          box(0.05, shipper + 0.003, 0.485, consignee - 0.003),
          box(0.485, forwarding + 0.003, 0.96, notify - 0.003),
          box(0.05, consignee + 0.003, 0.485, endParties - 0.003),
          box(0.485, notify + 0.003, 0.96, endParties - 0.003),
          box(0.05, Math.max(marks, description) + 0.014, 0.30, 0.99),
          box(0.30, Math.max(marks, description) + 0.014, 0.96, 0.99)
        ],
        [
          box(0.05, 0.025, 0.30, container - 0.012),
          box(0.30, 0.025, 0.96, container - 0.012),
          box(0.05, remark + 0.006, 0.96, manifest - 0.012)
        ]
      ];
    }
    if (side === 'changed') {
      const shipper = anchor(first, /\bSHIPPER\s*\/\s*EXPORTER\b/i, 0.052, 0.083);
      const consignee = anchor(first, /\bCONSIGNEE\b/i, 0.052, 0.174);
      const notify = anchor(first, /\bNOTIFY\s+PARTY\b/i, 0.052, 0.259);
      const endParties = anchor(first, /\bPRE-CARRIAGE\s+BY\b/i, 0.052, 0.344);
      const marks = anchor(first, /\bMARKS\s*&\s*NUMBERS\b/i, 0.104, 0.453);
      const description = anchor(first, /\bDESCRIPTION\s+OF\s+GOODS\b/i, 0.477, 0.449);
      const continuation = anchor(first, /\bCONTINUED\b/i, 0.399, 0.671, 0.08);
      const marks2 = anchor(second, /\bMARKS\s*&\s*NUMBERS\b/i, 0.102, 0.104);
      const description2 = anchor(second, /\bDESCRIPTION\s+OF\s+GOODS\b/i, 0.462, 0.1);
      const start = marks === null ? null : separator(first, marks + 0.005, 0.58);
      const end = marks2 === null ? null : separator(second, marks2 + 0.005, 0.25);
      if ([shipper, consignee, notify, endParties, marks, description, continuation, marks2, description2, start, end].some(value => value === null) ||
          !(shipper < consignee && consignee < notify && notify < endParties && start < continuation && marks2 < end)) return null;
      return [
        [
          box(0.045, shipper + 0.003, 0.55, consignee - 0.003),
          box(0.045, consignee + 0.003, 0.55, notify - 0.003),
          box(0.045, notify + 0.003, 0.55, endParties - 0.003),
          box(0.045, start + 0.003, 0.23, continuation - 0.005),
          box(0.34, start + 0.003, 0.69, continuation - 0.005)
        ],
        [
          box(0.045, Math.max(marks2, description2) + 0.006, 0.23, end - 0.004),
          box(0.33, Math.max(marks2, description2) + 0.006, 0.69, end - 0.004)
        ]
      ];
    }
    return null;
  }

  function contains(box, word) {
    const x = word.x + word.width / 2;
    const y = word.y + word.height / 2;
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  }

  function looksLikeSample(side, pages) {
    const first = pages[0] || [];
    if (side === 'original') return first.some(line => /\be-Shipping\s+Instruction\b/i.test(line.text));
    if (side === 'changed') {
      return first.some(line => /\bSHIPPER\s*\/\s*EXPORTER\b/i.test(line.text)) &&
        first.some(line => /\b(?:SEA\s+WAYBILL|MARKS\s*&\s*NUMBERS)\b/i.test(line.text));
    }
    return false;
  }

  root.filesWordFields = { detect, contains, looksLikeSample };
  if (typeof module !== 'undefined') module.exports = root.filesWordFields;
})(typeof window !== 'undefined' ? window : globalThis);
