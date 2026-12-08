(() => {
  'use strict';

  pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js';
  const appearanceKey = 'filesDiffcheckerAppearance';
  const fontKey = 'filesDiffcheckerFont';
  const colors = ['#d12f36', '#1768ac', '#13845b', '#a44ac0', '#cf7800', '#007d87', '#b13f78'];
  const defaults = {
    appearance: { background: '#eef1f5', button: '#1e3a5f' },
    font: { font: "'Segoe UI', sans-serif", size: 14 }
  };
  const sides = Object.fromEntries(['original', 'changed'].map(name => [name, {
    name,
    input: document.getElementById(`${name}File`),
    viewer: document.getElementById(`${name}Viewer`),
    fileName: document.getElementById(`${name}Name`),
    status: document.getElementById(`${name}Status`),
    pages: [],
    state: 'empty',
    version: 0,
    zoom: 1.15,
    annotations: [],
    undo: [],
    redo: [],
    mode: 'box'
  }]));
  const pairList = document.getElementById('pairList');
  const boxList = document.getElementById('boxList');
  const results = document.getElementById('comparisonResults');
  const compareStatus = document.getElementById('compareStatus');
  const compareEmpty = document.getElementById('compareEmpty');
  const wordStatus = document.getElementById('wordStatus');
  const wordResults = document.getElementById('wordResults');
  const settingsMenu = document.getElementById('settingsMenu');
  const settingsButton = document.getElementById('settingsButton');
  let pairs = [];
  let activePair;
  let nextPair = 0;
  let workerPromise;
  let ocrQueue = Promise.resolve();
  let activeSide = sides.original;
  let selectedAnnotation = null;
  let saveTarget = null;
  const boxHistory = window.filesBoxHistory.create();
  const wordFinder = window.createExportWordSettings(refreshWordMatches);

  const workspace = document.querySelector('.workspace');
  function setView(view) {
    workspace.dataset.view = view;
    if (view !== 'both') activeSide = sides[view];
    Object.values(sides).forEach(side => {
      side.viewer.closest('.file-panel').hidden = view !== 'both' && view !== side.name;
    });
    document.querySelectorAll('.view-switch button[data-view]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    });
  }
  document.querySelectorAll('.view-switch button[data-view]').forEach(button => {
    button.addEventListener('click', () => setView(button.dataset.view));
  });
  document.getElementById('toggleWordPanel').addEventListener('click', event => {
    const panel = document.getElementById('wordPanel');
    const collapsed = panel.classList.toggle('collapsed');
    workspace.classList.toggle('word-hidden', collapsed);
    const button = event.currentTarget;
    button.setAttribute('aria-expanded', String(!collapsed));
    button.textContent = collapsed ? '<' : '>';
    button.title = button.ariaLabel = collapsed ? 'Show Word Finder' : 'Hide Word Finder';
  });
  function revealSide(side) {
    if (side.viewer.closest('.file-panel').hidden) setView(side.name);
  }

  function setStatus(element, message, error = false) {
    element.textContent = message;
    element.classList.toggle('error', error);
  }

  function readToolSettings(section) {
    const key = section === 'appearance' ? appearanceKey : fontKey;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { ...defaults[section] };
      const value = JSON.parse(raw);
      const valid = value && (section === 'appearance'
        ? /^#[0-9a-f]{6}$/i.test(value.background) && /^#[0-9a-f]{6}$/i.test(value.button)
        : Array.from(document.querySelector('#fontForm select').options).some(option => option.value === value.font) &&
          Number.isInteger(value.size) && value.size >= 12 && value.size <= 24);
      if (!valid) throw new Error(`Invalid ${section} settings.`);
      return value;
    } catch (error) {
      console.error(`Could not load Files Diffchecker ${section} settings:`, error);
      setStatus(compareStatus, `Could not load saved ${section} settings; defaults are in use.`, true);
      return { ...defaults[section] };
    }
  }

  let appearance = readToolSettings('appearance');
  let font = readToolSettings('font');

  function applyToolSettings() {
    const style = document.documentElement.style;
    style.setProperty('--page-bg', appearance.background);
    style.setProperty('--primary', appearance.button);
    style.setProperty('--app-font', font.font);
    style.setProperty('--app-size', `${font.size}px`);
    style.setProperty('--tool-title-font', font.font);
  }

  function saveToolSettings(section, value, status) {
    try {
      localStorage.setItem(section === 'appearance' ? appearanceKey : fontKey, JSON.stringify(value));
    } catch (error) {
      console.error(`Could not save Files Diffchecker ${section} settings:`, error);
      setStatus(status, 'Could not save settings in this browser.', true);
      return false;
    }
    if (section === 'appearance') appearance = value;
    else font = value;
    applyToolSettings();
    return true;
  }

  function toggleMenu(open) {
    settingsMenu.hidden = !open;
    settingsButton.setAttribute('aria-expanded', String(open));
  }
  settingsButton.addEventListener('click', () => toggleMenu(settingsMenu.hidden));
  document.getElementById('closeSettingsMenu').addEventListener('click', () => toggleMenu(false));
  document.querySelectorAll('[data-open-dialog]').forEach(button => button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.openDialog);
    if (dialog === document.getElementById('appearanceDialog') || dialog === document.getElementById('fontDialog')) {
      const section = dialog.id === 'appearanceDialog' ? 'appearance' : 'font';
      const value = section === 'appearance' ? appearance : font;
      Object.entries(value).forEach(([key, item]) => { dialog.querySelector(`[name="${key}"]`).value = item; });
      setStatus(dialog.querySelector('.dialog-status'), '');
    } else {
      wordFinder.open();
      return;
    }
    if (!dialog.open) dialog.showModal();
  }));
  document.querySelectorAll('[data-close-dialog]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  ['appearance', 'font'].forEach(section => {
    const form = document.getElementById(`${section}Form`);
    const status = form.querySelector('.dialog-status');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const value = section === 'appearance'
        ? { background: form.elements.background.value, button: form.elements.button.value }
        : { font: form.elements.font.value, size: Number(form.elements.size.value) };
      if (saveToolSettings(section, value, status)) form.closest('dialog').close();
    });
    form.querySelector('[data-reset]').addEventListener('click', () => {
      const value = { ...defaults[section] };
      if (saveToolSettings(section, value, status)) {
        Object.entries(value).forEach(([key, item]) => { form.elements[key].value = item; });
        setStatus(status, 'Defaults restored.');
      }
    });
  });

  function invalidateResults() {
    results.replaceChildren();
    setStatus(compareStatus, '');
    compareEmpty.hidden = true;
    pairs.forEach(pair => {
      pair.lines = null;
      pair.visualReport = null;
    });
  }

  function renderPairs() {
    pairList.replaceChildren();
    pairs.forEach(pair => {
      const item = document.createElement('div');
      item.className = 'pair-item';
      const select = document.createElement('button');
      select.type = 'button';
      select.setAttribute('aria-pressed', String(pair === activePair));
      const swatch = document.createElement('span');
      swatch.className = 'pair-swatch';
      swatch.style.backgroundColor = pair.color;
      const label = document.createElement('span');
      label.textContent = `Comparison ${pair.number}: Original ${pair.original.length} / Changed ${pair.changed.length}`;
      select.append(swatch, label);
      select.addEventListener('click', () => {
        activePair = pair;
        renderPairs();
        renderAllBoxes();
      });
      item.appendChild(select);
      if (pairs.length > 1) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove-pair';
        remove.setAttribute('aria-label', `Remove comparison ${pair.number}`);
        remove.textContent = '×';
        remove.addEventListener('click', () => {
          boxHistory.discardPair(pair);
          pairs = pairs.filter(candidate => candidate !== pair);
          if (activePair === pair) activePair = pairs[0];
          invalidateResults();
          renderPairs();
          renderAllBoxes();
        });
        item.appendChild(remove);
      }
      pairList.appendChild(item);
    });
    boxList.replaceChildren();
    if (!activePair) return;
    ['original', 'changed'].forEach(name => {
      const group = document.createElement('div');
      group.className = 'box-list-group';
      const title = document.createElement('strong');
      title.textContent = `${name === 'original' ? 'Original' : 'Changed'}:`;
      group.appendChild(title);
      if (!activePair[name].length) group.appendChild(document.createTextNode('No boxes'));
      activePair[name].forEach((box, index) => {
        const pair = activePair;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = `${pair.number}.${index + 1} ×`;
        remove.title = `Remove ${name} box ${pair.number}.${index + 1} (page ${box.page})`;
        remove.setAttribute('aria-label', remove.title);
        remove.addEventListener('click', () => {
          boxHistory.remove(pair, name, index);
          invalidateResults();
          renderPairs();
          renderAllBoxes();
        });
        group.appendChild(remove);
      });
      boxList.appendChild(group);
    });
  }
  function addPair() {
    const index = nextPair++;
    const color = colors[index] || `hsl(${Math.round(index * 137.508) % 360}, 70%, 38%)`;
    const pair = { number: index + 1, color, original: [], changed: [], lines: null, visualReport: null };
    pairs.push(pair);
    activePair = pair;
    invalidateResults();
    renderPairs();
    renderAllBoxes();
  }
  document.getElementById('addPair').addEventListener('click', addPair);

  function paintBox(layer, box, pair, number, draft = false) {
    const node = document.createElement('div');
    node.className = `region-box${pair === activePair ? ' active' : ''}`;
    node.style.setProperty('--region-color', pair.color);
    Object.assign(node.style, {
      left: `${box.x * 100}%`, top: `${box.y * 100}%`,
      width: `${box.width * 100}%`, height: `${box.height * 100}%`
    });
    const label = document.createElement('span');
    label.textContent = `${pair.number}.${number}${draft ? '…' : ''}`;
    node.appendChild(label);
    layer.appendChild(node);
    const position = window.filesSelection.labelPosition(box, layer.clientWidth, layer.clientHeight,
      label.offsetWidth, label.offsetHeight);
    label.style.left = `${position.x - box.x * layer.clientWidth - 3}px`;
    label.style.top = `${position.y - box.y * layer.clientHeight - 3}px`;
  }
  function renderBoxes(page, side, draft) {
    page.drawLayer.replaceChildren();
    pairs.forEach(pair => {
      pair[side.name].forEach((box, index) => {
        if (box.page === page.number) paintBox(page.drawLayer, box, pair, index + 1);
      });
    });
    if (draft) paintBox(page.drawLayer, draft.box, draft.pair, draft.pair[side.name].length + 1, true);
  }
  function renderAllBoxes() {
    Object.values(sides).forEach(side => side.pages.forEach(page => renderBoxes(page, side)));
  }
  function pointOnPage(event, layer) {
    const rect = layer.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    };
  }
  function boxFromPoints(start, end, page) {
    return { page, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
  }
  function updateEditor(side) {
    if (!side.editor) return;
    side.editor.querySelector('.edit-undo').disabled = !side.undo.length;
    side.editor.querySelector('.edit-redo').disabled = !side.redo.length;
    side.editor.querySelectorAll('.edit-mode').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === side.mode));
    });
    side.editor.querySelector('.edit-choose').disabled = side.state !== 'ready';
    side.editor.querySelector('.edit-save').disabled = side.state !== 'ready';
    side.editor.querySelector('.pen-options').hidden = !['pen', 'text'].includes(side.mode);
    side.editor.querySelector('.edit-size').hidden = side.mode !== 'pen';
    side.editor.querySelector('.clear-ink').hidden = side.mode !== 'pen';
    side.editor.querySelector('.text-size-control').hidden = side.mode !== 'text';
    const select = side.editor.querySelector('.edit-page');
    const selected = select.value;
    select.replaceChildren();
    side.pages.forEach(page => {
      const option = document.createElement('option');
      option.value = String(page.number);
      option.textContent = String(page.number);
      select.appendChild(option);
    });
    if (Array.from(select.options).some(option => option.value === selected)) select.value = selected;
    select.disabled = !side.pages.length;
    side.pages.forEach(page => {
      page.drawLayer.dataset.mode = side.mode;
      page.textLayer.dataset.mode = side.mode;
    });
  }
  function renderAnnotations(page, side, draft) {
    page.annotationLayer.replaceChildren();
    const items = side.annotations.slice();
    if (draft) {
      if (draft.index === undefined) items.push(draft.item);
      else items[draft.index] = draft.item;
    }
    items.forEach((item, index) => {
      if (item.page !== page.number) return;
      if (item.type === 'image') {
        const image = document.createElement('img');
        image.src = item.source.url;
        image.alt = '';
        image.dataset.annotationIndex = String(index);
        Object.assign(image.style, { left: `${item.x * 100}%`, top: `${item.y * 100}%`,
          width: `${item.width * 100}%`, height: `${item.height * 100}%` });
        page.annotationLayer.appendChild(image);
        if (selectedAnnotation && selectedAnnotation.side === side && selectedAnnotation.item === item) {
          const outline = document.createElement('div');
          outline.className = 'image-outline';
          Object.assign(outline.style, { left: image.style.left, top: image.style.top,
            width: image.style.width, height: image.style.height });
          page.annotationLayer.appendChild(outline);
        }
      } else if (item.type === 'text') {
        const text = document.createElement('div');
        text.className = 'annotation-text';
        text.dataset.annotationIndex = String(index);
        if (selectedAnnotation && selectedAnnotation.side === side && selectedAnnotation.item === item) text.classList.add('selected');
        text.textContent = item.text;
        Object.assign(text.style, { left: `${item.x * 100}%`, top: `${item.y * 100}%`,
          color: item.color, fontSize: `${item.size / page.baseWidth * 100}cqw` });
        page.annotationLayer.appendChild(text);
      } else {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', `0 0 ${page.baseWidth} ${page.baseHeight}`);
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const points = item.points;
        const d = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x * page.baseWidth} ${point.y * page.baseHeight}`).join(' ');
        path.setAttribute('d', points.length === 1 ? `${d} l 0.01 0` : d);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', item.color);
        path.setAttribute('stroke-width', item.size);
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(path);
        page.annotationLayer.appendChild(svg);
      }
    });
  }
  function redrawAnnotations(side) {
    side.pages.forEach(page => renderAnnotations(page, side));
  }
  function applyAnnotations(side, items) {
    side.annotations = items;
    if (selectedAnnotation && selectedAnnotation.side === side && !items.includes(selectedAnnotation.item)) selectedAnnotation = null;
    invalidateResults();
    redrawAnnotations(side);
    updateEditor(side);
    refreshWordMatches();
  }
  function commitAnnotations(side, items) {
    side.undo.push(side.annotations);
    side.redo = [];
    applyAnnotations(side, items);
  }
  function undoAnnotations(side, redo) {
    const source = redo ? side.redo : side.undo;
    const destination = redo ? side.undo : side.redo;
    if (!source.length) return;
    destination.push(side.annotations);
    applyAnnotations(side, source.pop());
  }
  function startText(side, page, point, original = null) {
    const size = original ? original.size : Number(side.editor.querySelector('.text-size').value);
    if (!Number.isFinite(size) || size < 8 || size > 96) {
      setStatus(side.editor.querySelector('.edit-status'), 'Text size must be between 8 and 96.', true);
      return;
    }
    const version = side.version;
    const editor = document.createElement('textarea');
    editor.className = 'inline-text-editor';
    editor.setAttribute('aria-label', 'Edit document text');
    editor.value = original ? original.text : '';
    const color = original ? original.color : side.editor.querySelector('.edit-color').value;
    Object.assign(editor.style, {
      left: `${point.x * 100}%`, top: `${point.y * 100}%`, color,
      fontSize: `${size / page.baseWidth * 100}cqw`
    });
    page.wrapper.appendChild(editor);
    function resize() {
      const context = page.canvas.getContext('2d');
      context.save();
      const fontSize = size * page.wrapper.clientWidth / page.baseWidth;
      context.font = `${fontSize}px Arial`;
      const lines = editor.value.split('\n');
      const width = Math.max(fontSize * 5, ...lines.map(line => context.measureText(line).width + 8));
      context.restore();
      editor.style.width = `${Math.min(width, Math.max(fontSize * 2, page.wrapper.clientWidth * (1 - point.x)))}px`;
      editor.style.height = `${Math.max(fontSize * 1.3, lines.length * fontSize * 1.2 + 4)}px`;
    }
    editor.addEventListener('input', resize);
    editor.addEventListener('keydown', event => event.stopPropagation());
    editor.addEventListener('blur', () => {
      const text = editor.value.replace(/\r\n?/g, '\n');
      editor.remove();
      if (side.version !== version) return;
      const index = original ? side.annotations.indexOf(original) : -1;
      if (original && index < 0) return;
      if (original && text === original.text) return;
      if (!original && !text.trim()) return;
      const items = side.annotations.slice();
      if (!text.trim()) {
        items.splice(index, 1);
        selectedAnnotation = null;
      } else {
        const item = { type: 'text', page: page.number, x: point.x, y: point.y, text, size, color };
        if (original) items[index] = item;
        else items.push(item);
        selectedAnnotation = { side, item };
      }
      commitAnnotations(side, items);
    }, { once: true });
    resize();
    editor.focus();
    if (original) editor.setSelectionRange(editor.value.length, editor.value.length);
  }
  function annotationAt(page, side, event) {
    const nodes = page.annotationLayer.querySelectorAll('[data-annotation-index]');
    for (let i = nodes.length - 1; i >= 0; i--) {
      const rect = nodes[i].getBoundingClientRect();
      if (event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom) {
        return { index: Number(nodes[i].dataset.annotationIndex), rect };
      }
    }
    return null;
  }
  function currentPage(side) {
    const number = Number(side.editor.querySelector('.edit-page').value);
    return side.pages.find(page => page.number === number);
  }
  function bindDrawing(page, side) {
    let drawing = null;
    page.drawLayer.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !activePair || side.state !== 'ready') return;
      event.preventDefault();
      if (document.activeElement && document.activeElement.classList.contains('inline-text-editor')) document.activeElement.blur();
      page.drawLayer.focus({ preventScroll: true });
      activeSide = side;
      side.editor.querySelector('.edit-page').value = String(page.number);
      const start = pointOnPage(event, page.drawLayer);
      const hit = side.mode !== 'pen' && !event.shiftKey ? annotationAt(page, side, event) : null;
      if (hit) {
        const item = side.annotations[hit.index];
        const previous = selectedAnnotation && selectedAnnotation.side;
        selectedAnnotation = { side, item };
        if (previous && previous !== side) redrawAnnotations(previous);
        redrawAnnotations(side);
        drawing = { start, pointerId: event.pointerId, mode: 'move', index: hit.index, original: item, item,
          width: hit.rect.width / page.drawLayer.clientWidth, height: hit.rect.height / page.drawLayer.clientHeight,
          resize: item.type === 'image' && hit.rect.right - event.clientX < 18 && hit.rect.bottom - event.clientY < 18 };
        page.drawLayer.setPointerCapture(event.pointerId);
        return;
      }
      const previous = selectedAnnotation && selectedAnnotation.side;
      selectedAnnotation = null;
      if (previous && previous !== side) redrawAnnotations(previous);
      redrawAnnotations(side);
      if (side.mode === 'text' && !event.shiftKey) { startText(side, page, start); return; }
      drawing = { start, pair: activePair, pointerId: event.pointerId, mode: event.shiftKey ? 'box' : side.mode };
      if (drawing.mode === 'pen') {
        const size = Number(side.editor.querySelector('.edit-size').value);
        if (!Number.isFinite(size) || size < 1 || size > 12) {
          setStatus(side.editor.querySelector('.edit-status'), 'Pen size must be between 1 and 12.', true);
          drawing = null;
          return;
        }
        drawing.item = { type: 'pen', page: page.number, points: [start],
          color: side.editor.querySelector('.edit-color').value, size };
      }
      page.drawLayer.setPointerCapture(event.pointerId);
    });
    page.drawLayer.addEventListener('pointermove', event => {
      if (!drawing || event.pointerId !== drawing.pointerId) return;
      const point = pointOnPage(event, page.drawLayer);
      if (drawing.mode === 'box') {
        const box = boxFromPoints(drawing.start, point, page.number);
        renderBoxes(page, side, { pair: drawing.pair, box });
      } else if (drawing.mode === 'pen') {
        drawing.item.points.push(point);
        renderAnnotations(page, side, { item: drawing.item });
      } else if (drawing.mode === 'move') {
        const dx = point.x - drawing.start.x, dy = point.y - drawing.start.y;
        const item = drawing.original;
        drawing.item = drawing.resize
          ? { ...item, width: Math.max(0.03, Math.min(1 - item.x, item.width + dx)),
            height: Math.max(0.03, Math.min(1 - item.y, item.height + dy)) }
          : { ...item, x: Math.max(0, Math.min(1 - Math.min(1, drawing.width), item.x + dx)),
            y: Math.max(0, Math.min(1 - Math.min(1, drawing.height), item.y + dy)) };
        renderAnnotations(page, side, { index: drawing.index, item: drawing.item });
      }
    });
    page.drawLayer.addEventListener('pointerup', event => {
      if (!drawing || event.pointerId !== drawing.pointerId) return;
      const finished = drawing;
      drawing = null;
      if (finished.mode === 'pen') {
        commitAnnotations(side, [...side.annotations, finished.item]);
        return;
      }
      if (finished.mode === 'move') {
        if (finished.item.x === finished.original.x && finished.item.y === finished.original.y &&
            finished.item.width === finished.original.width && finished.item.height === finished.original.height) return;
        const items = side.annotations.slice();
        items[finished.index] = finished.item;
        selectedAnnotation = { side, item: finished.item };
        commitAnnotations(side, items);
        return;
      }
      const box = boxFromPoints(finished.start, pointOnPage(event, page.drawLayer), page.number);
      const pair = finished.pair;
      if (box.width * page.drawLayer.clientWidth < 5 || box.height * page.drawLayer.clientHeight < 5) {
        renderBoxes(page, side);
        setStatus(compareStatus, 'Draw a larger box around the information.', true);
        return;
      }
      boxHistory.add(pair, side.name, box);
      invalidateResults();
      renderPairs();
      renderAllBoxes();
    });
    const cancel = () => {
      if (drawing) {
        const pointerId = drawing.pointerId;
        drawing = null;
        if (page.drawLayer.hasPointerCapture(pointerId)) page.drawLayer.releasePointerCapture(pointerId);
        renderBoxes(page, side);
        renderAnnotations(page, side);
      }
    };
    page.cancelDrawing = cancel;
    page.drawLayer.addEventListener('pointercancel', cancel);
    page.drawLayer.addEventListener('lostpointercapture', cancel);
    page.drawLayer.addEventListener('dblclick', event => {
      if (side.mode === 'pen' || event.shiftKey) return;
      const hit = annotationAt(page, side, event);
      if (!hit) return;
      const item = side.annotations[hit.index];
      if (item.type === 'text') startText(side, page, { x: item.x, y: item.y }, item);
    });
  }

  function updateZoom(side) {
    const controls = side.viewer.closest('.file-panel').querySelector('.zoom-controls');
    controls.querySelector('.zoom-percent').textContent = `${Math.round(side.zoom * 100)}%`;
    controls.querySelectorAll('button').forEach(button => { button.disabled = !side.pages.length; });
    side.pages.forEach(page => {
      page.wrapper.style.width = `${page.baseWidth * side.zoom}px`;
      const rotation = Number(page.textLayer.dataset.mainRotation || 0);
      const width = page.viewport ? page.viewport.width : page.baseWidth;
      const height = page.viewport ? page.viewport.height : page.baseHeight;
      const rotate = rotation === 90 ? ` translate(${width}px, 0) rotate(90deg)`
        : rotation === 180 ? ` translate(${width}px, ${height}px) rotate(180deg)`
        : rotation === 270 ? ` translate(0, ${height}px) rotate(270deg)` : '';
      page.textLayer.style.transform = `scale(${side.zoom})${rotate}`;
      renderBoxes(page, side);
    });
  }
  function fitScale(side) {
    const style = getComputedStyle(side.viewer);
    const width = side.viewer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return Math.min(2.5, width / Math.max(...side.pages.map(page => page.baseWidth)));
  }
  function createPage(side, number, canvas, baseWidth, viewport = null) {
    const wrapper = document.createElement('div');
    wrapper.className = 'page';
    wrapper.dataset.page = String(number);
    const label = document.createElement('span');
    label.className = 'page-label';
    label.textContent = `Page ${number}`;
    const marksLayer = document.createElement('div');
    marksLayer.className = 'marks-layer';
    const annotationLayer = document.createElement('div');
    annotationLayer.className = 'annotation-layer';
    const textLayer = document.createElement('div');
    textLayer.className = 'pdf-text-layer';
    textLayer.style.width = `${baseWidth}px`;
    textLayer.style.height = `${viewport ? viewport.height : baseWidth * canvas.height / canvas.width}px`;
    textLayer.style.setProperty('--scale-factor', '1');
    const drawLayer = document.createElement('div');
    drawLayer.className = 'draw-layer';
    drawLayer.tabIndex = 0;
    drawLayer.setAttribute('aria-label', `${side.name} page ${number}: draw a comparison box`);
    wrapper.append(canvas, annotationLayer, textLayer, marksLayer, drawLayer, label);
    window.hardcodedWordGroups.bindHover(wrapper, '.word-mark');
    side.viewer.appendChild(wrapper);
    const page = { number, canvas, wrapper, annotationLayer, textLayer, marksLayer, drawLayer, words: [],
      baseWidth, baseHeight: viewport ? viewport.height : baseWidth * canvas.height / canvas.width, viewport };
    side.pages.push(page);
    textLayer.addEventListener('pointerdown', () => {
      activeSide = side;
      side.editor.querySelector('.edit-page').value = String(page.number);
    });
    updateZoom(side);
    updateEditor(side);
    bindDrawing(page, side);
    return page;
  }

  function normalizeBox(box, width, height) {
    const x0 = Math.max(0, Math.min(1, box.x0 / width));
    const y0 = Math.max(0, Math.min(1, box.y0 / height));
    const x1 = Math.max(0, Math.min(1, box.x1 / width));
    const y1 = Math.max(0, Math.min(1, box.y1 / height));
    return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
  }
  function pdfWords(content, viewport, pdfPage) {
    const words = [];
    const measure = document.createElement('canvas').getContext('2d');
    content.items.forEach(item => {
      if (!item.str || !item.width || !item.transform) return;
      const transform = pdfjsLib.Util.transform(viewport.transform, item.transform);
      const horizontal = Math.hypot(transform[0], transform[1]);
      const height = Math.hypot(transform[2], transform[3]);
      if (!horizontal || !height) return;
      const dx = transform[0] / horizontal, dy = transform[1] / horizontal;
      const ux = transform[2] / height, uy = transform[3] / height;
      const style = content.styles[item.fontName] || {};
      const ascent = Number.isFinite(style.ascent) ? style.ascent : 0.8;
      const descent = Number.isFinite(style.descent) ? style.descent : -0.2;
      const width = item.width * viewport.scale;
      const font = pdfPage.commonObjs.has(item.fontName) ? pdfPage.commonObjs.get(item.fontName) : null;
      const finderWeight = window.filesWordFont.weight(font);
      const family = font && font.loadedName
        ? `${JSON.stringify(font.loadedName)}, ${style.fontFamily || 'sans-serif'}`
        : style.fontFamily || 'sans-serif';
      measure.font = `${height}px ${family}`;
      const measuredWidth = measure.measureText(item.str).width;
      const wordPattern = /\S+/g;
      let match;
      while ((match = wordPattern.exec(item.str)) !== null) {
        const bounds = (start, end) => {
          const before = measuredWidth ? measure.measureText(item.str.slice(0, start)).width / measuredWidth : start / item.str.length;
          const after = measuredWidth ? measure.measureText(item.str.slice(0, end)).width / measuredWidth : end / item.str.length;
          const points = [before, after].flatMap(fraction => [ascent, descent].map(vertical => ({
            x: transform[4] + dx * width * fraction + ux * height * vertical,
            y: transform[5] + dy * width * fraction + uy * height * vertical
          })));
          return normalizeBox({
            x0: Math.min(...points.map(point => point.x)), y0: Math.min(...points.map(point => point.y)),
            x1: Math.max(...points.map(point => point.x)), y1: Math.max(...points.map(point => point.y))
          }, viewport.width, viewport.height);
        };
        const box = bounds(match.index, match.index + match[0].length);
        const characters = [];
        let offset = match.index;
        for (const text of match[0]) {
          characters.push({ text, ...bounds(offset, offset + text.length) });
          offset += text.length;
        }
        if (box.width && box.height) words.push({ text: match[0], ...box, characters, finderWeight });
      }
    });
    return words;
  }
  function ocrWords(data, canvas) {
    const words = [];
    (data.lines || []).forEach(line => {
      const ocrLine = {};
      (line.words || []).forEach(word => {
        const text = (word.text || '').trim();
        if (!text || !word.bbox) return;
        const box = normalizeBox(word.bbox, canvas.width, canvas.height);
        const symbols = word.symbols || [];
        const characters = symbols.map(symbol => ({
          text: symbol.text || '', ...(symbol.bbox ? normalizeBox(symbol.bbox, canvas.width, canvas.height) : {})
        }));
        const reliable = characters.map(char => char.text).join('') === text &&
          characters.every(char => char.width > 0 && char.height > 0);
        if (box.width && box.height) words.push({ text, ...box, ocrLine, characters: reliable ? characters : null });
      });
    });
    return words;
  }
  function overlapsExisting(word, existing) {
    const overlap = existing.reduce((total, other) => {
      const width = Math.max(0, Math.min(word.x + word.width, other.x + other.width) - Math.max(word.x, other.x));
      const height = Math.max(0, Math.min(word.y + word.height, other.y + other.height) - Math.max(word.y, other.y));
      return total + width * height;
    }, 0);
    return overlap / (word.width * word.height) >= 0.45;
  }
  function recognize(canvas, isCurrent) {
    const task = ocrQueue.then(async () => {
      if (!isCurrent()) return null;
      if (!workerPromise) {
        workerPromise = window.createOfflineOcrWorker().catch(error => {
          workerPromise = null;
          throw error;
        });
      }
      const worker = await workerPromise;
      if (!isCurrent()) return null;
      const { data } = await worker.recognize(canvas);
      return isCurrent() ? ocrWords(data, canvas) : null;
    });
    ocrQueue = task.then(() => undefined, () => undefined);
    return task;
  }

  async function addScreenshot(side, blob) {
    const page = currentPage(side);
    const version = side.version;
    const status = side.editor.querySelector('.edit-status');
    let source;
    if (side.state !== 'ready' || !page) {
      setStatus(status, 'Choose a file and page before adding an image.', true);
      return;
    }
    try {
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read the image.'));
        reader.readAsDataURL(blob);
      });
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Could not decode the image.'));
        image.src = url;
      });
      if (side.version !== version) return;
      let width = 0.4;
      let height = width * page.baseWidth * image.naturalHeight / image.naturalWidth / page.baseHeight;
      if (height > 0.8) { width *= 0.8 / height; height = 0.8; }
      source = { url, image, words: [], state: 'loading' };
      const item = { type: 'image', page: page.number, x: 0.1, y: 0.1, width, height, source };
      commitAnnotations(side, [...side.annotations, item]);
      setStatus(status, `Reading pasted image on page ${page.number} with offline OCR…`);
      const scale = Math.min(2.2, 1600 / image.naturalWidth, 2600 / image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      source.words = await recognize(canvas, () => side.version === version);
      if (side.version !== version) return;
      if (side.name === 'changed') source.words.forEach(word => {
        word.finderInk = wordInk(canvas, word);
      });
      source.state = 'ready';
      if (side.annotations.some(annotation => annotation.source === source)) {
        invalidateResults();
        refreshWordMatches();
        setStatus(status, source.words.length ? `Pasted image on page ${page.number} is ready.` :
          `No text detected in the pasted image on page ${page.number}; verify its contents.`, !source.words.length);
      }
    } catch (error) {
      if (side.version !== version) return;
      if (source) source.state = 'error';
      console.error('Could not add or read pasted image:', error);
      setStatus(status, 'Could not add or read the image. Undo it and try again.', true);
      refreshWordMatches();
    }
  }

  function initializeEditor(side) {
    const panel = side.viewer.closest('.file-panel');
    const editor = panel.querySelector('.editor-toolbar');
    editor.appendChild(document.getElementById('editorTemplate').content.cloneNode(true));
    side.editor = panel;
    editor.querySelector('.editor-controls').setAttribute('aria-label', `${side.name} document annotation tools`);
    editor.querySelectorAll('.edit-mode').forEach(button => button.addEventListener('click', () => {
      side.mode = button.dataset.mode === 'pen' && side.mode === 'pen' ? 'box' : button.dataset.mode;
      activeSide = side;
      updateEditor(side);
      redrawAnnotations(side);
    }));
    editor.querySelector('.edit-undo').addEventListener('click', () => undoAnnotations(side, false));
    editor.querySelector('.edit-redo').addEventListener('click', () => undoAnnotations(side, true));
    editor.querySelector('.clear-ink').addEventListener('click', () => {
      const page = currentPage(side);
      if (!page) return;
      const items = side.annotations.filter(item => item.type !== 'pen' || item.page !== page.number);
      if (items.length !== side.annotations.length) commitAnnotations(side, items);
    });
    editor.querySelector('.edit-page').addEventListener('change', () => {
      activeSide = side;
      const page = currentPage(side);
      if (page) page.wrapper.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    const imageInput = editor.querySelector('.edit-image-file');
    editor.querySelector('.edit-choose').addEventListener('click', () => {
      activeSide = side;
      imageInput.click();
    });
    imageInput.addEventListener('change', () => {
      const file = imageInput.files[0];
      imageInput.value = '';
      if (file) addScreenshot(side, file);
    });
    editor.querySelector('.edit-save').addEventListener('click', () => openSave(side));
    panel.addEventListener('pointerdown', () => { activeSide = side; });
    panel.addEventListener('focusin', () => { activeSide = side; });
    updateEditor(side);
  }
  document.addEventListener('paste', event => {
    const target = event.target instanceof Element
      ? event.target.closest('input, textarea, [contenteditable="true"]') : null;
    if (document.querySelector('dialog[open]') ||
        (target && !(target instanceof HTMLInputElement && target.type === 'file'))) return;
    const item = Array.from(event.clipboardData && event.clipboardData.items || [])
      .find(entry => entry.type.startsWith('image/'));
    if (!item) return;
    event.preventDefault();
    const blob = item.getAsFile();
    if (blob) addScreenshot(activeSide, blob);
    else setStatus(activeSide.editor.querySelector('.edit-status'), 'Could not read the clipboard image.', true);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (document.activeElement && document.activeElement.classList.contains('inline-text-editor')) {
      document.activeElement.blur();
    }
    selectedAnnotation = null;
    Object.values(sides).forEach(side => {
      side.mode = 'none';
      side.pages.forEach(page => page.cancelDrawing());
      updateEditor(side);
      redrawAnnotations(side);
    });
    event.preventDefault();
  }, true);
  document.addEventListener('keydown', event => {
    if (!event.ctrlKey || event.altKey || event.metaKey || event.key.toLowerCase() !== 'z' ||
        document.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))) return;
    const action = event.shiftKey ? boxHistory.redo() : boxHistory.undo();
    if (!action) return;
    event.preventDefault();
    Object.values(sides).forEach(side => side.pages.forEach(page => page.cancelDrawing()));
    activePair = action.pair;
    activeSide = sides[action.side];
    revealSide(activeSide);
    invalidateResults();
    renderPairs();
    renderAllBoxes();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Delete' || !selectedAnnotation || document.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]'))) return;
    const { side, item } = selectedAnnotation;
    const index = side.annotations.indexOf(item);
    if (index < 0) return;
    event.preventDefault();
    const items = side.annotations.slice();
    items.splice(index, 1);
    selectedAnnotation = null;
    commitAnnotations(side, items);
  });

  function currentComparisonReport() {
    if (!pairs.length || pairs.some(pair => !pair.lines || !pair.visualReport)) return null;
    return pairs.map(pair => ({
      number: pair.number,
      visual: { ...pair.visualReport }
    }));
  }
  function openSave(side) {
    const status = side.editor.querySelector('.edit-status');
    if (side.state !== 'ready') {
      setStatus(status, 'Choose a file and wait for it to finish reading.', true);
      return;
    }
    if (side.annotations.some(item => item.type === 'image' && item.source.state !== 'ready')) {
      setStatus(status, 'Wait for pasted images to finish reading; remove and paste again if OCR failed.', true);
      return;
    }
    if (wordFinder.state.error) {
      setStatus(status, 'Check Word Finder settings before saving highlights.', true);
      return;
    }
    const hasReport = Boolean(currentComparisonReport());
    saveTarget = { side, version: side.version, hadReport: hasReport };
    const form = document.getElementById('saveForm');
    form.elements.filename.value = '';
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = 'bold 11px "Segoe UI", sans-serif';
    const clippedLabel = pairs.some(pair => pair[side.name].some((box, index) => {
      const page = side.pages.find(item => item.number === box.page);
      if (!page) return false;
      const labelWidth = measure.measureText(`${pair.number}.${index + 1}`).width + 8;
      const position = window.filesSelection.labelPosition(box, page.baseWidth, page.baseHeight, labelWidth, 16);
      return position.y < 0;
    }));
    const saveMessage = hasReport
      ? 'Comparison boxes and the current discrepancy report will be included.'
      : 'No current comparison report. You can save the boxes without a report, or compare again first.';
    setStatus(form.querySelector('.dialog-status'), `${saveMessage}${clippedLabel
      ? ' A box label cannot fit outside its selection on the page and will be clipped in the PDF; adjust the box before saving.'
      : ''}`, !hasReport || clippedLabel);
    document.getElementById('saveDialog').showModal();
    form.elements.filename.focus();
  }
  function canvasBlob(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Could not render the PDF overlay.'));
    }, 'image/png'));
  }
  async function annotationOverlay(page, items, highlights, boxes) {
    const canvas = document.createElement('canvas');
    canvas.width = page.canvas.width;
    canvas.height = page.canvas.height;
    const ctx = canvas.getContext('2d');
    const width = canvas.width, height = canvas.height;
    for (const item of items.filter(entry => entry.page === page.number)) {
      if (item.type === 'image') {
        ctx.drawImage(item.source.image, item.x * width, item.y * height, item.width * width, item.height * height);
      } else if (item.type === 'text') {
        const size = item.size * width / page.baseWidth;
        ctx.font = `${size}px Arial`;
        ctx.fillStyle = item.color;
        ctx.textBaseline = 'top';
        item.text.split('\n').forEach((line, index) => ctx.fillText(line, item.x * width, item.y * height + index * size * 1.2));
      } else {
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.size * width / page.baseWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        item.points.forEach((point, index) => {
          if (index) ctx.lineTo(point.x * width, point.y * height);
          else ctx.moveTo(point.x * width, point.y * height);
        });
        if (item.points.length === 1) ctx.lineTo(item.points[0].x * width + 0.01, item.points[0].y * height);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 0.48;
    highlights.forEach(mark => {
      ctx.fillStyle = mark.color;
      ctx.fillRect(mark.x * width, mark.y * height, mark.width * width, mark.height * height);
    });
    ctx.globalAlpha = 1;
    boxes.filter(box => box.page === page.number).forEach(box => {
      const x = box.x * width, y = box.y * height;
      const scale = width / page.baseWidth;
      ctx.strokeStyle = box.color;
      ctx.lineWidth = 3 * scale;
      ctx.strokeRect(x, y, box.width * width, box.height * height);
      ctx.font = `bold ${11 * scale}px "Segoe UI", sans-serif`;
      ctx.textBaseline = 'top';
      const padding = 4 * scale;
      const labelHeight = 16 * scale;
      const labelWidth = ctx.measureText(box.label).width + padding * 2;
      const position = window.filesSelection.labelPosition(box, width, height, labelWidth, labelHeight);
      ctx.fillStyle = box.color;
      ctx.fillRect(position.x, position.y, labelWidth, labelHeight);
      ctx.fillStyle = '#fff';
      ctx.fillText(box.label, position.x + padding, position.y + scale);
    });
    return canvasBlob(canvas);
  }
  async function appendComparisonReport(pdf, report, filenames) {
    const canvas = document.createElement('canvas');
    canvas.width = 1700;
    canvas.height = 2406;
    const ctx = canvas.getContext('2d');
    const margin = 50;
    const headerLines = [];
    ctx.font = '24px Arial, sans-serif';
    [ `Original document: ${filenames.original}`, `Changed document: ${filenames.changed}` ].forEach(text => {
      let line = '';
      for (const character of text) {
        if (line && ctx.measureText(line + character).width > canvas.width - margin * 2) {
          headerLines.push(line);
          line = '';
        }
        line += character;
      }
      headerLines.push(line);
    });
    const contentTop = 115 + headerLines.length * 34;
    const maxSlice = Math.floor((canvas.height - contentTop - 65) / 2);
    for (const pair of report) {
      const host = document.createElement('div');
      Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: '800px' });
      const shadow = host.attachShadow({ mode: 'open' });
      const root = document.createElement('div');
      root.className = 'files-result report-root';
      root.style.cssText = pair.visual.rootStyle;
      root.style.fontFamily = pair.visual.bodyFont;
      root.style.color = pair.visual.bodyColor;
      root.style.width = '800px';
      const style = document.createElement('style');
      style.textContent = pair.visual.css.replace(':root', '.report-root') +
        '\n.report-root { background: white; } .report-root #diffOutput { max-height: none; overflow: visible; }';
      root.appendChild(style);
      const section = document.createElement('section');
      section.className = 'workspace-panel';
      section.innerHTML = pair.visual.html;
      root.appendChild(section);
      shadow.appendChild(root);
      document.body.appendChild(host);
      try {
        const top = root.getBoundingClientRect().top;
        const height = Math.ceil(root.getBoundingClientRect().height);
        const textRects = [];
        const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          if (!walker.currentNode.textContent.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          Array.from(range.getClientRects()).forEach(rect => {
            if (rect.height) textRects.push({ top: rect.top - top, bottom: rect.bottom - top });
          });
        }
        const markup = new XMLSerializer().serializeToString(root);
        let offset = 0, pageNumber = 0;
        while (offset < height) {
          let end = Math.min(height, offset + maxSlice);
          const intersecting = textRects.filter(rect => rect.top < end && rect.bottom > end);
          if (intersecting.length) {
            end = Math.floor(Math.min(...intersecting.map(rect => rect.top)));
          }
          if (end <= offset) throw new Error('A comparison line is too tall to fit on a report page.');
          const sliceHeight = end - offset;
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${sliceHeight}">` +
            `<foreignObject width="800" height="${sliceHeight}">` +
            `<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;top:-${offset}px">${markup}</div>` +
            '</foreignObject></svg>';
          const image = new Image();
          image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
          await image.decode();
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#172b4d';
          ctx.textBaseline = 'top';
          ctx.font = 'bold 32px Arial, sans-serif';
          ctx.fillText(`Files Diffchecker - Comparison ${pair.number}`, margin, 35);
          ctx.font = '24px Arial, sans-serif';
          headerLines.forEach((line, index) => ctx.fillText(line, margin, 82 + index * 34));
          ctx.drawImage(image, margin, contentTop, 1600, sliceHeight * 2);
          ctx.font = '20px Arial, sans-serif';
          ctx.fillText(`Comparison ${pair.number} - Page ${++pageNumber}`, margin, canvas.height - 42);
          const embedded = await pdf.embedPng(await (await canvasBlob(canvas)).arrayBuffer());
          pdf.addPage([595, 842]).drawImage(embedded, { x: 0, y: 0, width: 595, height: 842 });
          offset = end;
        }
      } finally {
        host.remove();
      }
    }
  }
  async function buildSavedPdf(side, report, filenames) {
    const { PDFDocument, degrees } = window.PDFLib;
    const file = side.file;
    const pages = side.pages.slice();
    const items = side.annotations.slice();
    const highlights = pages.map(page => page.highlights.slice());
    const boxes = pairs.flatMap(pair => pair[side.name].map((box, index) => ({
      ...box, color: pair.color, label: `${pair.number}.${index + 1}`
    })));
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const pdf = isPdf ? await PDFDocument.load(await file.arrayBuffer()) : await PDFDocument.create();
    if (!isPdf) {
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        const image = await pdf.embedPng(await (await canvasBlob(canvas)).arrayBuffer());
        const scale = Math.min(1, 14400 / bitmap.width, 14400 / bitmap.height);
        const page = pdf.addPage([bitmap.width * scale, bitmap.height * scale]);
        page.drawImage(image, { x: 0, y: 0, width: bitmap.width * scale, height: bitmap.height * scale });
      } finally {
        bitmap.close();
      }
    }
    const pdfPages = pdf.getPages();
    if (pdfPages.length !== pages.length) throw new Error('The rendered page count does not match the document.');
    for (let index = 0; index < pages.length; index++) {
      const page = pages[index];
      if (!items.some(item => item.page === page.number) && !highlights[index].length &&
          !boxes.some(box => box.page === page.number)) continue;
      const blob = await annotationOverlay(page, items, highlights[index], boxes);
      const overlay = await pdf.embedPng(await blob.arrayBuffer());
      const target = pdfPages[index];
      if (page.viewport) {
        const viewport = page.viewport;
        const origin = viewport.convertToPdfPoint(0, viewport.height);
        const right = viewport.convertToPdfPoint(viewport.width, viewport.height);
        const top = viewport.convertToPdfPoint(0, 0);
        const dx = right[0] - origin[0], dy = right[1] - origin[1];
        target.drawImage(overlay, { x: origin[0], y: origin[1], width: Math.hypot(dx, dy),
          height: Math.hypot(top[0] - origin[0], top[1] - origin[1]),
          rotate: degrees(Math.atan2(dy, dx) * 180 / Math.PI) });
      } else {
        const size = target.getSize();
        target.drawImage(overlay, { x: 0, y: 0, width: size.width, height: size.height });
      }
    }
    if (report) await appendComparisonReport(pdf, report, filenames);
    return new Blob([await pdf.save()], { type: 'application/pdf' });
  }
  document.getElementById('saveForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = form.querySelector('.dialog-status');
    if (!saveTarget || saveTarget.version !== saveTarget.side.version) {
      setStatus(status, 'The document changed. Open Save PDF again.', true);
      return;
    }
    let name = form.elements.filename.value.trim();
    if (!name || /[\\/:*?"<>|\x00-\x1f]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) {
      setStatus(status, 'Enter a valid file name without path separators or reserved characters.', true);
      return;
    }
    if (!/\.pdf$/i.test(name)) name += '.pdf';
    const report = currentComparisonReport();
    if (saveTarget.hadReport && !report) {
      saveTarget.hadReport = false;
      setStatus(status, 'The comparison report is no longer current. Save again to continue without it, or compare again first.', true);
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    const target = saveTarget;
    const savedAnnotations = target.side.annotations;
    const filenames = {
      original: sides.original.file ? sides.original.file.name : '(not loaded)',
      changed: sides.changed.file ? sides.changed.file.name : '(not loaded)'
    };
    submit.disabled = true;
    setStatus(status, 'Preparing PDF…');
    try {
      const blob = await buildSavedPdf(target.side, report, filenames);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      document.getElementById('saveDialog').close();
      if (target.version === target.side.version) target.side.savedAnnotations = savedAnnotations;
      setStatus(target.side.editor.querySelector('.edit-status'), `Download started: ${name}`);
    } catch (error) {
      console.error('Could not save annotated PDF:', error);
      setStatus(status, `Could not save PDF: ${error.message}`, true);
    } finally {
      submit.disabled = false;
    }
  });

  async function loadImage(file, side, current) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('The image could not be decoded.'));
        image.src = url;
      });
      if (!current()) return;
      const scale = Math.min(2.2, 1600 / image.naturalWidth, 2600 / image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      const page = createPage(side, 1, canvas, image.naturalWidth);
      setStatus(side.status, 'Reading image text with offline OCR…');
      const recognized = await recognize(canvas, current);
      if (!current()) return;
      page.words = recognized;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  async function loadPdf(file, side, current) {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      for (let number = 1; number <= pdf.numPages; number++) {
        if (!current()) return;
        setStatus(side.status, `Rendering and reading page ${number} of ${pdf.numPages}…`);
        const pdfPage = await pdf.getPage(number);
        const base = pdfPage.getViewport({ scale: 1 });
        const scale = Math.min(2.2, 1800 / base.width, 2600 / base.height);
        const viewport = pdfPage.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await pdfPage.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        const textContent = await pdfPage.getTextContent();
        const native = pdfWords(textContent, viewport, pdfPage);
        const hasNativeText = native.length > 0;
        if (!current()) return;
        const page = createPage(side, number, canvas, base.width, base);
        page.words = native;
        await pdfjsLib.renderTextLayer({
          textContentSource: textContent, container: page.textLayer, viewport: base, textDivs: []
        }).promise;
        if (!current()) return;
        if (!hasNativeText) {
          page.textLayer.replaceChildren();
          delete page.textLayer.dataset.mainRotation;
          page.textLayer.style.width = `${page.baseWidth}px`;
          page.textLayer.style.height = `${page.baseHeight}px`;
        }
        updateZoom(side);
        setStatus(side.status, `Reading page ${number} of ${pdf.numPages} with offline OCR…`);
        try {
          const recognized = await recognize(canvas, current);
          if (!current()) return;
          page.words.push(...recognized.filter(word => !overlapsExisting(word, native)));
          if (!hasNativeText) {
            const measure = document.createElement('canvas').getContext('2d');
            let previousLine;
            recognized.forEach(word => {
              if (previousLine && previousLine !== word.ocrLine) page.textLayer.appendChild(document.createElement('br'));
              previousLine = word.ocrLine;
              const span = document.createElement('span');
              const fontSize = Math.max(1, word.height * page.baseHeight);
              const text = `${word.text} `;
              measure.font = `${fontSize}px sans-serif`;
              const width = measure.measureText(text).width;
              span.textContent = text;
              Object.assign(span.style, {
                left: `${word.x * page.baseWidth}px`, top: `${word.y * page.baseHeight}px`,
                fontSize: `${fontSize}px`,
                transform: `scaleX(${width ? word.width * page.baseWidth / width : 1})`
              });
              page.textLayer.appendChild(span);
            });
          }
        } catch (error) {
          if (!hasNativeText) throw error;
          console.error(`OCR failed on ${side.name} page ${number}:`, error);
          side.warnings.push(`Page ${number}: OCR failed; only selectable PDF text was read.`);
        }
        refreshWordMatches();
      }
    } finally {
      await pdf.destroy();
    }
  }
  function isPdfFile(file) {
    return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  }
  function isImageFile(file) {
    return ['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      (!file.type && /\.(?:png|jpe?g|webp)$/i.test(file.name));
  }
  async function loadFile(side, file) {
    const version = ++side.version;
    const current = () => side.version === version;
    side.pages = [];
    side.file = file;
    side.annotations = [];
    side.savedAnnotations = side.annotations;
    side.undo = [];
    side.redo = [];
    side.warnings = [];
    side.state = 'loading';
    setStatus(side.status, 'Loading file…');
    side.viewer.replaceChildren();
    updateZoom(side);
    updateEditor(side);
    side.fileName.textContent = file.name;
    boxHistory.discardSide(side.name);
    pairs.forEach(pair => { pair[side.name] = []; });
    invalidateResults();
    renderPairs();
    refreshWordMatches();
    try {
      if (isPdfFile(file)) await loadPdf(file, side, current);
      else await loadImage(file, side, current);
      if (!current()) return;
      side.state = 'ready';
      updateEditor(side);
      const count = side.pages.reduce((total, page) => total + page.words.length, 0);
      if (!count) side.warnings.push('No text was detected. Try a clearer file.');
      const warning = side.warnings.length ? ` ${side.warnings.join(' ')}` : '';
      setStatus(side.status, `${side.pages.length} page(s) ready; ${count} words read.${warning}`, Boolean(warning));
      refreshWordMatches();
    } catch (error) {
      if (!current()) return;
      console.error(`Could not read ${side.name} file:`, error);
      side.state = 'error';
      updateEditor(side);
      setStatus(side.status, `Could not read file: ${error.message}`, true);
      refreshWordMatches();
    }
  }
  function chooseFile(side, file) {
    if (!isPdfFile(file) && !isImageFile(file)) {
      setStatus(side.status, 'Choose a PDF, PNG, JPG, or WebP file.', true);
      return;
    }
    if (side.annotations !== side.savedAnnotations &&
        !window.confirm(`Replacing the ${side.name} file will discard its annotations. Continue?`)) return;
    activeSide = side;
    loadFile(side, file);
  }
  const hasDraggedFiles = event => event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files');
  document.addEventListener('dragover', event => {
    if (hasDraggedFiles(event)) event.preventDefault();
  });
  document.addEventListener('drop', event => {
    if (hasDraggedFiles(event)) event.preventDefault();
  });
  Object.values(sides).forEach(side => {
    side.input.addEventListener('change', () => {
      const file = side.input.files[0];
      side.input.value = '';
      if (file) chooseFile(side, file);
    });
    const panel = side.viewer.closest('.file-panel');
    panel.addEventListener('dragover', event => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      panel.classList.add('drag-over');
    });
    panel.addEventListener('dragleave', event => {
      if (!panel.contains(event.relatedTarget)) panel.classList.remove('drag-over');
    });
    panel.addEventListener('drop', event => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      panel.classList.remove('drag-over');
      const files = Array.from(event.dataTransfer.files);
      const directory = Array.from(event.dataTransfer.items).some(item => {
        const entry = item.webkitGetAsEntry && item.webkitGetAsEntry();
        return entry && entry.isDirectory;
      });
      if (directory || files.length !== 1) {
        setStatus(side.status, 'Drop one PDF or image file at a time.', true);
        return;
      }
      chooseFile(side, files[0]);
      side.viewer.focus({ preventScroll: true });
    });
    const controls = panel.querySelector('.zoom-controls');
    controls.querySelector('.zoom-in').addEventListener('click', () => {
      side.zoom = Math.min(2.75, +(side.zoom + 0.15).toFixed(2));
      updateZoom(side);
    });
    controls.querySelector('.zoom-out').addEventListener('click', () => {
      side.zoom = Math.max(Math.min(0.55, fitScale(side), side.zoom), +(side.zoom - 0.15).toFixed(2));
      updateZoom(side);
    });
    controls.querySelector('.zoom-fit').addEventListener('click', () => {
      side.zoom = fitScale(side);
      updateZoom(side);
    });
  });

  function linesFromWords(words, preserveOcrWordBoundaries = false) {
    const lines = [];
    [...words].sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2) || a.x - b.x).forEach(word => {
      const center = word.y + word.height / 2;
      let line = lines.find(candidate => Math.abs(candidate.center - center) <= Math.max(candidate.height, word.height) * 0.55);
      if (!line) {
        line = { center, height: word.height, words: [] };
        lines.push(line);
      }
      line.words.push(word);
    });
    return lines.sort((a, b) => a.center - b.center).map(line => {
      line.words.sort((a, b) => a.x - b.x);
      let text = '';
      let previous;
      const spans = line.words.map(word => {
        if (previous) {
          const gap = word.x - (previous.x + previous.width);
          const characterWidth = Math.min(previous.width / previous.text.length, word.width / word.text.length);
          if ((preserveOcrWordBoundaries && word.ocrLine && word.ocrLine === previous.ocrLine) ||
              gap > characterWidth * 0.3) text += ' ';
        }
        const start = text.length;
        text += word.text;
        previous = word;
        return { word, start, end: text.length };
      });
      return { text, spans };
    });
  }
  function wordInsideBox(word, box) {
    const x = word.x + word.width / 2, y = word.y + word.height / 2;
    return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
  }
  function annotationWords(page, item) {
    if (item.type === 'image') {
      return item.source.words.map(word => ({
        ...word, x: item.x + word.x * item.width, y: item.y + word.y * item.height,
        width: word.width * item.width, height: word.height * item.height,
        characters: word.characters && word.characters.map(char => ({
          ...char, x: item.x + char.x * item.width, y: item.y + char.y * item.height,
          width: char.width * item.width, height: char.height * item.height
        }))
      }));
    }
    if (item.type !== 'text') return [];
    const context = page.canvas.getContext('2d');
    context.save();
    context.font = `${item.size}px Arial`;
    const words = [];
    item.text.split('\n').forEach((line, index) => {
      const regex = /\S+/g;
      let match;
      while ((match = regex.exec(line)) !== null) {
        const characters = [];
        let offset = match.index;
        for (const text of match[0]) {
          const start = context.measureText(line.slice(0, offset)).width;
          offset += text.length;
          const end = context.measureText(line.slice(0, offset)).width;
          characters.push({ text, x: item.x + start / page.baseWidth,
            y: item.y + index * item.size * 1.2 / page.baseHeight,
            width: (end - start) / page.baseWidth, height: item.size * 1.2 / page.baseHeight });
        }
        words.push({
          text: match[0],
          x: item.x + context.measureText(line.slice(0, match.index)).width / page.baseWidth,
          y: item.y + index * item.size * 1.2 / page.baseHeight,
          width: context.measureText(match[0]).width / page.baseWidth,
          height: item.size * 1.2 / page.baseHeight, characters,
          finderInk: window.filesWordColor.fromHex(item.color), finderWeight: 'normal'
        });
      }
    });
    context.restore();
    return words;
  }
  function pageWordGroups(side, page, includeCovered = true) {
    const items = side.annotations.filter(item => item.page === page.number);
    const coveredBy = (word, later) => !includeCovered && later.some(item => item.type === 'image' && wordInsideBox(word, item));
    const groups = [page.words.filter(word => !coveredBy(word, items))];
    items.forEach((item, index) => {
      if (item.type === 'pen') return;
      const words = annotationWords(page, item).filter(word => !coveredBy(word, items.slice(index + 1)));
      groups.push(words);
    });
    return groups;
  }
  function selectLines(side, box) {
    const page = side.pages.find(item => item.number === box.page);
    if (!page) return { lines: [], uncertain: false };
    const selection = window.filesSelection.select(pageWordGroups(side, page, false).flat(), box);
    return { lines: linesFromWords(selection.words), uncertain: selection.uncertain };
  }
  function wordInk(canvas, word) {
    try {
      return window.filesWordColor.fromCanvas(canvas, word);
    } catch (error) {
      console.error('Could not inspect draft text color:', error);
      return 'unknown';
    }
  }
  function focusBounds(side, page, words) {
    Object.values(sides).forEach(item => item.pages.forEach(p => p.marksLayer.querySelectorAll('.line-focus').forEach(mark => mark.remove())));
    if (!page || !words.length) return;
    const left = Math.min(...words.map(word => word.x));
    const top = Math.min(...words.map(word => word.y));
    const right = Math.max(...words.map(word => word.x + word.width));
    const bottom = Math.max(...words.map(word => word.y + word.height));
    const mark = document.createElement('div');
    mark.className = 'line-focus';
    Object.assign(mark.style, { left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, height: `${(bottom - top) * 100}%` });
    page.marksLayer.appendChild(mark);
    page.wrapper.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const pageRect = page.wrapper.getBoundingClientRect();
    const viewerRect = side.viewer.getBoundingClientRect();
    side.viewer.scrollTop += pageRect.top + top * pageRect.height - viewerRect.top - side.viewer.clientHeight / 2;
    side.viewer.scrollLeft += pageRect.left + left * pageRect.width - viewerRect.left - side.viewer.clientWidth / 2;
  }

  function fragmentBounds(word, start, end) {
    let bounds = {
      x: word.x + word.width * start / word.text.length, y: word.y,
      width: word.width * (end - start) / word.text.length, height: word.height
    };
    if (word.characters && word.characters.length) {
      let offset = 0;
      const characters = word.characters.filter(char => {
        const charStart = offset;
        offset += char.text.length;
        return charStart < end && offset > start;
      });
      if (characters.length) {
        const x = Math.min(...characters.map(char => char.x));
        const y = Math.min(...characters.map(char => char.y));
        const right = Math.max(...characters.map(char => char.x + char.width));
        const bottom = Math.max(...characters.map(char => char.y + char.height));
        bounds = { x, y, width: right - x, height: bottom - y };
      }
    }
    return bounds;
  }

  function refreshWordMatches() {
    wordResults.replaceChildren();
    Object.values(sides).forEach(side => side.pages.forEach(page => {
      page.marksLayer.replaceChildren();
      page.highlights = [];
    }));
    if (wordFinder.state.error) {
      setStatus(wordStatus, wordFinder.state.error, true);
      return;
    }
    let search;
    let japanEnabled;
    try {
      search = window.buildWordFinderSearch(wordFinder.state.settings.colorGroups, wordFinder.state.settings.wholeWord);
      japanEnabled = window.hardcodedWordGroups.enabledGroups().some(group =>
        group.id === 'japan-st001' || group.id === 'japan-prohibited');
    } catch (error) {
      console.error('Could not load hardcoded group settings:', error);
      setStatus(wordStatus, 'Could not load hardcoded group settings. Check browser storage.', true);
      return;
    }
    const matches = [];
    const unrecognized = [];
    const fullFile = [];
    let uncertainColor = false;
    let uncertainWeight = false;
    let exchangeMissingCode = false;
    let exchangeOcr = false;
    let exchangeTable = false;
    let exchangeRows = false;
    let draftSample = false;
    Object.values(sides).forEach(side => {
      const fieldLines = side.state === 'ready'
        ? side.pages.map(page => {
          const native = page.words.filter(word => !word.ocrLine);
          return linesFromWords(native.length ? native : page.words, !native.length);
        })
        : null;
      const fields = fieldLines && japanEnabled ? window.filesWordFields.detect(side.name, fieldLines) : null;
      const sampleLayout = fieldLines && window.filesWordFields.looksLikeSample(side.name, fieldLines);
      const isEsi = side.name === 'original' && sampleLayout;
      if (side.name === 'changed') draftSample = Boolean(sampleLayout);
      if (japanEnabled && fieldLines && !fields) {
        (sampleLayout ? unrecognized : fullFile).push(side.name === 'original' ? 'Original' : 'Changed');
      }
      side.pages.forEach((page, pageIndex) => {
        const regions = fields ? fields[pageIndex] : [];
        const groups = pageWordGroups(side, page);
        if (side.name === 'changed' && side.state === 'ready') {
          const words = pageWordGroups(side, page, false).flat();
          const exchange = window.filesExchangeRate.find(linesFromWords(words, words.some(word => word.ocrLine)));
          exchangeTable = exchangeTable || exchange.foundTable;
          exchangeRows = exchangeRows || exchange.foundRows;
          exchangeMissingCode = exchangeMissingCode || exchange.missingCode;
          exchangeOcr = exchangeOcr || exchange.ocr;
          exchange.matches.forEach(result => {
            const fragments = result.fragments.map(fragment => ({
              ...fragment, bounds: fragmentBounds(fragment.word, fragment.start, fragment.end)
            }));
            const colors = [result.code, ...fragments.map(fragment => ({
              ...fragment.bounds, finderInk: fragment.word.finderInk
            }))].map(word => word.finderInk || wordInk(page.canvas, word));
            if (colors.includes('unknown')) uncertainColor = true;
            if (colors.some(color => color !== 'included')) return;
            const info = {
              groupId: 'files:no-exchange-rate', groupName: 'No Exchange Rate',
              color: '#fde047', tooltip: 'Zero exchange rate in the draft Charges table.'
            };
            const marks = fragments.map(fragment => {
              const highlight = { ...fragment.bounds, color: info.color };
              const mark = document.createElement('div');
              mark.className = 'word-mark';
              mark.title = info.tooltip;
              Object.assign(mark.style, {
                left: `${highlight.x * 100}%`, top: `${highlight.y * 100}%`,
                width: `${highlight.width * 100}%`, height: `${highlight.height * 100}%`,
                backgroundColor: info.color
              });
              page.marksLayer.appendChild(mark);
              page.highlights.push(highlight);
              return mark;
            });
            if (marks.length) matches.push({
              side, page, text: `${result.currency}/0.000000 (Code: ${result.code.text})`, info, marks
            });
          });
        }
        const searches = groups.map(words => ({ words, region: null }));
        regions.forEach(region => groups.forEach(words => {
          const selected = words.filter(word => window.filesWordFields.contains(region, word));
          const native = selected.filter(word => !word.ocrLine);
          const ocr = selected.filter(word => word.ocrLine);
          if (native.length) searches.push({ words: native, region });
          if (ocr.length) searches.push({ words: ocr, region });
        }));
        searches.map(({ words, region }) => {
          const lines = linesFromWords(words, words.some(word => word.ocrLine));
          let text = '';
          const spans = [];
          lines.forEach(line => {
            if (text) text += '\n';
            const offset = text.length;
            text += line.text;
            spans.push(...line.spans.map(span => ({ ...span, start: span.start + offset, end: span.end + offset })));
          });
          return { text, spans, region };
        }).forEach(line => {
          for (const match of search.find(line.text, candidate => {
            const words = line.spans.filter(span => span.start < candidate.end && span.end > candidate.index).map(span => span.word);
            if (side.name === 'original' && side.state !== 'ready') return false;
            if (!line.region) {
              if ((fields || sampleLayout || side.state !== 'ready') && candidate.info.hardcoded &&
                  ['japan-st001', 'japan-prohibited'].includes(candidate.info.groupId)) return false;
              if (words.length && regions.some(region => words.every(word => window.filesWordFields.contains(region, word)))) return false;
            }
            if (isEsi) {
              const weights = words.map(word => word.finderWeight || 'unknown');
              if (weights.includes('bold')) return false;
              if (weights.includes('unknown')) {
                uncertainWeight = true;
                return false;
              }
            }
            if (side.name === 'changed') {
              const colors = words.map(word => {
                if (!word.finderInk) word.finderInk = wordInk(page.canvas, word);
                return word.finderInk;
              });
              if (colors.includes('unknown')) uncertainColor = true;
              if (colors.some(color => color !== 'included')) return false;
            }
            return true;
          })) {
            const info = match.info;
            const marks = [];
            line.spans.forEach(span => {
              const start = Math.max(match.index, span.start) - span.start;
              const end = Math.min(match.end, span.end) - span.start;
              if (start >= end) return;
              const word = span.word;
              const highlight = { ...fragmentBounds(word, start, end), color: info.color };
              const mark = document.createElement('div');
              mark.className = 'word-mark';
              mark.title = info.tooltip;
              Object.assign(mark.style, {
                left: `${highlight.x * 100}%`, top: `${highlight.y * 100}%`,
                width: `${highlight.width * 100}%`, height: `${highlight.height * 100}%`,
                backgroundColor: info.color
              });
              page.marksLayer.appendChild(mark);
              page.highlights.push(highlight);
              marks.push(mark);
            });
            if (marks.length) matches.push({ side, page, text: match.text, info, marks });
          }
        });
      });
    });
    window.groupWordFinderMatches(matches).forEach((group, index) => {
      if (index) {
        const separator = document.createElement('hr');
        separator.className = 'word-group-separator';
        wordResults.appendChild(separator);
      }
      group.forEach(match => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'word-result';
        button.title = match.info.tooltip;
        const title = document.createElement('strong');
        const swatch = document.createElement('span');
        swatch.className = 'swatch';
        swatch.style.backgroundColor = match.info.color;
        title.append(swatch, document.createTextNode(`${match.text} · ${match.info.groupName}`));
        button.append(title);
        button.addEventListener('click', () => {
          revealSide(match.side);
          document.querySelectorAll('.word-mark.active').forEach(node => node.classList.remove('active'));
          match.marks.forEach(mark => mark.classList.add('active'));
          match.page.wrapper.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const first = match.marks[0];
          match.side.viewer.scrollTop += first.getBoundingClientRect().top - match.side.viewer.getBoundingClientRect().top - match.side.viewer.clientHeight / 2;
        });
        wordResults.appendChild(button);
      });
    });
    const loading = Object.values(sides).some(side => side.state === 'loading');
    const failed = Object.values(sides).some(side => side.state === 'error');
    const incomplete = Object.values(sides).some(side => side.warnings && side.warnings.length);
    const pending = Object.values(sides).some(side => side.annotations.some(item => item.type === 'image' && item.source.state === 'loading'));
    const imageError = Object.values(sides).some(side => side.annotations.some(item => item.type === 'image' &&
      (item.source.state === 'error' || (item.source.state === 'ready' && !item.source.words.length))));
    const hasFiles = Object.values(sides).some(side => side.state !== 'empty');
    if (!hasFiles) {
      setStatus(wordStatus, search.hasTerms ? '' : 'No saved words. Open Word Finder Settings to add some.');
      return;
    }
    const fieldWarning = unrecognized.length
      ? ` ST001 and prohibited-word checking was skipped for ${unrecognized.join(' and ')}: layout or continuation fields could not be verified. Check manually.`
      : '';
    const fullFileNotice = fullFile.length
      ? ` ST001 and prohibited words were checked across the entire ${fullFile.join(' and ')} file; its layout did not match the sample ESI or draft.`
      : '';
    const colorWarning = uncertainColor ? ' Some draft matches were skipped because their text color could not be verified; check them manually.' : '';
    const weightWarning = uncertainWeight ? ' Some ESI matches were skipped because their font weight could not be verified; check them manually.' : '';
    const exchangeUnverified = sides.changed.state === 'ready' && (draftSample || exchangeTable) && !exchangeRows;
    const exchangeWarning = `${exchangeUnverified ? ' The draft Charges table could not be verified; check its exchange rates manually.' : ''}${exchangeMissingCode ? ' A zero exchange rate was skipped because its code could not be verified; check the Charges table manually.' : ''}${exchangeOcr ? ' The Charges table was read with OCR; verify its exchange rates and codes manually.' : ''}`;
    const noWordsNotice = search.hasTerms ? '' : ' No saved words; the draft exchange-rate check is still active.';
    setStatus(wordStatus, `${matches.length} match(es)${loading || pending ? ' so far; files or pasted images are still being read' : ''}${failed ? '; a file could not be read' : ''}${incomplete || imageError ? '; check the file or image warnings' : ''}.${fieldWarning}${fullFileNotice}${colorWarning}${weightWarning}${exchangeWarning}${noWordsNotice}`, failed || incomplete || imageError || Boolean(fieldWarning) || uncertainColor || uncertainWeight || exchangeUnverified || exchangeMissingCode || exchangeOcr);
  }
  document.getElementById('findWords').addEventListener('click', () => {
    wordFinder.read();
    refreshWordMatches();
  });

  function compareSelections(allowEmpty) {
    compareEmpty.hidden = true;
    if (Object.values(sides).some(side => side.state !== 'ready')) {
      setStatus(compareStatus, 'Choose both files and wait for them to finish reading.', true);
      return;
    }
    if (Object.values(sides).some(side => side.annotations.some(item => item.type === 'image' && item.source.state !== 'ready'))) {
      setStatus(compareStatus, 'Wait for pasted images to finish reading; remove and paste again if OCR failed.', true);
      return;
    }
    if (pairs.some(pair => !pair.original.length || !pair.changed.length)) {
      setStatus(compareStatus, 'Draw at least one box on each file for every comparison.', true);
      return;
    }
    const selections = pairs.map(pair => {
      const selection = { pair };
      ['original', 'changed'].forEach(name => {
        selection[name] = pair[name].map((box, index) => ({
          box, number: `${pair.number}.${index + 1}`,
          ...selectLines(sides[name], box)
        }));
      });
      return selection;
    });
    const uncertain = selections.flatMap(item => ['original', 'changed'].flatMap(name =>
      item[name].filter(region => region.uncertain).map(region => ({ name, region }))
    ))[0];
    if (uncertain) {
      setStatus(compareStatus, `Box ${uncertain.region.number} on the ${uncertain.name} file cuts through text without character positions. Adjust the box to include or exclude the entire word.`, true);
      return;
    }
    const empty = selections.flatMap(item => ['original', 'changed'].flatMap(name =>
      item[name].filter(region => !region.lines.length).map(region => ({ name, region }))
    ))[0];
    if (empty && !allowEmpty) {
      setStatus(compareStatus, `No readable text in box ${empty.region.number} on the ${empty.name} file. Check the box, or compare anyway if it is intentionally blank.`, true);
      compareEmpty.hidden = false;
      return;
    }
    results.replaceChildren();
    selections.forEach(({ pair, original, changed }) => {
      const flatten = regions => regions.flatMap(region => region.lines.map(line => ({
        ...line, page: region.box.page, boxNumber: region.number
      })));
      const lines = { original: flatten(original), changed: flatten(changed) };
      pair.lines = lines;
      pair.visualReport = null;
      const card = document.createElement('section');
      card.className = 'result-card';
      card.style.setProperty('--region-color', pair.color);
      const heading = document.createElement('h3');
      heading.textContent = `Comparison ${pair.number} · Boxes follow the selected order`;
      const frame = document.createElement('iframe');
      frame.title = `Comparison result ${pair.number}`;
      frame.src = 'diffchecker.html?files-result=1';
      frame.addEventListener('load', () => frame.contentWindow.postMessage({
        type: 'files-diff-compare',
        original: lines.original.map(line => line.text).join('\n'),
        changed: lines.changed.map(line => line.text).join('\n'),
        boxNumbers: {
          original: lines.original.map(line => line.boxNumber),
          changed: lines.changed.map(line => line.boxNumber)
        }
      }, '*'));
      card.append(heading, frame);
      results.appendChild(card);
      frame.pair = pair;
    });
    setStatus(compareStatus, `${selections.length} comparison(s) ready.${empty ? ' Warning: at least one selection has no readable text.' : ''} Click a result line to locate it in the file.`, Boolean(empty));
  }
  document.getElementById('compareButton').addEventListener('click', () => compareSelections(false));
  compareEmpty.addEventListener('click', () => compareSelections(true));
  window.addEventListener('message', event => {
    const frame = Array.from(results.querySelectorAll('iframe')).find(item => item.contentWindow === event.source);
    if (!frame || !event.data) return;
    if (event.data.type === 'files-diff-result-height' && Number.isFinite(event.data.height)) {
      frame.style.height = `${Math.max(180, Math.min(900, event.data.height + 4))}px`;
    } else if (event.data.type === 'files-diff-result-report' && frame.pair.lines &&
               event.data.visual && ['css', 'rootStyle', 'bodyFont', 'bodyColor', 'html']
                 .every(key => typeof event.data.visual[key] === 'string')) {
      frame.pair.visualReport = event.data.visual;
    } else if (event.data.type === 'files-diff-focus-line' && ['original', 'changed'].includes(event.data.side) &&
               Number.isInteger(event.data.lineNumber) && event.data.lineNumber > 0) {
      const side = sides[event.data.side];
      revealSide(side);
      const line = frame.pair.lines[event.data.side][event.data.lineNumber - 1];
      if (line) focusBounds(side, side.pages.find(page => page.number === line.page), line.spans.map(span => span.word));
    }
  });

  document.getElementById('clearButton').addEventListener('click', () => {
    if ((Object.values(sides).some(side => side.annotations !== side.savedAnnotations) ||
        pairs.some(pair => pair.original.length || pair.changed.length)) &&
        !window.confirm('Clear both files and discard their comparison boxes and unsaved annotations?')) return;
    selectedAnnotation = null;
    saveTarget = null;
    activeSide = sides.original;
    boxHistory.clear();
    Object.values(sides).forEach(side => {
      side.version++;
      side.pages.forEach(page => page.cancelDrawing());
      side.input.value = '';
      side.pages = [];
      side.state = 'empty';
      side.file = null;
      side.annotations = [];
      side.savedAnnotations = side.annotations;
      side.undo = [];
      side.redo = [];
      side.warnings = [];
      side.mode = 'box';
      side.zoom = 1.15;
      side.fileName.textContent = 'No file selected';
      side.viewer.replaceChildren();
      updateZoom(side);
      updateEditor(side);
      setStatus(side.editor.querySelector('.edit-status'), '');
      setStatus(side.status, '');
    });
    pairs = [];
    nextPair = 0;
    setView('both');
    invalidateResults();
    addPair();
    refreshWordMatches();
  });

  Object.values(sides).forEach(side => {
    side.savedAnnotations = side.annotations;
    initializeEditor(side);
  });
  window.addEventListener('beforeunload', event => {
    if (Object.values(sides).some(side => side.annotations !== side.savedAnnotations)) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
  applyToolSettings();
  addPair();
  refreshWordMatches();
  document.getElementById('appControls').disabled = false;
  document.getElementById('loadingStatus').hidden = true;
})();
