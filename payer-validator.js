(function () {
  'use strict';
  const core = window.payerValidatorCore;
  const TABS = ['booking', 'customer', 'charge'];
  const images = { booking: [], customer: [], charge: [] };
  const model = { booking: {}, customer: {}, charge: {} };
  const zones = Object.fromEntries(TABS.map(tab => [tab, document.querySelector(`.zone[data-tab="${tab}"]`)]));
  const warningsList = document.getElementById('warnings');
  const remarks = document.getElementById('remarks');
  const emptyMessage = document.getElementById('empty');
  const summary = document.getElementById('summary');
  const extractors = { booking: core.extractBooking, customer: core.extractCustomer, charge: core.extractCharge };
  let activeTab = null;
  let nextId = 1;
  let workerPromise = null;
  let queue = Promise.resolve();
  const runs = { booking: 0, customer: 0, charge: 0 };

  // Where each check finds its value: [tab, key, box property]
  const sources = {
    prepaid: [['booking', 'shpr', 'payerBox'], ['charge', 'prepaid', 'payerBox']],
    collect: [['booking', 'cnee', 'payerBox'], ['charge', 'collect', 'payerBox']],
    'name-shipper': [['customer', 'shipper', 'opusBox'], ['customer', 'shipper', 'nameBox']],
    'name-consignee': [['customer', 'consignee', 'opusBox'], ['customer', 'consignee', 'nameBox']],
    'name-notify': [['customer', 'notify', 'opusBox'], ['customer', 'notify', 'nameBox']]
  };

  function setStatus(tab, message, error = false) {
    const element = zones[tab].querySelector('.zone-status');
    element.textContent = message;
    element.classList.toggle('error', error);
  }

  function setActive(tab) {
    activeTab = tab;
    TABS.forEach(name => zones[name].classList.toggle('active', name === tab));
  }

  function renderThumbs(tab) {
    const container = zones[tab].querySelector('.thumbs');
    container.replaceChildren();
    images[tab].forEach(image => {
      const figure = document.createElement('figure');
      figure.className = 'thumb';
      figure.tabIndex = 0;
      figure.dataset.id = image.id;
      const img = document.createElement('img');
      img.src = image.url;
      img.alt = `${tab} screenshot`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.title = remove.ariaLabel = 'Delete image';
      remove.addEventListener('click', event => { event.stopPropagation(); removeImage(tab, image.id); });
      figure.addEventListener('focus', () => setActive(tab));
      figure.append(img, remove);
      container.appendChild(figure);
    });
  }

  function removeImage(tab, id) {
    const index = images[tab].findIndex(image => image.id === id);
    if (index < 0) return;
    URL.revokeObjectURL(images[tab][index].url);
    images[tab].splice(index, 1);
    renderThumbs(tab);
    scheduleOcr(tab);
  }

  function addFiles(tab, files) {
    const accepted = [...files].filter(file => file.type.startsWith('image/'));
    if (!accepted.length) return;
    accepted.forEach(file => images[tab].push({ id: String(nextId++), file, url: URL.createObjectURL(file), passes: null, size: null }));
    setActive(tab);
    renderThumbs(tab);
    scheduleOcr(tab);
  }

  function getWorker() {
    if (!workerPromise) {
      workerPromise = window.createOfflineOcrWorker().then(async worker => {
        await worker.setParameters({ tessedit_pageseg_mode: '11', preserve_interword_spaces: '1' });
        return worker;
      }).catch(error => { workerPromise = null; throw error; });
    }
    return workerPromise;
  }

  const PASSES = [
    { zoom: 1, threshold: 170, mode: '11' },
    { zoom: 1.5, threshold: 170, mode: '6' },
    { zoom: 1, threshold: 0, mode: '11' }
  ];
  // Customer screenshots have small, faint text, so extra grayscale reads at other sizes give the comparison more chances to read it cleanly.
  const CUSTOMER_PASSES = [...PASSES, { zoom: 1.5, threshold: 0, mode: '11' }, { zoom: 0.75, threshold: 0, mode: '11' }, { zoom: 1.25, threshold: 0, mode: '6' }];

  async function drawPass(bitmap, pass) {
    let scale = Math.min(5, Math.max(2, 2600 / bitmap.width)) * pass.zoom;
    while (bitmap.width * bitmap.height * scale * scale > 25e6 && scale > 1) scale -= 0.25;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const px = frame.data;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const annotation = r - Math.max(g, b) > 60 || g - Math.max(r, b) > 50;
      const gray = 0.3 * r + 0.59 * g + 0.11 * b;
      let value;
      if (annotation) value = 255;
      else if (pass.threshold) value = gray < pass.threshold ? 0 : 255;
      else value = Math.max(0, Math.min(255, (gray - 128) * 1.25 + 128));
      px[i] = px[i + 1] = px[i + 2] = value;
    }
    context.putImageData(frame, 0, 0);
    return { canvas, scale };
  }

  async function readImage(image, tab) {
    const worker = await getWorker();
    const bitmap = await createImageBitmap(image.file);
    image.size = { w: bitmap.width, h: bitmap.height };
    image.passes = [];
    for (const pass of tab === 'customer' ? CUSTOMER_PASSES : PASSES) {
      const { canvas, scale } = await drawPass(bitmap, pass);
      await worker.setParameters({ tessedit_pageseg_mode: pass.mode });
      const { data } = await worker.recognize(canvas);
      const source = Array.isArray(data.lines) && data.lines.length ? data.lines.flatMap(line => line.words || []) : data.words || [];
      image.passes.push(source.filter(word => word.bbox && String(word.text || '').trim()).map(word => ({
        text: word.text.trim(), x0: word.bbox.x0 / scale, y0: word.bbox.y0 / scale, x1: word.bbox.x1 / scale, y1: word.bbox.y1 / scale
      })));
    }
    if (tab === 'customer') await refineCustomer(image, bitmap, worker);
    bitmap.close();
  }
  const REFINE_VARIANTS = [{ threshold: 0 }, { threshold: 175 }, { threshold: 140 }];

  function drawRegion(bitmap, region, variant, rowHeight) {
    const x0 = Math.max(0, Math.floor(region.x0)), y0 = Math.max(0, Math.floor(region.y0));
    const w = Math.max(1, Math.min(bitmap.width, Math.ceil(region.x1)) - x0), h = Math.max(1, Math.min(bitmap.height, Math.ceil(region.y1)) - y0);
    let scale = Math.min(8, Math.max(3, 40 / Math.max(rowHeight, 4)));
    while (w * h * scale * scale > 20e6 && scale > 1) scale -= 0.5;
    const pad = 16;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale) + pad * 2;
    canvas.height = Math.round(h * scale) + pad * 2;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, x0, y0, w, h, pad, pad, Math.round(w * scale), Math.round(h * scale));
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const px = frame.data;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const annotation = r - Math.max(g, b) > 60 || g - Math.max(r, b) > 50;
      const gray = 0.3 * r + 0.59 * g + 0.11 * b;
      let value;
      if (annotation) value = 255;
      else if (variant.threshold) value = gray < variant.threshold ? 0 : 255;
      else value = Math.max(0, Math.min(255, (gray - 128) * 1.4 + 128));
      px[i] = px[i + 1] = px[i + 2] = value;
    }
    context.putImageData(frame, 0, 0);
    return { canvas, scale, pad, x0, y0 };
  }

  async function refineCustomer(image, bitmap, worker) {
    image.refined = [];
    const anchors = core.findCustomerAnchors(image.passes);
    if (!anchors.length) return;
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    for (const variant of REFINE_VARIANTS) {
      const words = [];
      for (const { key, word } of anchors) {
        const rowHeight = Math.max(8, word.y1 - word.y0);
        for (const region of core.partyRegions(key, word)) {
          const { canvas, scale, pad, x0, y0 } = drawRegion(bitmap, region, variant, rowHeight);
          const { data } = await worker.recognize(canvas);
          const source = Array.isArray(data.lines) && data.lines.length ? data.lines.flatMap(line => line.words || []) : data.words || [];
          source.filter(item => item.bbox && String(item.text || '').trim()).forEach(item => words.push({
            text: item.text.trim(),
            x0: x0 + (item.bbox.x0 - pad) / scale, y0: y0 + (item.bbox.y0 - pad) / scale,
            x1: x0 + (item.bbox.x1 - pad) / scale, y1: y0 + (item.bbox.y1 - pad) / scale
          }));
        }
      }
      image.refined.push(words);
    }
  }

  function extractImage(tab, image) {
    const list = tab === 'customer' ? [core.extractCustomerPasses(image.passes || [], image.refined || [])] : (image.passes || []).map(words => extractors[tab](words));
    const extracted = core.voteExtracted(list);
    Object.values(extracted).flat().forEach(value => { if (value && typeof value === 'object') value.imageId = image.id; });
    return extracted;
  }

  function scheduleOcr(tab) {
    const run = ++runs[tab];
    queue = queue.then(async () => {
      if (run !== runs[tab]) return;
      const pending = images[tab].filter(image => !image.passes);
      try {
        for (let i = 0; i < pending.length; i++) {
          setStatus(tab, `Reading image ${i + 1} of ${pending.length}…`);
          await readImage(pending[i], tab);
          if (run !== runs[tab]) return;
        }
        model[tab] = core.mergeExtracted(images[tab].map(image => extractImage(tab, image)));
        setStatus(tab, images[tab].length ? 'Done reading.' : '');
      } catch (error) {
        console.error('Payer Validator OCR failed:', error);
        setStatus(tab, 'Could not read the image. Try a clearer screenshot.', true);
      }
      render();
    });
  }

  function lookup(tab, key, index) {
    const value = model[tab][key];
    return Array.isArray(value) ? value[index] : value;
  }

  function checkSources(id, result) {
    if (result && result.sameAs) return [['customer', 'notify', 'opusBox'], ['customer', 'consignee', 'opusBox']];
    if (id === 'prepaid') {
      const cnpt = model.booking.notify;
      const japan = cnpt && cnpt.code && String(cnpt.country || '').trim().toUpperCase() === 'JP';
      return [['booking', japan ? 'notify' : 'shpr', 'payerBox'], ['charge', 'prepaid', 'payerBox']];
    }
    if (sources[id]) return sources[id];
    const index = Number(id.replace('name-also-', ''));
    return [['customer', 'alsoNotify', 'opusBox', index], ['customer', 'alsoNotify', 'nameBox', index]];
  }

  function drawHighlights(marks) {
    document.querySelectorAll('.hl').forEach(element => element.remove());
    TABS.forEach(tab => images[tab].forEach(image => {
      const figure = zones[tab].querySelector(`.thumb[data-id="${image.id}"]`);
      if (!figure || !image.size) return;
      (marks.get(image.id) || []).forEach(({ box, status }) => {
        const mark = document.createElement('div');
        mark.className = `hl ${status}`;
        const pad = 4;
        mark.style.left = `${Math.max(0, (box.x0 - pad) / image.size.w * 100)}%`;
        mark.style.top = `${Math.max(0, (box.y0 - pad) / image.size.h * 100)}%`;
        mark.style.width = `${(box.x1 - box.x0 + pad * 2) / image.size.w * 100}%`;
        mark.style.height = `${(box.y1 - box.y0 + pad * 2) / image.size.h * 100}%`;
        figure.appendChild(mark);
      });
    }));
  }

  let render = function () {
    const has = TABS.some(tab => images[tab].length);
    emptyMessage.hidden = has;
    remarks.replaceChildren();
    warningsList.replaceChildren();
    summary.textContent = '';
    drawHighlights(new Map());
    if (!has) return;
    const results = core.validate(model);
    const marks = new Map();
    let matched = 0, mismatched = 0;
    results.forEach(result => {
      const item = document.createElement('li');
      item.className = result.status;
      item.textContent = `${result.label}: ${result.note}`;
      remarks.appendChild(item);
      if (result.status === 'match') matched++;
      if (result.status === 'mismatch') mismatched++;
      if (result.status !== 'match' && result.status !== 'mismatch') return;
      checkSources(result.id, result).forEach(([tab, key, property, index]) => {
        const value = lookup(tab, key, index || 0);
        if (!value || !value[property] || !value.imageId) return;
        const list = marks.get(value.imageId) || [];
        list.push({ box: value[property], status: result.status });
        marks.set(value.imageId, list);
      });
    });
    summary.textContent = results.length ? `${matched} matched · ${mismatched} to check` : '';
    if (mismatched) {
      const item = document.createElement('li');
      item.textContent = 'Please check the correct payer for prepaid/collect charges and the customer names marked in red.';
      warningsList.appendChild(item);
    }
    drawHighlights(marks);
  };

  TABS.forEach(tab => {
    const zone = zones[tab];
    const input = zone.querySelector('input[type="file"]');
    input.addEventListener('change', () => { addFiles(tab, input.files); input.value = ''; });
    zone.addEventListener('pointerdown', () => setActive(tab));
    zone.addEventListener('focus', () => setActive(tab));
    ['dragenter', 'dragover'].forEach(name => zone.addEventListener(name, event => { event.preventDefault(); zone.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(name => zone.addEventListener(name, () => zone.classList.remove('drag')));
    zone.addEventListener('drop', event => { event.preventDefault(); addFiles(tab, event.dataTransfer.files); });
  });

  document.addEventListener('paste', event => {
    const files = [...(event.clipboardData ? event.clipboardData.files : [])].filter(file => file.type.startsWith('image/'));
    if (!files.length) return;
    event.preventDefault();
    addFiles(activeTab || TABS.find(tab => !images[tab].length) || 'booking', files);
  });

  const $ = id => document.getElementById(id);
  const settingsStatus = $('settingsStatus');
  const countdown = $('countdown');
  const defaults = { minutes: 15 };
  const storageKey = 'payerValidatorSettings';
  let settings = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (stored && Number.isFinite(stored.minutes) && stored.minutes >= 0.1 && stored.minutes <= 1440) settings = { minutes: stored.minutes };
  } catch (error) {
    console.error('Could not load Payer Validator settings:', error);
  }

  function clearAll(auto) {
    TABS.forEach(tab => {
      images[tab].forEach(image => URL.revokeObjectURL(image.url));
      images[tab] = [];
      model[tab] = {};
      runs[tab]++;
      renderThumbs(tab);
      setStatus(tab, '');
    });
    render();
    stopTimer();
    if (auto) settingsStatus.textContent = 'Images cleared automatically.';
  }
  $('clearAll').addEventListener('click', () => clearAll(false));

  const resultPanel = $('resultPanel');
  const toggleResult = $('toggleResult');
  toggleResult.addEventListener('click', () => {
    const collapsed = resultPanel.classList.toggle('collapsed');
    $('layout').classList.toggle('result-hidden', collapsed);
    toggleResult.textContent = collapsed ? '<' : '>';
    toggleResult.title = toggleResult.ariaLabel = collapsed ? 'Show Result' : 'Hide Result';
    toggleResult.setAttribute('aria-expanded', String(!collapsed));
  });

  let timerId = 0;
  let deadline = 0;
  const hasImages = () => TABS.some(tab => images[tab].length);
  function stopTimer() {
    clearTimeout(timerId);
    deadline = 0;
    countdown.hidden = true;
  }
  function tick() {
    clearTimeout(timerId);
    if (!deadline) return;
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!remaining) { clearAll(true); return; }
    countdown.textContent = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
    timerId = setTimeout(tick, Math.min(1000, Math.max(50, deadline - Date.now())));
  }
  function syncTimer() {
    if (!hasImages()) { stopTimer(); return; }
    deadline = Date.now() + settings.minutes * 60000;
    countdown.hidden = false;
    tick();
  }
  const baseRender = render;
  render = function () { baseRender(); syncTimer(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  let drag;
  countdown.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const rect = countdown.getBoundingClientRect();
    drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    countdown.setPointerCapture(event.pointerId);
  });
  countdown.addEventListener('pointermove', event => {
    if (!drag) return;
    countdown.style.left = `${Math.max(0, Math.min(window.innerWidth - countdown.offsetWidth, event.clientX - drag.x))}px`;
    countdown.style.top = `${Math.max(0, Math.min(window.innerHeight - countdown.offsetHeight, event.clientY - drag.y))}px`;
    countdown.style.right = 'auto';
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(name => countdown.addEventListener(name, () => { drag = null; }));

  const menu = $('settingsMenu');
  const gear = $('openSettingsButton');
  const dialog = $('generalSettingsDialog');
  const form = $('generalSettingsForm');
  const errorElement = form.querySelector('.settings-error');
  const openMenu = () => { menu.hidden = false; gear.setAttribute('aria-expanded', 'true'); };
  const closeMenu = () => { menu.hidden = true; gear.setAttribute('aria-expanded', 'false'); };
  gear.addEventListener('click', () => { if (menu.hidden) openMenu(); else closeMenu(); });
  $('closeSettingsMenu').addEventListener('click', closeMenu);
  menu.querySelector('[data-open-settings]').addEventListener('click', () => {
    form.elements.minutes.value = settings.minutes;
    errorElement.textContent = '';
    if (!dialog.open) dialog.showModal();
  });
  function saveMinutes(minutes) {
    const value = Number(minutes);
    if (!Number.isFinite(value) || value < 0.1 || value > 1440) { errorElement.textContent = 'Please enter 0.1 to 1440 minutes.'; return false; }
    try { localStorage.setItem(storageKey, JSON.stringify({ minutes: value })); } catch (error) {
      errorElement.textContent = 'Could not save settings in this browser.';
      return false;
    }
    settings = { minutes: value };
    syncTimer();
    return true;
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (saveMinutes(form.elements.minutes.value)) { dialog.close(); settingsStatus.textContent = 'Settings saved.'; }
  });
  form.querySelector('[data-reset-settings]').addEventListener('click', () => {
    if (saveMinutes(defaults.minutes)) form.elements.minutes.value = defaults.minutes;
  });
  form.querySelector('[data-close-settings]').addEventListener('click', () => dialog.close());
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data && event.data.type === 'multi-tool-open-settings') openMenu();
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Delete' || event.target.closest('input, textarea, select')) return;
    const focused = event.target.closest('.thumb');
    if (focused) {
      const tab = focused.closest('.zone').dataset.tab;
      removeImage(tab, focused.dataset.id);
    } else if (activeTab && images[activeTab].length) {
      removeImage(activeTab, images[activeTab][images[activeTab].length - 1].id);
    } else return;
    event.preventDefault();
  });
})();
