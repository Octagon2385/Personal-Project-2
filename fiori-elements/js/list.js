// The list report: title, header with filters, tabs, table, chart and the custom views.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, fmt, ui, store, x } = FE;
  const ext = FE.ext;
  const list = (FE.list = {});

  const ARRIVAL = [
    ['any', 'Any time', () => true], ['past', 'Already arrived', (c) => c.eta <= 0], ['h12', 'Next 12 hours', (c) => c.eta > 0 && c.eta <= 12], ['h24', 'Next 24 hours', (c) => c.eta > 0 && c.eta <= 24],
    ['d0', 'Today', (c) => fmt.iso(c.eta) === fmt.iso(0)], ['d1', 'Tomorrow', (c) => fmt.iso(c.eta) === fmt.iso(24)], ['d2', 'In two days', (c) => fmt.iso(c.eta) === fmt.iso(48)],
    ['range', 'From and to', (c) => { const [a, b] = L.range; const d = fmt.iso(c.eta); return (!a || d >= a) && (!b || d <= b); }],
  ];
  const WATER = 6;
  const blank = () => ({ filters: {}, arrival: 'any', range: ['', ''], search: '', water: WATER, tab: 'All', sort: null, group: null, cols: null, fields: null, visual: false });
  const L = (FE.L = { ...blank(), variant: 'std', timeStyle: 'clock', selected: new Set(), limit: 20, open: !FE.phone(), pinned: false, over: false, details: false, picked: [], chartTable: false, span: 72, mapHour: 4, msgClosed: false });
  const KEYS = Object.keys(blank());
  const snap = () => JSON.stringify(KEYS.map((k) => L[k]));
  let views = [
    { id: 'std', name: 'Standard', state: blank() },
    { id: 'soon', name: 'Arriving in the next 12 hours', state: { ...blank(), arrival: 'h12' } },
    { id: 'attention', name: 'Needs attention', state: { ...blank(), tab: 'Attention' } },
    { id: 'box', name: 'Container quay', state: { ...blank(), filters: { 'berth.terminal': ['Eastquay'] }, group: 'berth_ID' } },
  ];
  const view = () => views.find((v) => v.id === L.variant);
  const dirty = () => JSON.stringify(KEYS.map((k) => view().state[k])) !== snap();
  const pickView = (id) => { L.variant = id; Object.assign(L, FE.clone(view().state)); L.limit = 20; list.render(); };

  // What is on the screen: the user's own settings first, otherwise what the annotations say.
  list.resetPersonal = () => { L.cols = null; L.fields = null; L.sort = null; L.group = null; };
  const fields = () => L.fields || FE.model.selectionFields;
  const sort = () => L.sort || { prop: FE.model.presentation.sort, desc: FE.model.presentation.desc };
  const group = () => (L.group === null ? FE.model.presentation.group : L.group === '-' ? null : L.group);

  // Filtering -------------------------------------------------------------------
  const TABS = { All: () => true, Attention: (c) => [1, 2].includes(FE.check(c).crit) };
  const passes = (c, skip) => {
    if (L.search) {
      const hay = [c.id, c.name, c.code, c.agent, c.cargo, c.from, c.to, c.berth, c.kind, PORT.berth(c.berth).terminal].join(' ').toLowerCase();
      if (!L.search.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    for (const [p, v] of Object.entries(L.filters)) {
      if (p === skip || !v || !v.length) continue;
      if (typeof v === 'string') { if (!String(FE.value(c, p)).toLowerCase().includes(v.toLowerCase())) return false; } else if (!v.includes(FE.value(c, p))) return false;
    }
    if (skip !== 'arrival' && !ARRIVAL.find((a) => a[0] === L.arrival)[2](c)) return false;
    if (ext.on('filterTide') && L.water < WATER && FE.lowest(c).value > L.water) return false;
    return true;
  };
  list.rows = (tab = L.tab) => store.calls.filter((c) => passes(c) && (TABS[tab] || TABS.All)(c));
  const sorted = (rows) => {
    const { prop, desc } = sort(); const g = group();
    const key = (c, p) => { const v = p === 'vessel' ? c.name : FE.value(c, p); return typeof v === 'number' ? v : String(v); };
    const cmp = (a, b, p) => { const m = key(a, p); const n = key(b, p); return typeof m === 'number' ? m - n : m.localeCompare(n); };
    return rows.sort((a, b) => (g ? cmp(a, b, g) : 0) || cmp(a, b, prop) * (desc ? -1 : 1) || a.eta - b.eta);
  };
  const activeFilters = () => {
    const out = Object.entries(L.filters).filter(([, v]) => v && v.length).map(([p]) => FE.props[p].label);
    if (L.arrival !== 'any') out.push('Arrival');
    if (L.search) out.unshift('Search');
    if (ext.on('filterTide') && L.water < WATER) out.push('Water under keel');
    return out;
  };
  list.setFilter = (p, v) => { if (v && v.length) L.filters[p] = v; else delete L.filters[p]; L.limit = 20; list.render(); };
  list.clear = () => { Object.assign(L, { filters: {}, arrival: 'any', range: ['', ''], search: '', water: WATER, limit: 20 }); list.render(); };

  // Filter bar --------------------------------------------------------------------
  const optionsOf = (p) => {
    const raw = { status_code: Object.keys(FE.critOf), 'berth.terminal': [...new Set(PORT.berths.map((b) => b.terminal))], kind: [...new Set(PORT.berths.map((b) => b.kind))], agent_ID: Object.keys(FE.agents), berth_ID: PORT.berths.map((b) => b.id), berthCheck: FE.checkTexts }[p];
    return raw.map((key) => ({ key, text: key, info: p === 'berth_ID' ? PORT.berth(key).terminal : p === 'agent_ID' ? FE.agents[key].contact : null }));
  };
  const filterField = (p) => {
    const meta = FE.props[p]; const vh = FE.model.valueList[p]; const id = FE.uid('ff');
    let control;
    if (p === 'arrival') {
      control = ui.select(meta.label, ARRIVAL.map(([value, label]) => ({ value, label })), L.arrival, (v) => { L.arrival = v; L.limit = 20; if (v === 'range' && !L.range[0]) L.range = [fmt.iso(0), fmt.iso(24)]; list.render(); }, { fk: `f:${p}`, id });
      if (L.arrival === 'range') control = h('span', { class: 'fldpair' }, control, [0, 1].map((i) => h('span', { class: 'fld' }, h('input', { type: 'date', class: 'fld__in', 'aria-label': i ? 'Arrival to' : 'Arrival from', value: L.range[i], 'data-fk': `f:range${i}`, onchange: (e) => { L.range[i] = e.target.value; clearTimeout(L.wait); L.wait = setTimeout(list.render, 900); } }))));
    } else if (vh) {
      control = ui.multi({ label: meta.label, options: optionsOf(p), value: [].concat(L.filters[p] || []), fk: `f:${p}`, id, onchange: (v) => list.setFilter(p, v), help: vh.fixed ? null : () => valueHelp(p) });
    } else {
      const input = h('input', { class: 'fld__in', type: 'text', id, 'data-fk': `f:${p}`, value: L.filters[p] || '', oninput: () => list.setFilter(p, input.value.trim()) });
      control = h('span', { class: 'fld' }, input);
    }
    return h('div', { class: `ff${p === 'arrival' && L.arrival === 'range' ? ' ff--wide' : ''}`, ...x(`filter:${p}`, vh ? 'Common.ValueList' : 'UI.SelectionFields', true) }, h('label', { for: id }, meta.label), control);
  };
  const valueHelp = (p) => {
    const vh = FE.model.valueList[p]; const meta = FE.props[p];
    if (p === 'agent_ID' || p === 'berth_ID') { ui.helpFor(p === 'agent_ID' ? 'agent' : 'berth', { value: L.filters[p] || [], multi: true, onpick: (v) => list.setFilter(p, v) }); return; }
    ui.valueHelp({ title: vh.label, multi: true, value: L.filters[p] || [], columns: [{ key: 'text', label: meta.label }], rows: optionsOf(p), onpick: (v) => list.setFilter(p, v) });
  };
  const tideFilter = () => {
    const id = FE.uid('ff');
    const out = h('output', { class: 'slide__v' });
    const say = () => { out.textContent = L.water >= WATER ? 'Any' : fmt.m(L.water); input.setAttribute('aria-valuetext', out.textContent); input.style.setProperty('--at', `${(input.value / WATER) * 100}%`); };
    const input = h('input', { type: 'range', min: 0, max: WATER, step: 0.5, id, value: L.water, 'data-fk': 'f:water', oninput: () => { L.water = Number(input.value); say(); }, onchange: () => { L.limit = 20; list.render(); } });
    say();
    return h('div', { class: 'ff', ...x('ext:filterTide', 'Custom filter field') }, h('label', { for: id }, 'Water under keel, at most'), h('span', { class: 'slide' }, input, out));
  };
  const visualFilter = (p) => {
    const meta = FE.props[p]; const rows = store.calls.filter((c) => passes(c, p) && TABS.All(c));
    let body;
    if (p === 'arrival') {
      const days = [-24, 0, 24, 48].map((d) => ({ key: fmt.iso(d), text: `${fmt.weekday(d)} ${fmt.day(d).split(' ')[1]}`, n: rows.filter((c) => fmt.iso(c.eta) === fmt.iso(d)).length }));
      const on = L.arrival === 'range' && L.range[0] === L.range[1] ? L.range[0] : null;
      body = FE.charts.filterLine(days, on, (k) => { if (on === k) { L.arrival = 'any'; L.range = ['', '']; } else { L.arrival = 'range'; L.range = [k, k]; } list.render(); }, { fk: `v:${p}` });
    } else if (FE.model.valueList[p]) {
      const all = optionsOf(p).map((o) => ({ ...o, n: rows.filter((c) => FE.value(c, p) === o.key).length })).sort((a, b) => b.n - a.n).slice(0, 4);
      const value = [].concat(L.filters[p] || []);
      body = FE.charts.filterBars(all, value, (k) => list.setFilter(p, value.includes(k) ? value.filter((v) => v !== k) : [...value, k]), { fk: `v:${p}` });
    } else return filterField(p);
    const picked = p === 'arrival' ? (L.arrival !== 'any' ? 1 : 0) : (L.filters[p] || []).length;
    return h('section', { class: 'vf', 'aria-label': `${meta.label}, chart filter`, ...x(`vf:${p}`, 'UI.Chart as visual filter', true) },
      h('header', {}, h('h3', {}, meta.label, ' by port calls'), picked > 0 && h('span', { class: 'vf__c' }, picked), FE.model.valueList[p] && ui.btn('', () => valueHelp(p), { kind: 'ghost', iconName: 'valuehelp', title: `Select ${meta.label.toLowerCase()} from a list`, fk: `vh:${p}` })), body);
  };
  const adaptFilters = () => {
    let now = [...fields()]; const all = FE.model.filterable;
    const body = h('div', { class: 'checks' });
    const draw = () => body.replaceChildren(...all.map((p) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: now.includes(p), onchange: (e) => { now = e.target.checked ? all.filter((q) => now.includes(q) || q === p) : now.filter((q) => q !== p); } }), h('span', { class: 'box' }, icon('check')), h('span', {}, FE.props[p].label))));
    draw();
    ui.dialog({ title: 'Adapt filters', width: 420, body: [h('p', { class: 'dim' }, 'Choose the filters to show in the header.'), body], buttons: [{ label: 'OK', kind: 'emph', run: (close) => { Object.keys(L.filters).forEach((p) => { if (!now.includes(p)) delete L.filters[p]; }); if (!now.includes('arrival')) L.arrival = 'any'; L.fields = now; close(); list.render(); } }, { label: 'Reset', run: (close) => { L.fields = null; close(); list.render(); } }, { label: 'Cancel' }] });
  };
  const filterBar = () => {
    const search = h('input', { class: 'fld__in', type: 'search', placeholder: 'Search', 'aria-label': 'Search port calls', value: L.search, 'data-fk': 'f:search', oninput: () => { L.search = search.value; L.limit = 20; list.render(); } });
    const n = activeFilters().length;
    return h('div', { class: `fbar${L.visual ? ' fbar--visual' : ''}`, role: 'search', 'aria-label': 'Filters', ...x('selectionFields', 'UI.SelectionFields') },
      h('div', { class: 'fbar__f' }, !L.visual && h('div', { class: 'ff' }, h('span', { class: 'ff__gap', 'aria-hidden': 'true' }), h('span', { class: 'fld' }, search, icon('search'))),
        fields().map((p) => (L.visual ? visualFilter(p) : filterField(p))), ext.on('filterTide') && tideFilter()),
      h('div', { class: 'fbar__a' }, ui.segmented('Filter style', [{ value: false, label: 'Compact filters', icon: 'filter' }, { value: true, label: 'Visual filters', icon: 'barchart' }], L.visual, (v) => { L.visual = v; list.render(); }, { fk: 'visual' }),
        ui.btn('Clear', list.clear, { kind: 'ghost', disabled: !n, fk: 'clear' }), ui.btn(`Adapt filters${n ? ` (${n})` : ''}`, adaptFilters, { kind: 'ghost', fk: 'adapt' })));
  };

  // Columns -----------------------------------------------------------------------
  const time = (c, p) => { const v = c[p === 'arrival' ? 'eta' : 'etd']; return h('span', { class: 'two' }, h('span', {}, L.timeStyle === 'rel' && ext.on('toolbarTime') ? fmt.rel(v) : fmt.time(v)), h('small', {}, L.timeStyle === 'rel' && ext.on('toolbarTime') ? fmt.date(v) : fmt.day(v))); };
  const CELLS = {
    vessel: (c) => h('span', { class: 'two' }, FE.model.groups.VesselName.fields.map((p, i) => h(i ? 'small' : 'b', {}, FE.text(c, p))), store.drafts[c.id] && h('small', { class: 'draft' }, 'Draft')),
    berth: (c) => ui.link(FE.text(c, 'berth_ID'), (a) => ui.quickView('berth', c.berth, a, c.id), x('quick:berth', 'UI.QuickViewFacets', true)),
    agent: (c) => ui.link(FE.text(c, 'agent_ID'), (a) => ui.quickView('agent', c.agent, a, c.id), x('quick:agent', 'Communication.Contact', true)),
    arrival: (c) => time(c, 'arrival'), departure: (c) => time(c, 'departure'),
    services: (c) => FE.charts.services(c, { ...FE.model.servicesPoint, compact: true }),
  };
  const WIDTH = { vessel: 9.5, status: 7.5, check: 8.5, berth: 9, arrival: 7, departure: 7, agent: 9, cargo: 9.5, amount: 7.5, services: 7, kind: 6.5, length: 5.5, draft: 5, origin: 8, destination: 8, signalFlags: 6, stayStrip: 11 };
  const NUM = ['amount', 'length', 'draft'];
  const columns = () => {
    const annotated = FE.model.lineItem.cols.filter((c) => (L.cols ? L.cols.includes(c.id) : c.on)).map((c) => ({ ...c, label: c.label || FE.props[c.value].label, xid: `col:${c.id}` }));
    if (L.cols) annotated.sort((a, b) => L.cols.indexOf(a.id) - L.cols.indexOf(b.id));
    const put = (after, item) => { const i = annotated.findIndex((c) => c.id === after); annotated.splice(item.id === 'signalFlags' ? Math.max(i, 0) : i < 0 ? annotated.length : i + 1, 0, item); };
    const shown = (id) => !L.cols || L.cols.includes(id);
    if (ext.on('colFlags') && shown('signalFlags')) put('vessel', { id: 'signalFlags', label: 'Flags', imp: 'High', ext: 'colFlags', xid: 'ext:colFlags', draw: (c) => FE.raw(window.FLAGS.hoist(c.code)) });
    if (ext.on('colTide') && shown('stayStrip')) put('check', { id: 'stayStrip', label: 'Stay and tide', imp: 'Medium', ext: 'colTide', xid: 'ext:colTide', draw: FE.charts.stay });
    return annotated;
  };
  const cell = (c, col) => {
    if (col.draw) return col.draw(c);
    if (CELLS[col.id]) return CELLS[col.id](c);
    const text = FE.text(c, col.value);
    if (col.crit) {
      const crit = /Criticality$/.test(col.crit) ? FE.critFor(c, col.value) : col.crit;
      return ui.status(text, crit, { showIcon: col.rep !== 'WithoutIcon' });
    }
    return text;
  };
  // Which columns fit: low importance goes first, then medium, then high ones move below the row.
  const layout = (cols, rem) => {
    let left = rem - 5.2; const inline = new Set(cols.map((c) => c.id)); const hidden = []; const popin = [];
    const total = () => cols.filter((c) => inline.has(c.id)).reduce((n, c) => n + WIDTH[c.id], 0);
    const drop = (want, to) => { for (let i = cols.length - 1; i > 0 && total() > left; i -= 1) if (inline.has(cols[i].id) && want(cols[i])) { inline.delete(cols[i].id); to.unshift(cols[i]); } };
    drop((c) => c.imp === 'Low', hidden); drop((c) => c.imp !== 'High', hidden);
    if (total() > left) { left += 1; drop((c) => c.id !== 'vessel' && c.id !== 'check', popin); }
    if (total() > left) drop((c) => c.id !== 'vessel', popin);
    const order = (a, b) => cols.indexOf(a) - cols.indexOf(b);
    return { inline: cols.filter((c) => inline.has(c.id)), popin: popin.sort(order), hidden: hidden.sort(order) };
  };

  const headMenu = (anchor, col) => {
    const prop = col.id === 'vessel' ? 'vessel' : col.value; const s = sort();
    ui.menu(anchor, [
      prop && { icon: 'arrowup', label: 'Sort ascending', run: () => { L.sort = { prop, desc: false }; list.render(); } },
      prop && { icon: 'arrowdown', label: 'Sort descending', run: () => { L.sort = { prop, desc: true }; list.render(); } },
      prop && ['status_code', 'berthCheck', 'berth_ID', 'agent_ID', 'cargo', 'kind', 'origin', 'destination'].includes(prop) && { icon: 'table', label: group() === prop ? 'Ungroup' : 'Group by this column', run: () => { L.group = group() === prop ? '-' : prop; list.render(); } },
      col.ext && !prop && { label: 'Own columns can\u2019t be sorted', disabled: true },
      { divider: true }, { icon: 'gear', label: 'Column settings', run: () => settings('cols') },
    ], { label: col.label, align: 'start' });
    return s;
  };

  // The table, used on the tabs and on the workload view. -------------------------------
  const table = (rows, { id, width, simple } = {}) => {
    const cols = columns(); const { inline, popin, hidden } = layout(cols, width / parseFloat(getComputedStyle(document.documentElement).fontSize));
    const pops = L.details ? [...popin, ...hidden].sort((a, b) => cols.indexOf(a) - cols.indexOf(b)) : popin;
    const s = sort(); const g = group(); const shown = simple ? rows : rows.slice(0, L.limit);
    const select = !simple; const span = inline.length + 1 + (select ? 1 : 0);
    const body = h('tbody'); let last = null;
    const toggle = (c) => { if (L.selected.has(c.id)) L.selected.delete(c.id); else L.selected.add(c.id); list.render(); };
    shown.forEach((c, i) => {
      if (g && FE.text(c, g) !== last) { last = FE.text(c, g); body.append(h('tr', { class: 'grouprow' }, h('td', { colspan: span }, `${FE.props[g].label}: ${last} (${rows.filter((r) => FE.text(r, g) === last).length})`))); }
      const crit = FE.model.lineItem.rowCrit ? FE.critName[FE.check(c).crit] : 'neutral';
      const on = L.selected.has(c.id);
      const open = () => list.open(c.id);
      const attrs = { class: `row crit--${crit}${on ? ' is-on' : ''}${FE.app.route.id === c.id ? ' is-nav' : ''}`, 'aria-current': FE.app.route.id === c.id ? 'true' : null };
      const tr = h('tr', { ...attrs, tabindex: i === 0 ? '0' : '-1', 'data-id': c.id, 'data-fk': `${id}:${c.id}`, 'aria-selected': select ? String(on) : null, onclick: open },
        select && h('td', { class: 'c-sel', onclick: (e) => e.stopPropagation() }, h('label', { class: 'check check--cell' }, h('input', { type: 'checkbox', checked: on, 'aria-label': `Select ${c.name}, ${c.id}`, 'data-fk': `sel:${c.id}`, onchange: () => toggle(c) }), h('span', { class: 'box' }, icon('check')))),
        inline.map((col) => h('td', { class: NUM.includes(col.id) ? 'num' : '' }, cell(c, col))),
        h('td', { class: 'c-nav' }, icon('right')));
      body.append(tr);
      if (pops.length) body.append(h('tr', { ...attrs, class: `${attrs.class} popin`, onclick: open }, select && h('td', { class: 'c-sel' }), h('td', { colspan: span - (select ? 1 : 0) }, h('dl', {}, pops.map((col) => h('div', { ...(col.ext && i === 0 ? x(col.xid, 'Custom column') : {}) }, h('dt', {}, `${col.label}:`), h('dd', {}, cell(c, col))))))));
    });
    if (!rows.length) body.append(h('tr', {}, h('td', { colspan: span, class: 'nodata' }, h('b', {}, 'No port calls match these filters'), h('p', {}, 'Remove a filter, or clear them all.'), ui.btn('Clear filters', () => { L.picked = []; list.clear(); }, { fk: 'nodata' }))));
    body.addEventListener('keydown', (e) => {
      const row = e.target.closest('tr[data-id]'); if (!row || e.target !== row) return;
      const all = [...body.querySelectorAll('tr[data-id]')]; const at = all.indexOf(row);
      const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
      if (go !== undefined) { e.preventDefault(); const t = all[Math.max(0, Math.min(all.length - 1, go))]; row.tabIndex = -1; t.tabIndex = 0; t.focus(); t.scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter') { e.preventDefault(); list.open(row.dataset.id); }
      if (e.key === ' ' && select) { e.preventDefault(); toggle(store.get(row.dataset.id)); }
    });
    const allOn = rows.length > 0 && rows.every((c) => L.selected.has(c.id));
    const head = h('thead', {}, h('tr', {}, select && h('th', { class: 'c-sel' }, h('label', { class: 'check check--cell' }, h('input', { type: 'checkbox', checked: allOn, 'aria-label': 'Select all', 'data-fk': 'sel:all', onchange: () => { if (allOn) rows.forEach((c) => L.selected.delete(c.id)); else rows.forEach((c) => L.selected.add(c.id)); list.render(); } }), h('span', { class: 'box' }, icon('check')))),
      inline.map((col) => { const prop = col.id === 'vessel' ? 'vessel' : col.value; const is = prop && s.prop === prop; return h('th', { class: NUM.includes(col.id) ? 'num' : '', scope: 'col', 'aria-sort': is ? (s.desc ? 'descending' : 'ascending') : null, style: { width: `${WIDTH[col.id]}rem` }, ...x(col.xid, col.ext ? 'Custom column' : col.target ? 'UI.DataFieldForAnnotation' : 'UI.DataField', true) }, h('button', { type: 'button', class: 'colhead', 'aria-haspopup': 'menu', 'data-fk': `h:${id}:${col.id}`, onclick: (e) => headMenu(e.currentTarget, col) }, h('span', {}, col.label), is && icon(s.desc ? 'arrowdown' : 'arrowup'))); }),
      h('th', { class: 'c-nav' }, h('span', { class: 'sr' }, 'Open'))));
    const box = h('div', { class: 'tablebox' }, h('table', { class: 'tbl tbl--main', 'aria-label': 'Port calls' }, head, body));
    const more = !simple && rows.length > L.limit && h('button', { type: 'button', class: 'morerows', 'data-fk': 'more', onclick: () => { L.limit += 20; list.render(); } }, h('b', {}, 'More'), h('span', {}, `${L.limit} of ${rows.length}`));
    return { el: [box, more], hidden, popin };
  };
  list.open = async (id) => {
    const c = store.get(id);
    if (c.status === 'Departed' && ext.on('rowNav')) {
      const next = store.calls.filter((o) => o.code === c.code && o.eta > c.eta && o.status !== 'Departed').sort((a, b) => a.eta - b.eta)[0];
      if (next && await ui.ask({ title: `${c.name} has left`, state: 'info', text: `This call ended ${fmt.rel(c.etd)}. The same vessel comes back ${fmt.date(next.eta)}. Which call do you want to open?`, ok: 'Open the next call', cancel: 'Open this one' })) { FE.app.open(next.id); return; }
    }
    FE.app.open(id);
  };

  // Toolbar --------------------------------------------------------------------------
  const settings = (first = 'cols') => {
    let tab = first; const all = [...FE.model.lineItem.cols.map((c) => ({ id: c.id, label: c.label || FE.props[c.value].label })), ext.on('colFlags') && { id: 'signalFlags', label: 'Flags' }, ext.on('colTide') && { id: 'stayStrip', label: 'Stay and tide' }].filter(Boolean);
    const on = columns().map((c) => c.id); const order = [...on, ...all.map((c) => c.id).filter((i) => !on.includes(i))]; const use = new Set(on);
    let s = { ...sort() }; let g = group();
    const body = h('div', { class: 'settings' });
    const labelOf = (id) => all.find((c) => c.id === id).label;
    const draw = () => {
      const tabs = ui.segmented('Settings', [{ value: 'cols', label: 'Columns' }, { value: 'sort', label: 'Sort' }, { value: 'group', label: 'Group' }], tab, (v) => { tab = v; FE.keepFocus(draw); }, { fk: 'set' });
      const move = (i, d) => { const [it] = order.splice(i, 1); order.splice(i + d, 0, it); FE.keepFocus(draw); };
      const sortable = ['vesselName', 'status_code', 'berthCheck', 'berth_ID', 'arrival', 'departure', 'agent_ID', 'cargo', 'amount', 'servicesReady', 'length', 'draft'];
      const inner = tab === 'cols' ? h('ul', { class: 'order' }, order.map((id, i) => h('li', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: use.has(id), 'data-fk': `c:${id}`, onchange: (e) => { if (e.target.checked) use.add(id); else use.delete(id); } }), h('span', { class: 'box' }, icon('check')), h('span', {}, labelOf(id))),
        ui.btn('', () => move(i, -1), { kind: 'ghost', iconName: 'up', title: `Move ${labelOf(id)} up`, disabled: i === 0, fk: `up:${id}` }), ui.btn('', () => move(i, 1), { kind: 'ghost', iconName: 'down', title: `Move ${labelOf(id)} down`, disabled: i === order.length - 1, fk: `dn:${id}` }))))
        : tab === 'sort' ? h('div', { class: 'formgrid' }, h('label', {}, h('span', {}, 'Sort by'), ui.select('Sort by', sortable.map((p) => ({ value: p, label: FE.props[p].label })), s.prop === 'vessel' ? 'vesselName' : s.prop, (v) => { s.prop = v; }, { fk: 'sortby' })), ui.segmented('Direction', [{ value: false, label: 'Ascending' }, { value: true, label: 'Descending' }], s.desc, (v) => { s.desc = v; FE.keepFocus(draw); }, { fk: 'dir' }))
          : h('div', { class: 'formgrid' }, h('label', {}, h('span', {}, 'Group by'), ui.select('Group by', [{ value: '', label: 'No grouping' }, ...['status_code', 'berthCheck', 'berth_ID', 'agent_ID', 'cargo', 'kind'].map((p) => ({ value: p, label: FE.props[p].label }))], g || '', (v) => { g = v || null; }, { fk: 'groupby' })));
      body.replaceChildren(tabs, inner);
    };
    draw();
    ui.dialog({ title: 'View settings', width: 460, body, buttons: [{ label: 'OK', kind: 'emph', run: (close) => { const cols = order.filter((i) => use.has(i)); if (!cols.length) { ui.toast('Keep at least one column'); return; } if (cols.join() !== on.join()) L.cols = cols; L.sort = s; L.group = g || '-'; close(); list.render(); } }, { label: 'Reset', run: (close) => { list.resetPersonal(); close(); list.render(); } }, { label: 'Cancel' }] });
  };
  const exportCsv = (rows) => {
    const cols = columns().filter((c) => !c.ext); const cellText = (c, col) => (col.id === 'vessel' ? `${c.name} (${c.id})` : col.id === 'services' ? `${FE.ready(c).ready} of ${FE.ready(c).total}` : FE.text(c, col.value));
    const csv = [cols.map((c) => c.label), ...rows.map((r) => cols.map((c) => cellText(r, c)))].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv' })), download: 'port-calls.csv' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    ui.toast(`${FE.plural(rows.length, 'port call')} exported`);
  };
  const toolbar = (rows, hiddenCount) => {
    const ids = [...L.selected].filter((id) => rows.some((r) => r.id === id)); const A = FE.model.lineItem.actions; const one = ids.length === 1; const openCalls = ids.filter((id) => store.get(id).status !== 'Departed');
    const acts = [
      A.confirmBerth && { id: 'confirmBerth', label: FE.actionLabels.confirmBerth, run: () => FE.act.confirm(ids), off: !openCalls.length },
      A.reassignBerth && { id: 'reassignBerth', label: FE.actionLabels.reassignBerth, run: () => FE.act.reassign(ids[0]), off: !one || !openCalls.length },
    ].filter(Boolean);
    const tide = ext.on('actTide') && { id: 'tide', ext: 'actTide', label: 'Check tide window', run: () => FE.act.tideCheck(ids), off: !ids.length };
    const all = [...acts, tide].filter(Boolean);
    const kids = [];
    if (ext.on('actMenu') && all.length) kids.push(h('div', { class: 'xwrap', ...x('ext:actMenu', 'Action menu') }, h('button', { type: 'button', class: 'btn btn--ghost', 'aria-haspopup': 'menu', 'data-fk': 'berthmenu', onclick: (e) => ui.menu(e.currentTarget, all.map((a) => ({ label: a.label, run: a.run, disabled: a.off })), { label: 'Berth', align: 'start' }) }, h('span', {}, 'Berth'), icon('down'))));
    else {
      if (acts.length) kids.push(h('div', { class: 'xwrap', ...x('lineActions', 'UI.DataFieldForAction', true) }, acts.map((a) => ui.btn(a.label, a.run, { kind: 'ghost', disabled: a.off, fk: `a:${a.id}` }))));
      if (tide) kids.push(h('div', { class: 'xwrap', ...x('ext:actTide', 'Custom action') }, ui.btn(tide.label, tide.run, { kind: 'ghost', disabled: tide.off, fk: 'a:tide' })));
    }
    if (ext.on('toolbarTime')) kids.push(h('div', { class: 'xwrap', 'data-prio': '7', ...x('ext:toolbarTime', 'Custom toolbar content') }, ui.segmented('Show arrival as', [{ value: 'clock', label: 'Clock time' }, { value: 'rel', label: 'From now' }], L.timeStyle, (v) => { L.timeStyle = v; list.render(); FE.app.saveState(); }, { fk: 'time' })));
    return ui.overflow(h('div', { class: 'tbar', role: 'toolbar', 'aria-label': 'Table actions' },
      h('h2', { 'data-keep': true, ...x('headerInfo', 'UI.HeaderInfo TypeNamePlural', true) }, `${FE.model.headerInfo.plural} (${rows.length})`),
      ids.length > 0 && h('span', { class: 'tbar__sel', 'data-keep': true }, `${ids.length} selected`), h('span', { class: 'grow', 'data-keep': true }), kids,
      hiddenCount > 0 && ui.btn('', () => { L.details = !L.details; list.render(); }, { kind: `ghost${L.details ? ' is-on' : ''}`, iconName: 'both', title: L.details ? 'Show less per row' : 'Show more per row', fk: 'details' }),
      ui.btn('', () => settings(), { kind: 'ghost', iconName: 'gear', title: 'View settings', fk: 'settings', attrs: { 'data-keep': true } }), ui.btn('', () => exportCsv(rows), { kind: 'ghost', iconName: 'download', title: 'Export as CSV', fk: 'export' })));
  };

  // Tabs -----------------------------------------------------------------------------
  const tabDefs = () => [
    { key: 'All', label: 'All calls', n: list.rows('All').length }, { key: 'Attention', label: 'Needs attention', n: list.rows('Attention').length }, { key: 'Workload', label: 'Workload', ext: ext.on('viewWorkload') && 'viewWorkload' },
    ext.on('viewTimeline') && { key: 'Timeline', label: 'Timeline', ext: 'viewTimeline' }, ext.on('viewMap') && { key: 'Map', label: 'Map', ext: 'viewMap' },
  ].filter(Boolean);
  const tabs = () => {
    const defs = tabDefs();
    const bar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Views' }, defs.map((t) => h('button', { type: 'button', role: 'tab', class: 'tab', id: `tab-${t.key}`, 'aria-selected': String(L.tab === t.key), 'aria-controls': 'listview', tabindex: L.tab === t.key ? '0' : '-1', 'data-fk': `tab:${t.key}`, 'data-pass': true, onclick: () => { L.tab = t.key; L.limit = 20; list.render(); } }, t.label, t.n !== undefined && h('span', { class: 'tab__n' }, ` (${t.n})`))));
    bar.addEventListener('keydown', (e) => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return; e.preventDefault(); const i = defs.findIndex((t) => t.key === L.tab); const n = bar.children[(i + s + defs.length) % defs.length]; n.focus(); n.click(); });
    return h('div', { class: 'tabsbox', ...x('views', 'UI.SelectionVariant') }, bar);
  };
  const strip = () => {
    if (!ext.on('msgStrip') || L.msgClosed || !['All', 'Workload'].includes(L.tab)) return null;
    const bad = store.calls.filter((c) => FE.check(c).text === 'Overlap');
    if (!bad.length) return null;
    const berths = [...new Set(bad.map((c) => c.berth))]; const [a, b] = bad;
    const hours = b ? Math.min(a.etd, b.etd) - Math.max(a.eta, b.eta) : 0;
    return h('div', { class: 'strip strip--negative', role: 'status', ...x('ext:msgStrip', 'Custom message') }, icon('negative'),
      h('p', {}, bad.length === 2 ? `${a.name} and ${b.name} are both planned on ${berths[0]} for ${fmt.dur(hours)}. ` : `${bad.length} calls overlap on ${FE.sentence(berths)}. `, ui.link('Show them', () => { L.filters = { berthCheck: ['Overlap'] }; L.arrival = 'any'; L.search = ''; L.tab = 'All'; list.render(); }, { 'data-fk': 'strip' })),
      ui.btn('', () => { L.msgClosed = true; list.render(); }, { kind: 'ghost', iconName: 'close', title: 'Close message' }));
  };

  // Workload: chart, and with the extension the table that follows it ----------------------
  const chartRows = () => {
    const { dim, measure } = FE.model.chart; const rows = list.rows('All');
    const keys = [...new Set(rows.map((c) => FE.value(c, dim)))].sort();
    return keys.map((k) => { const mine = rows.filter((c) => FE.value(c, dim) === k); const hours = mine.map((c) => c.etd - c.eta); return { key: k, text: String(k), n: mine.length, value: Math.round(measure === 'calls' ? mine.length : measure === 'longest' ? Math.max(...hours) : hours.reduce((a, b) => a + b, 0)) }; });
  };
  const workload = (width) => {
    const m = FE.model.chart; const rows = chartRows(); const label = FE.measures[m.measure].label; const unit = m.measure === 'calls' ? 'calls' : 'h';
    L.picked = L.picked.filter((k) => rows.some((r) => r.key === k));
    const pick = (k) => { L.picked = L.picked.includes(k) ? L.picked.filter((p) => p !== k) : [...L.picked, k]; list.render(); };
    const bar = ui.overflow(h('div', { class: 'tbar', role: 'toolbar', 'aria-label': 'Chart' }, h('h2', { 'data-keep': true }, m.title, h('small', {}, `${label}${unit === 'h' ? ', in hours' : ''}, by ${FE.props[m.dim].label.toLowerCase()}`)), h('span', { class: 'grow', 'data-keep': true }),
      h('div', { class: 'formline', 'data-pass': true }, ui.select('View by', ['berth_ID', 'berth.terminal', 'kind', 'agent_ID', 'status_code'].map((p) => ({ value: p, label: `By ${FE.props[p].label.toLowerCase()}` })), m.dim, (v) => { m.dim = v; L.picked = []; FE.emit('model'); }, { fk: 'dim', hideLabel: true }),
        ui.select('Measure', Object.entries(FE.measures).map(([value, d]) => ({ value, label: d.label })), m.measure, (v) => { m.measure = v; FE.emit('model'); }, { fk: 'measure', hideLabel: true })),
      ui.segmented('Chart type', [{ value: 'Column', label: 'Column chart', icon: 'barchart' }, { value: 'Bar', label: 'Bar chart', icon: 'both' }], m.type, (v) => { m.type = v; FE.emit('model'); }, { fk: 'ctype' }),
      ui.btn('', () => { L.chartTable = !L.chartTable; list.render(); }, { kind: `ghost${L.chartTable ? ' is-on' : ''}`, iconName: 'table', title: L.chartTable ? 'Show as chart' : 'Show as table', fk: 'ctable', attrs: { 'aria-pressed': String(L.chartTable) } })));
    const chart = L.chartTable
      ? h('div', { class: 'tablebox' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, FE.props[m.dim].label), h('th', { class: 'num' }, label), h('th', { class: 'num' }, 'Port calls'))), h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.text), h('td', { class: 'num' }, `${r.value} ${unit === 'h' ? 'h' : ''}`), h('td', { class: 'num' }, r.n))))))
      : rows.length ? FE.charts.main({ type: m.type, rows, picked: L.picked, toggle: pick, unit: unit === 'h' ? 'h' : 'port calls', label: `${label} by ${FE.props[m.dim].label.toLowerCase()}` }) : h('p', { class: 'nodata' }, 'No port calls match these filters.');
    const own = ext.on('viewWorkload');
    const note = h('p', { class: 'chartnote', 'aria-live': 'polite' }, L.picked.length ? [`Selected: ${FE.sentence(L.picked.map(String))}. `, ui.link('Clear selection', () => { L.picked = []; list.render(); }, { 'data-fk': 'unpick' })] : own ? 'Select bars to filter the table below.' : 'Select a bar to mark it.');
    const chartCard = h('section', { class: 'card', 'aria-label': m.title, ...x(own ? 'bb:viewWorkload:Chart' : 'chart', own ? 'macros:Chart' : 'UI.Chart') }, bar, h('div', { class: 'card__p' }, chart, note));
    if (!own) return chartCard;
    const calls = sorted(list.rows('All').filter((c) => !L.picked.length || L.picked.includes(FE.value(c, m.dim))));
    const t = table(calls, { id: 'wl', width, simple: true });
    return h('div', { class: 'stack', ...x('ext:viewWorkload', 'Custom view') }, chartCard, h('section', { class: 'card', 'aria-label': 'Port calls', ...x('bb:viewWorkload:Table', 'macros:Table') }, h('div', { class: 'tbar' }, h('h2', {}, `${FE.model.headerInfo.plural} (${calls.length})`)), t.el));
  };
  const timeline = () => h('section', { class: 'card', 'aria-label': 'Berth timeline', ...x('ext:viewTimeline', 'Custom view') },
    h('div', { class: 'tbar' }, h('h2', {}, 'Berths and vessels'), h('span', { class: 'grow' }), ui.segmented('Period', [{ value: 24, label: '24 hours' }, { value: 72, label: 'Three days' }], L.span, (v) => { L.span = v; list.render(); }, { fk: 'span' })),
    h('div', { class: 'card__scroll' }, FE.charts.timeline({ from: L.span === 24 ? -4 : -12, to: L.span === 24 ? 20 : 60, open: list.open, focus: FE.app.route.id, visible: list.rows('All') })),
    h('ul', { class: 'legend' }, [['negative', 'Overlap'], ['critical', 'Needs tide'], ['positive', 'Confirmed'], ['neutral', 'Not confirmed'], ['closed', 'Departed']].map(([k, t]) => h('li', {}, h('i', { class: `crit--${k}` }), t))));
  const map = () => {
    const holder = h('div', { class: 'card__scroll' }); const label = h('output', { class: 'mapbar__t', 'aria-live': 'polite' });
    const draw = () => { const n = store.calls.filter((c) => c.eta <= L.mapHour && c.etd > L.mapHour && c.status !== 'Departed').length; holder.replaceChildren(FE.charts.map({ at: L.mapHour, open: list.open })); label.replaceChildren(h('b', {}, fmt.date(L.mapHour)), ` ${n} alongside`); input.setAttribute('aria-valuetext', fmt.date(L.mapHour)); input.style.setProperty('--at', `${(L.mapHour / 48) * 100}%`); };
    const input = h('input', { type: 'range', min: 0, max: 48, step: 0.5, value: L.mapHour, 'aria-label': 'Time on the map', 'data-fk': 'maphour', oninput: () => { L.mapHour = Number(input.value); draw(); } });
    const moves = [...new Set(store.calls.filter((c) => c.status !== 'Departed').flatMap((c) => [c.eta, c.etd]))].filter((t) => t > 0 && t <= 48).sort((a, b) => a - b);
    const step = (d) => { const t = d > 0 ? moves.find((m) => m > L.mapHour + 0.01) : [...moves].reverse().find((m) => m < L.mapHour - 0.01); L.mapHour = t === undefined ? (d > 0 ? 48 : 0) : t; input.value = L.mapHour; draw(); };
    draw();
    return h('section', { class: 'card', 'aria-label': 'Harbour map', ...x('ext:viewMap', 'Custom view') },
      h('div', { class: 'mapbar', 'data-pass': true }, ui.btn('', () => step(-1), { kind: 'ghost', iconName: 'left', title: 'Previous movement', fk: 'mapprev' }), h('span', { class: 'slide slide--long' }, input), ui.btn('', () => step(1), { kind: 'ghost', iconName: 'right', title: 'Next movement', fk: 'mapnext' }), label), holder);
  };

  // Header --------------------------------------------------------------------------------
  const kpis = () => {
    const all = store.calls; const live = all.filter((c) => c.status !== 'Departed');
    const tag = (label, value, crit, run, key) => h('button', { type: 'button', class: `kpi kpi--${crit}`, 'data-fk': `kpi:${key}`, onclick: run }, icon(FE.critIcon[crit]), h('span', { class: 'kpi__l' }, label), h('b', {}, value));
    const only = (p, v) => () => { Object.assign(L, { filters: { [p]: [v] }, arrival: 'any', search: '', water: WATER, tab: 'All' }); list.render(); };
    const clash = live.filter((c) => FE.check(c).text === 'Overlap').length; const wait = live.filter((c) => FE.check(c).text === 'Needs tide').length;
    return h('div', { class: 'kpis', ...x('ext:kpi', 'Custom key figures') }, h('div', { class: 'kpis__in', ...x('bb:kpi:KPITag', 'macros:KPITag', true) },
      tag('Berth conflicts', clash, clash ? 'negative' : 'positive', only('berthCheck', 'Overlap'), 'clash'), tag('Waiting for tide', wait, wait ? 'critical' : 'positive', only('berthCheck', 'Needs tide'), 'wait'),
      tag('Alongside', `${live.filter((c) => c.status === 'Alongside').length} of ${PORT.berths.length}`, 'info', only('status_code', 'Alongside'), 'quay')));
  };
  const variantMenu = (anchor) => {
    let ref; const own = view().own;
    const saveAs = () => { const input = h('input', { class: 'fld__in', id: 'viewname', maxlength: 40, value: dirty() ? `${view().name} copy` : 'My view' }); ui.dialog({ title: 'Save view', width: 400, body: h('div', { class: 'formgrid' }, h('label', { for: 'viewname' }, h('span', {}, 'Name'), h('span', { class: 'fld' }, input))), buttons: [{ label: 'Save', kind: 'emph', run: (close) => { const name = input.value.trim(); if (!name) { input.focus(); return; } const id = FE.uid('v'); views.push({ id, name, own: true, state: JSON.parse(JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, L[k]])))) }); L.variant = id; close(); list.render(); ui.toast(`View "${name}" saved`); } }, { label: 'Cancel' }] }); };
    const manage = () => { let keep = views.map((v) => ({ ...v })); const body = h('ul', { class: 'order' }); const draw = () => body.replaceChildren(...keep.map((v) => h('li', {}, v.own ? h('span', { class: 'fld' }, h('input', { class: 'fld__in', value: v.name, 'aria-label': `Name of ${v.name}`, oninput: (e) => { v.name = e.target.value; } })) : h('span', {}, v.name), v.own ? ui.btn('', () => { keep = keep.filter((k) => k !== v); draw(); }, { kind: 'ghost', iconName: 'trash', title: `Delete ${v.name}` }) : h('span', { class: 'dim' }, 'Delivered with the app')))); draw(); ui.dialog({ title: 'Manage views', width: 480, body, buttons: [{ label: 'Save', kind: 'emph', run: (close) => { views = keep.map((v) => ({ ...v, name: v.name.trim() || 'View' })); if (!view()) { close(); pickView('std'); return; } close(); list.render(); } }, { label: 'Cancel' }] }); };
    const go = (fn) => () => { ref.close(); fn(); };
    const body = h('div', { class: 'vm' }, h('h3', {}, 'My views'), h('div', { class: 'menu' }, views.map((v) => h('button', { type: 'button', class: 'menu__item', 'aria-current': v.id === L.variant ? 'true' : null, onclick: go(() => pickView(v.id)) }, h('span', { class: 'menu__ic' }, v.id === L.variant && icon('check')), h('span', {}, v.name)))),
      h('div', { class: 'vm__foot' }, own && dirty() && ui.btn('Save', go(() => { view().state = JSON.parse(JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, L[k]])))); list.render(); ui.toast('View saved'); }), { kind: 'emph' }), ui.btn('Save as', go(saveAs), { kind: 'ghost' }), ui.btn('Manage', go(manage), { kind: 'ghost' })));
    ui.arrows(body, '.menu__item');
    ref = ui.popover(anchor, body, { width: 330, label: 'Views' });
  };
  const summary = () => { const f = activeFilters(); return f.length ? `Filtered by ${f.length > 3 ? `${f.slice(0, 3).join(', ')} and ${f.length - 3} more` : FE.sentence(f)}` : 'No filters active'; };
  const tideNow = () => `Tide ${PORT.tide(0).toFixed(1)} m, ${PORT.tide(0.2) > PORT.tide(0) ? 'rising' : 'falling'}`;
  const title = () => {
    const acts = [ext.on('globalDuty') && h('div', { class: 'xwrap', ...x('ext:globalDuty', 'Custom action') }, ui.btn('Duty desk', () => FE.app.duty(), { kind: 'ghost', fk: 'duty' })),
      ui.btn('', (e) => FE.act.share(e.currentTarget), { kind: 'ghost', iconName: 'share', title: 'Share', fk: 'share', attrs: { 'aria-haspopup': 'menu' } })];
    return h('header', { class: 'pt' }, h('div', { class: 'pt__t' },
      h('h1', {}, h('button', { type: 'button', class: 'vm__b', 'aria-haspopup': 'dialog', 'data-fk': 'variant', onclick: (e) => variantMenu(e.currentTarget) }, h('span', {}, view().name, dirty() && h('i', { title: 'Changed' }, ' *')), icon('down'))),
      h('p', { class: 'pt__s' }, ext.on('lrHeader') ? h('span', { ...x('ext:lrHeader', 'Collapsed header fragment', true) }, icon('wave'), tideNow()) : null, h('span', {}, summary()))), ext.on('kpi') && kpis(), h('div', { class: 'pt__a' }, acts));
  };
  const tideStrip = () => h('section', { class: 'tidebox', 'aria-label': 'Tide and arrivals', ...x('ext:lrHeader', 'Custom header') }, h('div', { class: 'tidebox__h' }, h('h3', {}, 'Tide and arrivals, next 24 hours'), h('p', {}, `${tideNow()}. High water at ${fmt.time(5.8)}.`)), FE.charts.dayStrip(list.open));

  const reveal = () => { const col = list.el; if (col.scrollTop > 8) { L.over = !L.over || !L.open; L.open = true; } else L.open = !L.open; list.render(); };
  const header = () => h('div', { class: `ph${L.open ? '' : ' is-closed'}${L.pinned || L.over ? ' is-stuck' : ''}` }, h('div', { class: 'ph__in' }, h('div', { class: 'ph__c' }, ext.on('lrHeader') && tideStrip(), filterBar())));
  const grip = () => h('div', { class: `grip${L.pinned || L.over ? ' is-stuck' : ''}` }, h('button', { type: 'button', class: 'grip__b', 'data-fk': 'grip', 'data-pass': true, 'aria-expanded': String(L.open), 'aria-label': L.open ? 'Collapse header' : 'Expand header', onclick: reveal }, icon(L.open ? 'up' : 'down')), L.open && h('button', { type: 'button', class: 'grip__b', 'data-fk': 'pin', 'data-pass': true, 'aria-pressed': String(L.pinned), 'aria-label': L.pinned ? 'Unpin header' : 'Pin header', onclick: () => { L.pinned = !L.pinned; L.over = false; list.render(); } }, icon('pin')));

  // Drawing --------------------------------------------------------------------------------
  list.attach = (el) => {
    list.el = el; let last = 0;
    new ResizeObserver(() => { const w = el.clientWidth; if (w && Math.abs(w - last) > 2) { last = w; if (!el.closest('[data-moving]')) list.render(); } }).observe(el);
    el.addEventListener('scroll', () => { el.classList.toggle('is-scrolled', el.scrollTop > 8); if (L.over && !L.pinned && Math.abs(el.scrollTop - (list.at || 0)) > 40) { L.over = false; list.render(); } if (!L.over) list.at = el.scrollTop; }, { passive: true });
  };
  list.render = () => {
    const el = list.el; if (!el) return;
    if (!tabDefs().some((t) => t.key === L.tab)) L.tab = 'All';
    const w = el.clientWidth || innerWidth; const pad = w < 600 ? 16 : w < 1024 ? 24 : 32;
    FE.keepFocus(() => {
      const top = el.scrollTop; ui.tip();
      const inner = w - pad * 2; let content;
      if (L.tab === 'Workload') content = workload(inner);
      else if (L.tab === 'Timeline') content = timeline();
      else if (L.tab === 'Map') content = map();
      else {
        const rows = sorted(list.rows()); const t = table(rows, { id: 'row', width: inner });
        const card = h('section', { class: 'card card--table', 'aria-label': 'Port calls', ...x('lineItem', 'UI.LineItem') }); FE.add(card, [toolbar(rows, t.hidden.length + 0), t.el]); content = card;
      }
      const tip = strip();
      el.replaceChildren(title(), header(), grip(), h('div', { class: 'body' }, tabs(), tip, h('div', { id: 'listview', role: 'tabpanel', 'aria-labelledby': `tab-${L.tab}` }, content)));
      el.scrollTop = top;
    });
    const t = el.querySelector('.pt'); const set = () => { el.style.setProperty('--title-h', `${t.offsetHeight}px`); const p = el.querySelector('.ph'); el.style.setProperty('--stuck-h', `${L.pinned || L.over ? p.offsetHeight + 24 : 0}px`); el.style.setProperty('--ph-h', `${p.offsetHeight}px`); el.querySelectorAll('.tbar').forEach((b) => b.refit && b.refit()); const bar = el.querySelector('.card--table > .tbar'); if (bar) el.style.setProperty('--tbar-h', `${bar.offsetHeight}px`); };
    el.classList.toggle('is-slim', w < 900);
    set(); requestAnimationFrame(set);
    FE.emit('drawn', el);
  };
  list.settings = settings;
})();
