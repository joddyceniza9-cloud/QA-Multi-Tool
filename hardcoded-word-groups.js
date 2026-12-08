(() => {
  'use strict';

  const key = 'multi_tool_hardcoded_word_groups_v1';
  const review = 'Review the document and applicable instructions before taking action.';
  const transit = 'Input these words into the Final Dest field without the phrase "Shipper\'s desire stat~". If they exceed 50 characters, enter ** in Final Dest and transcribe the words into Remarks.';
  const consolidation = 'With an actual commodity, delete CONSOLIDATED/CONSOLIDATION. For CONSOLIDATED CARGO/SHIPMENT with an actual commodity, update without an inquiry; without an actual commodity, send an inquiry to onshore. Review the goods description.';
  const house = 'Exception: countries requiring HBL details, such as India and Romania, may require this information. Refer to the applicable country instructions and review manually.';
  const returnable = 'Exception: returnable packing materials such as racks, cases, packages and returnable transport items. Review the context.';
  const onboard = 'Replace with ON BOARD NOTATION STAMP.';
  const newGoods = 'Follow DSOP first. If there is no DSOP, follow eSI and add "shippers desire..." before NEW, UNUSED or OLD goods. No onshore inquiry is needed.';
  const entries = (text, reminder = '') => text.split('\n').map(label => ({ label, reminder })).filter(item => item.label);
  const groups = [
    {
      id: 'japan-prohibited', name: 'Prohibited Words & Phrase (Japan Export)', color: '#ff0000',
      rules: [
        ...entries(`MEMO B/L
EXPRESS B/L
THROUGH BILL OF LADING
B/L TO BE ISSUED AT
FULL SET OF B/L FREIGHT PREPAID AS ARRANGED
SHOULD MENTION FOLLOWING ITEMS ON THE WAYBILL BODY OR WAYBILL ATTACHED SHEET`),
        ...entries('HOUSE B/L NO.\nHOUSE B/L NUMBER', house),
        ...entries(`CLEAN SHIPPED ON BOARD
CLEAN ON BOARD
CLEAN BL
CONFERENCE LINE
THE CARRYING IS A MEMBER OF AN INT'L CONFERENCE LINE
VENTILATION OPEN
VENTILATION CLOSE
REEFER AS DRY
ONE DOOR OFF`),
        { label: '20MT X xx CONTAINER / 40MT X xx CONTAINER', pattern: '(?:20|40)\\s*MT\\s*[X×]\\s*\\S[^\\r\\n]*?\\s+CONTAINERS?' },
        ...entries(`NON DANGEROUS GOODS
NON DANGEROUS CARGO
NON HAZARDOUS GOODS
NON HAZARDOUS CARGO
NON HAZARDOUS CHEMICAL
FREE HOUSE DELIVERY
DETENTION CHARGE SHALL BE PAID BY
14 DAYS FREE DETENTION
21 DAYS FREE CONTAINER DEMURRAGE
TO PROVIDE 14 DAYS FREE DETENTION PERIOD
FREIGHT PREPAID/COLLECT BY
INLAND HAULAGE/FREIGT CHARGE FROM
INLAND HAULAGE/FREIGHT CHARGE FROM
CARGO VALUE
INVOICE VALUE
AMOUNT
JOHANNESBURG VIA DURBAN
INLAND FREIGHT FROM DURBAN TO JHB COLLECT
FREIGHT COLLECT RATE FILING
ALL CHARGES PREPAID INCLUDING DUTY, EXCLUDING TAX V.A.T.
FHD (DUTY & TAX) SHOULD BE PAID BY
INCLUDING DUTY & EXCLUDING TAX
PRODUCTION DATE
MANUFACTURED DATE
EXPIRY DATE
YEARS OF STORAGE
NO RIGHT OF CONTROL
MARINES ON BOARD
TRANSSHIPMENT PROHIBITED
TRANSHIPMENT
TRANSSHIPMENT
TRANSHIP
TRANSSHIP
PARTIAL SHIPMENT PROHIBITED
WE CERTIFYTHAT THE CARRYING VESSEL IS NOT OVER 15 YEARS OF AGE AT THE TIME OF LOADING
WE CERTIFY THAT THE CARRYING VESSEL IS NOT OVER 15 YEARS OF AGE AT THE TIME OF LOADING
NOT RESTRICTED ARTICLE
THIS IS TO CERTIFY THAT THE CARRYING VESSEL IS NOT OVER 15 YEARS OF AGE AT THE TIME OF LOADING
PURPOSE TO PERFORM PERIODIC INSPECTION IN EUROPE
NOT SUBJECT TO IMDG RESTRICTIONS
THE GOODS ARE INTRANSIT TO BAKU, AZERBAIJAN. TRANSIT FORMALITIES WILL BE MADE BY KALKEDON INTL. TRANSPORT & TRADE LTD.STI.
GOODS HAS BEEN IMPORTED ON A TEMPORARY BASIS FOR TESTING PURPOSES AND BEEING RETURNED TO ORIGIN. VALUE FOR CUSTOMS PURPOSES ONLY
SHIPPER'S REFERENCE ONLY
DELIVERY ADDRESS: ABB AB HVDC RECEIVING DOCK 80 771 80 LUDVIKA SWEDEN
DO NOT X-RAY INSPECTIONS
PARTS FOR JCA-BM12/B
(DETERGENTS)N.D.G.REFFER(15+C)
THERE IS NO ACTIVITY OR HANDLING FOR CONTAINER IN ALL THE SHIPMENT FROM
WITHOUT ACTIVITY OR HANDLING FOR CONTAINERS IN EACH CALLING PORT
THE FUEL TANK(S) OF THE VEHICLE OR EQUIPMENT POWERED BY A FLAMMABLE LIQUID FUEL IS EMPTY AND INSTALLED BATTERIES ARE PROTECTED FROM SHORT CIRCUIT
ALL GOODS ARE NEW CONDITION, NOT CONTAINED USED GOODS
INTENDED TRANSIT PORT`),
        { label: 'FREIGHT PREPAID/COLLECT BY XXX', pattern: 'FREIGHT\\s+(?:PREPAID|COLLECT)\\s+BY' },
        { label: 'INLAND HAULAGE/FREIGT CHARGE FROM XXX TO XXX AT XXX’S ACCOUNT', pattern: 'INLAND\\s+(?:HAULAGE|FREIG?HT|FREIGT)\\s+CHARGE\\s+FROM' },
        { label: 'FHD (DUTY & TAX)SHOULD BE PAID BY XXX', pattern: 'FHD\\s*\\(\\s*DUTY\\s*&\\s*TAX\\s*\\)\\s*SHOULD\\s+BE\\s+PAID\\s+BY' },
        { label: 'NON DANGEROUS / NON HAZARDOUS GOODS OR CARGO', pattern: 'NON[\\s-]+(?:DANGEROUS|HAZARDOUS)\\s+(?:GOODS|CARGO)' },
        { label: 'VENTILATION OPEN / CLOSE', pattern: 'VENTILATION\\s*[:\\-]?\\s*(?:OPEN|CLOSE|CLOSED)' },
        ...entries('CONSOLIDATED CARGO\nCONSOLIDATED SHIPMENT\nCONSOLIDATED\nCONSOLIDATION', consolidation),
        ...entries(`FOREIGN TRADE POLICY
C-TPAT TIER
FSC MIX CREDIT
THE SOLID WOOD PACKING MATERIALS ARE TOTALLY FREE FROM BARK, AND APPARENTLY FREE FROM LIVE PLANT PESTS.
STRONG SEAWORTHY CARTONS
STANDARD EXPORT PACKING
PALLETS ARE HEAT TREATED (HT) AND BARK FREE (ISPM-15)
DOUBLE PACKED BY FLEXIBLE CONTAINER BAG
THIS SHIPMENT CONTAINS PLYWOOD PALLETS
WOODEN MATERIALS ARE NOT INCLUDED
THESE PACKING MATERIALS MEET THE REQUIREMENTS OF ISPM-15
ALL WOODEN PALLET ARE HEAT TREATED WITH APPROVED IPPC MARK UNDER ISPM NO.15.
PREPAID: CHEQUE PAYMENT
ELECTRONIC CREDIT TRANSFER
GOODS STOWED IN REFRIGERATED CONTAINER`),
        ...entries('REEFER', 'Scenario: temperature mentioned. Check the temperature and surrounding context.'),
        ...entries(`SHIPMENT BY REEFER CONTAINER
SHIPMENT EFFECTED BY REEFER CONTAINER
KEEP COOL
REGULAR VESSEL
LINER VESSEL
SHIPMENT EFFECTED ON REGULAR LINE VESSEL
WE HEREBY EVIDENCE THAT SHIPMENT EFFECTED BY CONTAINERIZED VESSEL.
RETURN GOODS
RETURN CARGO`),
        ...entries('RETURNABLE CARGO\nRETURNABLE GOODS', returnable),
        ...entries('SHIPPED ON BOARD\nON BOARD DATE\nON BOARD\nCONTAINER/S ACTUALLY ON BOARD', onboard),
        ...entries(`UNDER DECK STOWAGE REQUIRED
STOW AWAY FROM BOILERS OR ENGINES
STOW BELOW THE WATERLINE
STOW IN A COOL AND DRY PLACES
UNDER DECK STOWED`),
        { label: 'IMO number / IMO no. (IMO + 7 digits)', pattern: 'IMO\\s*(?:(?:NO\\.?|NUMBER)\\s*[:#]?|[:#])?\\s*\\d{7}(?!\\d)', reminder: 'Exception: DG-related IMO class details (for example IMO Class 2.2 or IMO: 3) may be mentioned on the BL. Verify the context.' }
      ]
    },
    {
      id: 'japan-st001', name: 'ST001 (Japan Export)', color: '#0000ff',
      rules: [
        ...entries(`IMPORT REFERENCE
COUNTRY OF MERCHANDISE-JAPAN
IMPORT LICENSE
IMPORT REGISTRATION
IMPORT CLEARANCE CODE
C.C.I. & E REGISTRATION
IMPORTER'S CODE
IMPORT EXPORT CODE
COUNTRY OF ORIGIN
ORIGIN
JAPANESE ORIGIN
JAPAN ORIGIN
IMPORTERS N. TIN
IEC CODE
IEC
L/C NO.
L/C ISSUE DATE
CREDIT NO.
STANDBY LC NO.
IMPORT PERMIT NO.
IMPORT APPLICATION NO.
IMPORT ORDER NO.
ORDER NO.
INVOICE NO.
PROFORMA INVOICE NO.
SALES INVOICE NO.
COMMERCIAL INVOICE NO.
SHIPPING INVOICE NO.
C.E. REGN #
D/C NUMBER
PO NUMBER
DELIVERY NOTE NO.
S/C NO
SALES CONTRACT NO.
CONTRACT NO.
T.T. REMITTANCE WITHIN 14 DAYS AFTER BL DATE
T.T. REMITTANCE
PAYMENT T.T.
TELEGRAPHIC TRANSFER`),
        ...entries('IN-TRANSIT SHIPMENT VIA\nIN-TRANSIT CARGO FROM\nCARGO IN TRANSIT TO\nIN TRANSIT CARGO\nTRANSITED CARGO\nIN TRANSIT TO FINAL DESTINATION', transit),
        ...entries('TRANSHIPMENT CARGO\nTRANSSHIPMENT CARGO\nTRANSHIP CARGO\nTRANSHIPMENT\nTRANSSHIPMENT\nTRANSHIP\nTRANSSHIP'),
        ...entries('MANUFACTURE NAME\nNO COMMERCIAL VALUE'),
        ...entries('NEW\nUNUSED\nOLD\nBRAND NEW', newGoods),
        ...entries('HOUSE B/L NUMBER\nHOUSE B/L NO.', 'For India and Romania only. Verify the applicable country and instructions.'),
        ...entries('HOUSE B/L DATE', 'For India only. Verify the applicable country and instructions.'),
        ...entries('NEW BAG\nNEW CASE\nCLEAN ON BOARD'),
        ...entries('INCOTERMS\nEXW\nFCA\nFAS\nFOB\nCFR\nCIF\nCPT\nCIP\nDPU\nDAP\nDDP', 'Verify the applicable Incoterms and edition (for example, INCOTERMS 2020).')
      ]
    },
    {
      id: 'mh-release', name: 'For MH Release (Nort Europe Import)', color: '#fde047',
      rules: entries(`Container Release
Freistellung
Freistellorder
Container Release Request
Release Inquiry
Freistellauftrag
Release Request
Release Order
Sendungsverfügung
Freistellungsinstruktion
Full Release Order
Containerfreistellung
Merchant Haulage Release
Pick Up Referenz
Abnahmereferenz
Pick Up Request
PIN-Anfrage
PIN-Request
Acceptance Reference
FREISTELLEN`)
    },
    { id: 'sanctions', name: 'Sanctions', color: '#ff9800', rules: [] }
  ];

  let sanctionsIndex;
  const wordChar = /[\p{L}\p{N}]/u;
  const wordTokens = /[\p{L}\p{N}]+/gu;
  function sanctionsData() {
    if (!window.sanctionsData || !Array.isArray(window.sanctionsData.rows) || !Array.isArray(window.sanctionsData.groups)) {
      throw new Error('Sanctions data could not be loaded.');
    }
    return window.sanctionsData;
  }
  function normalizeSanctions(text, withOffsets = false) {
    let normalized = '';
    const starts = [], ends = [];
    for (let i = 0; i < text.length;) {
      const character = String.fromCodePoint(text.codePointAt(i));
      const end = i + character.length;
      const value = /\s/u.test(character) ? ' ' : character.toLowerCase();
      if (value !== ' ' || !normalized.endsWith(' ')) {
        normalized += value;
        if (withOffsets) for (let j = 0; j < value.length; j++) { starts.push(i); ends.push(end); }
      } else if (withOffsets) {
        ends[ends.length - 1] = end;
      }
      i = end;
    }
    return { text: normalized, starts, ends };
  }
  function findSanctions(text) {
    const data = sanctionsData();
    if (!sanctionsIndex) {
      sanctionsIndex = new Map();
      data.rows.forEach(([keyword, groupIndex]) => {
        const normalized = normalizeSanctions(keyword.trim()).text;
        const tokens = [...normalized.matchAll(wordTokens)];
        if (!tokens.length) throw new Error('Invalid sanctions keyword.');
        const anchor = tokens.reduce((best, token) => token[0].length > best[0].length ? token : best);
        const candidate = { normalized, offset: anchor.index, groupIndex,
          containerPrefix: /container prefix/i.test(data.groups[groupIndex]) };
        if (!sanctionsIndex.has(anchor[0])) sanctionsIndex.set(anchor[0], []);
        sanctionsIndex.get(anchor[0]).push(candidate);
      });
    }
    const normalized = normalizeSanctions(text, true);
    const matches = [];
    function check(token, anchor) {
      const candidates = sanctionsIndex.get(anchor);
      if (!candidates) return;
      candidates.forEach(candidate => {
        if (anchor !== token[0] && !candidate.containerPrefix) return;
        const start = token.index - candidate.offset;
        const end = start + candidate.normalized.length;
        if (start < 0 || !normalized.text.startsWith(candidate.normalized, start)) return;
        const before = normalized.text[start - 1] || '';
        const after = normalized.text[end] || '';
        if (wordChar.test(candidate.normalized[0]) && wordChar.test(before)) return;
        if (wordChar.test(candidate.normalized[candidate.normalized.length - 1]) && wordChar.test(after) &&
            !(candidate.containerPrefix && /\d/.test(after))) return;
        const index = normalized.starts[start], originalEnd = normalized.ends[end - 1];
        const groupName = data.groups[candidate.groupIndex];
        matches.push({ index, end: originalEnd, text: text.slice(index, originalEnd), info: {
          groupId: `sanctions:${candidate.groupIndex}`, groupName, color: '#ff9800',
          reminder: 'Review the document and applicable sanctions instructions before taking action.', hardcoded: true
        } });
      });
    }
    for (const token of normalized.text.matchAll(wordTokens)) {
      check(token, token[0]);
      const prefix = /^([a-z]{4})(?=\d)/.exec(token[0]);
      if (prefix) check(token, prefix[1]);
    }
    return matches;
  }

  function literalPattern(label) {
    const trimmed = label.trim();
    const terminal = /[.#]$/.test(trimmed) ? trimmed.slice(-1) : '';
    const base = terminal ? trimmed.slice(0, -1) : trimmed;
    const parts = base.split(/\s+/);
    const pattern = parts.map((part, index) => {
      const separator = index === 0 ? '' : /[.,:;()\/&]$/.test(parts[index - 1]) || /^[.,:;()\/&]/.test(part) ? '\\s*' : '\\s+';
      return separator + Array.from(part).map(ch => {
        if (ch === "'" || ch === '’') return "['’]";
        if (ch === '-') return '(?:\\s*[-–—]\\s*|\\s+)';
        if (ch === '/' || ch === ',' || ch === ':' || ch === '.' || ch === '&') {
          return `\\s*${ch === '.' ? '\\.' : ch}\\s*`;
        }
        return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
    }).join('');
    return pattern + (terminal ? `(?:\\s*${terminal === '.' ? '\\.' : '#'}\\s*)?` : '');
  }
  const displays = {
    'B/L TO BE ISSUED AT': 'B/L to be issued at XXX',
    'ONE DOOR OFF': 'ONE DOOR OFF (NO SEAL)',
    'DETENTION CHARGE SHALL BE PAID BY': 'DETENTION CHARGE SHALL BE PAID BY XXX IF IT OCCURS',
    'FREIGHT PREPAID/COLLECT BY': 'FREIGHT PREPAID/COLLECT BY XXX',
    'INLAND HAULAGE/FREIGT CHARGE FROM': 'INLAND HAULAGE/FREIGT CHARGE FROM XXX TO XXX AT XXX’S ACCOUNT',
    'FHD (DUTY & TAX) SHOULD BE PAID BY': 'FHD (DUTY & TAX)SHOULD BE PAID BY XXX',
    'THERE IS NO ACTIVITY OR HANDLING FOR CONTAINER IN ALL THE SHIPMENT FROM': 'THERE IS NO ACTIVITY OR HANDLING FOR CONTAINER IN ALL THE SHIPMENT FROM xxx TO xxx DIRECT SERVICE',
    'INTENDED TRANSIT PORT': 'INTENDED TRANSIT PORT XX - XX - XX (ANY OTHER CALLING PORT DETAILS)',
    'C-TPAT TIER': 'C-TPAT TIER XX CERTIFIED',
    'SHIPMENT BY REEFER CONTAINER': 'SHIPMENT BY REEFER CONTAINER (-18C)20 FT',
    'RETURN CARGO': 'RETURN CARGO / RETURN CARGO DUE TO XXX',
    'TRANSSHIPMENT': 'TRANSSHIPMENT (CARGO) / TRANSSHIPMENT CARGO FROM XX TO (VIA) XX',
    'TRANSHIPMENT': 'TRANSHIPMENT (CARGO)',
    'TRANSHIP': 'TRANSHIP (CARGO)',
    'INCOTERMS': 'INCOTERMS: EXW, FCA, FAS, FOB, CFR, CIF, CPT, CIP, DPU, DAP, DDP (for example, INCOTERMS 2020)',
    'IN-TRANSIT SHIPMENT VIA': 'IN-TRANSIT SHIPMENT VIA ～ TO ～',
    'IN-TRANSIT CARGO FROM': 'IN-TRANSIT CARGO FROM ～ TO ～ UNDER CONSIGNEE OWN RISK, ARRANGEMENT AND COST.',
    'NEW': 'NEW XX',
    'UNUSED': 'UNUSED XX',
    'OLD': 'OLD XX',
    'BRAND NEW': 'BRAND NEW XXX'
  };
  groups.forEach(group => group.rules.forEach(rule => {
    rule.display = displays[rule.label] || rule.label;
    rule.regex = new RegExp(`(^|[^\\p{L}\\p{N}])(${rule.pattern || literalPattern(rule.label)})(?=$|[^\\p{L}\\p{N}])`, 'giu');
  }));

  function readEnabled() {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const value = JSON.parse(raw);
    if (!Array.isArray(value) || value.some(id => typeof id !== 'string')) throw new Error('Invalid hardcoded group settings.');
    return value;
  }
  function find(text) {
    const enabled = readEnabled();
    const matches = [];
    if (enabled.includes('sanctions')) {
      for (const match of findSanctions(text)) matches.push(match);
    }
    groups.filter(group => enabled.includes(group.id)).forEach(group => {
      group.rules.forEach(rule => {
        rule.regex.lastIndex = 0;
        let match;
        while ((match = rule.regex.exec(text))) {
          const index = match.index + match[1].length;
          matches.push({ index, end: index + match[2].length, text: match[2], info: {
            groupId: group.id, groupName: group.name, color: group.color,
            reminder: rule.reminder || review, hardcoded: true
          } });
        }
      });
    });
    return matches;
  }
  function combine(text, matches) {
    const sorted = matches.slice().sort((a, b) => a.index - b.index || b.end - a.end);
    const combined = [];
    sorted.forEach(match => {
      const last = combined[combined.length - 1];
      if (!last || match.index >= last.end) {
        combined.push({ ...match, infos: [match.info] });
        return;
      }
      last.end = Math.max(last.end, match.end);
      if (!last.infos.some(info => info.groupId === match.info.groupId && info.reminder === match.info.reminder)) {
        last.infos.push(match.info);
      }
    });
    return combined.map(match => {
      const hardcodedIds = new Set(match.infos.filter(info => info.hardcoded).map(info => info.groupId));
      const primary = match.infos.find(info => info.hardcoded) || match.infos[0];
      const tooltip = [...new Set(match.infos.map(info => info.reminder ? `${info.groupName}\n${info.reminder}` : info.groupName))].join('\n\n');
      const groupIds = [...new Set(match.infos.map(info => info.groupId))];
      return { index: match.index, end: match.end, text: text.slice(match.index, match.end),
        info: { ...primary, groupId: groupIds.length > 1 ? groupIds.sort().join('+') : primary.groupId,
          groupName: [...new Set(match.infos.map(info => info.groupName))].join(' + '),
          color: hardcodedIds.has('japan-prohibited') && hardcodedIds.has('japan-st001') ? '#006400' : primary.color, tooltip } };
    });
  }

  function mount(button, onChange) {
    const dialog = document.createElement('dialog');
    dialog.className = 'hardcoded-groups-dialog';
    dialog.setAttribute('aria-labelledby', 'hardcodedGroupsHeading');
    const heading = document.createElement('h2');
    heading.id = 'hardcodedGroupsHeading';
    heading.textContent = 'Hardcoded Group';
    const note = document.createElement('p');
    note.textContent = 'Read-only groups. Ticks apply immediately to the tools on this browser. XX and XXX represent variable information, not required literal text. Check exceptions and scenarios manually; text extraction and OCR can miss wording.';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const list = document.createElement('div');
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.addEventListener('click', () => dialog.close());
    dialog.append(heading, note, status, list, close);
    document.body.appendChild(dialog);
    function render() {
      list.replaceChildren();
      let enabled;
      try {
        enabled = readEnabled();
        status.textContent = '';
      } catch (error) {
        console.error('Could not read hardcoded group settings:', error);
        status.textContent = 'Could not read hardcoded group settings. Check browser storage.';
        return;
      }
      groups.forEach(group => {
        const section = document.createElement('section');
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = enabled.includes(group.id);
        checkbox.addEventListener('change', () => {
          try {
          if (group.id === 'sanctions' && checkbox.checked) sanctionsData();
            const selected = new Set(readEnabled());
            if (checkbox.checked) selected.add(group.id); else selected.delete(group.id);
            localStorage.setItem(key, JSON.stringify([...selected]));
            status.textContent = '';
          } catch (error) {
            console.error('Could not save hardcoded group settings:', error);
            checkbox.checked = !checkbox.checked;
            status.textContent = 'Could not save hardcoded group settings. Check browser storage.';
            return;
          }
          onChange();
        });
        const swatch = document.createElement('span');
        swatch.className = 'hardcoded-swatch';
        swatch.style.backgroundColor = group.color;
        label.append(checkbox, swatch, document.createTextNode(group.name));
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'View words, phrases and reminders';
        const items = document.createElement('ul');
        if (group.id === 'sanctions') {
          const search = document.createElement('input');
          search.type = 'search';
          search.placeholder = 'Search sanctions keywords or group names';
          search.setAttribute('aria-label', 'Search sanctions keywords or group names');
          const description = document.createElement('p');
          description.textContent = 'Matches the spreadsheet keywords as written, ignoring case and whitespace differences. Container prefixes also match the start of container numbers. Review matches manually.';
          const count = document.createElement('p');
          function renderSanctions() {
            items.replaceChildren();
            try {
              const data = sanctionsData();
              const query = search.value.trim().toLowerCase();
              let total = 0;
              data.rows.forEach(([keyword, groupIndex]) => {
                const name = data.groups[groupIndex];
                if (query && !keyword.toLowerCase().includes(query) && !name.toLowerCase().includes(query)) return;
                total++;
                if (total > 100) return;
                const item = document.createElement('li');
                item.textContent = `${keyword} — ${name}`;
                items.appendChild(item);
              });
              count.textContent = `${total} mappings found. Showing up to 100; search to narrow the list.`;
            } catch (error) {
              console.error('Could not load sanctions data:', error);
              count.textContent = 'Could not load sanctions data. Check sanctions-data.js.';
            }
          }
          search.addEventListener('input', renderSanctions);
          details.addEventListener('toggle', () => { if (details.open) renderSanctions(); });
          details.append(summary, description, search, count, items);
        } else {
          group.rules.forEach(rule => {
            const item = document.createElement('li');
            item.textContent = rule.display + (rule.reminder ? ` — ${rule.reminder}` : '');
            items.appendChild(item);
          });
          details.append(summary, items);
        }
        section.append(label, details);
        list.appendChild(section);
      });
    }
    button.addEventListener('click', () => { render(); dialog.showModal(); });
    window.addEventListener('storage', event => {
      if (event.key !== key && event.key !== null) return;
      if (dialog.open) render();
      onChange();
    });
  }
  function bindHover(container, selector) {
    container.addEventListener('pointermove', event => {
      const mark = Array.from(container.querySelectorAll(selector)).find(node => {
        const rect = node.getBoundingClientRect();
        return event.clientX >= rect.left && event.clientX <= rect.right &&
          event.clientY >= rect.top && event.clientY <= rect.bottom;
      });
      container.title = mark ? mark.title : '';
    });
    container.addEventListener('pointerleave', () => { container.title = ''; });
  }
  function enabledGroups() {
    const enabled = readEnabled();
    return groups.filter(group => enabled.includes(group.id)).map(({ id, name, color }) => ({ id, name, color }));
  }
  window.hardcodedWordGroups = { find, combine, mount, bindHover, enabledGroups,
    hasEnabled: () => enabledGroups().length > 0 || readEnabled().includes('sanctions') };
})();
