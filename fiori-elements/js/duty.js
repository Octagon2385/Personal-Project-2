// The duty desk: an own page (sap.fe.core.fpm) whose layout is written by hand
// and whose filter bar, table, status, chart and form are building blocks.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, fmt, ui, store, x } = FE;
  const duty = (FE.duty = {});
  const D = { terminal: [], status: [], sel: 'VM-2412' };
  let note;

  const rows = () => store.calls.filter((c) => c.status !== 'Departed' && c.eta <= 12 && c.etd > 0 && (!D.terminal.length || D.terminal.includes(PORT.berth(c.berth).terminal)) && (!D.status.length || D.status.includes(c.status))).sort((a, b) => a.eta - b.eta);
  const bb = (name, sub) => x(`bb:dutyDesk:${name}`, `macros:${name}`, sub);
  const filterBar = () => {
    const pick = (key, label, options) => { const id = FE.uid('df'); return h('div', { class: 'ff' }, h('label', { for: id }, label), ui.multi({ label, id, options: options.map((o) => ({ key: o, text: o })), value: D[key], fk: `d:${key}`, onchange: (v) => { D[key] = v; duty.render(); } })); };
    return h('div', { class: 'fbar', role: 'search', 'aria-label': 'Filters', ...bb('FilterBar') }, h('div', { class: 'fbar__f' }, pick('terminal', 'Terminal', [...new Set(PORT.berths.map((b) => b.terminal))]), pick('status', 'Status', Object.keys(FE.critOf).filter((s) => s !== 'Departed'))), h('div', { class: 'fbar__a' }, ui.btn('Clear', () => { D.terminal = []; D.status = []; duty.render(); }, { kind: 'ghost', disabled: !D.terminal.length && !D.status.length, fk: 'd:clear' })));
  };
  const table = (list) => {
    const body = h('tbody', {}, list.map((c, i) => h('tr', { class: `row crit--${FE.critName[FE.check(c).crit]}${D.sel === c.id ? ' is-on' : ''}`, tabindex: D.sel === c.id || (!list.some((r) => r.id === D.sel) && !i) ? '0' : '-1', 'aria-selected': String(D.sel === c.id), 'data-fk': `d:row:${c.id}`, onclick: () => { D.sel = c.id; duty.render(); }, onkeydown: (e) => { const s = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (s) { e.preventDefault(); const n = list[i + s]; if (n) { D.sel = n.id; duty.render(); const t = duty.el.querySelector(`[data-fk="d:row:${n.id}"]`); if (t) t.focus(); } } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); D.sel = c.id; duty.render(); } } },
      h('td', {}, h('span', { class: 'two' }, h('b', {}, c.name), h('small', {}, c.id))), h('td', {}, c.berth), h('td', { class: 'hide-s' }, h('span', { class: 'two' }, h('span', {}, c.eta <= 0 ? 'Alongside' : fmt.time(c.eta)), h('small', {}, c.eta <= 0 ? `until ${fmt.time(c.etd)}` : fmt.rel(c.eta)))), h('td', {}, ui.status(FE.check(c).text, FE.check(c).crit)))));
    if (!list.length) body.append(h('tr', {}, h('td', { colspan: 4, class: 'nodata' }, 'No port calls match these filters.')));
    return h('section', { class: 'card', 'aria-label': 'This shift', ...bb('Table') }, h('div', { class: 'tbar' }, h('h2', {}, `This shift (${list.length})`)), h('div', { class: 'tablebox' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, h('th', {}, 'Vessel'), h('th', {}, 'Berth'), h('th', { class: 'hide-s' }, 'Arrival'), h('th', {}, 'Berth check'))), body)));
  };
  const detail = (c) => h('section', { class: 'card card__p duty__d', 'aria-label': c.name }, h('header', { class: 'duty__h' }, FE.raw(window.FLAGS.hoist(c.code)), h('h2', {}, c.name), h('div', { ...bb('Status', true) }, ui.status(FE.check(c).text, FE.check(c).crit, { big: true }))),
    store.issues(c).length > 0 && h('p', { class: 'say' }, `${store.issues(c)[0].text}.`),
    h('div', { class: 'duty__c', ...bb('MicroChart') }, h('h3', {}, 'Water under keel'), FE.charts.keel(c, { w: 320, height: 72 })),
    h('div', { ...bb('Form') }, h('div', { class: 'form__g' }, [['Berth', FE.text(c, 'berth_ID')], ['Arrival', fmt.date(c.eta)], ['Departure', fmt.date(c.etd)], ['Draft', FE.text(c, 'draft')], ['Tide needed', FE.text(c, 'tideNeeded')], ['Agent', c.agent]].map(([l, v]) => h('div', { class: 'ffield' }, h('span', { class: 'ffield__l' }, l), h('span', { class: 'ffield__v' }, v))))),
    h('div', { class: 'duty__a' }, ui.btn('Open port call', () => FE.app.open(c.id), { fk: 'd:open' }), ui.btn('Add to handover', () => { const i = store.issues(c)[0]; line(`${c.name}, ${c.berth}, ${fmt.date(c.eta)}. ${i ? `${i.text}.` : 'No open points.'}`); ui.toast('Added to the handover note'); }, { kind: 'ghost', fk: 'd:add' })));
  const line = (text) => { let ul = note.querySelector('ul:last-of-type'); if (!ul) { ul = document.createElement('ul'); note.append(ul); } ul.append(h('li', {}, text)); };
  const editor = () => {
    if (!note) {
      note = h('div', { class: 'rte__t', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Handover note', 'data-pass': true, onpaste: (e) => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain')); } }, h('p', {}, h('b', {}, 'Night shift to day shift')), h('ul', {}, h('li', {}, 'Ulla Brandt waits at the anchorage. High water is at 12:28.'), h('li', {}, 'E2 is planned twice from Friday 03:40. Larch Marine can take a later time.')));
    }
    const tool = (label, cmd, body) => h('button', { type: 'button', class: 'btn btn--ghost btn--icon', title: label, 'aria-label': label, 'data-pass': true, onmousedown: (e) => e.preventDefault(), onclick: () => { note.focus(); document.execCommand(cmd, false, null); } }, body);
    return h('section', { class: 'card', 'aria-label': 'Handover note', ...bb('RichTextEditor') }, h('div', { class: 'tbar' }, h('h2', {}, 'Handover note'), h('span', { class: 'grow' }), tool('Bold', 'bold', h('b', {}, 'B')), tool('Italic', 'italic', h('i', {}, 'I')), tool('List', 'insertUnorderedList', icon('table')), ui.btn('Save note', () => ui.toast('Handover note saved'), { kind: 'emph', fk: 'd:save' })), h('div', { class: 'rte' }, note));
  };
  duty.render = () => {
    const el = duty.el; const list = rows(); const c = list.find((r) => r.id === D.sel) || list[0]; if (c) D.sel = c.id;
    FE.keepFocus(() => {
      const top = el.scrollTop;
      el.replaceChildren(h('header', { class: 'pt pt--op' }, h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { class: 'link', href: '#' }, 'Port calls'), h('span', { 'aria-hidden': 'true' }, '/')), h('div', { class: 'pt__row' }, h('div', { class: 'pt__t', ...bb('Page', true) }, h('h1', { tabindex: '-1' }, 'Duty desk'), h('p', {}, 'Handover for the next shift')))),
        h('div', { class: 'body duty', ...x('ext:dutyDesk', 'Custom page, sap.fe.core.fpm') }, filterBar(), h('div', { class: 'duty__g' }, table(list), c ? detail(c) : h('div'), editor())));
      el.scrollTop = top;
    });
    FE.emit('drawn', el);
  };
  duty.attach = (el) => { duty.el = el; };
})();
