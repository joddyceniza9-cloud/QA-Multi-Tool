(() => {
  'use strict';

  function sanitizeBookingCandidate(rawCandidate) {
    const stopWords = new Set([
      'DATE', 'DETAILS', 'DETAIL', 'NUMBER', 'NO', 'NUM', 'REF', 'REFERENCE',
      'STATUS', 'FORM', 'INFO', 'PAGE', 'NAME', 'TYPE', 'CONFIRMATION',
      'VERSION', 'REQUEST', 'REQUESTED', 'SUMMARY', 'PARTY', 'OFFICE', 'NOTES',
      'CREATION', 'CREATION1', 'CONTACT', 'STAFF'
    ]);
    const cleaned = String(rawCandidate || '')
      .replace(/^[:\-=#.\s]+/, '')
      .replace(/[,.;:)\]]+$/, '')
      .trim();
    if (cleaned.length >= 3 && cleaned.length <= 30 && /\d/.test(cleaned) &&
        !stopWords.has(cleaned.toUpperCase()) && !/^CREATION\d*$/i.test(cleaned) &&
        !/^\d{1,2}[-\/\.]\d{1,2}[-\/\.]\d{2,4}$/.test(cleaned) &&
        !/^\d{4}[-\/\.]\d{1,2}[-\/\.]\d{1,2}$/.test(cleaned)) return cleaned;
    return '';
  }

  function isStandaloneBookingLabel(text) {
    const clean = String(text || '').replace(/[:\-=#.\s]+$/g, '').trim();
    return /^(?:booking|bkg|b\s*k\s*g|8kg|bk6|bkc)(?:\s*(?:number|no\.?|#|num|id|ref(?:erence)?|code))?$/i.test(clean);
  }

  function extractBookingNumberFromText(text) {
    if (!text) return '';
    const patterns = [
      /\b(?:booking|bkg\.?|b\s*k\s*g|(?:8kg|bk6|bkc))\s*(?:number|no\.?|n0\.?|ng\.?|#|num|nbr|id|ref(?:erence)?|code)\s*(?:[:\-=#|]\s*|\s+)([A-Z0-9][A-Z0-9\-_\/]{2,28})/gi,
      /\b(?:booking|bkg\.?|b\s*k\s*g)\s*(?:number|no\.?|n0\.?|ng\.?|#|num|id|ref(?:erence)?|code)?\s*[:\-=#|]\s*([A-Z0-9][A-Z0-9\-_\/]{2,28})/gi,
      /\b(?:booking|bkg\.?|b\s*k\s*g)\s+(?!creation\b|staff\b|office\b|date\b|status\b|contact\b)([A-Z]{2,5}\s*\d{4,14})/gi,
      /\b(?:reservation|confirmation|shipment)\s*(?:number|no\.?|#|id|ref)\s*[:\-=#|\s]\s*([A-Z0-9][A-Z0-9\-_\/]{3,28})/gi
    ];
    for (const regex of patterns) {
      let match;
      while ((match = regex.exec(text)) !== null) {
        const valid = sanitizeBookingCandidate((match[1] || '').replace(/\s+/g, ''));
        if (valid) return valid;
      }
    }
    return '';
  }

  window.bookingNumberHelpers = { sanitizeBookingCandidate, isStandaloneBookingLabel, extractBookingNumberFromText };
})();
