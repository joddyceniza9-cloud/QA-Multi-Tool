window.createExportWordSettings = function createExportWordSettings(onChange) {
  const key = 'files_diffchecker_word_finder_settings_v1';
  const defaults = [{ id: 'grp_1', name: 'Group 1 (Yellow)', color: '#fde047', keywords: '' }];
  const form = document.getElementById('wordForm');
  const dialog = document.getElementById('wordDialog');
  const wholeWord = document.getElementById('wholeWord');
  const groups = document.getElementById('wordGroups');
  const status = form.querySelector('.dialog-status');
  let draftGroups = [];
  let draftOutdated = false;
  const state = { settings: { colorGroups: structuredClone(defaults), wholeWord: false }, error: '' };
  window.hardcodedWordGroups.mount(document.getElementById('hardcodedGroupsButton'), onChange);

  function showStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }
  function read() {
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : {};
      if (!stored || typeof stored !== 'object' || Array.isArray(stored) ||
          (stored.colorGroups !== undefined && (!Array.isArray(stored.colorGroups) ||
            stored.colorGroups.some(group => !group ||
              (group.id !== undefined && typeof group.id !== 'string') ||
              (group.name !== undefined && typeof group.name !== 'string') ||
              (group.keywords !== undefined && typeof group.keywords !== 'string') ||
              (group.color !== undefined && (typeof group.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(group.color))))))) {
        throw new Error('Invalid Word Finder settings.');
      }
      state.settings = {
        colorGroups: stored.colorGroups && stored.colorGroups.length
          ? stored.colorGroups.map((group, index) => ({
            ...group, id: group.id || `grp_shared_${index}`, name: group.name || '',
            color: group.color || '#fde047', keywords: group.keywords || ''
          }))
          : structuredClone(defaults),
        wholeWord: Boolean(stored.wholeWord)
      };
      state.error = '';
    } catch (error) {
      console.error('Could not load Word Finder settings:', error);
      state.error = 'Could not load Export Word Finder settings. Check the settings before searching.';
    }
  }
  function createField(labelText, type, value, onInput) {
    const label = document.createElement('label');
    label.textContent = labelText;
    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    else input.rows = 3;
    input.value = value;
    input.addEventListener('input', () => onInput(input.value));
    label.appendChild(input);
    return label;
  }
  function renderGroups() {
    groups.replaceChildren();
    draftGroups.forEach((group, index) => {
      const card = document.createElement('div');
      card.className = 'group-card';
      card.append(
        createField('Group name', 'text', group.name, value => { group.name = value; }),
        createField('Highlight color', 'color', group.color, value => { group.color = value; }),
        createField('Words or phrases (comma or newline separated)', 'textarea', group.keywords, value => { group.keywords = value; })
      );
      if (draftGroups.length > 1) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'secondary';
        remove.textContent = 'Remove Group';
        remove.addEventListener('click', () => {
          draftGroups.splice(index, 1);
          renderGroups();
        });
        card.appendChild(remove);
      }
      groups.appendChild(card);
    });
  }
  function open() {
    read();
    draftOutdated = false;
    draftGroups = structuredClone(state.settings.colorGroups);
    wholeWord.checked = state.settings.wholeWord;
    renderGroups();
    showStatus(state.error, Boolean(state.error));
    if (!dialog.open) dialog.showModal();
  }
  document.getElementById('addWordGroup').addEventListener('click', () => {
    draftGroups.push({ id: `grp_${Date.now()}_${draftGroups.length}`, name: `Group ${draftGroups.length + 1}`, color: '#93c5fd', keywords: '' });
    renderGroups();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (draftOutdated) {
      showStatus('Settings changed in the other tool. Close and reopen this window before saving.', true);
      return;
    }
    try {
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : {};
      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('Invalid saved settings.');
      const next = {
        ...stored, wholeWord: wholeWord.checked,
        colorGroups: draftGroups.map(group => ({ ...group, name: group.name.trim() || 'Unnamed Group' }))
      };
      localStorage.setItem(key, JSON.stringify(next));
      state.settings = { colorGroups: next.colorGroups, wholeWord: next.wholeWord };
      state.error = '';
    } catch (error) {
      console.error('Could not save Export Word Finder settings:', error);
      showStatus('Could not save Export Word Finder settings. Check browser storage.', true);
      return;
    }
    dialog.close();
    onChange();
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      read();
      if (dialog.open) {
        draftOutdated = true;
        showStatus('Settings changed in the other tool. Close and reopen this window before saving.', true);
      }
      onChange();
    }
  });
  read();
  return { state, read, open };
};
