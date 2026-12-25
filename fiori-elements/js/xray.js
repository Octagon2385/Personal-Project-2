// X-ray: peels the screen back, labels every part with the rule or extension that draws it,
// and shows its code in the panel, where it can be changed.
(() => {
  'use strict';
  const FE = window.FE;
  const { h, icon, ui, x } = FE;
  const ext = FE.ext; const B = FE.build;
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const X = (FE.xray = { on: false, open: false, tab: 'inspect', sel: null, code: {}, busy: false });
  const VOC = 'https://github.com/SAP/odata-vocabularies/blob/main/vocabularies/';
  const kindOf = (id) => (id.startsWith('ext:') ? 'ext' : id.startsWith('bb:') ? 'bb' : 'anno');
  const KIND = { anno: { icon: 'at', name: 'Generated from an annotation' }, ext: { icon: 'puzzle', name: 'Extension, own code' }, bb: { icon: 'block', name: 'Building block inside an extension' } };
  X.kindIcon = (id) => icon(KIND[kindOf(id)].icon);

  // Labels on the screen ---------------------------------------------------------------------
  const decorate = (el) => {
    if (!X.on) return;
    el.querySelectorAll('[data-x]').forEach((r) => {
      const id = r.dataset.x; const kind = kindOf(id);
      r.classList.add('xr', `xr--${kind}`); if (r.dataset.xs) r.classList.add('xr--sub');
      r.classList.toggle('is-sel', id === X.sel);
      if (r.dataset.x.startsWith('quick:')) return; // links are selected by pressing them
      if (!r.querySelector(':scope > .xtag')) r.prepend(h('button', { type: 'button', class: `xtag xtag--${kind}`, 'data-fk': `x:${id}`, 'aria-label': `${r.dataset.xl}. ${KIND[kind].name}. Show code`, onclick: (e) => { e.stopPropagation(); e.preventDefault(); X.select(id); } }, icon(KIND[kind].icon), h('span', {}, r.dataset.xl)));
    });
  };
  const strip = () => document.querySelectorAll('.xr').forEach((r) => { r.classList.remove('xr', 'xr--anno', 'xr--ext', 'xr--bb', 'xr--sub', 'is-sel'); const t = r.querySelector(':scope > .xtag'); if (t) t.remove(); });
  X.select = (id, { keep } = {}) => {
    X.sel = id; X.tab = 'inspect'; X.open = true;
    document.querySelectorAll('[data-x]').forEach((r) => r.classList.toggle('is-sel', r.dataset.x === id));
    layout(); X.panel();
    if (!keep) $('panel').querySelector('.panel__b').scrollTop = 0;
  };

  // What the panel says about each part ----------------------------------------------------------
  const M = () => FE.model;
  const label = (p) => FE.props[p].label;
  const change = () => { FE.emit('model'); };
  const pickList = (items, { toggle, move, name }) => h('ul', { class: 'live', 'aria-label': name }, items.map((it, i) => h('li', {}, h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: it.on, 'data-fk': `lv:${name}:${it.id}`, onchange: () => toggle(it) }), h('span', { class: 'box' }, icon('check')), h('span', {}, it.label)),
    move && it.on && [ui.btn('', () => move(it, -1), { kind: 'ghost', iconName: 'up', title: `Move ${it.label} up`, disabled: i === 0, fk: `lu:${name}:${it.id}` }), ui.btn('', () => move(it, 1), { kind: 'ghost', iconName: 'down', title: `Move ${it.label} down`, disabled: !items[i + 1] || !items[i + 1].on, fk: `ld:${name}:${it.id}` })])));
  // For lists of ids where the order counts: the chosen ones first, then the rest.
  const orderList = (all, get, set, name, text = label) => { const now = get(); return pickList([...now.map((id) => ({ id, on: true, label: text(id) })), ...all.filter((id) => !now.includes(id)).map((id) => ({ id, on: false, label: text(id) }))], { name, toggle: (it) => { set(it.on ? now.filter((i) => i !== it.id) : [...now, it.id]); change(); }, move: (it, d) => { const a = [...now]; const i = a.indexOf(it.id); a.splice(i, 1); a.splice(i + d, 0, it.id); set(a); change(); } }); };
  const objList = (arr, name, text = (i) => i.label) => pickList(arr.map((i) => ({ id: i.id, on: i.on, label: text(i), ref: i })), { name, toggle: (it) => { if (it.on && arr.filter((a) => a.on).length < 2) { ui.toast('Keep at least one'); change(); return; } it.ref.on = !it.ref.on; change(); }, move: null });
  const moveIn = (arr, item, d) => { const i = arr.indexOf(item); let j = i + d; while (arr[j] && !arr[j].on) j += d; if (!arr[j]) return; arr.splice(i, 1); arr.splice(j, 0, item); change(); };
  const row = (text, control) => h('div', { class: 'live__r' }, h('span', {}, text), control);
  const sel = (text, options, value, set) => row(text, ui.select(text, options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)), value, (v) => { set(v); change(); }, { hideLabel: true, fk: `ls:${text}` }));
  const sw = (text, value, set) => ui.switch(text, value, (v) => { set(v); change(); }, { fk: `lw:${text}`, cls: 'live__s' });
  const txt = (text, value, set) => { const i = h('input', { class: 'fld__in', value, 'aria-label': text, 'data-fk': `lt:${text}`, oninput: () => { if (i.value.trim()) { set(i.value); change(); } } }); return row(text, h('span', { class: 'fld' }, i)); };
  const props = (list) => list.map((p) => ({ value: p, label: label(p) }));

  const inspect = (id) => {
    const [head, a, b] = id.split(':'); const m = M();
    const anno = (term, text, blocks, controls, more = {}) => ({ title: term, text, blocks, controls, voc: term, ...more });
    if (head === 'ext') { const e = ext.get(a); return { title: e.name, sub: e.point, text: e.text, files: e.files, docs: e.docs, ext: e }; }
    if (head === 'bb') { const k = FE.blocks[b]; const e = ext.get(a); const reads = { Table: ['The annotation it reads', () => B.lineItem()], Chart: ['The annotation it reads', () => B.chart()], MicroChart: ['The annotation it reads', () => B.headerFacet('keel')], Status: ['The annotation it reads', () => B.headerFacet('check')], Form: ['The annotation it reads', () => B.group('Stay')] }[b]; return { title: `macros:${b}`, sub: `Inside: ${e.name}`, text: `${k.text} You place it, SAP keeps drawing it.`, files: [ext.blockCode(a, b)].filter(Boolean), blocks: reads && reads[1](), docs: [{ label: `The ${b} building block`, url: `${FE.DOCS}${k.slug}.md` }, { label: 'Live sample in the FPM explorer', url: FE.EXPLORER + k.live }], parent: a }; }
    switch (head) {
      case 'selectionFields': return anno('UI.SelectionFields', 'Lists the properties that start out as filters. Users can add more with Adapt filters.', B.selectionFields(), [orderList(m.filterable, () => m.selectionFields, (v) => { m.selectionFields = v; FE.L.fields = null; }, 'Filters')], { manifest: { controlConfiguration: { '@com.sap.vocabularies.UI.v1.SelectionFields': { layout: 'CompactVisual', initialLayout: 'Compact' } } }, chips: ['views', 'presentation'] });
      case 'filter': case 'vf': {
        const vh = m.valueList[a]; const t = m.text[a];
        if (head === 'vf') return anno('UI.Chart', `Drawn as a chart because the filter for ${label(a).toLowerCase()} has a value list that points to a presentation variant with a chart.`, B.visualFilter(a), null, { title: 'Visual filter', sub: label(a), docs: [{ label: 'Configuring the visual filter bar', url: `${FE.DOCS}configuring-the-visual-filter-bar-33f3d80.md` }], manifest: { controlConfiguration: { '@com.sap.vocabularies.UI.v1.SelectionFields': { filterFields: { [a.replace('.', '/')]: { visualFilter: { valueList: `com.sap.vocabularies.Common.v1.ValueList#vf${label(a).replace(/\s/g, '')}` } } } } } } });
        return anno(vh ? 'Common.ValueList' : 'Common.Label', vh ? (vh.fixed ? 'Few values that never change, so the filter is a list to pick from.' : 'Many values, so the filter opens a dialog where you can search.') : 'A plain filter. Its type decides which control is drawn.', B.valueList(a), [vh && sw('Fixed values', vh.fixed, (v) => { vh.fixed = v; }), t && sel('Text', ['TextFirst', 'TextLast', 'TextOnly', 'TextSeparate'], t.arrangement, (v) => { t.arrangement = v; })].filter(Boolean), { sub: label(a), voc: vh ? 'Common.ValueList' : 'Common.Label', chips: ['selectionFields'] });
      }
      case 'views': return anno('UI.SelectionVariant', 'One tab for each selection variant named in the manifest. The number on a tab comes from showCounts.', B.views(), null, { manifest: { views: { showCounts: true, paths: [{ key: 'All', annotationPath: 'com.sap.vocabularies.UI.v1.SelectionVariant#All' }, { key: 'Attention', annotationPath: 'com.sap.vocabularies.UI.v1.SelectionVariant#Attention' }] } }, chips: ['ext:viewWorkload', 'ext:viewTimeline', 'ext:viewMap'].filter((e) => ext.on(e.slice(4))) });
      case 'presentation': return anno('UI.PresentationVariant', 'Decides how the list is sorted and grouped before anyone touches it.', B.presentation(), [sel('Sort by', props(['arrival', 'departure', 'berth_ID', 'status_code', 'vesselName']), m.presentation.sort, (v) => { m.presentation.sort = v; FE.L.sort = null; }), sw('Descending', m.presentation.desc, (v) => { m.presentation.desc = v; FE.L.sort = null; }), sel('Group by', [{ value: '', label: 'No grouping' }, ...props(['berth_ID', 'status_code', 'agent_ID', 'kind'])], m.presentation.group || '', (v) => { m.presentation.group = v || null; FE.L.group = null; })], { chips: ['lineItem'] });
      case 'lineItem': return anno('UI.LineItem', 'The columns of the table, in this order. Row highlights and the actions above it are part of it too.', B.lineItem(), [orderCols(), sw('Row highlight from checkCriticality', m.lineItem.rowCrit, (v) => { m.lineItem.rowCrit = v; })], { chips: ['presentation', 'lineActions', 'headerInfo'] });
      case 'col': {
        const c = m.lineItem.cols.find((q) => q.id === a); if (!c) return null; const own = c.label || label(c.value);
        return anno(c.target ? 'UI.DataFieldForAnnotation' : 'UI.DataField', c.target ? 'This column shows another annotation instead of a single property.' : 'One record in UI.LineItem. Its label comes from Common.Label unless the record sets its own.', B.column(a), [
          sel('Importance', ['High', 'Medium', 'Low', { value: '', label: 'Not set' }], c.imp || '', (v) => { c.imp = v || null; }),
          c.value && ['status_code', 'berthCheck', 'cargo', 'agent_ID'].includes(c.value) && c.id !== 'agent' && sel('Criticality', [{ value: '', label: 'Not set' }, ...(FE.props[c.value].crit ? [{ value: FE.props[c.value].crit, label: `Path: ${FE.props[c.value].crit}` }] : []), 'Positive', 'Critical', 'Negative', 'Information', 'Neutral'], c.crit || '', (v) => { c.crit = v || null; if (v && !c.rep) c.rep = 'WithIcon'; }),
          c.crit && sel('Shown', ['WithIcon', 'WithoutIcon'], c.rep, (v) => { c.rep = v; }), !c.target && txt('Label', own, (v) => { c.label = v === label(c.value) ? undefined : v; }), sw('Column is in the table', c.on, (v) => { c.on = v; FE.L.cols = null; })].filter(Boolean),
        { sub: own, voc: c.target ? 'UI.DataFieldForAnnotation' : 'UI.DataField', chips: ['lineItem', a === 'vessel' ? 'group:VesselName' : a === 'services' ? 'hf:services' : null, a === 'berth' ? 'quick:berth' : a === 'agent' ? 'quick:agent' : null].filter(Boolean) });
      }
      case 'lineActions': case 'identification': { const o = head === 'lineActions' ? m.lineItem.actions : m.identification; return anno(head === 'lineActions' ? 'UI.DataFieldForAction' : 'UI.Identification', head === 'lineActions' ? 'Actions of the service, placed in UI.LineItem. They become buttons above the table.' : 'Actions of the service that belong to the whole port call. They become buttons in the header.', head === 'lineActions' ? B.lineActions() : B.identification(), Object.keys(o).map((k) => sw(FE.actionLabels[k], o[k], (v) => { o[k] = v; }))); }
      case 'headerInfo': return anno('UI.HeaderInfo', 'Names the object. Used for the page title, the picture and the heading of the table.', B.headerInfo(), [sel('Title', props(['vesselName', 'ID', 'cargo']), m.headerInfo.title, (v) => { m.headerInfo.title = v; }), sel('Description', props(['ID', 'vesselName', 'cargo', 'agent_ID']), m.headerInfo.description, (v) => { m.headerInfo.description = v; }), txt('Plural name', m.headerInfo.plural, (v) => { m.headerInfo.plural = v; })]);
      case 'headerFacets': return anno('UI.HeaderFacets', 'The key facts at the top. Each one points to another annotation that says what it shows.', B.headerFacets(), [facetList(m.headerFacets, 'Header facets')], { chips: m.headerFacets.filter((f) => f.on).map((f) => `hf:${f.id}`) });
      case 'hf': { const f = m.headerFacets.find((q) => q.id === a); const s = m.servicesPoint; const ctl = { services: [sel('Visualization', ['Progress', 'Rating', 'Number'], s.viz, (v) => { s.viz = v; }), sw('Colour from servicesCriticality', s.crit, (v) => { s.crit = v; })], keel: [sel('ChartType', ['Area', 'Line', 'Column'], m.keelChart, (v) => { m.keelChart = v; })], plan: [orderList(m.groups.Plan.options, () => m.groups.Plan.fields, (v) => { m.groups.Plan.fields = v; }, 'Fields')] }[a]; const term = a === 'plan' ? 'UI.FieldGroup' : ['keel', 'fit'].includes(a) ? 'UI.Chart' : 'UI.DataPoint'; return anno(term, { status: 'One value with a state. The number in statusCriticality picks the colour and the icon.', check: 'The same kind of data point, for the result of the berth check.', services: 'A value out of a target. Visualization decides how it is drawn.', keel: 'A micro chart. The data point behind it says when the line turns orange or red.', plan: 'A group of fields, shown as label and value.', fit: 'A bullet chart: vessel length against berth length.' }[a], B.headerFacet(a), ctl, { sub: f.label, chips: ['headerFacets'] }); }
      case 'facets': case 'facet': { const f = m.facets.find((q) => q.id === a); if (head === 'facet' && f) return anno('UI.Facets', f.groups ? 'A collection of field groups. Each group becomes a small form.' : 'Points to the table of a child entity.', B.facet(a), [txt('Label', f.label, (v) => { f.label = v; }), h('div', { class: 'live__b' }, ui.btn('Move up', () => moveIn(m.facets, f, -1), { iconName: 'up', fk: 'lm:up', disabled: !m.facets.slice(0, m.facets.indexOf(f)).some((q) => q.on) }), ui.btn('Move down', () => moveIn(m.facets, f, 1), { iconName: 'down', fk: 'lm:down', disabled: !m.facets.slice(m.facets.indexOf(f) + 1).some((q) => q.on) }))], { sub: f.label, chips: ['facets', ...(f.groups ? f.groups.map((g) => `group:${g}`) : [`child:${a}`]), a === 'Stay' ? 'sideEffects' : null].filter(Boolean) }); return anno('UI.Facets', 'The sections of the page, in this order. The bar with their names is made from the same list.', B.facets(), [facetList(m.facets, 'Sections')], { chips: m.facets.filter((q) => q.on).map((q) => `facet:${q.id}`) }); }
      case 'group': { const g = m.groups[a]; return anno('UI.FieldGroup', 'Fields that belong together. In edit mode each one turns into the input that fits its type.', B.group(a), [orderList(g.options, () => g.fields, (v) => { if (v.length) g.fields = v; else ui.toast('Keep at least one'); }, 'Fields')], { sub: g.label, chips: a === 'Stay' ? ['facet:Stay', 'sideEffects'] : a === 'VesselName' ? ['col:vessel'] : a === 'Plan' ? ['hf:plan'] : ['facet:General'] }); }
      case 'child': { const o = a === 'Cargo' ? m.cargoCols : m.serviceCols; const t = { description: 'Description', location: 'Location', quantity: 'Quantity', state: a === 'Cargo' ? 'Handling' : 'State', service: 'Service', provider: 'Provider', planned: 'Planned' }; return anno('UI.LineItem', a === 'Cargo' ? 'The same term as the main table, on the child entity CargoItems.' : 'The same term on the child entity Services. The action is inline, so it sits in the row.', B.childTable(a), [pickList(Object.keys(o).map((k) => ({ id: k, on: o[k], label: t[k] })), { name: 'Columns', toggle: (it) => { if (it.on && Object.values(o).filter(Boolean).length < 2) { ui.toast('Keep at least one'); change(); return; } o[it.id] = !it.on; change(); } })], { sub: a === 'Cargo' ? 'Cargo items' : 'Services', chips: [`facet:${a}`] }); }
      case 'chart': return anno('UI.Chart', 'Says what to measure, by what, and as which kind of chart.', B.chart(), chartCtl(), { chips: ['presentation'] });
      case 'quick': return a === 'agent' ? anno('Communication.Contact', 'Pressing the agent opens a contact card made from this annotation.', B.quickView('agent'), [sel('Text', ['TextOnly', 'TextFirst', 'TextLast', 'TextSeparate'], m.text.agent_ID.arrangement, (v) => { m.text.agent_ID.arrangement = v; })], { sub: 'Agent', voc: 'Communication.Contact' }) : anno('UI.QuickViewFacets', 'Pressing the berth opens a small card. It is defined on the berth and works wherever a berth is linked.', B.quickView('berth'), [sel('Text', ['TextFirst', 'TextLast', 'TextOnly', 'TextSeparate'], m.text.berth_ID.arrangement, (v) => { m.text.berth_ID.arrangement = v; })], { sub: 'Berth', chips: ext.on('navTargets') ? ['ext:navTargets'] : [] });
      case 'sideEffects': return anno('Common.SideEffects', 'Tells the page what to read again after a change. Edit the berth, a time or the draft and the berth check follows.', B.sideEffects(), null, { chips: ['group:Stay'] });
      default: return null;
    }
  };
  const chartCtl = () => { const c = M().chart; return [sel('ChartType', ['Column', 'Bar'], c.type, (v) => { c.type = v; }), sel('Dimension', props(['berth_ID', 'berth.terminal', 'kind', 'agent_ID', 'status_code']), c.dim, (v) => { c.dim = v; FE.L.picked = []; }), sel('Measure', Object.entries(FE.measures).map(([value, d]) => ({ value, label: d.label })), c.measure, (v) => { c.measure = v; }), txt('Title', c.title, (v) => { c.title = v; })]; };
  const orderCols = () => { const cols = M().lineItem.cols; const on = cols.filter((c) => c.on); const text = (c) => c.label || label(c.value); return pickList([...on, ...cols.filter((c) => !c.on)].map((c) => ({ id: c.id, on: c.on, label: text(c), ref: c })), { name: 'Columns', toggle: (it) => { if (it.on && on.length < 2) { ui.toast('Keep at least one column'); change(); return; } it.ref.on = !it.on; FE.L.cols = null; change(); }, move: (it, d) => { FE.L.cols = null; moveIn(cols, it.ref, d); } }); };
  const facetList = (arr, name) => { const on = arr.filter((c) => c.on); return pickList([...on, ...arr.filter((c) => !c.on)].map((c) => ({ id: c.id, on: c.on, label: c.label, ref: c })), { name, toggle: (it) => { if (it.on && on.length < 2) { ui.toast('Keep at least one'); change(); return; } it.ref.on = !it.on; change(); }, move: (it, d) => moveIn(arr, it.ref, d) }); };
  const chipLabel = (id) => { const [a, b] = id.split(':'); return { views: 'Tabs', presentation: 'Sorting and grouping', lineItem: 'Table', lineActions: 'Table actions', headerInfo: 'Title', selectionFields: 'Filter bar', headerFacets: 'Header', facets: 'Sections', sideEffects: 'Side effects', identification: 'Header actions', chart: 'Chart' }[id] || (a === 'ext' ? ext.get(b).name : a === 'hf' ? M().headerFacets.find((f) => f.id === b).label : a === 'facet' ? M().facets.find((f) => f.id === b).label : a === 'group' ? `Fields: ${M().groups[b].label}` : a === 'child' ? 'Its table' : a === 'quick' ? 'Popover' : a === 'col' ? 'Column' : id); };

  // Code with colours -------------------------------------------------------------------------------
  const RULES = {
    cds: /(\/\/.*)|('(?:[^']|'')*')|(#[A-Za-z]\w*)|(@[A-Za-z][\w.]*|\b(?:UI|Common|Communication|Analytics)\.[\w.]+)|(\b(?:annotate|with|true|false)\b)|(\b\d+(?:\.\d+)?\b)/g,
    xml: /(<!--.*?-->)|("(?:[^"]*)")|([^\s\S])|(<\/?[\w:.]+|\/?>)|(\b[\w:]+(?==))|([^\s\S])/g,
    json: /([^\s\S])|("(?:[^"\\]|\\.)*"(?!\s*:))|([^\s\S])|("(?:[^"\\]|\\.)*"(?=\s*:))|(\b(?:true|false|null)\b)|(\b\d+(?:\.\d+)?\b)/g,
    js: /(\/\/.*)|("(?:[^"\\]|\\.)*")|([^\s\S])|(\b(?:this\.base|extensionAPI|getExtensionAPI|override)\b)|(\b(?:function|return|const|let|new|if|else|async|await|true|false)\b)|(\b\d+(?:\.\d+)?\b)/g,
  };
  const CLS = ['t-c', 't-s', 't-e', 't-t', 't-k', 't-n'];
  let before = { key: null, lines: null };
  const code = (text, lang, key) => {
    const old = before.key === key ? before.lines : null; const lines = text.split('\n'); const count = new Map(); if (old) old.forEach((l) => count.set(l, (count.get(l) || 0) + 1));
    before = { key, lines };
    return h('pre', { class: 'code', tabindex: '0', 'aria-label': `Code, ${lang.toUpperCase()}` }, h('code', {}, lines.map((l) => {
      const fresh = old && !(count.get(l) > 0); if (old && !fresh) count.set(l, count.get(l) - 1);
      const out = h('span', { class: `ln${fresh ? ' is-new' : ''}` }); let at = 0; const re = new RegExp(RULES[lang].source, 'g'); let m;
      while ((m = re.exec(l))) { if (!m[0]) { re.lastIndex += 1; continue; } if (m.index > at) out.append(l.slice(at, m.index)); const g = m.slice(1).findIndex((q) => q !== undefined && q !== ''); out.append(h('span', { class: CLS[g] || null }, m[0])); at = m.index + m[0].length; }
      out.append(`${l.slice(at)}\n`); return out;
    })));
  };
  const codeTabs = (id, info) => {
    const files = [];
    if (info.ext || info.parent) (info.files || []).forEach((f) => files.push(f));
    if (info.blocks) { files.push({ name: info.parent ? 'Annotation it reads' : 'CDS', lang: 'cds', code: FE.toCds(info.blocks) }); files.push({ name: 'XML', lang: 'xml', code: FE.toXml(info.blocks) }); }
    if (info.manifest) files.push({ name: 'manifest.json', lang: 'json', path: 'sap.ui5 / routing / targets / PortCallsList / options / settings', code: JSON.stringify(info.manifest, null, 2) });
    if (!files.length) return null;
    const want = X.code[kindOf(id)]; const now = files.find((f) => f.name === want) || files[0];
    const kind = (f) => (f.lang === 'xml' && f.name.endsWith('.fragment.xml') ? 'Fragment' : f.name.endsWith('.view.xml') ? 'View' : f.lang === 'js' ? 'Controller' : f.name === 'manifest.json' ? 'Manifest' : f.name);
    return h('section', { class: 'codebox', 'aria-label': 'Code' }, h('div', { class: 'codebox__t', role: 'group', 'aria-label': 'File' }, files.map((f) => h('button', { type: 'button', class: 'ctab', 'aria-pressed': String(f === now), 'data-fk': `ct:${f.name}`, onclick: () => { X.code[kindOf(id)] = f.name; X.panel(); } }, files.filter((q) => kind(q) === kind(f)).length > 1 ? f.name.split('.')[0].replace(/([a-z])([A-Z])/g, '$1 $2') : kind(f))), h('span', { class: 'grow' }), ui.btn('', () => FE.copy(now.code, 'Code copied'), { kind: 'ghost', iconName: 'copy', title: 'Copy code', fk: 'copycode' })),
      (now.path || /\.(js|xml|json)$/.test(now.name)) && h('p', { class: 'codebox__p' }, now.path || now.name), code(now.code, now.lang, `${id}|${now.name}`));
  };
  const link = (d) => h('li', {}, h('a', { class: 'link', href: d.url, target: '_blank', rel: 'noopener' }, d.label, icon('external')));

  // Panel ------------------------------------------------------------------------------------------------
  const legend = () => h('ul', { class: 'xlegend' }, Object.entries({ anno: 'Annotation', ext: 'Extension', bb: 'Building block' }).map(([k, t]) => h('li', {}, h('span', { class: `xkey xkey--${k}` }, icon(KIND[k].icon)), h('span', {}, h('b', {}, t), h('small', {}, { anno: 'Drawn by SAP from metadata', ext: 'Own code in a documented place', bb: 'Drawn by SAP, placed by own code' }[k])))));
  const index = () => {
    const seen = new Map(); document.querySelectorAll('.stage [data-x]').forEach((r) => { const id = r.dataset.x; if (!seen.has(id) && r.offsetParent !== null && !r.closest('[inert]') && !id.startsWith('col:') && !id.startsWith('filter:') && !id.startsWith('quick:')) seen.set(id, r.dataset.xl); });
    return [h('h2', {}, 'Pick a part of the screen'), h('p', {}, 'Every outlined part shows where it comes from. Change its annotation here and the screen is drawn again.'), legend(),
      ['anno', 'ext', 'bb'].map((k) => { const l = [...seen].filter(([id]) => kindOf(id) === k); return l.length > 0 && [h('h3', {}, k === 'anno' ? 'Generated on this screen' : k === 'ext' ? 'Extensions on this screen' : 'Building blocks on this screen'), h('ul', { class: 'xindex' }, l.map(([id, t]) => h('li', {}, h('button', { type: 'button', class: 'xitem', 'data-fk': `xi:${id}`, onclick: () => { X.select(id); reach(id); }, onpointerenter: () => hint(id, true), onpointerleave: () => hint(id, false) }, h('span', { class: `xkey xkey--${k}` }, icon(KIND[k].icon)), h('span', {}, k === 'ext' ? ext.get(id.split(':')[1]).name : k === 'bb' ? id.split(':')[2] : chipLabel(id)), h('small', {}, t)))))]; })];
  };
  const hint = (id, on) => document.querySelectorAll(`.stage [data-x="${CSS.escape(id)}"]`).forEach((r) => r.classList.toggle('is-hint', on));
  const reach = (id) => { const r = [...document.querySelectorAll(`.stage [data-x="${CSS.escape(id)}"]`)].find((q) => q.offsetParent !== null); if (r) { r.scrollIntoView({ block: r.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', behavior: FE.reduced() ? 'auto' : 'smooth' }); r.classList.remove('is-found'); void r.offsetWidth; r.classList.add('is-found'); setTimeout(() => r.classList.remove('is-found'), 2600); } return r; };
  const inspector = () => {
    const info = X.sel && inspect(X.sel); if (!info) return index();
    const id = X.sel; const kind = kindOf(id); const e = info.ext; const changed = JSON.stringify(FE.model) !== JSON.stringify(FE.defaults);
    const [vb, vt] = (info.voc || '').split('.');
    const docs = info.docs || (vt ? [{ label: `${info.voc} in the vocabulary`, url: `${VOC}${vb}.md` }] : []);
    return [h('button', { type: 'button', class: 'xback', 'data-fk': 'xback', onclick: () => { X.sel = null; document.querySelectorAll('.is-sel').forEach((r) => r.classList.remove('is-sel')); X.panel(); } }, icon('left'), 'All parts'),
      h('div', { class: 'xhead' }, h('span', { class: `xkey xkey--${kind}` }, icon(KIND[kind].icon)), h('div', {}, h('h2', {}, info.title), h('p', {}, [KIND[kind].name, info.sub].filter(Boolean).join(': ')))), h('p', { class: 'xsay' }, info.text),
      e && h('div', { class: 'xact' }, ui.switch('Switched on', e.on, (v) => ext.set(e.id, v), { fk: 'xon' }), ui.btn('Show on screen', () => X.jump(e.id), { fk: 'xjump', disabled: !e.on })),
      e && TRY[e.id] && h('p', { class: 'xtry' }, h('b', {}, 'Try it. '), TRY[e.id]),
      info.controls && info.controls.length > 0 && h('section', { class: 'livebox', 'aria-label': 'Change it' }, h('div', { class: 'livebox__h' }, h('h3', {}, 'Change it'), changed && ui.btn('Reset annotations', () => { FE.model = FE.clone(FE.defaults); FE.list.resetPersonal(); FE.emit('model'); ui.toast('All annotations are back to how they were'); }, { kind: 'ghost', iconName: 'reset', fk: 'xreset' })), info.controls),
      codeTabs(id, info), info.chips && info.chips.length > 0 && h('section', {}, h('h3', {}, 'Belongs with'), h('div', { class: 'chips' }, info.chips.map((c) => h('button', { type: 'button', class: 'chip', 'data-fk': `chip:${c}`, onclick: () => { X.select(c); reach(c); } }, chipLabel(c))))),
      info.parent && h('div', { class: 'chips' }, h('button', { type: 'button', class: 'chip', 'data-fk': 'chip:parent', onclick: () => X.select(`ext:${info.parent}`) }, `Extension: ${ext.get(info.parent).name}`)),
      docs.length > 0 && h('section', {}, h('h3', {}, 'Read more'), h('ul', { class: 'docs' }, docs.map(link)))];
  };
  const TRY = {
    onBeforeSave: 'Press Save in the footer. The overlap is still there, so the app asks first.', rowNav: 'Open the marked row. The ferry has left, and the app offers its next call.', share: 'Press the share button, then Send email, and look at the subject.',
    navTargets: 'Look at the last link in the popover. It opens this vessel on the sea chart.', viewState: 'Choose From now, then reload the page or copy its address.', msgStrip: 'Press Show them in the message.', opMessage: 'Go to the next call with the arrows at the top. The message changes with the data.', adaptUi: 'Use the small buttons next to each section and header field.',
    sideRules: 'Press Port rules to hide or show the side content.', filterTide: 'Move the slider to 1 m. Only calls that get close to the ground stay in the list.', viewWorkload: 'Select a bar in the chart. The table below follows.', actTide: 'Select a few rows, then open the menu Berth.', footerCheck: 'Press Check plan in the footer.', kpi: 'Press a key figure to filter the list by it.', viewMap: 'Move the time and watch the berths fill up.',
  };

  // Extensions catalogue --------------------------------------------------------------------------------------
  const catalogue = () => {
    const n = ext.count(); const total = ext.list.length; const all = n === total; const none = n === 0;
    return [h('h2', {}, 'Extensions'), h('p', {}, 'Every place in this app where own code takes over from Fiori elements. All of them are documented for OData V4.'),
      h('section', { class: 'master', 'aria-label': 'All extensions' }, h('div', { class: 'master__b', role: 'group', 'aria-label': 'Show the app' }, h('button', { type: 'button', class: 'mbtn', 'aria-pressed': String(none), 'data-fk': 'm:none', onclick: () => X.master(false) }, h('b', {}, 'As generated'), h('small', {}, 'Annotations only')), h('button', { type: 'button', class: 'mbtn', 'aria-pressed': String(all), 'data-fk': 'm:all', onclick: () => X.master(true) }, h('b', {}, 'Fully extended'), h('small', {}, `${total} extensions`))),
        h('dl', { class: 'master__n' }, h('div', {}, h('dt', {}, 'Switched on'), h('dd', {}, `${n} of ${total}`)), h('div', {}, h('dt', {}, 'Own code in the samples'), h('dd', {}, `${FE.fmt.num(ext.lines())} lines`))), h('p', { class: 'master__p' }, 'Drawings such as the harbour map need own controls as well. Those lines are not in the count.')),
      ext.groups.map(([g, name]) => { const list = ext.list.filter((e) => e.group === g); return h('section', { class: 'cat' }, h('h3', {}, name), h('ul', {}, list.map((e) => h('li', { class: `cat__i${e.on ? '' : ' is-off'}`, 'data-cat': e.id }, h('button', { type: 'button', class: 'cat__t', 'data-fk': `cat:${e.id}`, onclick: () => X.select(`ext:${e.id}`) }, h('b', {}, e.name), h('small', {}, e.point)), ui.btn('Show', () => X.jump(e.id), { kind: 'ghost', disabled: !e.on, fk: `jump:${e.id}`, attrs: { 'aria-label': `Show ${e.name} on the screen` } }), ui.switch(e.name, e.on, (v) => ext.set(e.id, v), { hideLabel: true, fk: `on:${e.id}` }))))); })];
  };
  const GUIDE = 'https://github.com/SAP-docs/sapui5/blob/main/docs/02_Read-Me-First/';
  const FACTS = [
    ['Extensions are the last resort.', 'SAP asks you to use them \u201cwith caution and only if you cannot produce the required behavior by other means\u201d.', `${FE.DOCS}adding-custom-actions-using-extension-points-7619517.md`, 'Adding custom actions'],
    ['What you add is yours to look after.', 'Placement, layout, data binding and busy handling inside an extension become the job of the app.', `${FE.DOCS}read-before-extending-a-generated-app-d9c146a.md`, 'Read before extending'],
    ['Only the extensionAPI is supported.', 'Reaching into generated controls means the app may not work with later SAPUI5 versions.', `${FE.DOCS}using-the-extensionapi-bd2994b.md`, 'Using the ExtensionAPI'],
    ['The generated HTML and CSS are not an API.', 'They may change in any release, so styling them is not safe.', `${GUIDE}compatibility-rules-91f0873.md`, 'Compatibility rules'],
    ['A list report needs at least one generated view.', 'It can\u2019t be made of custom tabs alone.', `${FE.DOCS}extension-points-for-views-on-the-list-report-page-eb37203.md`, 'Views on the list report'],
    ['Outside SAPUI5 there is no Fiori elements.', 'Its libraries are not part of OpenUI5.', `${GUIDE}sapui5-vs-openui5-5982a97.md`, 'SAPUI5 and OpenUI5'],
  ];
  const limits = () => [h('h2', {}, 'Where it stops'), h('p', {}, 'This app goes further than a real one should. These are the points where more extensions stop helping.'),
    h('section', { class: 'facts2' }, h('h3', {}, 'What the documentation says'), h('ul', {}, FACTS.map(([t, s, url, name]) => h('li', {}, h('p', {}, h('b', {}, t), ' ', s), h('a', { class: 'link', href: url, target: '_blank', rel: 'noopener' }, name, icon('external')))))),
    h('section', { class: 'opinion' }, h('h3', {}, 'Our own judgement'), h('ul', {}, h('li', {}, h('b', {}, 'The order of the page isn\u2019t yours. '), 'Title, header, then sections. If your screen is neither a list nor an object, you work against it.'), h('li', {}, h('b', {}, 'A live map should not be a tab. '), 'The harbour map here is a drawing in a box. Filling the screen, dragging ships and playing time forward all fit badly in a generated page.'), h('li', {}, h('b', {}, 'A custom page can do anything, at a price. '), 'Once nothing on it is a building block, you carry the framework and get nothing back.'), h('li', {}, h('b', {}, `${ext.list.length} extensions are too many. `), 'A handful is healthy. When most of a page is own code, freestyle UI5 is easier to maintain.'))),
    h('a', { class: 'golive', href: `../freestyle/index.html${FE.app.route.id ? `#${FE.app.route.id}` : ''}` }, h('b', {}, 'Open Harbour Live'), h('span', {}, 'The same harbour in freestyle UI5, where the chart is the whole screen.')),
    h('p', { class: 'dim' }, 'SAP\u2019s own advice: \u201cusing as much SAP Fiori elements as possible and as much freestyle SAPUI5 as needed\u201d. ', h('a', { class: 'link', href: `${GUIDE}developing-apps-with-modern-concepts-guidance-for-developers-4cb54eb.md`, target: '_blank', rel: 'noopener' }, 'Guidance for developers', icon('external')))];
  const TABS = [['inspect', 'Inspect'], ['ext', 'Extensions'], ['limits', 'Limits']];
  X.panel = () => {
    const el = $('panel'); el.hidden = !X.open; if (!X.open) { el.replaceChildren(); return; }
    const body = el.querySelector('.panel__b'); const top = body && el.dataset.at === `${X.tab}|${X.sel}` ? body.scrollTop : 0; el.dataset.at = `${X.tab}|${X.sel}`;
    FE.keepFocus(() => {
      const tabs = h('div', { class: 'panel__t', role: 'tablist', 'aria-label': 'Panel' }, TABS.map(([k, t]) => h('button', { type: 'button', role: 'tab', class: 'ptab', id: `pt-${k}`, 'aria-selected': String(X.tab === k), 'aria-controls': 'panelbody', tabindex: X.tab === k ? '0' : '-1', 'data-fk': `pt:${k}`, onclick: () => { X.tab = k; X.panel(); FE.app.shell(); } }, t)));
      tabs.addEventListener('keydown', (e) => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return; e.preventDefault(); const i = (TABS.findIndex(([k]) => k === X.tab) + s + 3) % 3; const b = el.querySelector(`#pt-${TABS[i][0]}`); b.focus(); b.click(); const c = el.querySelector(`#pt-${TABS[i][0]}`); if (c) c.focus(); });
      el.replaceChildren(FE.raw(`<svg class="coast" viewBox="0 0 40 1200" preserveAspectRatio="none" aria-hidden="true"><path class="coast__s" d="${coast(0)}"/><path class="coast__l" d="${coast(9)}"/></svg>`), h('div', { class: 'panel__h' }, tabs, ui.btn('', () => X.close(), { kind: 'ghost', iconName: 'close', title: 'Close panel', fk: 'pclose' })), h('div', { class: 'panel__b', id: 'panelbody', role: 'tabpanel', 'aria-labelledby': `pt-${X.tab}`, tabindex: '-1' }, X.tab === 'inspect' ? inspector() : X.tab === 'ext' ? catalogue() : limits()));
      el.querySelector('.panel__b').scrollTop = top;
    });
  };
  const coast = (d) => { let s = `M40 0H${20 + d}`; let y = 0; let i = 0; while (y < 1200) { y += 34 + ((i * 37) % 31); const px = 12 + d + Math.sin(i * 1.7) * 7 + ((i * 13) % 5); s += `S${(px + 7 * Math.cos(i)).toFixed(1)} ${(y - 20).toFixed(1)} ${px.toFixed(1)} ${y}`; i += 1; } return `${s}L40 1200Z`; };
  const layout = () => { root.dataset.panel = X.open ? 'open' : 'closed'; };
  X.close = () => { X.open = false; layout(); X.panel(); FE.app.shell(); const b = document.querySelector(`[data-fk="${X.on ? 'xray' : 'exts'}"]`); if (b) b.focus({ preventScroll: true }); };
  X.toggle = (tab) => { if (X.open && X.tab === tab) { X.close(); return; } X.open = true; X.tab = tab; layout(); X.panel(); FE.app.shell(); };

  // Jump from the catalogue to the place on the screen ----------------------------------------------------------
  const AT = { rowNav: 'row', share: 'share', navTargets: 'quick:berth', viewState: 'ext:toolbarTime', onBeforeSave: 'save', adaptUi: 'facets' };
  X.jump = (id) => {
    const e = ext.get(id); if (!e.on) return; const L = FE.L; const O = FE.O; const A = FE.app; const phone = $('panel').offsetWidth > innerWidth * 0.8;
    X.sel = `ext:${id}`; X.tab = 'inspect'; if (phone) X.open = false; layout();
    A.quiet = true;
    const toList = (tab) => { Object.assign(L, { filters: {}, arrival: 'any', search: '', water: 6, limit: 20, open: true, sort: null, group: null, cols: null, fields: null, visual: false }); L.tab = tab || 'All'; if (id === 'msgStrip') L.msgClosed = false; if (id === 'share') return; if (A.route.page !== 'list') A.close(); };
    if (e.group === 'list' || ['rowNav', 'msgStrip', 'viewState', 'navTargets'].includes(id)) toList({ viewWorkload: 'Workload', viewTimeline: 'Timeline', viewMap: 'Map' }[id]);
    else if (id === 'dutyDesk') A.duty();
    else if (!A.route.id || !FE.store.get(A.route.id) || id === 'opMessage' || id === 'onBeforeSave') A.open('VM-2412');
    // Header actions need the whole width before they fit next to the title.
    if (['opToolbar', 'opAction', 'share'].includes(id)) setTimeout(() => { if (A.layout === 'two') A.wantFull(true); }, 0);
    setTimeout(() => {
      if (A.route.page === 'list') { FE.list.el.scrollTop = 0; FE.list.render(); }
      if (A.route.page === 'object') {
        O.open = true; if (id === 'sideRules') O.rules = true; if (id === 'opMessage') O.msgClosed = false;
        if (['footerCheck', 'onBeforeSave'].includes(id)) FE.op.edit(); else if (['opAction', 'opMessage'].includes(id) && FE.store.drafts[A.route.id]) { delete FE.store.drafts[A.route.id]; FE.op.render(); } else FE.op.render();
        if (e.group !== 'object' || ['hfHoist', 'opAction', 'opToolbar'].includes(id)) FE.op.el.scrollTop = 0;
      }
      if (id === 'adaptUi') FE.adapt.start();
      A.quiet = false; X.panel(); A.shell(); decorate($('stage'));
      const place = () => {
      const w = AT[id]; let t = null;
      if (id === 'colTide' && !visible('ext:colTide')) { L.details = true; FE.list.render(); }
      if (w === 'row') t = mark(FE.list.el.querySelector('tr[data-id="VM-2402"]')); else if (w === 'share') t = mark(FE.op.el.querySelector('[data-fk="o:share"]')); else if (w === 'save') t = mark(FE.op.el.querySelector('[data-save]')); else t = reach(w || `ext:${id}`) || mark(document.querySelector(`.stage [data-at="ext:${id}"]`));
      // Actions that moved into a menu are shown by opening it.
      const inMenu = !t && { actTide: '[data-fk="berthmenu"]', opAction: '#mid .bar__more' }[id];
      if (inMenu) { t = mark(document.querySelector(inMenu)); if (t && t.offsetParent) press(t); }
      if (id === 'navTargets' && t) press(t);
      X.found = t;
      };
      place();
      // The list draws itself again when the width of its column changes.
      setTimeout(() => { if (X.found && !X.found.isConnected) place(); }, 260);
    }, A.reducedNow || FE.reduced() ? 30 : 380);
  };
  const visible = (id) => [...document.querySelectorAll(`.stage [data-x="${CSS.escape(id)}"]`)].some((q) => q.offsetParent !== null);
  // Uses a control for the user, also while X-ray turns presses into selections.
  const press = (t) => { X.pass = true; t.click(); X.pass = false; };
  const mark = (t) => { if (!t) return null; if (t.classList.contains('is-over') || t.offsetParent === null) t = t.closest('.pt__a').querySelector('.bar__more') || t; t.scrollIntoView({ block: 'center', behavior: FE.reduced() ? 'auto' : 'smooth' }); t.classList.add('is-found'); setTimeout(() => t.classList.remove('is-found'), 2600); return t; };

  // Before and after: extensions lift off the page, or drop back in ------------------------------------------------
  X.master = (on) => {
    const swap = () => ext.all(on);
    if (!document.startViewTransition || FE.reduced() || document.hidden) { swap(); say(on); return; }
    const style = h('style'); document.head.append(style); let names = [];
    const tag = () => { names = []; const seen = new Set(); [...document.querySelectorAll('.stage [data-x^="ext:"]')].filter((r) => r.offsetParent !== null && !r.parentElement.closest('[data-x^="ext:"]')).forEach((r) => { const b = r.getBoundingClientRect(); const bar = r.closest('.pt') ? null : r.closest('.pg, #begin, #mid, #duty').querySelector('.pt');
      if (b.bottom < 0 || b.top > innerHeight || !b.width || seen.has(r.dataset.x) || (bar && b.top < bar.getBoundingClientRect().bottom - 1)) return; if (r.tagName === 'TH' || getComputedStyle(r).position === 'sticky') return; seen.add(r.dataset.x); r.style.viewTransitionName = `ext-${r.dataset.x.slice(4)}`; names.push([`ext-${r.dataset.x.slice(4)}`, b.top + b.left / 3]); }); names.sort((a, b) => a[1] - b[1]); };
    if (!on) tag();
    root.classList.add('vt-ext');
    const t = document.startViewTransition(() => { swap(); if (on) tag(); style.textContent = names.map(([n], i) => (on ? `::view-transition-group(${n}){animation-duration:0s}::view-transition-new(${n}){animation:ext-in .5s cubic-bezier(.2,.9,.3,1.15) ${160 + i * 55}ms both}` : `::view-transition-old(${n}){animation:ext-out .5s cubic-bezier(.5,0,.8,.4) ${i * 55}ms both}`)).join(''); });
    const end = () => { root.classList.remove('vt-ext'); style.remove(); document.querySelectorAll('[style*="view-transition-name"]').forEach((r) => { r.style.viewTransitionName = ''; }); say(on); };
    t.ready.catch(() => {}); t.finished.then(end, end);
  };
  const say = (on) => ui.toast(on ? `${ext.list.length} extensions switched on` : 'Only what the annotations generate');

  // Switching X-ray on peels the screen from its top right corner. --------------------------------------------------
  const apply = (on) => {
    X.on = on; root.dataset.xray = on ? 'on' : 'off';
    if (on) { X.open = innerWidth >= 1000 || X.open; if (X.open && X.tab !== 'ext') X.tab = 'inspect'; X.sel = null; } else { strip(); X.open = false; X.sel = null; }
    layout(); X.busy = true; FE.app.saveState(); X.panel(); FE.app.apply(true); X.panel(); setTimeout(() => { X.busy = false; }, 60);
  };
  X.set = (on, { instant } = {}) => {
    if (instant || !document.startViewTransition || FE.reduced() || document.hidden) { apply(on); return; }
    const W = innerWidth; const H = innerHeight; const curl = $('curl'); const roll = curl.firstElementChild; const D = 1150; const N = 36;
    // The fold runs at right angles to the way it travels, from the top right corner to the bottom left.
    const ang = Math.atan2(H, -W * 1.15); const ux = Math.cos(ang); const uy = Math.sin(ang); const reachLen = W * Math.abs(ux) + H * uy; const R = Math.min(190, W * 0.24); const far = 4 * (W + H);
    const at = (p) => p * (reachLen + R + 60) - 30;
    const poly = (d) => { const px = W + ux * d; const py = uy * d; const tx = -uy; const ty = ux; const pts = [[px + tx * far, py + ty * far], [px - tx * far, py - ty * far], [px - tx * far + ux * far, py - ty * far + uy * far], [px + tx * far + ux * far, py + ty * far + uy * far]]; return `polygon(${pts.map(([a, b]) => `${a.toFixed(1)}px ${b.toFixed(1)}px`).join(',')})`; };
    const steps = Array.from({ length: N + 1 }, (_, i) => i / N); const seq = on ? steps : [...steps].reverse(); const timing = { duration: D, easing: 'cubic-bezier(.6,.05,.25,1)', fill: 'both' };
    root.classList.add('vt-peel', on ? 'vt-peel-in' : 'vt-peel-out');
    const t = document.startViewTransition(() => { apply(on); curl.hidden = false; });
    const end = () => { root.classList.remove('vt-peel', 'vt-peel-in', 'vt-peel-out'); curl.hidden = true; roll.getAnimations().forEach((a) => a.cancel()); };
    t.ready.then(() => {
      root.animate({ clipPath: seq.map((p) => poly(at(p))) }, { ...timing, pseudoElement: `::view-transition-${on ? 'old' : 'new'}(root)` });
      const deg = (ang * 180) / Math.PI; roll.style.width = `${R}px`;
      roll.animate({ transform: seq.map((p) => { const d = at(p); const w = Math.min(1, Math.max(0.02, d / (R * 1.6))); return `translate(${(W + ux * d).toFixed(1)}px, ${(uy * d).toFixed(1)}px) rotate(${deg.toFixed(2)}deg) scaleX(${w.toFixed(3)})`; }) }, timing);
    }).catch(() => {});
    t.finished.then(end, end);
  };

  X.attach = () => {
    const stage = $('stage'); layout();
    FE.on('drawn', (el) => decorate(el));
    // While X-ray is on, a press on the screen selects a part instead of using it.
    const guard = (e) => {
      if (!X.on || e.target.closest('[data-pass], .xtag')) return null;
      return e.target.closest('[data-x]');
    };
    stage.addEventListener('click', (e) => { if (!X.on || X.pass || e.target.closest('[data-pass], .xtag')) return; const r = guard(e); e.preventDefault(); e.stopPropagation(); if (r) { X.select(r.dataset.x); FE.app.shell(); } }, true);
    stage.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && X.on && !e.target.closest('[data-pass], .xtag') && !e.target.isContentEditable) { const r = guard(e); if (r) { e.preventDefault(); e.stopPropagation(); X.select(r.dataset.x); } } }, true);
    $('panel').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); X.close(); } });
  };
  // A part that isn't on the new page has nothing to say there.
  X.moved = () => { if (X.sel && X.tab === 'inspect' && !visible(X.sel)) { X.sel = null; X.panel(); } else if (X.open && X.tab === 'inspect' && !X.sel) X.panel(); };
  X.regions = () => [...new Set([...document.querySelectorAll('.stage [data-x]')].map((r) => r.dataset.x))];
  X.inspect = inspect;
})();
