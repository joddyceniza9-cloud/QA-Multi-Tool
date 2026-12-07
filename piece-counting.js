(() => {
  'use strict';

  const packageTypes = `1A|STEEL DRUM
1B|ALUMINIUM DRUM
1D|PLYWOOD DRUM
1G|FIBRE DRUM
1W|WOODEN DRUM
2C|WOODEN BARREL
3A|STEEL JERRICAN
3H|PLASTIC JERRICAN
43|SUPER BULK BAG
4A|STEEL BOX
4B|ALUMINIUM BOX
4C|NATURAL WOOD BOX
4D|PLYWOOD BOX
4F|RECONSTITUTED WOOD BOX
4G|FIBREBOARD BOX
4H|PLASTIC BOX
5H|WOVEN PLASTIC BAG
5L|TEXTILE BAG
5M|PAPER BAG
6H|PLASTIC RECEPTACLE COMPOSITE PACKAGING
6P|GLASS RECEPTACLE COMPOSITE PACKAGING
7B|CASE, WOODEN
8A|PALLET, WOODEN
8B|CRATE, WOODEN
AA|IBC, RIGID PLASTIC
AB|FIBRE RECEPTACLE
AC|PAPER RECEPTACLE
AD|WOODEN RECEPTACLE
AE|AEROSOL
AF|PAPER PALLET
AG|SHRINKWRAPPED PALLET
AM|AMPOULE
AT|ATOMIZER
BA|BARREL
BB|BOBBIN
BC|BOTTLERACK
BD|BOARD
BE|BUNDLE
BF|BALLOON
BG|BAG
BH|BUNCH
BI|BIN
BJ|BUCKET
BK|BASKET
BL|BALE
BM|BASIN
BO|BOTTLE
BQ|PROTECTED CYLINDRICAL BOTTLE
BR|BAR
BS|NON-PROTECTED, BULBOUS BOTTLE
BT|BOLT
BU|BUTT
BX|BOX
CA|RECTANGULAR CAN
CB|BEER CRATE
CC|CHURN
CD|CAN
CE|CREEL
CF|COFFER
CG|CAGE
CH|CHEST
CI|CANISTER
CJ|COFFIN
CK|CASK
CL|COIL
CM|CARD
CN|CONTAINER
CO|NON-PROTECTED CARBOY
CR|CRATE
CS|CASE
CT|CARTON
CU|CUP
CV|COVER
CX|CAN, CYLINDRICAL
CY|CYLINDER
CZ|CANVAS
DB|WOODEN CRATE
DH|EUROBOX
DI|IRON DRUM
DR|DRUM
EC|PLASTIC BAG
EE|WOODEN CASE
EF|CARDBOARD PALLET
EN|ENVELOPE
FC|FRUIT CRATE
FD|FRAMED CRATE
FE|FLEXITANK
FI|FIRKIN
FL|FLASK
FO|FOOTLOCKER
FP|FILMPACK
FR|FRAME
FX|BAG, FLEXIBLE CONTAINER
GB|GAS BOTTLE
GI|GIRDER
HG|HOGSHEAD
HR|HAMPER
IE|BLOCK
IH|PLASTIC DRUM
IN|INGOT
JC|JERRICAN
JG|JUG
JR|JAR
JT|JUTEBAG
JY|JERRICAN, CYLINDRICAL
KG|KEG
LG|LOG
LT|LOT
LV|LIFT VAN
MB|MULTIPLE BAG
MC|MILK CRATE
MS|MULTIWALL SACK
MT|MAT
MX|MATCH BOX
NE|UNPACKED OR UNPACKAGED
NF|UNPACKED OR UNPACKAGED, SINGLE UNIT
NG|UNPACKED OR UNPACKAGED, MULTIPLE UNIT
NS|NEST
NT|NET
PA|PACKET
PB|BOX PALLET
PC|PARCEL
PD|WOODEN PALLET
PE|PALLET, MODULAR, COLLARS 80CMS  120CMS
PH|PITCHER
PI|PIPE
PJ|PUNNET
PK|PACKAGE
PL|PAIL
PN|PLANK
PO|POUCH
PS|PIECE
PT|POT
PU|TRAY
PX|PALLET
RD|ROD
RG|RING
RK|RACK
RL|REEL
RO|ROLL
RT|REDNET
SA|SACK
SB|SLAB
SC|SHALLOW CRATE
SD|SPINDLE
SE|SEA-CHEST
SH|SACHET
SI|SKID
SK|SKELETON CASE
SL|SLIPSHEET
SM|SHEETMETAL
SO|SPOOL
SS|STEEL CASE
ST|SHEET
SU|SUITCASE
SW|SHRINKWRAPPED
SX|SET
SZ|SHEETS, IN BUNDLE BUNCH TRUSS
TB|TUB
TC|TEA-CHEST
TD|COLLAPSIBLE TUBE
TK|TANK
TN|TIN
TO|TUN
TR|TRUNK
TS|TRUSS
TT|TOTE
TU|TUBE
TY|TANK, CYLINDRICAL
UN|UNIT
VA|VAT
VG|BULK,GAS
VI|VIAL
VK|VANPACK
VL|BULK,LIQUID
VO|BULK
VP|VACUUMPACKED
VQ|BULK, LIQUEFIED GAS
VR|BULK, SOLID, GRANULAR PARTICLES (GRAINS)
VY|BULK, SOLID, FINE PARTICLES (POWDERS)
WA|IBC
WB|WICKERBOTTLE
WC|IBC, STEEL CONTAINER
WP|IBC, COATED WOVEN PLASTIC
WR|WOODEN REEL
WT|IBC, WITHOUT COATLINER TEXTILE
XD|PLASTICS FILM BAG
YB|STEEL CRATE
ZB|JUMBO BAG
ZS|IBC, COMPOSITE, FLEXIBLE PLASTIC, LIQUIDS (31HA1)
ZU|INTERMEDIATE BULK CONTAINER, FLEXIBLE (BIG BAGS)`.split('\n').map(line => {
    const [code, name] = line.split('|');
    return { code, name };
  });
  const normalizeName = name => name.trim().replace(/\s+/g, ' ').toUpperCase();
  const byName = new Map(packageTypes.map(type => [normalizeName(type.name), type]));
  const byCode = new Map(packageTypes.map(type => [type.code, type]));
  function getPackageType(value) {
    const name = normalizeName(value);
    if (byName.has(name)) return byName.get(name);
    if (byCode.has(name)) return byCode.get(name);
    const singular = name.endsWith('BOXES') ? name.slice(0, -2) : name.endsWith('S') ? name.slice(0, -1) : name;
    return byName.get(singular) || null;
  }
  function parseAmount(value) {
    const text = value.trim();
    if (!text) return { state: 'empty' };
    if (!/^\d{1,18}(?:\.\d{0,2})?$/.test(text)) return { state: 'invalid' };
    const [whole, fraction = ''] = text.split('.');
    return { state: 'valid', value: BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2)) };
  }
  function formatAmount(value, fixed = false) {
    const whole = value / 100n;
    const fraction = String(value % 100n).padStart(2, '0');
    return fixed ? `${whole}.${fraction}` : fraction === '00' ? String(whole) : `${whole}.${fraction.replace(/0$/, '')}`;
  }
  function prorate(pieceCount, outerPackages, containerPackages) {
    if (outerPackages <= 0n) throw new RangeError('Total Outer PKG must be greater than zero.');
    const sum = containerPackages.reduce((total, count) => total + count, 0n);
    const parts = containerPackages.map((count, index) => {
      const product = pieceCount * count;
      const denominator = outerPackages;
      return { index, value: product / denominator, remainder: product % denominator };
    });
    let adjusted = false;
    if (sum === outerPackages) {
      // Distribute fractional cents by largest remainder so the displayed rows total exactly.
      let remaining = pieceCount - parts.reduce((total, part) => total + part.value, 0n);
      const ranked = parts.slice().sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
      for (const part of ranked) {
        if (remaining === 0n) break;
        if (part.remainder * 2n < outerPackages) adjusted = true;
        part.value++;
        remaining--;
      }
      if (parts.some(part => part.remainder * 2n >= outerPackages && part.value === (pieceCount * containerPackages[part.index]) / outerPackages)) adjusted = true;
    } else {
      parts.forEach(part => { if (part.remainder * 2n >= outerPackages) part.value++; });
    }
    return { values: parts.map(part => part.value), adjusted };
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { packageTypes, getPackageType, parseAmount, formatAmount, prorate };
  }
  if (typeof document === 'undefined') return;

  const $ = id => document.getElementById(id);
  const storageKey = 'pieceCountingSettings';
  const defaults = {
    rows: 8, minutes: 3, textSize: 14, headingSize: 22, font: '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif',
    bodyBg: '#f1f4f8', headingColor: '#1e3a5f', labelColor: '#334155',
    panelBg: '#ffffff', textboxBg: '#ffffff', textboxText: '#1f2937'
  };
  const colorKeys = ['bodyBg', 'headingColor', 'labelColor', 'panelBg', 'textboxBg', 'textboxText'];
  const numberKeys = ['rows', 'minutes', 'textSize', 'headingSize'];
  const sections = { general: ['rows', 'minutes'], appearance: colorKeys, font: ['textSize', 'headingSize', 'font'] };
  const forms = [...document.querySelectorAll('[data-settings-section]')];
  const fonts = [...$('fontSettingsForm').elements.font.options].map(option => option.value);
  fonts.push(defaults.font);
  const settingsMenu = $('settingsMenu');
  const settingsButton = $('openSettingsButton');
  const settingsStatus = $('settingsStatus');
  let settings = { ...defaults };
  function validSettings(value) {
    return Boolean(value) && typeof value === 'object' &&
      Number.isInteger(value.rows) && value.rows >= 1 && value.rows <= 50 &&
      Number.isFinite(value.minutes) && value.minutes >= 0.1 && value.minutes <= 1440 &&
      Number.isInteger(value.textSize) && value.textSize >= 10 && value.textSize <= 48 &&
      Number.isInteger(value.headingSize) && value.headingSize >= 16 && value.headingSize <= 72 &&
      fonts.includes(value.font) &&
      colorKeys.every(key => typeof value[key] === 'string' && /^#[0-9a-f]{6}$/i.test(value[key]));
  }
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!validSettings(parsed)) throw new Error('Stored settings are invalid.');
      settings = parsed;
    }
  } catch (error) {
    console.error('Could not load Piece Counting settings:', error);
    settingsStatus.textContent = 'Could not load saved settings. Defaults are being used.';
  }
  function applySettings(source = settings) {
    const root = document.documentElement.style;
    Object.entries({
      bodyBg: '--body-bg', headingColor: '--heading-color', labelColor: '--label-color',
      panelBg: '--panel-bg', textboxBg: '--textbox-bg', textboxText: '--textbox-text', font: '--font-family'
    }).forEach(([key, property]) => root.setProperty(property, source[key]));
    root.setProperty('--text-size', `${source.textSize}px`);
    root.setProperty('--heading-size', `${source.headingSize}px`);
  }
  function openSettings() {
    settingsMenu.hidden = false;
    settingsButton.setAttribute('aria-expanded', 'true');
  }
  function closeSettingsMenu() {
    settingsMenu.hidden = true;
    settingsButton.setAttribute('aria-expanded', 'false');
  }
  function fillForm(form) {
    sections[form.dataset.settingsSection].forEach(key => { form.elements[key].value = settings[key]; });
    form.querySelector('.settings-error').textContent = '';
  }
  function saveSettings(next, errorElement) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch (error) {
      console.error('Could not save Piece Counting settings:', error);
      errorElement.textContent = 'Could not save settings in this browser.';
      return false;
    }
    settings = next;
    applySettings();
    return true;
  }
  settingsButton.addEventListener('click', () => { if (settingsMenu.hidden) openSettings(); else closeSettingsMenu(); });
  $('closeSettingsMenu').addEventListener('click', closeSettingsMenu);
  document.querySelectorAll('[data-open-settings]').forEach(button => {
    button.addEventListener('click', () => {
      const form = forms.find(item => item.dataset.settingsSection === button.dataset.openSettings);
      fillForm(form);
      if (!form.parentElement.open) form.parentElement.showModal();
    });
  });
  forms.forEach(form => {
    const keys = sections[form.dataset.settingsSection];
    const errorElement = form.querySelector('.settings-error');
    form.addEventListener('input', () => {
      const preview = { ...settings };
      keys.forEach(key => { preview[key] = numberKeys.includes(key) ? Number(form.elements[key].value) : form.elements[key].value; });
      if (validSettings(preview)) applySettings(preview);
    });
    form.parentElement.addEventListener('close', () => applySettings());
    form.addEventListener('submit', event => {
      event.preventDefault();
      const next = { ...settings };
      keys.forEach(key => { next[key] = numberKeys.includes(key) ? Number(form.elements[key].value) : form.elements[key].value; });
      if (!validSettings(next)) {
        errorElement.textContent = 'Please enter valid settings.';
        return;
      }
      if (saveSettings(next, errorElement)) {
        form.parentElement.close();
        settingsStatus.textContent = 'Settings saved.';
      }
    });
    form.querySelector('[data-reset-settings]').addEventListener('click', () => {
      const next = { ...settings };
      keys.forEach(key => { next[key] = defaults[key]; });
      if (saveSettings(next, errorElement)) {
        fillForm(form);
        settingsStatus.textContent = 'Settings reset to defaults.';
      }
    });
    form.querySelector('[data-close-settings]').addEventListener('click', () => form.parentElement.close());
  });
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data && event.data.type === 'multi-tool-open-settings') openSettings();
  });
  applySettings();
  const packageRows = $('packageRows');
  const containerRows = $('containerRows');
  const options = $('packageOptions');
  packageTypes.forEach(({ code, name }) => {
    const option = document.createElement('option');
    option.value = name;
    option.label = code;
    options.appendChild(option);
  });
  function makeInput(label, placeholder) {
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = placeholder;
    input.setAttribute('aria-label', label);
    input.autocomplete = 'off';
    return input;
  }
  function addPackageRow() {
    const row = document.createElement('div');
    row.className = 'row';
    const count = makeInput('Number of packages', '0');
    count.inputMode = 'decimal';
    const name = makeInput('Package name or code', 'Type a package name or code');
    name.setAttribute('list', 'packageOptions');
    row.append(count, name);
    packageRows.appendChild(row);
  }
  function addContainerRow() {
    const row = document.createElement('div');
    row.className = 'row';
    const input = makeInput('Total PKG per container', '0');
    input.inputMode = 'decimal';
    const result = makeInput('Prorated piece count', '');
    result.readOnly = true;
    row.append(input, result);
    containerRows.appendChild(row);
  }
  function resetRows(container, addRow) {
    container.replaceChildren();
    for (let i = 0; i < settings.rows; i++) addRow();
  }
  function readNumber(input) {
    const parsed = parseAmount(input.value);
    input.setAttribute('aria-invalid', String(parsed.state === 'invalid'));
    return parsed;
  }
  function status(element, message) {
    element.textContent = message;
  }
  function tally(elements, matches) {
    elements.forEach(element => {
      element.classList.toggle('tally-match', matches === true);
      element.classList.toggle('tally-mismatch', matches === false);
    });
  }
  function remark(element, matches, matched, unmatched) {
    element.textContent = matches === null ? '' : matches ? matched : unmatched;
    element.classList.toggle('tally-match', matches === true);
    element.classList.toggle('tally-mismatch', matches === false);
  }
  function updatePackages() {
    let total = 0n, invalid = false, missing = false;
    const types = new Map();
    packageRows.querySelectorAll('.row').forEach(row => {
      const [count, name] = row.querySelectorAll('input');
      const amount = readNumber(count);
      const type = getPackageType(name.value);
      const badName = Boolean(name.value.trim()) && !type;
      name.setAttribute('aria-invalid', String(badName));
      if (amount.state === 'invalid' || badName) invalid = true;
      if ((amount.state === 'valid' && amount.value > 0n && !type) ||
          (name.value.trim() && amount.state === 'empty')) missing = true;
      if (amount.state === 'valid') {
        total += amount.value;
        if (amount.value > 0n && type) types.set(type.code, type);
      }
    });
    $('packageTotal').textContent = invalid ? '—' : formatAmount(total);
    const type = types.values().next().value;
    $('packageName').textContent = invalid || missing || !type ? '—' : types.size > 1 ? 'Package(s)' : type.name;
    $('packageCode').textContent = invalid || missing || !type ? '—' : types.size > 1 ? 'PK' : type.code;
    status($('packageStatus'), invalid ? 'Use a listed package name or code and non-negative numbers with up to 2 decimals.' :
      missing ? 'Complete the package count and select a package name for each used row.' : '');
  }
  function updateProrate() {
    const outer = readNumber($('outerTotal'));
    const pieces = readNumber($('pieceTotal'));
    const validOuter = outer.state === 'valid' && outer.value > 0n;
    if (outer.state === 'valid' && !validOuter) $('outerTotal').setAttribute('aria-invalid', 'true');
    const rows = [...containerRows.querySelectorAll('.row')].map(row => {
      const [input, output] = row.querySelectorAll('input');
      return { input, output, amount: readNumber(input) };
    });
    const invalidRows = rows.some(row => row.amount.state === 'invalid');
    const used = rows.filter(row => row.amount.state === 'valid');
    const rowSum = used.reduce((sum, row) => sum + row.amount.value, 0n);
    let calculated = null;
    if (validOuter && !invalidRows && pieces.state === 'valid' && used.length) {
      calculated = prorate(pieces.value, outer.value, used.map(row => row.amount.value));
    }
    let index = 0;
    rows.forEach(row => {
      row.output.value = calculated && row.amount.state === 'valid' ? formatAmount(calculated.values[index++], true) : '';
    });
    const resultTotal = calculated ? calculated.values.reduce((sum, value) => sum + value, 0n) : 0n;
    $('prorateTotal').textContent = invalidRows || pieces.state === 'invalid' || !validOuter ? '—' : formatAmount(resultTotal, true);
    const outerMatches = validOuter && !invalidRows ? rowSum === outer.value : null;
    const pieceMatches = validOuter && pieces.state === 'valid' && !invalidRows ? resultTotal === pieces.value : null;
    tally([$('outerTotal')], outerMatches);
    tally([$('pieceTotal'), $('prorateTotalBox')], pieceMatches);
    remark($('outerTally'), outerMatches, 'Container total matches Total Outer PKG.', 'Container total does not match Total Outer PKG.');
    remark($('pieceTally'), pieceMatches, 'Prorated total matches Total Piece Count.', 'Prorated total does not match Total Piece Count.');    $('roundingStatus').textContent = calculated && calculated.adjusted ?
      'A 0.01 rounding adjustment was distributed to keep the total accurate.' : '';
  }
  function update() { updatePackages(); updateProrate(); }
  $('addPackage').addEventListener('click', () => { addPackageRow(); update(); });
  $('addContainer').addEventListener('click', () => { addContainerRow(); update(); });
  $('clearPackages').addEventListener('click', () => { resetRows(packageRows, addPackageRow); update(); });
  $('clearContainers').addEventListener('click', () => { resetRows(containerRows, addContainerRow); update(); });
  document.addEventListener('input', event => {
    update();
    if (event.target.closest('dialog')) return;
    if (document.querySelector('.rows-scroll input:not([readonly])') && hasData()) startTimer();
    else stopTimer();
  });
  const countdown = $('countdown');
  let timerId = 0;
  let deadline = 0;
  function hasData() {
    return [...document.querySelectorAll('#outerTotal, #pieceTotal, .rows-scroll input:not([readonly])')].some(input => input.value.trim());
  }
  function stopTimer() {
    clearTimeout(timerId);
    deadline = 0;
    countdown.hidden = true;
  }
  function clearAll() {
    $('outerTotal').value = '';
    $('pieceTotal').value = '';
    resetRows(packageRows, addPackageRow);
    resetRows(containerRows, addContainerRow);
    update();
    stopTimer();
    settingsStatus.textContent = 'Data cleared automatically.';
  }
  function tick() {
    clearTimeout(timerId);
    if (!deadline) return;
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!remaining) { clearAll(); return; }
    countdown.textContent = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
    timerId = setTimeout(tick, Math.min(1000, Math.max(50, deadline - Date.now())));
  }
  function startTimer() {
    deadline = Date.now() + settings.minutes * 60000;
    countdown.hidden = false;
    tick();
  }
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
  resetRows(packageRows, addPackageRow);
  resetRows(containerRows, addContainerRow);
  update();
})();
