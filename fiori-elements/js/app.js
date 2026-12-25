// The frame: shell bar, routing, columns, theme, user menu and notifications.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, fmt, ui, store } = FE;
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const app = (FE.app = { route: { page: 'list', id: null }, layout: 'one', full: null, quiet: false });
  // Two columns need room. In X-ray one column leaves space for the labels.
  const edge = () => (FE.xray.on ? 1240 : 960);

  // Theme and density -----------------------------------------------------------------------
  const saved = (key, fallback) => { try { return localStorage.getItem(`velmere-fe-${key}`) || fallback; } catch (e) { return fallback; } };
  const keep = (key, value) => { try { localStorage.setItem(`velmere-fe-${key}`, value); } catch (e) { /* private window */ } };
  let theme = saved('theme', 'system'); let density = saved('density', matchMedia('(pointer: coarse)').matches ? 'cozy' : 'compact');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const paint = () => { root.dataset.theme = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme; root.dataset.density = density; };
  dark.addEventListener('change', paint); paint();
  app.setTheme = (t) => { theme = t; keep('theme', t); paint(); FE.xray.panel(); };

  // Routing. The address holds the open call, the layout and the saved view state. --------------
  const parse = () => { const [path, q] = decodeURIComponent(location.hash.slice(1)).split('?'); return { path, q: new URLSearchParams(q || '') }; };
  const write = (path, extra = {}) => {
    const q = new URLSearchParams(); const now = parse().q;
    const full = extra.layout !== undefined ? extra.layout : now.get('layout');
    if (path.startsWith('VM-') && full) q.set('layout', full);
    if (FE.ext.on('viewState') && FE.ext.on('toolbarTime') && FE.L.timeStyle === 'rel') q.set('times', 'rel');
    if (FE.xray.on) q.set('xray', '1');
    const s = q.toString(); return `#${path}${s ? `?${s}` : ''}`;
  };
  const go = (path, extra) => { const to = write(path, extra); if (to === (location.hash || '#')) app.apply(); else location.hash = to; };
  // Opening another call with unsaved changes asks first, as closing does.
  app.open = (id, sure) => { if (!sure && !app.quiet && app.route.id && app.route.id !== id) FE.op.leave(() => go(id)); else go(id); };
  app.close = () => go('', { layout: '' });
  app.duty = () => { if (FE.ext.on('dutyDesk')) go('duty', { layout: '' }); else ui.toast('The duty desk is switched off in Extensions'); };
  app.wantFull = (on) => go(app.route.id, { layout: on ? 'MidColumnFullScreen' : '' });
  // View state changes don't add a step to the back button.
  app.saveState = () => { const to = write(parse().path); if (to !== location.hash) history.replaceState(null, '', to === '#' ? location.pathname + location.search : to); };

  let share = Number(saved('split', 0.38)) || 0.38;
  const size = () => { const fcl = $('fcl'); fcl.style.setProperty('--begin', `${Math.round(share * 1000) / 10}%`); };
  app.apply = (first) => {
    const { path, q } = parse(); const stage = $('stage'); const before = { ...app.route, layout: app.layout };
    if (q.get('times') === 'rel' && FE.ext.on('viewState')) FE.L.timeStyle = 'rel';
    if (q.get('xray') === '1' && !FE.xray.on) FE.xray.set(true, { instant: true });
    const id = /^VM-\d+$/i.test(path) ? path.toUpperCase() : null; const page = id ? 'object' : path === 'duty' && FE.ext.on('dutyDesk') ? 'duty' : 'list';
    const wide = stage.clientWidth >= edge(); const full = q.get('layout') === 'MidColumnFullScreen';
    app.route = { page, id }; app.layout = page !== 'object' ? 'one' : !wide ? 'one' : full ? 'full' : 'two';
    app.wide = wide;
    if (page !== 'object') FE.adapt.stop();
    const show = page === 'duty' ? 'duty' : page === 'list' ? 'begin' : app.layout === 'two' ? 'two' : 'mid';
    const fcl = $('fcl'); const old = fcl.dataset.show; const animate = !first && old && old !== show && old !== 'duty' && show !== 'duty' && wide && !FE.reduced();
    const draw = () => { if (page === 'duty') FE.duty.render(); if (page === 'object') { FE.op.show(id); FE.op.render(); } if (page === 'list' || app.layout === 'two') FE.list.render(); };
    size();
    // Next to an open call the list shows its rows, not its filters.
    if (show === 'two' && old !== 'two') { app.wasOpen = FE.L.open; FE.L.open = false; } else if (show === 'begin' && old && old !== 'begin' && app.wasOpen) { FE.L.open = true; app.wasOpen = false; }
    if (animate) { fcl.dataset.moving = ''; fcl.dataset.show = show; if (page === 'object') { FE.op.show(id); FE.op.render(); } clearTimeout(app.timer); app.timer = setTimeout(() => { delete fcl.dataset.moving; draw(); }, 340); } else { fcl.dataset.show = show; draw(); }
    ['begin', 'mid', 'duty'].forEach((c) => { $(c).inert = !(show === c || (show === 'two' && c !== 'duty')); });
    $('sep').tabIndex = show === 'two' ? 0 : -1;
    const call = id && store.get(id); document.title = page === 'duty' ? 'Duty desk' : call ? `${call.name}, ${id}` : 'Manage Port Calls';
    shell();
    if (!app.quiet && (first || before.page !== page)) setTimeout(FE.xray.moved, first ? 60 : 450);
    if (!first && (before.page !== page || before.id !== id) && !app.quiet) {
      if (page === 'object' && app.layout !== 'two') { const t = FE.op.el.querySelector('h1'); if (t) t.focus({ preventScroll: true }); }
      if (page === 'duty') FE.duty.el.querySelector('h1').focus({ preventScroll: true });
      if (page === 'list' && before.id) setTimeout(() => { const r = FE.list.el.querySelector(`tr[data-id="${before.id}"]`); if (r) { FE.list.el.querySelectorAll('tr[data-id]').forEach((t) => { t.tabIndex = -1; }); r.tabIndex = 0; r.focus({ preventScroll: app.layout === 'two' }); } }, animate ? 360 : 0);
    }
  };
  FE.app.full = app.wantFull;

  // The line between the columns can be dragged, or moved with the arrow keys. ------------------
  const separator = () => {
    const sep = $('sep'); const fcl = $('fcl');
    const set = (v) => { share = Math.max(0.25, Math.min(0.65, v)); size(); sep.setAttribute('aria-valuenow', Math.round(share * 100)); };
    sep.addEventListener('pointerdown', (e) => { e.preventDefault(); sep.setPointerCapture(e.pointerId); fcl.dataset.dragging = ''; const box = fcl.getBoundingClientRect(); const move = (ev) => set((ev.clientX - box.left) / box.width); const up = () => { sep.removeEventListener('pointermove', move); delete fcl.dataset.dragging; keep('split', share); }; sep.addEventListener('pointermove', move); sep.addEventListener('pointerup', up, { once: true }); sep.addEventListener('pointercancel', up, { once: true }); });
    sep.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (d) { e.preventDefault(); set(share + d); keep('split', share); } });
    sep.addEventListener('dblclick', () => { set(0.38); keep('split', share); });
    set(share);
  };

  // Shell bar --------------------------------------------------------------------------------------
  const problems = () => store.calls.filter((c) => c.status !== 'Departed').flatMap((c) => {
    const i = store.issues(c)[0]; const out = [];
    if (i && i.type === 'overlap') { const o = store.get(i.with); if (c.eta < o.eta) out.push({ id: o.id, crit: 1, title: `${c.berth} is planned twice`, text: `${c.name} and ${o.name} overlap for ${fmt.dur(Math.min(c.etd, o.etd) - Math.max(c.eta, o.eta))}.` }); } else if (i && i.type === 'tide') { const w = FE.tideWindow(c); out.push({ id: c.id, crit: 2, title: `${c.name} waits for the tide`, text: `Can come in from ${fmt.time(w.start)} to ${fmt.time(w.end)}.` }); }
    if (c.status === 'Delayed') out.push({ id: c.id, crit: 2, title: `${c.name} is delayed`, text: `New arrival ${fmt.date(c.eta)}.` });
    return out;
  }).sort((a, b) => a.crit - b.crit);
  const bell = (anchor) => { const list = problems(); const ref = ui.popover(anchor, h('div', { class: 'msgs' }, h('h3', {}, 'Notifications'), list.length ? h('ul', {}, list.map((n) => h('li', {}, h('button', { type: 'button', class: `msg status--${FE.critName[n.crit]}`, onclick: () => { ref.close(); app.open(n.id); } }, icon(FE.critIcon[FE.critName[n.crit]]), h('span', {}, h('b', {}, n.title), h('small', {}, n.text)))))) : h('p', { class: 'pop__empty' }, 'Nothing needs your attention.')), { label: 'Notifications', width: 360, align: 'end' }); };
  const user = (anchor) => ui.menu(anchor, [
    { heading: 'Runa Vale, berth planning' }, FE.ext.on('adaptUi') && { icon: 'edit', label: 'Adapt UI', run: () => FE.adapt.start() }, { divider: true },
    { heading: 'Theme' }, ...[['system', 'Same as the device'], ['light', 'Morning Horizon, light'], ['dark', 'Evening Horizon, dark']].map(([k, label]) => ({ label, checked: theme === k, run: () => app.setTheme(k) })),
    { heading: 'Density' }, ...[['compact', 'Compact'], ['cozy', 'Cozy']].map(([k, label]) => ({ label, checked: density === k, run: () => { density = k; keep('density', k); paint(); FE.emit('data'); } })), { divider: true },
    { icon: 'wave', label: 'Open Harbour Live', run: () => { location.href = `../freestyle/index.html${app.route.id && store.get(app.route.id) ? `#${app.route.id}` : ''}`; } },
    { icon: 'reset', label: 'Reset demo data', run: () => { store.reset(); FE.adapt.changes = []; FE.L.msgClosed = false; FE.O.msgClosed = false; FE.emit('data'); ui.toast('The data is back to how it was'); } },
  ], { label: 'User menu' });
  const shell = () => {
    const id = app.route.id && store.get(app.route.id) ? app.route.id : null; const n = problems().length; const X = FE.xray;
    FE.keepFocus(() => $('shell').replaceChildren(
      h('a', { class: 'shell__home', href: '../index.html', title: 'Back to the start page', 'aria-label': 'Back to the start page' }, icon('left'), h('span', { class: 'shell__mark', 'aria-hidden': 'true' }, FE.raw('<svg viewBox="0 0 32 32" width="28" height="28"><path fill="#a6d5ec" d="M0 0h32v32H0z"/><path fill="#1546a0" d="M0 0h16v32H0z"/><path fill="#fff" d="M3 10h13v12H3z"/><path fill="#d3202f" d="M16 10c6 0 11 3 13 6-2 3-7 6-13 6z"/></svg>'))),
      h('div', { class: 'shell__t' }, h('span', { class: 'shell__app' }, 'Manage Port Calls'), h('span', { class: 'shell__port' }, 'Port of Velmere')), h('span', { class: 'grow' }),
      h('button', { type: 'button', class: `xswitch${X.on ? ' is-on' : ''}`, role: 'switch', 'aria-checked': String(X.on), 'data-fk': 'xray', 'aria-label': 'X-ray', title: 'Show which annotation or extension draws each part', onclick: () => X.set(!X.on) }, icon('xray'), h('span', { class: 'xswitch__l' }, 'X-ray'), h('span', { class: 'sw__track', 'aria-hidden': 'true' })),
      h('button', { type: 'button', class: `sbtn${X.tab === 'ext' && X.open ? ' is-on' : ''}`, 'data-fk': 'exts', 'aria-expanded': String(X.open && X.tab === 'ext'), title: 'Extensions', onclick: () => X.toggle('ext') }, icon('puzzle'), h('span', { class: 'sbtn__l' }, 'Extensions'), h('span', { class: 'sbtn__n' }, FE.ext.count())),
      h('a', { class: 'sbtn sbtn--live', href: `../freestyle/index.html${id ? `#${id}` : ''}`, title: id ? `Show ${store.get(id).name} in Harbour Live` : 'Open Harbour Live' }, icon('wave'), h('span', { class: 'sbtn__l' }, 'Harbour Live')),
      h('button', { type: 'button', class: 'sbtn', 'data-fk': 'bell', 'aria-haspopup': 'dialog', 'aria-label': `Notifications, ${n}`, title: 'Notifications', onclick: (e) => bell(e.currentTarget) }, icon('bell'), n > 0 && h('span', { class: 'sbtn__b' }, n)),
      h('button', { type: 'button', class: 'shell__me', 'data-fk': 'me', 'aria-haspopup': 'menu', 'aria-label': 'User menu, Runa Vale', title: 'Runa Vale', onclick: (e) => user(e.currentTarget) }, 'RV')));
  };
  app.shell = shell;

  // Everything that changes calls one of these. ------------------------------------------------------
  const visible = () => { if (app.route.page === 'duty') FE.duty.render(); else { if (app.route.page === 'list' || app.layout === 'two') FE.list.render(); if (app.route.page === 'object') FE.op.render(); } };
  app.draw = visible;
  FE.on('data', () => { visible(); shell(); });
  FE.on('model', () => { visible(); FE.xray.panel(); });
  FE.on('ext', () => { if (app.route.page === 'duty' && !FE.ext.on('dutyDesk')) { app.close(); return; } if (!FE.ext.on('adaptUi')) FE.adapt.stop(); app.saveState(); visible(); shell(); FE.xray.panel(); });

  document.addEventListener('DOMContentLoaded', () => {
    FE.list.attach($('begin')); FE.op.attach($('mid')); FE.duty.attach($('duty')); FE.xray.attach(); separator();
    let last = $('stage').clientWidth;
    new ResizeObserver(() => { const w = $('stage').clientWidth; const crossed = (w >= edge()) !== (last >= edge()); last = w; if (crossed && !FE.xray.busy) app.apply(true); }).observe($('stage'));
    addEventListener('hashchange', () => app.apply());
    app.apply(true);
    root.classList.add('ready');
  });
})();
