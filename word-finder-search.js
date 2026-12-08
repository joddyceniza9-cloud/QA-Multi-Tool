window.buildWordFinderSearch = function buildWordFinderSearch(groups, wholeWord) {
  const entries = [];
  groups.forEach(group => {
    (group.keywords || '').split(/[\n,]+/).map(word => word.trim()).filter(Boolean).forEach(keyword => {
      entries.push({
        keyword,
        lower: keyword.toLowerCase(),
        groupId: group.id,
        groupName: group.name || 'Unnamed Group',
        color: group.color
      });
    });
  });
  entries.sort((a, b) => b.keyword.length - a.keyword.length);
  const entryByLower = new Map();
  entries.forEach(entry => {
    if (!entryByLower.has(entry.lower)) entryByLower.set(entry.lower, entry);
  });
  const body = entries.map(entry => entry.keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = body ? new RegExp(wholeWord ? `\\b(?:${body})\\b` : `(?:${body})`, 'gi') : null;
  const hardcodedEnabled = window.hardcodedWordGroups.hasEnabled();
  return {
    entries, entryByLower, regex,
    hasTerms: Boolean(regex) || hardcodedEnabled,
    find(text, includeMatch = () => true) {
      const matches = [];
      if (regex) {
        regex.lastIndex = 0;
        let match;
        while ((match = regex.exec(text))) {
          matches.push({ index: match.index, end: match.index + match[0].length, text: match[0],
            info: entryByLower.get(match[0].toLowerCase()) });
        }
      }
      return window.hardcodedWordGroups.combine(text, matches.concat(window.hardcodedWordGroups.find(text)).filter(includeMatch));
    }
  };
};

window.groupWordFinderMatches = function groupWordFinderMatches(matches) {
  const groups = new Map();
  matches.forEach(match => {
    const key = match.info.groupId;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(match);
  });
  return [...groups.entries()].sort(([a], [b]) =>
    Number(a.split('+').some(id => id.startsWith('sanctions:'))) -
    Number(b.split('+').some(id => id.startsWith('sanctions:'))))
    .map(([, group]) => group);
};
