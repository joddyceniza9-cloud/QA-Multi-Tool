(function (root) {
  'use strict';

  const defaultRemoveWords = [
    'SEAL', 'SEALS', 'SEAL NOS', 'NOS', 'CNTR', 'CTNR', 'CONTENEDOR',
    'WE', 'WEIGHT', 'KG', 'KGS', 'KILOGRAM', 'KILOGRAMS',
    'PALLET', 'PALLETS', 'PALL', 'PALLE', 'PACKAGE', 'PACKAGES', 'PKG', 'PKGS', 'PX'
  ];

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function wordPattern(word) {
    const escaped = escapeRegExp(word.trim()).replace(/\s+/g, '\\s+');
    const start = /^\w/.test(word.trim()) ? '(?<![A-Za-z0-9_])' : '';
    const end = /\w$/.test(word.trim()) ? '(?![A-Za-z0-9_])' : '';
    return new RegExp(start + escaped + end, 'gi');
  }

  function validateCut(cut) {
    if (!cut || (!cut.count && !cut.detected)) return { active: false };
    const sizes = (cut.sizes || []).slice(0, cut.count);
    const detected = Number(cut.detected);
    if (!Number.isInteger(cut.count) || cut.count < 2 || !Number.isInteger(detected) || detected < 2 ||
        sizes.length !== cut.count || !sizes.every(size => Number.isInteger(size) && size > 0)) {
      return { active: false, warning: 'Cut was skipped: enter the number of lines, the detected characters, and the characters for every line.' };
    }
    const total = sizes.reduce((sum, size) => sum + size, 0);
    if (total !== detected) {
      return { active: false, warning: `Cut was skipped: the line sizes add up to ${total}, but ${detected} characters were detected.` };
    }
    return { active: true, detected, sizes };
  }

  function format({ text = '', removeBox = '', removeWords = [], cut = null, lineLimit = 0, breakBefore = '' }) {
    let raw = text.replace(/\u00A0/g, ' ');
    removeBox.split('\n').forEach(target => {
      const exact = target.replace(/\u00A0/g, ' ').trim();
      if (exact) raw = raw.replace(new RegExp(escapeRegExp(exact), 'gi'), '');
    });
    [...new Set(removeWords.map(word => word.trim()).filter(Boolean))]
      .sort((a, b) => b.length - a.length)
      .forEach(word => { raw = raw.replace(wordPattern(word), ' '); });

    const rule = validateCut(cut);
    const prefixes = String(breakBefore || '').split(',').map(item => item.trim().toUpperCase()).filter(Boolean);
    const output = [];
    let nonEmpty = 0;
    raw.split('\n').forEach(line => {
      line.split(/[\/,\\:;\s]+/).filter(Boolean).forEach(token => {
        const pieces = [];
        if (rule.active && token.length === rule.detected) {
          let position = 0;
          rule.sizes.forEach(size => {
            pieces.push(token.slice(position, position + size));
            position += size;
          });
        } else {
          pieces.push(token);
        }
        pieces.forEach(piece => {
          const upper = piece.toUpperCase();
          if (output.length && output[output.length - 1] !== '' && prefixes.some(prefix => upper.startsWith(prefix))) {
            output.push('');
            nonEmpty = 0;
          }
          output.push(piece);
          nonEmpty++;
          if (lineLimit > 0 && nonEmpty >= lineLimit) {
            output.push('');
            nonEmpty = 0;
          }
        });
      });
    });
    if (output.length && output[output.length - 1] === '') output.pop();
    return { text: output.join('\n'), warning: rule.warning || '' };
  }

  root.sealFormatter = { format, defaultRemoveWords };
  if (typeof module !== 'undefined') module.exports = root.sealFormatter;
})(typeof window !== 'undefined' ? window : globalThis);
