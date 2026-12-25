// The object page: title, header facets, sections, edit mode with a draft, messages.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, fmt, ui, store, x } = FE;
  const ext = FE.ext;
  const op = (FE.op = {});
  const O = (FE.O = { id: null, open: true, over: false, pinned: false, section: null, rules: false, slot: null, tideTable: false, msgClosed: false, saved: '' });
  const WORDS = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey Xray Yankee Zulu'.split(' ');
  const word = (letter) => WORDS.find((w) => w[0] === letter);
  const draft = () => store.drafts[O.id];

  // Validation. Errors stop saving, warnings don't. ---------------------------------------
  const messages = () => {
    const d = draft(); if (!d) return [];
    const c = d.data; const out = Object.entries(d.errors).map(([prop, text]) => ({ prop, text, crit: 1 }));
    const add = (prop, text, crit) => { if (!out.some((m) => m.prop === prop && m.crit === 1)) out.push({ prop, text, crit }); };
    if (c.etd <= c.eta) add('departure', 'Departure has to be after arrival', 1);
    store.issues(c).forEach((i) => add('berth_ID', i.text, i.type === 'kind' || i.type === 'length' ? 1 : 2));
    const sum = c.items.reduce((n, i) => n + i.quantity, 0);
    if (!d.errors.amount && sum !== c.amount) add('amount', `The cargo items add up to ${fmt.num(sum)} ${c.unit}`, 2);
    return out;
  };
  const parse = (p, text) => {
    const meta = FE.props[p]; const v = String(text).trim();
    if (meta.required && !v) return { error: `Enter ${/^[aeiou]/i.test(meta.label) ? 'an' : 'a'} ${meta.label.toLowerCase()}`.replace('a quantity', 'a quantity') };
    if (meta.edit === 'integer') { const n = Number(v.replace(/[\s,.](?=\d{3}\b)/g, '')); return Number.isInteger(n) && n > 0 ? { value: n } : { error: 'Enter a whole number above 0' }; }
    if (meta.edit === 'decimal') { const n = Number(v.replace(',', '.')); return n >= 1 && n <= 25 ? { value: Math.round(n * 10) / 10 } : { error: 'Enter a draft between 1 and 25 m' }; }
    if (meta.edit === 'time') { const t = fmt.fromInput(v); return t === null ? { error: `Enter a date and time for ${meta.label.toLowerCase()}` } : { value: t }; }
    if (meta.edit === 'agent') { const hit = Object.keys(FE.agents).find((a) => a.toLowerCase() === v.toLowerCase()); return hit ? { value: hit } : { error: `There is no agent called "${v}"` }; }
    if (meta.edit === 'berth') { const hit = PORT.berths.find((b) => b.id.toLowerCase() === v.split(/[\s(]/)[0].toLowerCase()); return hit ? { value: hit.id } : { error: `There is no berth "${v}"` }; }
    return { value: v };
  };
  const change = (p, text, quiet) => {
    const d = draft(); const res = parse(p, text); d.touched = true;
    if (res.error) { d.errors[p] = res.error; d.raw[p] = text; } else { delete d.errors[p]; delete d.raw[p]; const key = FE.props[p].raw; if (d.data[key] !== res.value) { d.data[key] = res.value; if (['berth', 'eta', 'etd', 'draft'].includes(key)) d.data.confirmed = false; } }
    O.saved = 'Draft saved'; clearTimeout(O.timer); O.timer = setTimeout(() => { O.saved = ''; const s = op.el.querySelector('.foot__s'); if (s) s.textContent = ''; }, 2200);
    if (!quiet) FE.soon(() => { op.render(); FE.list.render(); });
  };

  // Edit, save, discard ---------------------------------------------------------------------
  op.edit = () => { const c = store.get(O.id); if (!draft()) store.drafts[O.id] = { data: FE.clone(c), raw: {}, errors: {}, touched: false }; op.render(); FE.list.render(); const f = op.el.querySelector('.form .fld__in'); if (f && !FE.app.quiet) f.focus({ preventScroll: true }); };
  const end = () => { delete store.drafts[O.id]; };
  op.save = async () => {
    const list = messages();
    if (list.some((m) => m.crit === 1)) { showMessages(); return false; }
    const d = draft(); const c = d.data; const open = store.issues(c);
    if (open.length && ext.on('onBeforeSave')) {
      const ok = await ui.ask({ title: 'Save this plan?', state: 'critical', text: `${open.map((i) => i.text).join('. ')}.`, ok: 'Save anyway', cancel: 'Keep editing' });
      if (!ok) return false;
    }
    const live = store.get(O.id); const moved = c.eta - live.eta; const berth = c.berth !== live.berth; const any = d.touched;
    if (moved) c.services = c.services.map((s) => ({ ...s, planned: s.planned + moved }));
    Object.assign(live, c, { history: live.history });
    if (any) store.log(live, berth ? `Berth changed to ${c.berth}` : moved ? 'Arrival changed' : 'Port call changed', berth || moved ? `Arrival ${fmt.date(c.eta)}` : 'Saved from the object page', 'plan');
    end(); O.msgClosed = false; FE.emit('data'); ui.toast('Port call saved'); return true;
  };
  op.discard = (anchor) => {
    const go = () => { end(); FE.emit('data'); ui.toast('Draft discarded'); };
    if (!draft().touched) { end(); FE.emit('data'); return; }
    const ref = ui.popover(anchor, h('div', { class: 'askpop' }, h('p', {}, 'Discard all changes?'), ui.btn('Discard', () => { ref.close(); go(); }, { kind: 'emph' })), { label: 'Discard changes', align: 'end', width: 240 });
  };
  // Closing with changes: save them, keep the draft for later, or throw them away.
  op.leave = async (then) => {
    const d = draft();
    if (!d) { then(); return; }
    if (!d.touched) { end(); FE.emit('data'); then(); return; }
    let pick = 'save'; const radios = [['save', 'Save the changes'], ['keep', 'Keep the draft and come back later'], ['discard', 'Discard the changes']];
    ui.dialog({ title: 'Unsaved changes', state: 'critical', width: 420, body: [h('p', {}, 'What do you want to do with your changes?'), h('div', { class: 'radios', role: 'radiogroup', 'aria-label': 'Changes' }, radios.map(([v, t], i) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'leave', checked: !i, onchange: () => { pick = v; } }), h('span', { class: 'dot' }), h('span', {}, t))))],
      buttons: [{ label: 'OK', kind: 'emph', run: async (close) => { close(); if (pick === 'save' && !(await op.save())) return; if (pick === 'discard') { end(); FE.emit('data'); } if (pick === 'keep') ui.toast('Draft kept. It is marked in the list.'); then(); } }, { label: 'Cancel' }] });
  };
  const goTo = (prop) => { const f = op.el.querySelector(`[data-prop="${CSS.escape(prop)}"]`); if (!f) return; f.scrollIntoView({ block: 'center', behavior: FE.reduced() ? 'auto' : 'smooth' }); const i = f.querySelector('input, textarea, select'); if (i) i.focus({ preventScroll: true }); };
  const showMessages = () => {
    const list = messages(); const btn = op.el.querySelector('.msgbtn'); if (!btn || !list.length) return;
    const ref = ui.popover(btn, h('div', { class: 'msgs' }, h('h3', {}, FE.plural(list.length, 'message')), h('ul', {}, list.map((m) => h('li', {}, h('button', { type: 'button', class: `msg status--${FE.critName[m.crit]}`, onclick: () => { ref.close(); setTimeout(() => goTo(m.prop), 20); } }, icon(FE.critIcon[FE.critName[m.crit]]), h('span', {}, h('b', {}, m.text), h('small', {}, FE.props[m.prop].label))))))), { label: 'Messages', width: 360 });
  };
  op.messages = messages;

  // Fields -------------------------------------------------------------------------------------
  const combo = (p, value) => {
    const what = FE.props[p].edit; const vh = FE.model.valueList[p]; const rows = what === 'agent' ? ui.agentRows().map((r) => ({ key: r.key, text: r.name, info: r.contact })) : ui.berthRows().map((r) => ({ key: r.id, text: r.id, info: `${r.terminal}, ${r.kind}` }));
    if (vh.fixed) return ui.select(FE.props[p].label, rows.map((r) => ({ value: r.key, label: what === 'berth' ? `${r.key} (${PORT.berth(r.key).terminal})` : r.text })), draft().data[FE.props[p].raw], (v) => change(p, v), { fk: `e:${p}`, id: `e-${p}` });
    let ref = null; let box;
    const input = h('input', { class: 'fld__in', id: `e-${p}`, 'data-fk': `e:${p}`, value, autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', required: true, onchange: () => { if (!ref) change(p, input.value); }, oninput: () => suggest(), onkeydown: (e) => { if (e.key === 'F4') { e.preventDefault(); help(); } if (e.key === 'ArrowDown' && ref) { e.preventDefault(); const o = box.querySelector('.opt'); if (o) o.focus(); } if (e.key === 'Enter') { if (ref) ref.close(); else change(p, input.value); } }, onblur: () => setTimeout(() => { if (ref && !box.contains(document.activeElement)) ref.close(); }, 0) });
    const suggest = () => {
      const hits = rows.filter((r) => `${r.text} ${r.info}`.toLowerCase().includes(input.value.toLowerCase()));
      if (!hits.length) { if (ref) ref.close(); return; }
      if (!ref) { box = h('div', { class: 'opts', role: 'listbox' }); ui.arrows(box, '.opt'); ref = ui.popover(input.closest('.fld'), box, { cls: 'pop--list', width: 300, focus: false, role: 'presentation', onclose: () => { ref = null; if (input.isConnected) change(p, input.value); } }); if (!ref) return; }
      box.replaceChildren(...hits.map((r) => h('button', { type: 'button', class: 'opt', role: 'option', tabindex: '-1', onclick: () => { input.value = r.key; input.focus(); if (ref) ref.close(); } }, h('span', { class: 'opt__t' }, r.text), h('span', { class: 'opt__i' }, r.info))));
    };
    const help = () => ui.helpFor(what, { value: draft().data[FE.props[p].raw], onpick: (v) => change(p, v) });
    return h('span', { class: 'fld' }, input, h('button', { type: 'button', class: 'fld__b', 'aria-label': `Open value help for ${FE.props[p].label}`, onclick: help }, icon('valuehelp')));
  };
  const field = (call, p) => {
    const meta = FE.props[p]; const d = draft(); const editable = d && meta.edit; const label = meta.label;
    if (!editable) {
      let v = FE.text(call, p);
      if (meta.link && v) v = ui.link(v, (a) => ui.quickView(meta.link, call[meta.raw], a, call.id), x(`quick:${meta.link}`, meta.link === 'agent' ? 'Communication.Contact' : 'UI.QuickViewFacets', true));
      else if (p === 'status_code' || p === 'berthCheck') v = ui.status(v, FE.critFor(call, p));
      return h('div', { class: `ffield${meta.wide ? ' ffield--wide' : ''}`, 'data-prop': p }, h('span', { class: 'ffield__l' }, label), h('span', { class: 'ffield__v' }, v || h('span', { class: 'dim' }, 'None')));
    }
    const bad = messages().find((m) => m.prop === p); const id = `e-${p}`; const raw = d.raw[p];
    const now = raw !== undefined ? raw : meta.edit === 'time' ? fmt.input(call[meta.raw]) : meta.edit === 'decimal' ? call[meta.raw].toFixed(1) : call[meta.raw];
    let control;
    if (meta.edit === 'agent' || meta.edit === 'berth') control = combo(p, now);
    else if (meta.edit === 'multiline') { const t = h('textarea', { class: 'fld__in', id, rows: 3, 'data-fk': `e:${p}`, onchange: () => change(p, t.value) }); t.value = now; control = h('span', { class: 'fld fld--area' }, t); } else if (meta.edit === 'time') {
      const t = h('input', { class: 'fld__in', type: 'datetime-local', step: 300, id, 'data-fk': `e:${p}`, value: now, oninput: () => { t.dirty = true; change(p, t.value, true); }, onblur: () => { if (t.dirty) change(p, t.value); } }); control = h('span', { class: 'fld' }, t);
    } else { const t = h('input', { class: `fld__in${meta.type === 'number' ? ' num' : ''}`, id, 'data-fk': `e:${p}`, value: now, inputmode: meta.edit === 'decimal' ? 'decimal' : meta.edit === 'integer' ? 'numeric' : null, onchange: () => change(p, t.value), onkeydown: (e) => { if (e.key === 'Enter') change(p, t.value); } }); control = h('span', { class: 'fld' }, t, meta.type === 'number' && h('span', { class: 'fld__u' }, meta.unitPath ? call[meta.unitPath] : meta.unit)); }
    const input = control.querySelector('input, textarea, select');
    if (meta.required) input.setAttribute('aria-required', 'true');
    if (bad) { control.classList.add(`fld--${FE.critName[bad.crit]}`); input.setAttribute('aria-invalid', String(bad.crit === 1)); input.setAttribute('aria-describedby', `${id}-m`); }
    return h('div', { class: `ffield${meta.wide ? ' ffield--wide' : ''}`, 'data-prop': p }, h('label', { class: 'ffield__l', for: id }, label, meta.required && h('i', { class: 'req', 'aria-hidden': 'true' }, ' *')), control, bad && h('small', { class: `ffield__m status--${FE.critName[bad.crit]}`, id: `${id}-m` }, bad.text));
  };
  const keelGauge = (call) => {
    const low = FE.lowest(call); const max = 4; const w = Math.max(2, Math.min(100, (low.value / max) * 100)); const crit = low.value < 0 ? 'negative' : low.value < PORT.KEEL ? 'critical' : 'positive';
    return h('div', { class: 'ffield', ...x('ext:fldKeel', 'Custom form field') }, h('span', { class: 'ffield__l' }, 'Water under keel'), h('span', { class: 'gauge', role: 'img', 'aria-label': `Lowest ${fmt.m(low.value)}, ${fmt.m(PORT.KEEL)} needed` }, h('i', { class: `gauge__b crit--${crit}`, style: { width: `${w}%` } }), h('i', { class: 'gauge__m', style: { left: `${(PORT.KEEL / max) * 100}%` } })), h('span', { class: 'gauge__t' }, `${fmt.m(low.value)} at the lowest, ${fmt.m(PORT.KEEL)} needed`));
  };
  const form = (call, id) => h('section', { class: 'form', 'aria-label': FE.model.groups[id].label, ...x(`group:${id}`, `UI.FieldGroup #${id}`, true) }, h('h3', {}, FE.model.groups[id].label), h('div', { class: 'form__g' }, FE.model.groups[id].fields.map((p) => field(call, p)), id === 'Stay' && ext.on('fldKeel') && keelGauge(call)));

  // Sections -------------------------------------------------------------------------------------
  const cargo = (call) => {
    const cols = FE.model.cargoCols; const own = ext.on('colCargo');
    return h('div', { class: 'card', ...x('child:Cargo', 'UI.LineItem on CargoItems', true) }, h('div', { class: 'tbar' }, h('h3', {}, `Cargo items (${call.items.length})`)), h('div', { class: 'tablebox' }, h('table', { class: 'tbl tbl--pop' }, h('thead', {}, h('tr', {}, cols.description && h('th', {}, 'Description'), cols.location && h('th', {}, 'Location'), own && h('th', { ...x('ext:colCargo', 'Custom column', true) }, 'In the hull'), cols.quantity && h('th', { class: 'num' }, 'Quantity'), cols.state && h('th', {}, 'Handling'))),
      h('tbody', {}, call.items.map((it, i) => { const s = FE.itemState(call, i); return h('tr', { class: O.slot === i && ext.on('secStowage') ? 'is-on' : '' }, cols.description && h('td', {}, h('b', {}, it.description)), cols.location && h('td', { 'data-l': 'Location' }, it.location), own && h('td', { 'data-l': 'In the hull', 'data-at': i === 0 ? 'ext:colCargo' : null }, FE.charts.miniHull(call, i)), cols.quantity && h('td', { class: 'num', 'data-l': 'Quantity' }, `${fmt.num(it.quantity)} ${it.unit}`), cols.state && h('td', { 'data-l': 'Handling' }, ui.status(s.done > 0 && s.done < 1 ? `${s.text}, ${Math.round(s.done * 100)}%` : s.text, s.crit))); })))));
  };
  const RULES = {
    Container: ['Hazardous boxes stay under the hook. They never wait on the quay.', 'Cranes stop at a wind of 20 m/s.', 'Reefer boxes get power within 30 minutes.'],
    Bulk: ['Grabs stop when the vessel lists more than 3 degrees.', 'Keep at least 0.5 m of water under the keel at all times.', 'Cover the hatches when it rains.'],
    Tanker: ['No hot work on the jetty while hoses are connected.', 'Two crew members stay at the manifold.', 'Close all valves before low water.'],
    'Ro-ro': ['The ramp angle stays below 7 degrees at low water.', 'Drivers wait in the building until the ramp is down.', 'Tank trailers go on last.'],
  };
  const services = (call) => {
    const cols = FE.model.serviceCols; const side = ext.on('sideRules') && O.rules;
    const confirm = (s) => { [store.get(call.id), draft() && draft().data].filter(Boolean).forEach((c) => { c.services.find((q) => q.key === s.key).state = 'Booked'; }); store.log(store.get(call.id), `${s.service} booked`, s.provider, 'plan'); FE.emit('data'); ui.toast(`${s.service} booked with ${s.provider}`); };
    const crit = { Done: 3, Booked: 5, Requested: 2 };
    const card = h('div', { class: 'card', ...x('child:Services', 'UI.LineItem on Services', true) }, h('div', { class: 'tbar' }, h('h3', {}, `Services (${call.services.length})`), h('span', { class: 'grow' }), ext.on('sideRules') && h('div', { class: 'xwrap', ...x('ext:sideRules', 'Custom action') }, ui.btn('Port rules', () => { O.rules = !O.rules; op.render(); }, { kind: `ghost${O.rules ? ' is-on' : ''}`, fk: 'rules', attrs: { 'aria-expanded': String(!!O.rules) } }))),
      h('div', { class: 'tablebox' }, h('table', { class: 'tbl tbl--pop' }, h('thead', {}, h('tr', {}, cols.service && h('th', {}, 'Service'), cols.provider && h('th', {}, 'Provider'), cols.planned && h('th', {}, 'Planned'), cols.state && h('th', {}, 'State'), h('th', {}, h('span', { class: 'sr' }, 'Action')))),
        h('tbody', {}, call.services.map((s) => h('tr', {}, cols.service && h('td', {}, h('b', {}, s.service)), cols.provider && h('td', { 'data-l': 'Provider' }, s.provider), cols.planned && h('td', { 'data-l': 'Planned' }, fmt.date(s.planned)), cols.state && h('td', { 'data-l': 'State' }, ui.status(s.state, crit[s.state])), h('td', { class: 'c-act' }, s.state === 'Requested' && ui.btn('Confirm', () => confirm(s), { kind: 'ghost', fk: `svc:${s.key}`, title: `Confirm ${s.service}` }))))))));
    if (!side) return card;
    return h('div', { class: 'withside' }, card, h('aside', { class: 'side', 'aria-label': 'Port rules', ...x('ext:sideRules', 'Side content') }, h('h3', {}, `Port rules for ${call.kind.toLowerCase()} vessels`), h('ul', {}, RULES[call.kind].map((r) => h('li', {}, r)))));
  };
  const stowage = (call) => {
    const pick = (i) => { O.slot = O.slot === i ? null : i; op.render(); };
    const multi = call.kind === 'Container' || call.kind === 'Ro-ro';
    return h('div', { class: 'card card--stow' }, h('div', { class: 'card__scroll' }, FE.charts.stowage(call, { active: O.slot, pick })), h('ul', { class: 'stowlist' }, call.items.map((it, i) => { const s = FE.itemState(call, i); return h('li', {}, h('button', { type: 'button', class: `stowitem${O.slot === i ? ' on' : ''}`, 'aria-pressed': String(O.slot === i), 'data-fk': `stow:${i}`, onclick: () => pick(i) }, h('i', { class: `sw-c s${multi ? i : 0}` }), h('span', {}, h('b', {}, multi ? it.description : it.location), h('small', {}, `${multi ? `${it.location}, ` : ''}${fmt.num(it.quantity)} ${it.unit}`)), h('span', { class: 'stowitem__d' }, s.done >= 1 ? 'Handled' : s.done > 0 ? `${Math.round(s.done * 100)}% handled` : ''))); })));
  };
  const berthPlan = (call) => h('section', { class: 'sub', 'aria-label': 'Berth plan', ...x('ext:subPlan', 'Custom subsection') }, h('h3', {}, 'Berth plan'), h('div', { class: 'card' }, h('div', { class: 'card__scroll' }, FE.charts.timeline({ berths: PORT.berths.filter((b) => b.kind === PORT.berth(call.berth).kind), from: call.eta - 14, to: Math.max(call.etd + 14, call.eta + 34), focus: call.id, ghost: draft() ? call : null, open: (id) => id !== call.id && FE.app.open(id), tide: false, dense: true }))));
  const tide = (call) => {
    const win = FE.tideWindow(call);
    return h('section', { class: 'sub', 'aria-label': 'Tide', ...x('ext:subTide', 'Custom subsection') }, h('div', { class: 'sub__h' }, h('h3', {}, 'Tide during the stay'), ui.btn(O.tideTable ? 'View as chart' : 'View as table', () => { O.tideTable = !O.tideTable; op.render(); }, { kind: 'ghost', fk: 'tidetable' })), h('div', { class: 'card card__p' }, h('p', { class: 'say' }, win.need > 0 ? `${call.name} can come in from ${fmt.time(win.start)} to ${fmt.time(win.end)}, when the tide is above ${fmt.m(win.need)}. After that it has to be lighter, or wait for the next high water.` : `There is enough water at ${call.berth} at every tide.`), O.tideTable ? FE.charts.tideTable(call) : FE.charts.tide(call), !O.tideTable && h('ul', { class: 'legend' }, h('li', {}, h('i', { class: 'lg-line' }), 'Height of tide, in metres'), win.need > 0 && h('li', {}, h('i', { class: 'lg-ok' }), 'High enough'), h('li', {}, h('i', { class: 'lg-stay' }), 'At the berth'))));
  };
  const history = (call) => { const ic = { plan: 'calendar', berth: 'pin', issue: 'critical', move: 'wave', mail: 'mail' }; return h('div', { class: 'card card__p' }, h('ol', { class: 'hist' }, store.get(call.id).history.map((e) => h('li', { class: e.kind === 'issue' ? 'is-issue' : '' }, h('span', { class: 'hist__i' }, icon(ic[e.kind] || 'info')), h('div', {}, h('b', {}, e.title), e.text && h('p', {}, e.text), h('small', {}, `${e.by}, ${fmt.date(e.at)}`)))))); };

  op.sections = (call) => {
    const list = FE.model.facets.filter((f) => f.on).map((f) => ({ id: f.id, label: f.label, x: x(`facet:${f.id}`, 'UI.Facets'), body: () => {
      if (f.id === 'Cargo') return cargo(call);
      if (f.id === 'Services') return services(call);
      return [h('div', { class: 'card card__p forms' }, f.groups.map((g) => form(call, g))), f.id === 'Stay' && ext.on('subPlan') && berthPlan(call), f.id === 'Stay' && ext.on('subTide') && tide(call)];
    } }));
    const put = (anchor, before, item) => { const i = list.findIndex((s) => s.id === anchor); list.splice(i < 0 ? list.length : before ? i : i + 1, 0, item); };
    if (ext.on('secStowage')) put('Cargo', true, { id: 'stowage', label: 'Stowage plan', x: x('ext:secStowage', 'Custom section'), body: () => stowage(call) });
    if (ext.on('secTimeline')) put('Services', false, { id: 'history', label: 'History', x: x('ext:secTimeline', 'Custom section'), body: () => history(call) });
    return FE.adapt.arrange('section', list);
  };
  op.headerFacets = (call) => {
    const block = (label, body, cls = '') => [h('h3', { class: 'hf__l' }, label), h('div', { class: `hf__b ${cls}` }, body)];
    const make = { status: (l) => block(l, ui.status(call.status, FE.critOf[call.status], { big: true })), check: (l) => block(l, ui.status(FE.check(call).text, FE.check(call).crit, { big: true })), services: (l) => block(l, FE.charts.services(call, FE.model.servicesPoint)), keel: (l) => block(l, FE.charts.keel(call, { type: FE.model.keelChart })), fit: (l) => block(l, FE.charts.fit(call)),
      plan: (l) => block(l, h('dl', { class: 'hf__g' }, FE.model.groups.Plan.fields.map((p) => h('div', {}, h('dt', {}, `${FE.props[p].label}:`), h('dd', {}, FE.props[p].link ? ui.link(FE.text(call, p), (a) => ui.quickView(FE.props[p].link, call[FE.props[p].raw], a, call.id)) : FE.text(call, p)))))) };
    const list = FE.model.headerFacets.filter((f) => f.on).map((f) => ({ id: f.id, label: f.label, x: x(`hf:${f.id}`, f.target.split('/').pop().replace(/^@/, '').replace('#', ' #'), true), body: (l) => make[f.id](l) }));
    if (ext.on('hfHoist')) list.unshift({ id: 'flags', label: 'Signal code', x: x('ext:hfHoist', 'Custom header facet'), body: (l) => [h('h3', { class: 'hf__l' }, l), h('ul', { class: 'words' }, [...call.code].map((c) => h('li', {}, FE.raw(window.FLAGS.svg(c)), h('span', {}, word(c)))))] });
    return FE.adapt.arrange('header', list);
  };

  // Drawing ------------------------------------------------------------------------------------------
  const order = () => { const rows = FE.list.rows(['All', 'Attention'].includes(FE.L.tab) ? FE.L.tab : 'All').sort((a, b) => a.eta - b.eta).map((c) => c.id); return rows.includes(O.id) ? rows : store.calls.map((c) => c.id); };
  const title = (call) => {
    const d = draft(); const A = FE.model.identification; const layout = FE.app.layout; const gone = call.status === 'Departed'; const ids = order(); const at = ids.indexOf(call.id); const H = FE.model.headerInfo;
    const step = (n) => op.leave(() => FE.app.open(ids[at + n], true));
    const acts = [];
    if (ext.on('opToolbar')) acts.push(h('div', { class: 'xwrap tidenow', 'data-prio': '4', ...x('ext:opToolbar', 'Custom toolbar content') }, icon('wave'), h('span', {}, `Tide ${PORT.tide(0).toFixed(1)} m, ${PORT.tide(0.2) > PORT.tide(0) ? 'rising' : 'falling'}`)));
    if (!d) acts.push(ui.btn('Edit', op.edit, { kind: 'emph', fk: 'edit', attrs: { 'data-prio': '0' } }));
    const bound = [A.confirmBerth && ui.btn('Confirm berth', () => FE.act.confirm([call.id]), { fk: 'o:confirm', disabled: gone || call.confirmed, kind: 'ghost' }), A.reassignBerth && ui.btn('Reassign berth', () => FE.act.reassign(call.id), { fk: 'o:reassign', disabled: gone, kind: 'ghost' })].filter(Boolean);
    if (bound.length) acts.push(h('div', { class: 'xwrap', 'data-prio': '3', ...x('identification', 'UI.Identification') }, bound));
    if (ext.on('opAction') && !d) acts.push(h('div', { class: 'xwrap', 'data-prio': '6', ...x('ext:opAction', 'Custom action') }, ui.btn('Message agent', () => FE.act.message(call.id), { kind: 'ghost', fk: 'o:message' })));
    acts.push(ui.btn('', (e) => FE.act.share(e.currentTarget, call.id), { kind: 'ghost', iconName: 'share', title: 'Share', fk: 'o:share', attrs: { 'aria-haspopup': 'menu', 'data-prio': '5' } }));
    const nav = h('div', { class: 'pt__nav', 'data-pass': true }, ui.btn('', () => step(-1), { kind: 'ghost', iconName: 'up', title: 'Previous port call', disabled: at <= 0, fk: 'o:prev' }), ui.btn('', () => step(1), { kind: 'ghost', iconName: 'down', title: 'Next port call', disabled: at >= ids.length - 1, fk: 'o:next' }),
      layout !== 'one' && ui.btn('', () => FE.app.full(layout !== 'full'), { kind: 'ghost', iconName: layout === 'full' ? 'exitfull' : 'fullscreen', title: layout === 'full' ? 'Exit full screen' : 'Full screen', fk: 'o:full' }), layout !== 'one' && ui.btn('', () => op.leave(() => FE.app.close()), { kind: 'ghost', iconName: 'close', title: 'Close', fk: 'o:close' }));
    return h('header', { class: 'pt pt--op' }, layout !== 'two' && h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { class: 'link', href: '#', onclick: (e) => { e.preventDefault(); op.leave(() => FE.app.close()); } }, 'Port calls'), h('span', { 'aria-hidden': 'true' }, '/')),
      h('div', { class: 'pt__row' }, h('div', { class: 'pt__id', ...x('headerInfo', 'UI.HeaderInfo') }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, FE.raw(window.FLAGS.svg(call.code[0]))), h('div', {}, h('h1', { tabindex: '-1' }, FE.text(call, H.title)), h('p', {}, FE.text(call, H.description), d && h('span', { class: 'draft' }, 'Draft')))),
        ui.overflow(h('div', { class: 'pt__a', role: 'toolbar', 'aria-label': 'Port call actions' }, acts)), nav));
  };
  const strip = (call) => {
    const check = FE.check(call);
    if (!ext.on('opMessage') || O.msgClosed || draft() || !check.issues.length) return null;
    const crit = check.crit === 1 ? 'negative' : 'critical'; const issue = check.issues[0]; const other = issue.with && store.get(issue.with); const win = FE.tideWindow(call);
    return h('div', { class: `strip strip--${crit}`, role: 'status', ...x('ext:opMessage', 'Custom message') }, icon(FE.critIcon[crit]), h('p', {}, other ? [`${call.berth} is also planned for `, h('a', { class: 'link', href: `#${other.id}` }, other.name), `. They overlap for ${fmt.dur(Math.min(call.etd, other.etd) - Math.max(call.eta, other.eta))}. `, ui.link('Reassign berth', () => FE.act.reassign(call.id), { 'data-fk': 'strip:re' })] : issue.type === 'tide' ? `${issue.text}. High enough from ${fmt.time(win.start)} to ${fmt.time(win.end)}.` : `${issue.text}.`), ui.btn('', () => { O.msgClosed = true; op.render(); }, { kind: 'ghost', iconName: 'close', title: 'Close message' }));
  };
  const scrollTo = (id) => { const s = op.el.querySelector(`#sec-${id}`); if (!s) return; O.section = id; O.lock = performance.now() + 700; const top = s.offsetTop - op.el.querySelector('.pt').offsetHeight - op.el.querySelector('.anchors').offsetHeight + 1; op.el.scrollTo({ top, behavior: FE.reduced() ? 'auto' : 'smooth' }); mark(); };
  op.scrollTo = scrollTo;
  const mark = () => op.el.querySelectorAll('.anchors .tab').forEach((b) => b.setAttribute('aria-current', b.dataset.sec === O.section ? 'true' : 'false'));
  const spy = () => {
    if (O.lock > performance.now()) return; const el = op.el; const line = el.scrollTop + el.querySelector('.pt').offsetHeight + el.querySelector('.anchors').offsetHeight + 24; const secs = [...el.querySelectorAll('.sec')]; if (!secs.length) return;
    let cur = secs[0]; secs.forEach((s) => { if (s.offsetTop <= line) cur = s; }); if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4 && el.scrollTop > 0) cur = secs[secs.length - 1];
    const id = cur.id.slice(4); if (id !== O.section) { O.section = id; mark(); const b = el.querySelector(`.anchors [data-sec="${CSS.escape(id)}"]`); const bar = el.querySelector('.anchors__in'); if (b && bar) bar.scrollLeft = b.offsetLeft - bar.clientWidth / 2 + b.offsetWidth / 2; }
  };
  const reveal = () => { if (op.el.scrollTop > 8) { O.over = !O.over || !O.open; O.open = true; } else O.open = !O.open; op.render(); };
  const footer = () => {
    const d = draft(); if (!d) return null;
    const list = messages(); const errors = list.filter((m) => m.crit === 1).length;
    return h('footer', { class: 'foot', role: 'toolbar', 'aria-label': 'Draft' }, list.length > 0 && h('button', { type: 'button', class: `btn msgbtn msgbtn--${errors ? 'negative' : 'critical'}`, 'data-fk': 'msgbtn', 'aria-label': `${FE.plural(list.length, 'message')}, show`, onclick: showMessages }, icon(errors ? 'negative' : 'critical'), h('span', {}, list.length)), h('span', { class: 'foot__s', role: 'status' }, O.saved), h('span', { class: 'grow' }),
      ext.on('footerCheck') && h('div', { class: 'xwrap', ...x('ext:footerCheck', 'Custom footer action') }, ui.btn('Check plan', () => { const i = store.issues(d.data); ui.dialog({ title: 'Check plan', width: 440, state: i.length ? (i.some((q) => q.type !== 'tide') ? 'negative' : 'critical') : 'positive', body: i.length ? h('ul', { class: 'plainlist' }, i.map((q) => h('li', {}, q.text))) : h('p', {}, `No problems found. ${d.data.berth} is free and deep enough.`), buttons: [{ label: 'Close', kind: 'emph' }, i.some((q) => q.type === 'overlap') && { label: 'Reassign berth', run: (close) => { close(); FE.act.reassign(O.id); } }].filter(Boolean) }); }, { kind: 'ghost', fk: 'check' })),
      h('div', { class: 'xwrap', 'data-save': true }, ui.btn('Save', op.save, { kind: 'emph', fk: 'save' })), ui.btn('Discard draft', (e) => op.discard(e.currentTarget), { kind: 'ghost', fk: 'discard' }));
  };
  op.attach = (el) => {
    op.el = el; let last = 0;
    new ResizeObserver(() => { const w = el.clientWidth; if (w && Math.abs(w - last) > 2) { last = w; if (O.id && !el.closest('[data-moving]')) op.measure(); } }).observe(el);
    el.addEventListener('scroll', () => { if (!O.id) return; el.classList.toggle('is-scrolled', el.scrollTop > 8); if (O.over && !O.pinned && Math.abs(el.scrollTop - (O.at || 0)) > 40) { O.over = false; op.render(); } if (!O.over) O.at = el.scrollTop; spy(); }, { passive: true });
  };
  op.show = (id) => { if (O.id !== id) { Object.assign(O, { id, section: null, slot: null, msgClosed: false, over: false, rules: false, at: 0 }); op.fresh = true; } };
  op.measure = () => { const t = op.el.querySelector('.pt'); if (!t) return; op.el.style.setProperty('--title-h', `${t.offsetHeight}px`); const p = op.el.querySelector('.ph'); op.el.style.setProperty('--ph-h', `${p.offsetHeight}px`); op.el.style.setProperty('--stuck-h', `${O.pinned || O.over ? p.offsetHeight : 0}px`); op.el.classList.toggle('is-narrow', op.el.clientWidth < 640); op.el.classList.toggle('is-mid', op.el.clientWidth < 960); op.el.querySelectorAll('.pt__a').forEach((b) => b.refit && b.refit()); };
  op.render = () => {
    const el = op.el; if (!el || !O.id) return;
    const call = store.view(O.id);
    if (!call) { el.replaceChildren(h('div', { class: 'missing' }, h('h1', {}, 'This port call doesn\u2019t exist'), h('p', {}, `There is no port call ${O.id}. It may have been removed.`), ui.btn('Go to the list', () => FE.app.close(), { kind: 'emph' }))); return; }
    const secs = op.sections(call); if (!secs.some((s) => s.id === O.section)) O.section = secs[0] ? secs[0].id : null;
    FE.keepFocus(() => {
      const top = op.fresh ? 0 : el.scrollTop; op.fresh = false; ui.tip(); const bar = el.querySelector('.anchors__in'); const left = bar ? bar.scrollLeft : 0;
      const header = h('div', { class: `ph${O.open ? '' : ' is-closed'}${O.pinned || O.over ? ' is-stuck' : ''}` }, h('div', { class: 'ph__in' }, h('div', { class: 'ph__c' }, h('div', { class: 'hfs', ...x('headerFacets', 'UI.HeaderFacets') }, op.headerFacets(call).map((f) => h('section', { class: `hf hf--${f.id}`, ...f.x }, FE.adapt.handle('header', f), f.body(f.label)))))));
      const grip = h('div', { class: `grip${O.pinned || O.over ? ' is-stuck' : ''}` }, h('button', { type: 'button', class: 'grip__b', 'data-fk': 'o:grip', 'data-pass': true, 'aria-expanded': String(O.open), 'aria-label': O.open ? 'Collapse header' : 'Expand header', onclick: reveal }, icon(O.open ? 'up' : 'down')), O.open && h('button', { type: 'button', class: 'grip__b', 'data-fk': 'o:pin', 'data-pass': true, 'aria-pressed': String(O.pinned), 'aria-label': O.pinned ? 'Unpin header' : 'Pin header', onclick: () => { O.pinned = !O.pinned; O.over = false; op.render(); } }, icon('pin')));
      const anchors = h('nav', { class: 'anchors', 'aria-label': 'Sections' }, h('div', { class: 'anchors__in', ...x('facets', 'UI.Facets') }, secs.map((s) => h('button', { type: 'button', class: 'tab', 'data-sec': s.id, 'data-pass': true, 'data-fk': `sec:${s.id}`, 'aria-current': s.id === O.section ? 'true' : 'false', onclick: () => scrollTo(s.id) }, s.label))));
      el.replaceChildren(title(call), strip(call) || '', header, grip, anchors, h('div', { class: 'body body--op' }, secs.map((s) => h('section', { class: 'sec', id: `sec-${s.id}`, 'aria-label': s.label, ...s.x }, h('div', { class: 'sec__h' }, h('h2', {}, s.label), FE.adapt.handle('section', s)), s.body())), FE.adapt.add()), footer() || '');
      el.scrollTop = top; el.querySelector('.anchors__in').scrollLeft = left;
    });
    op.measure(); FE.emit('drawn', el);
  };
})();
