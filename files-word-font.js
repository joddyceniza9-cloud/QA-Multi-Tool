(function (root) {
  'use strict';

  function weight(font) {
    if (!font || font.isType3Font) return 'unknown';
    const name = typeof font.name === 'string' ? font.name.replace(/^[A-Z]{6}\+/, '') : '';
    const cssWeight = font.cssFontInfo && font.cssFontInfo.fontWeight;
    if (/\b(?:bold|bolder)\b/i.test(String(cssWeight)) ||
        (Number.isFinite(Number(cssWeight)) && Number(cssWeight) >= 600) ||
        /bold|black|heavy|demi/i.test(name)) return 'bold';
    if (/^(?:normal|regular|[1-5]00)$/i.test(String(cssWeight)) ||
        /regular|normal|roman|book|light|thin/i.test(name) ||
        /^(?:Arial(?:MT)?|Courier(?:NewPSMT)?|Helvetica|Times)(?:[-, ](?:Italic|Oblique))?$/i.test(name)) return 'normal';
    return 'unknown';
  }

  root.filesWordFont = { weight };
  if (typeof module !== 'undefined') module.exports = root.filesWordFont;
})(typeof window !== 'undefined' ? window : globalThis);
