// Key user adaptation: rename, move and hide sections and header facets while the app runs.
// Changes are a list, applied on top of what the annotations say, so they can be undone.
(() => {
  'use strict';
  const FE = window.FE;
  const { h, ui } = FE;
  const A = (FE.adapt = { on: false, changes: [], undone: [] });
  const KINDS = { section: 'section', header: 'header field' };

  A.arrange = (kind, list) => {
    A.hidden = A.hidden || {}; A.hidden[kind] = [];
    if (!FE.ext.on('adaptUi')) return list;
    const out = list.map((i) => ({ ...i }));
    A.changes.filter((c) => c.kind === kind).forEach((c) => {
      const i = out.findIndex((o) => o.id === c.id); if (i < 0) return;
      if (c.type === 'rename') out[i].label = c.label;
      if (c.type === 'hide') out[i].gone = true;
      if (c.type === 'show') out[i].gone = false;
      if (c.type === 'move') { const shown = out.filter((o) => !o.gone); const at = shown.indexOf(out[i]) + c.by; const target = shown[at]; if (target) { const [item] = out.splice(i, 1); const t = out.indexOf(target); out.splice(c.by > 0 ? t + 1 : t, 0, item); } }
    });
    A.hidden[kind] = out.filter((o) => o.gone);
    const shown = out.filter((o) => !o.gone); A.shown = { ...(A.shown || {}), [kind]: shown.map((s) => s.id) };
    return shown;
  };
  const push = (c) => { A.changes.push(c); A.undone = []; FE.op.render(); bar(); };
  const rename = (kind, item) => {
    const input = h('input', { class: 'fld__in', id: 'ad-name', value: item.label, maxlength: 40 });
    ui.dialog({ title: `Rename ${KINDS[kind]}`, width: 400, body: h('div', { class: 'formgrid' }, h('label', { for: 'ad-name' }, h('span', {}, 'Name'), h('span', { class: 'fld' }, input))), buttons: [{ label: 'Rename', kind: 'emph', run: (close) => { const label = input.value.trim(); if (!label) { input.focus(); return; } close(); push({ kind, id: item.id, type: 'rename', label }); } }, { label: 'Cancel' }] });
  };
  A.handle = (kind, item) => {
    if (!A.on) return null;
    const ids = A.shown[kind]; const at = ids.indexOf(item.id); const side = kind === 'header';
    const b = (title, icon, run, off, key) => ui.btn('', run, { kind: 'ad', iconName: icon, title: `${title} ${item.label}`, disabled: off, fk: `ad:${kind}:${item.id}:${key}` });
    return h('div', { class: 'ad', 'data-pass': true, role: 'group', 'aria-label': `Adapt ${item.label}` }, b('Rename', 'edit', () => rename(kind, item), false, 'n'), b(side ? 'Move left' : 'Move up', side ? 'left' : 'up', () => push({ kind, id: item.id, type: 'move', by: -1 }), at === 0, 'u'), b(side ? 'Move right' : 'Move down', side ? 'right' : 'down', () => push({ kind, id: item.id, type: 'move', by: 1 }), at === ids.length - 1, 'd'), b('Hide', 'eyeoff', () => push({ kind, id: item.id, type: 'hide' }), ids.length < 2, 'h'));
  };
  A.add = () => {
    if (!A.on) return null;
    const gone = Object.entries(A.hidden).flatMap(([kind, l]) => l.map((i) => ({ kind, i })));
    if (!gone.length) return null;
    return h('div', { class: 'ad__add', 'data-pass': true }, h('p', {}, 'Hidden for everyone'), gone.map(({ kind, i }) => ui.btn(`Add ${i.label}`, () => push({ kind, id: i.id, type: 'show' }), { iconName: 'plus', kind: 'ghost', fk: `add:${i.id}` })));
  };
  const bar = () => {
    const host = document.getElementById('adaptbar'); host.hidden = !A.on; if (!A.on) { host.replaceChildren(); return; }
    FE.keepFocus(() => host.replaceChildren(h('p', {}, h('b', {}, 'Adapting the UI'), h('span', {}, ' Rename, move or hide sections and header fields. Everyone who uses the app gets your changes.')),
      ui.btn('Undo', () => { A.undone.push(A.changes.pop()); FE.op.render(); bar(); }, { kind: 'ghost', disabled: !A.changes.length, fk: 'ad:undo' }), ui.btn('Redo', () => { A.changes.push(A.undone.pop()); FE.op.render(); bar(); }, { kind: 'ghost', disabled: !A.undone.length, fk: 'ad:redo' }),
      ui.btn('Reset', () => { A.changes = []; A.undone = []; FE.op.render(); bar(); }, { kind: 'ghost', disabled: !A.changes.length, fk: 'ad:reset' }), ui.btn('Save and exit', () => { A.stop(); ui.toast(A.changes.length ? `${FE.plural(A.changes.length, 'change')} saved for everyone` : 'Nothing was changed'); }, { kind: 'emph', fk: 'ad:exit' })));
  };
  A.start = () => { A.on = true; if (!FE.app.route.id) FE.app.open('VM-2412'); bar(); FE.op.render(); };
  A.stop = () => { if (!A.on) return; A.on = false; bar(); FE.op.render(); };
})();
