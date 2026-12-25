// Small helpers every other file uses: DOM building, icons, dates and numbers.
(() => {
  'use strict';
  const FE = (window.FE = {});
  const PORT = window.PORT;

  // h('button', { class: 'btn', onclick: fn, 'data-x': 'a' }, 'text', node, [nodes])
  // Children that are strings become text nodes, so data is never parsed as HTML.
  FE.h = (tag, props, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (key === 'style' && typeof value === 'object') Object.entries(value).forEach(([k, v]) => el.style.setProperty(k, v));
      else if (key === 'value' && 'value' in el) el.value = value;
      else if (key === 'checked') el.checked = value;
      else el.setAttribute(key, value === true ? '' : value);
    });
    FE.add(el, kids);
    return el;
  };
  FE.add = (el, kids) => {
    kids.flat(Infinity).forEach((kid) => {
      if (kid === null || kid === undefined || kid === false) return;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    });
    return el;
  };
  FE.esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // For markup written in this project only (SVG drawings and flags).
  FE.raw = (markup) => {
    const holder = document.createElement('template');
    holder.innerHTML = markup.trim();
    return holder.content.firstElementChild;
  };
  let counter = 0;
  FE.uid = (prefix = 'u') => `${prefix}${(counter += 1)}`;
  FE.clone = (value) => JSON.parse(JSON.stringify(value));
  FE.reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  FE.phone = () => matchMedia('(max-width: 599px)').matches;
  FE.plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;

  // Icons: 20 by 20, drawn as strokes.
  const I = {
    home: '<path d="M3 9.5 10 3.5l7 6M5 8.3V16h3.6v-4.2h2.8V16H15V8.3"/>',
    back: '<path d="M12.5 4.5 7 10l5.5 5.5"/>',
    search: '<circle cx="8.8" cy="8.8" r="4.8"/><path d="m12.4 12.4 4.1 4.1"/>',
    close: '<path d="m5 5 10 10M15 5 5 15"/>',
    down: '<path d="m5 7.8 5 5 5-5"/>', up: '<path d="m5 12.2 5-5 5 5"/>',
    right: '<path d="m7.8 5 5 5-5 5"/>', left: '<path d="m12.2 5-5 5 5 5"/>',
    arrowup: '<path d="M10 16V4.5M5.5 9 10 4.5 14.5 9"/>', arrowdown: '<path d="M10 4v11.5M5.5 11l4.5 4.5 4.5-4.5"/>',
    pin: '<path d="M7.3 3.5h5.4l-.6 5 2.4 2.6H5.5l2.4-2.6zM10 11.1v5.4"/>',
    gear: '<circle cx="10" cy="10" r="2.4"/><path d="M10 3v2.2M10 14.8V17M3 10h2.2M14.8 10H17M5.05 5.05l1.55 1.55M13.4 13.4l1.55 1.55M14.95 5.05 13.4 6.6M6.6 13.4l-1.55 1.55"/>',
    filter: '<path d="M3.5 5h13l-5 5.8V16l-3-1.6v-3.6z"/>',
    barchart: '<path d="M4 16V9.5M8 16V4.5M12 16v-8M16 16v-4.5"/>',
    table: '<rect x="3.5" y="4" width="13" height="12" rx="1.5"/><path d="M3.5 8h13M3.5 12h13M8.5 8v8"/>',
    both: '<path d="M4.5 8.5V6M8 8.5v-5M11.5 8.5V5M15 8.5v-3M3.5 11.5h13M3.5 14h13M3.5 16.5h13"/>',
    share: '<path d="M8 6H5.2A1.7 1.7 0 0 0 3.5 7.700v6.600A1.700 1.700 0 0 0 5.200 16h7.600a1.700 1.700 0 0 0 1.700-1.700V12M8.500 11.500c.300-3 2.200-4.700 5.500-4.700h2.500M13.500 3.800l3 3-3 3"/>',
    download: '<path d="M10 3.500v8.500M6.300 8.600 10 12.300l3.700-3.700M4 15.500h12"/>',
    fullscreen: '<path d="M11.800 4H16v4.200M8.200 16H4v-4.200M16 4l-4.800 4.800M4 16l4.800-4.800"/>',
    exitfull: '<path d="M11.400 4.400v4.200h4.200M8.600 15.600v-4.200H4.400M11.400 8.600 16 4M8.600 11.400 4 16"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="4.800" cy="10" r="1.500"/><circle cx="10" cy="10" r="1.500"/><circle cx="15.200" cy="10" r="1.500"/></g>',
    bell: '<path d="M5.500 13.500V9a4.500 4.500 0 0 1 9 0v4.500l1.300 1.300H4.200zM8.500 16.800h3"/>',
    good: '<circle cx="10" cy="10" r="6.700"/><path d="m7 10.200 2.100 2.100 4-4.400"/>',
    critical: '<path d="M10 3.600 17 16H3z"/><path d="M10 8.300v3.600M10 13.900v.1"/>',
    negative: '<path d="M7.300 3.500h5.400l3.800 3.800v5.400l-3.800 3.800H7.300l-3.800-3.800V7.300z"/><path d="M10 6.800v4M10 13.100v.1"/>',
    info: '<circle cx="10" cy="10" r="6.700"/><path d="M10 9.200v4M10 6.700v.1"/>',
    neutral: '<path d="m10 3.700 6.300 6.300-6.300 6.300L3.700 10z"/>',
    valuehelp: '<rect x="3.500" y="3.500" width="9" height="9" rx="1.200"/><path d="M15 7.500h1.500v9h-9V15"/>',
    calendar: '<rect x="3.500" y="4.800" width="13" height="11.700" rx="1.500"/><path d="M3.500 8.500h13M7 3.200v3M13 3.200v3"/>',
    plus: '<path d="M10 4.500v11M4.500 10h11"/>', check: '<path d="m4.500 10.500 3.700 3.700 7.500-8.200"/>',
    trash: '<path d="M4 6h12M8 6V4h4v2M5.500 6l.700 10.500h7.600L14.500 6M8.500 9v4.500M11.500 9v4.500"/>',
    phone: '<path d="M4.200 4.500h3l1.300 3.400L7 9.300a9 9 0 0 0 3.800 3.800l1.400-1.500 3.300 1.300v3c-6.300.500-11.800-5-11.300-11.400z"/>',
    mail: '<rect x="3" y="5" width="14" height="10.500" rx="1.500"/><path d="m3.500 6 6.500 5 6.500-5"/>',
    copy: '<rect x="6.500" y="6.500" width="10" height="10" rx="1.500"/><path d="M13.500 6.500v-3h-10v10h3"/>',
    xray: '<path d="m10 3.200 7 3.700-7 3.700-7-3.700zM3 10.300l7 3.700 7-3.700M3 13.700l7 3.700 7-3.700"/>',
    puzzle: '<path d="M8 4.900a1.900 1.900 0 1 1 3.800 0V6h3.700v3.700h-1a1.900 1.900 0 1 0 0 3.800h1V17H4.500V6H8z"/>',
    block: '<path d="M3.500 6.500 10 3.300l6.500 3.200v7L10 16.700l-6.500-3.200zM3.500 6.500 10 9.800l6.500-3.300M10 9.800v6.900"/>',
    at: '<circle cx="10" cy="10" r="2.900"/><path d="M12.900 7v4.200c0 2.300 3.600 2.200 3.600-1.300A6.500 6.500 0 1 0 13.800 15"/>',
    hook: '<path d="M10 3.200v8.300a3.300 3.300 0 1 1-6.500-.8l1.800 1.600M10 3.200H7.800M10 3.200h2.200"/>',
    reset: '<path d="M4.500 8.200a6 6 0 1 1-.2 3.800M4.200 4.200v4.200h4.200"/>',
    grip: '<g fill="currentColor" stroke="none"><circle cx="7.500" cy="5" r="1.300"/><circle cx="12.500" cy="5" r="1.300"/><circle cx="7.500" cy="10" r="1.300"/><circle cx="12.500" cy="10" r="1.300"/><circle cx="7.500" cy="15" r="1.300"/><circle cx="12.500" cy="15" r="1.300"/></g>',
    edit: '<path d="m4 16 .900-3.700L13 4.200l2.800 2.800-8.100 8.100zM11.500 5.700l2.800 2.800"/>',
    eyeoff: '<path d="M3 10s2.500-4.700 7-4.700S17 10 17 10s-2.500 4.700-7 4.700S3 10 3 10zM4 4l12 12"/>',
    external: '<path d="M11.500 4H16v4.500M16 4l-6.500 6.500M13.500 11.500V16H4V6.500h4.500"/>',
    clock: '<circle cx="10" cy="10" r="6.700"/><path d="M10 6v4.200l2.800 1.700"/>',
    wave: '<path d="M2.500 8c1.900 0 1.900 1.800 3.700 1.800S8.100 8 10 8s1.900 1.800 3.700 1.800S15.600 8 17.500 8M2.500 12.500c1.900 0 1.900 1.800 3.700 1.800s1.900-1.800 3.800-1.800 1.900 1.800 3.700 1.800 1.900-1.800 3.800-1.800"/>',
    sun: '<circle cx="10" cy="10" r="3.200"/><path d="M10 3v1.800M10 15.200V17M3 10h1.800M15.200 10H17M5 5l1.300 1.300M13.700 13.700 15 15M15 5l-1.300 1.300M6.300 13.700 5 15"/>',
  };
  FE.icons = I;
  FE.iconMarkup = (name) => `<svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || ''}</svg>`;
  FE.icon = (name) => FE.raw(FE.iconMarkup(name));

  // Numbers and dates. Times in the data are hours from PORT.now.
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const two = (n) => String(n).padStart(2, '0');
  const fmt = (FE.fmt = {
    num: (n, digits = 0) => Number(n).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    m: (n) => `${n < 0 ? '\u2212' : ''}${Math.abs(n).toFixed(1)} m`,
    time: (h) => { const d = PORT.at(h); return `${two(d.getHours())}:${two(d.getMinutes())}`; },
    day: (h) => { const d = PORT.at(h); return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`; },
    weekday: (h) => days[PORT.at(h).getDay()],
    date: (h) => `${fmt.day(h)}, ${fmt.time(h)}`,
    dur: (h) => { const total = Math.round(h * 60); const hh = Math.floor(total / 60); const mm = total % 60; return `${hh} h${mm ? ` ${mm} min` : ''}`; },
    rel: (h) => (Math.abs(h) < 0.02 ? 'now' : h > 0 ? `in ${fmt.dur(h)}` : `${fmt.dur(-h)} ago`),
    input: (h) => { const d = PORT.at(h); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`; },
    fromInput: (text) => { const t = new Date(text).getTime(); return Number.isNaN(t) ? null : (t - PORT.now.getTime()) / 3600000; },
    iso: (h) => fmt.input(h).slice(0, 10),
  });

  // Runs `draw` (which replaces part of the page) and puts keyboard focus back
  // on the control with the same data-fk afterwards.
  FE.keepFocus = (draw) => {
    const active = document.activeElement;
    const key = active && active.closest ? (active.dataset.fk || null) : null;
    const range = key && 'selectionStart' in active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
    draw();
    if (!key) return;
    const next = document.querySelector(`[data-fk="${CSS.escape(key)}"]`);
    if (!next || next === document.activeElement) return;
    next.focus({ preventScroll: true });
    if (range && 'setSelectionRange' in next) { try { next.setSelectionRange(...range); } catch (e) { /* not a text field */ } }
  };

  // Runs after the current click or Tab has finished. Drawing during a change event would
  // replace the very button the pointer is on, and the click would get lost.
  let down = false; const waiting = [];
  const flush = () => { while (waiting.length) waiting.shift()(); };
  if (window.addEventListener && document.addEventListener) {
    document.addEventListener('pointerdown', () => { down = true; }, true);
    ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, () => { down = false; setTimeout(flush, 0); }, true));
  }
  FE.soon = (fn) => { waiting.push(fn); if (!down) setTimeout(flush, 0); };

  const listeners = {};
  FE.on = (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); };
  FE.emit = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));

  // Marks a part of the screen for X-ray: which rule or extension draws it, and the label it gets.
  // `sub` regions sit inside another one and only show their label when pointed at or chosen.
  FE.x = (id, label, sub) => ({ 'data-x': id, 'data-xl': label, 'data-xs': sub ? 'sub' : null });
})();
