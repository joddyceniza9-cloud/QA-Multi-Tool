(() => {
  'use strict';
  if (document.body.classList.contains('files-result')) return;

  const inputs = ['original', 'changed'].map(id => document.getElementById(id));
  const results = document.getElementById('wordResults');
  const status = document.getElementById('wordStatus');
  const layout = document.querySelector('.diff-layout');
  const panel = document.getElementById('wordPanel');
  const matchesByInput = new Map();
  let activeMatch = null;
  const wordFinder = window.createExportWordSettings(refresh);

  window.renderDiffInputText = (textarea, lineNumber, line) => {
    const fragment = document.createDocumentFragment();
    const lines = matchesByInput.get(textarea.id);
    const matches = lines ? lines.get(lineNumber) || [] : [];
    let position = 0;
    matches.forEach(match => {
      fragment.appendChild(document.createTextNode(line.slice(position, match.lineStart)));
      const mark = document.createElement('mark');
      mark.textContent = line.slice(match.lineStart, match.lineEnd);
      mark.style.setProperty('--word-color', match.info.color);
      mark.dataset.matchId = match.id;
      mark.title = match.info.tooltip;
      if (activeMatch === match.id) mark.classList.add('active');
      fragment.appendChild(mark);
      position = match.lineEnd;
    });
    fragment.appendChild(document.createTextNode(line.slice(position)));
    return fragment;
  };

  function showStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }
  function refresh() {
    results.replaceChildren();
    matchesByInput.clear();
    activeMatch = null;
    if (wordFinder.state.error) {
      showStatus(wordFinder.state.error, true);
    } else {
      const settings = wordFinder.state.settings;
      let search;
      try {
        search = window.buildWordFinderSearch(settings.colorGroups, settings.wholeWord);
      } catch (error) {
        console.error('Could not load hardcoded group settings:', error);
        showStatus('Could not load hardcoded group settings. Check browser storage.', true);
        inputs.forEach(updateInputLines);
        return;
      }
      if (!search.hasTerms) {
        showStatus('No saved words. Open Word Finder Settings to add some.');
      } else {
        let count = 0;
        const fragment = document.createDocumentFragment();
        inputs.forEach(textarea => {
          const matches = new Map();
          let offset = 0;
          textarea.value.split('\n').forEach((line, lineNumber) => {
            for (const found of search.find(line)) {
              const info = found.info;
              if (!info) throw new Error('Word Finder could not identify a matched keyword.');
              const match = {
                id: `${textarea.id}-${count++}`, textarea, lineNumber, line, info, text: found.text,
                lineStart: found.index, lineEnd: found.end,
                start: offset + found.index, end: offset + found.end
              };
              if (!matches.has(lineNumber)) matches.set(lineNumber, []);
              matches.get(lineNumber).push(match);
              const button = document.createElement('button');
              button.type = 'button';
              button.className = 'word-result';
              button.title = info.tooltip;
              const title = document.createElement('strong');
              const swatch = document.createElement('span');
              swatch.className = 'swatch';
              swatch.style.backgroundColor = info.color;
              title.append(swatch, document.createTextNode(`${match.text} · ${info.groupName}`));
              const detail = document.createElement('span');
              detail.className = 'word-detail';
              detail.textContent = `${textarea.id === 'original' ? 'Original' : 'Changed'} · Line ${lineNumber + 1}: ${line}`;
              button.append(title, detail);
              button.addEventListener('click', () => focusMatch(match));
              fragment.appendChild(button);
            }
            offset += line.length + 1;
          });
          matchesByInput.set(textarea.id, matches);
        });
        results.appendChild(fragment);
        showStatus(`${count} match(es).`);
      }
    }
    inputs.forEach(updateInputLines);
  }
  function focusMatch(match) {
    activeMatch = match.id;
    inputs.forEach(updateInputLines);
    const textarea = match.textarea;
    const mark = textarea.parentElement.querySelector(`mark[data-match-id="${match.id}"]`);
    textarea.focus();
    textarea.setSelectionRange(match.start, match.end);
    if (mark) {
      const markRect = mark.getClientRects()[0];
      const inputRect = textarea.getBoundingClientRect();
      if (markRect) {
        textarea.scrollTop += markRect.top - inputRect.top - textarea.clientHeight / 2;
        textarea.scrollLeft += markRect.left - inputRect.left - textarea.clientWidth / 2;
      }
    }
  }
  window.refreshDiffWordFinder = refresh;
  inputs.forEach(textarea => textarea.addEventListener('input', refresh));
  document.getElementById('findWords').addEventListener('click', () => {
    wordFinder.read();
    refresh();
  });
  document.querySelectorAll('.open-word-settings').forEach(button => button.addEventListener('click', () => wordFinder.open()));
  document.getElementById('toggleWordPanel').addEventListener('click', event => {
    const collapsed = panel.classList.toggle('collapsed');
    layout.classList.toggle('word-hidden', collapsed);
    const button = event.currentTarget;
    button.setAttribute('aria-expanded', String(!collapsed));
    button.textContent = collapsed ? '<' : '>';
    button.title = button.ariaLabel = collapsed ? 'Show Word Finder' : 'Hide Word Finder';
  });
  refresh();
})();
