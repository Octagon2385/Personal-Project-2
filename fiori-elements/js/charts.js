// Charts and drawings, all plain SVG or HTML. Times are hours from now.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, esc, fmt, ui } = FE;
  const charts = (FE.charts = {});
  const r1 = (n) => Math.round(n * 10) / 10;

  // Draws again whenever the container changes width.
  charts.mount = (cls, draw, attrs = {}) => {
    const el = h('div', { class: `chart ${cls}`, ...attrs });
    let last = 0;
    new ResizeObserver(() => { const w = Math.round(el.clientWidth); if (w && Math.abs(w - last) > 1) { last = w; draw(el, w); } }).observe(el);
    return el;
  };
  const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join('');
  const samples = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

  // Micro charts -------------------------------------------------------------
  charts.keel = (call, { w = 168, height = 44, type = 'Area', labels = true } = {}) => {
    const id = FE.uid('k');
    const pts = samples(call.eta, call.etd, 48).map((t) => [t, FE.clearance(call, t)]);
    const lo = Math.min(0, ...pts.map((p) => p[1])); const hi = Math.max(1.5, ...pts.map((p) => p[1]));
    const x = (t) => ((t - call.eta) / (call.etd - call.eta)) * w;
    const y = (v) => height - 3 - ((v - lo) / (hi - lo)) * (height - 6);
    const low = FE.lowest(call);
    const top = line(pts.map(([t, v]) => [x(t), y(v)]));
    const area = `${top}L${w} ${y(lo)}L0 ${y(lo)}Z`;
    const bands = [['positive', PORT.KEEL, hi + 9], ['critical', 0, PORT.KEEL], ['negative', lo - 9, 0]];
    let marks;
    if (type === 'Column') {
      const n = 14; const step = w / n;
      marks = samples(call.eta, call.etd, n - 1).map((t, i) => { const v = FE.clearance(call, t); const b = v < 0 ? 'negative' : v < PORT.KEEL ? 'critical' : 'positive'; return `<rect class="mk mk--${b}" x="${r1(i * step + 1)}" y="${r1(Math.min(y(v), y(0)))}" width="${r1(step - 2)}" height="${r1(Math.max(1.5, Math.abs(y(v) - y(0))))}" rx="1"/>`; }).join('');
    } else {
      marks = bands.map(([name, a, b], i) => `<clipPath id="${id}${i}"><rect x="-2" y="${r1(y(b))}" width="${w + 4}" height="${r1(Math.max(0, y(a) - y(b)))}"/></clipPath>
        <g clip-path="url(#${id}${i})">${type === 'Area' ? `<path class="mk-area mk--${name}" d="${area}"/>` : ''}<path class="mk-line mk--${name}" d="${top}"/></g>`).join('');
    }
    return h('div', { class: 'micro', role: 'img', 'aria-label': `Water under the keel during the stay. Lowest ${fmt.m(low.value)} at ${fmt.date(low.at)}. At least ${fmt.m(PORT.KEEL)} is needed.` },
      FE.raw(`<svg viewBox="0 0 ${w} ${height}" width="${w}" height="${height}" class="micro__svg"><line class="ref" x1="0" x2="${w}" y1="${r1(y(PORT.KEEL))}" y2="${r1(y(PORT.KEEL))}"/>${marks}<circle class="mk-dot mk--${low.value < 0 ? 'negative' : low.value < PORT.KEEL ? 'critical' : 'positive'}" cx="${r1(x(low.at))}" cy="${r1(y(low.value))}" r="4"/></svg>`),
      labels && h('div', { class: 'micro__l' }, h('span', {}, `Lowest ${fmt.m(low.value)}`), h('span', {}, `${fmt.weekday(low.at)} ${fmt.time(low.at)}`)));
  };
  charts.fit = (call) => {
    const b = PORT.berth(call.berth); const max = Math.max(b.length, call.length) * 1.06;
    return h('div', { class: 'micro', role: 'img', 'aria-label': `Vessel ${call.length} m, berth ${b.length} m` },
      h('div', { class: 'bullet' }, h('i', { class: 'bullet__bar', style: { width: `${(call.length / max) * 100}%` } }), h('i', { class: 'bullet__goal', style: { left: `${(b.length / max) * 100}%` } })),
      h('div', { class: 'micro__l' }, h('span', {}, `${call.length} m vessel`), h('span', {}, `${b.length} m berth`)));
  };
  charts.services = (call, { viz = 'Progress', crit = true, compact } = {}) => {
    const { ready, total } = FE.ready(call);
    const c = crit ? FE.critName[ready === total ? 3 : 2] : 'neutral';
    if (viz === 'Rating') return h('span', { class: 'rating', role: 'img', 'aria-label': `${ready} of ${total}` }, Array.from({ length: total }, (_, i) => FE.raw(`<svg viewBox="0 0 20 20" class="ic${i < ready ? ' on' : ''}"><path d="m10 2.800 2.200 4.700 5.100.600-3.800 3.500 1 5.100L10 14.200l-4.500 2.500 1-5.100-3.800-3.500 5.100-.600z"/></svg>`)));
    if (viz === 'Number') return h('span', { class: `keyval status--${c}${compact ? ' keyval--s' : ''}` }, `${ready}`, h('small', {}, ` of ${total}`));
    return h('span', { class: `prog prog--${c}`, role: 'img', 'aria-label': `${ready} of ${total} services ready` }, h('i', { style: { width: `${(ready / total) * 100}%` } }), h('b', {}, `${ready} of ${total}`));
  };
  // Custom column: the stay as a bar on a 72-hour strip, over the tide.
  const FROM = -12; const TO = 60;
  const X = (t) => ((t - FROM) / (TO - FROM)) * 100;
  const strip = samples(FROM, TO, 60).map((t) => [X(t) * 1.5, 24 - ((PORT.tide(t) - 0.3) / 2.8) * 15]);
  charts.stay = (call) => {
    const win = FE.tideWindow(call);
    const check = FE.check(call);
    const a = Math.max(0, X(call.eta)); const b = Math.min(100, X(call.etd));
    const clash = check.issues.filter((i) => i.type === 'overlap').map((i) => { const o = FE.store.get(i.with); return [Math.max(call.eta, o.eta), Math.min(call.etd, o.etd)]; });
    const say = `${fmt.dur(call.etd - call.eta)} alongside. ${win.need > 0 ? `Tide is high enough from ${fmt.time(win.start)} to ${fmt.time(win.end)}.` : 'Enough water at every tide.'}`;
    return ui.withTip(h('div', { class: 'stay', role: 'img', 'aria-label': say }, FE.raw(`<svg viewBox="0 0 150 30" preserveAspectRatio="none"><path class="stay__sea" d="${line(strip)}L150 30L0 30Z"/>
      ${win.need > 0 && win.start !== null ? `<rect class="stay__win" x="${r1(X(win.start) * 1.5)}" y="7" width="${r1((X(win.end) - X(win.start)) * 1.5)}" height="23"/>` : ''}
      <line class="stay__now" x1="${X(0) * 1.5}" x2="${X(0) * 1.5}" y1="0" y2="30"/></svg>`),
    h('i', { class: `stay__bar crit--${FE.critName[check.crit]}`, style: { left: `${a}%`, width: `${Math.max(2, b - a)}%` } }),
    clash.map(([s, e]) => h('i', { class: 'stay__clash', style: { left: `${X(s)}%`, width: `${X(e) - X(s)}%` } }))), [fmt.dur(call.etd - call.eta), win.need > 0 ? `Tide window ${fmt.time(win.start)} to ${fmt.time(win.end)}` : 'Enough water at every tide']);
  };

  // Visual filters ------------------------------------------------------------
  charts.filterBars = (items, picked, toggle, { fk }) => {
    const max = Math.max(1, ...items.map((i) => i.n));
    return h('div', { class: 'vf__bars', role: 'group' }, items.map((i) => h('button', {
      type: 'button', class: `vf__row${picked.length && !picked.includes(i.key) ? ' dim' : ''}`, 'aria-pressed': String(picked.includes(i.key)), 'data-fk': `${fk}:${i.key}`,
      onclick: () => toggle(i.key), 'aria-label': `${i.text}, ${FE.plural(i.n, 'port call')}`,
    }, h('span', { class: 'vf__t' }, i.text), h('span', { class: 'vf__track' }, h('i', { style: { width: `${(i.n / max) * 100}%` } })), h('span', { class: 'vf__n' }, i.n))));
  };
  charts.filterLine = (items, picked, toggle, { fk }) => {
    const max = Math.max(1, ...items.map((i) => i.n)); const W = 220; const H = 84;
    const x = (i) => 26 + (i * (W - 52)) / Math.max(1, items.length - 1); const y = (n) => H - 14 - (n / max) * (H - 34);
    return h('div', { class: 'vf__line' }, FE.raw(`<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><line class="grid" x1="0" x2="${W}" y1="${H - 14}" y2="${H - 14}"/><path class="series" d="${line(items.map((it, i) => [x(i), y(it.n)]))}"/></svg>`),
      items.map((it, i) => h('button', { type: 'button', class: `vf__pt${picked === it.key ? ' on' : ''}`, 'aria-pressed': String(picked === it.key), 'data-fk': `${fk}:${it.key}`, 'aria-label': `${it.text}, ${FE.plural(it.n, 'port call')}`, onclick: () => toggle(it.key), style: { left: `${(x(i) / W) * 100}%`, top: `${(y(it.n) / H) * 100}%` } }, h('b', {}, it.n))),
      h('div', { class: 'vf__x' }, items.map((it, i) => h('span', { style: { left: `${(x(i) / W) * 100}%` } }, it.text))));
  };

  // The analytical chart ------------------------------------------------------
  const nice = (max) => { const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => max / s <= 5) || 500; return { step, top: Math.ceil(max / step) * step }; };
  charts.main = ({ type, rows, picked, toggle, unit, label }) => charts.mount('mainchart', (el, w) => {
    const { step, top } = nice(Math.max(1, ...rows.map((r) => r.value)));
    const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
    const parts = []; const hits = [];
    const dim = (k) => (picked && picked.length && !picked.includes(k) ? ' dim' : '');
    let H;
    if (type === 'Bar') {
      const left = Math.min(150, w * 0.32); const rowH = 34; H = rows.length * rowH + 30;
      const x = (v) => left + (v / top) * (w - left - 56);
      ticks.forEach((t) => parts.push(`<line class="grid" x1="${r1(x(t))}" x2="${r1(x(t))}" y1="4" y2="${H - 24}"/><text class="tick" x="${r1(x(t))}" y="${H - 8}" text-anchor="middle">${t}</text>`));
      rows.forEach((r, i) => {
        const y = 4 + i * rowH + 7; const e = x(r.value);
        parts.push(`<text class="cat" x="${left - 10}" y="${y + 14}" text-anchor="end">${esc(r.text)}</text><path class="bar${dim(r.key)}" d="M${left} ${y}H${r1(Math.max(left, e - 4))}q4 0 4 4v12q0 4-4 4H${left}Z"/><text class="val" x="${r1(e + 8)}" y="${y + 14}">${fmt.num(r.value)}</text>`);
        hits.push([r, 0, y - 6, w, rowH]);
      });
    } else {
      H = 262; const left = 38; const slot = (w - left - 6) / rows.length; const bw = Math.min(24, slot * 0.6);
      const y = (v) => 14 + (1 - v / top) * (H - 58);
      ticks.forEach((t) => parts.push(`<line class="grid" x1="${left}" x2="${w}" y1="${r1(y(t))}" y2="${r1(y(t))}"/><text class="tick" x="${left - 8}" y="${r1(y(t) + 4)}" text-anchor="end">${t}</text>`));
      rows.forEach((r, i) => {
        const cx = left + slot * (i + 0.5); const a = cx - bw / 2; const yt = y(r.value); const y0 = y(0);
        const words = slot < 84 && r.text.length * 7 > slot ? r.text.split(' ') : [r.text];
        parts.push(`<path class="bar${dim(r.key)}" d="M${r1(a)} ${y0}V${r1(Math.min(y0, yt + 4))}q0-4 4-4h${r1(bw - 8)}q4 0 4 4V${y0}Z"/><text class="val" x="${r1(cx)}" y="${r1(yt - 6)}" text-anchor="middle">${fmt.num(r.value)}</text>${words.slice(0, 2).map((t, k) => `<text class="cat" x="${r1(cx)}" y="${H - 26 + k * 14}" text-anchor="middle">${esc(slot < 60 && t.length > 8 ? `${t.slice(0, 7)}\u2026` : t)}</text>`).join('')}`);
        hits.push([r, a - (slot - bw) / 2, 6, slot, H - 10]);
      });
    }
    const svg = FE.raw(`<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" aria-hidden="true">${parts.join('')}</svg>`);
    const layer = h('div', { class: 'hits', role: 'group', 'aria-label': label }, hits.map(([r, x, y, ww, hh]) => ui.withTip(h('button', {
      type: 'button', class: 'hit', 'aria-pressed': String(!!picked && picked.includes(r.key)), 'data-fk': `mainchart:${r.key}`, 'aria-label': `${r.text}: ${fmt.num(r.value)} ${unit}`,
      onclick: () => toggle(r.key), style: { left: `${x}px`, top: `${y}px`, width: `${ww}px`, height: `${hh}px` },
    }), [`${fmt.num(r.value)} ${unit}`, r.text])));
    el.replaceChildren(svg, layer);
  });

  // Berth timeline ------------------------------------------------------------
  charts.timeline = ({ berths = PORT.berths, from = FROM, to = TO, focus, ghost, open, tide = true, dense }) => {
    const span = to - from; const P = (t) => `${((t - from) / span) * 100}%`;
    const clampW = (a, b) => `${((Math.min(b, to) - Math.max(a, from)) / span) * 100}%`;
    const every = dense || FE.phone() ? 12 : 6;
    const first = Math.ceil((from + 6 + 40 / 60) / every) * every - 6 - 40 / 60; // ticks on the clock's 0, 6, 12 and 18
    const ticks = []; for (let t = first; t < to; t += every) ticks.push(t);
    const isMid = (t) => PORT.at(t + 0.01).getHours() === 0;
    const grid = () => ticks.map((t) => h('i', { class: `tl__tick${isMid(t) ? ' mid' : ''}`, style: { left: P(t) } }));
    const now = () => h('i', { class: 'tl__now', style: { left: P(0) } });
    const rows = berths.map((b) => {
      const calls = FE.store.calls.filter((c) => c.berth === b.id && c.etd > from && c.eta < to && !(ghost && c.id === ghost.id)).sort((x, y) => x.eta - y.eta);
      const list = ghost && ghost.berth === b.id ? [...calls, { ...ghost, ghost: true }] : calls;
      const bars = list.map((c) => {
        // Where an earlier stay overlaps this one, the name starts after the overlap.
        const before = c.status === 'Departed' ? null : list.find((o) => o !== c && o.status !== 'Departed' && o.eta < c.eta && o.etd > c.eta);
        const over = before ? Math.min(before.etd, c.etd) - Math.max(c.eta, from) : 0; const hidden = over < (c.etd - c.eta) * 0.6 ? over : 0;
        const crit = c.ghost ? 'ghost' : c.status === 'Departed' ? 'closed' : FE.critName[FE.check(c).crit];
        const say = `${c.name}, ${b.id}, ${fmt.date(c.eta)} to ${fmt.date(c.etd)}, ${FE.check(c).text}`;
        return ui.withTip(h(open && !c.ghost ? 'button' : 'div', {
          class: `tl__bar crit--${crit}${focus === c.id ? ' is-me' : ''}`, type: open && !c.ghost ? 'button' : null, 'aria-label': say, role: open && !c.ghost ? null : 'img',
          onclick: open && !c.ghost ? () => { ui.tip(); open(c.id); } : null,
          style: { left: P(Math.max(c.eta, from)), width: clampW(c.eta, c.etd), 'padding-left': hidden > 0 ? `calc(${(hidden / span) * 100}% + .25rem)` : null },
        }, h('span', { class: 'tl__fl', 'aria-hidden': 'true' }, FE.raw(window.FLAGS.svg(c.code[0]))), h('span', { class: 'tl__n' }, c.name)), [c.name, `${fmt.date(c.eta)} to ${fmt.date(c.etd)}`, FE.check(c).text]);
      });
      const clash = [];
      list.forEach((a, i) => list.slice(i + 1).forEach((c) => { const s = Math.max(a.eta, c.eta); const e = Math.min(a.etd, c.etd); if (s < e && a.status !== 'Departed' && c.status !== 'Departed') clash.push(h('i', { class: 'tl__clash', style: { left: P(Math.max(s, from)), width: clampW(s, e) } })); }));
      return h('div', { class: 'tl__row', role: 'group', 'aria-label': `Berth ${b.id}, ${b.terminal}` }, h('div', { class: 'tl__h' }, h('b', {}, b.id), h('span', {}, b.terminal)), h('div', { class: 'tl__lane' }, grid(), bars, clash, now()));
    });
    const head = h('div', { class: 'tl__row tl__row--axis', 'aria-hidden': 'true' }, h('div', { class: 'tl__h' }), h('div', { class: 'tl__lane' }, ticks.map((t) => h('span', { class: `tl__lab${isMid(t) ? ' mid' : ''}${(t - from) / span < 0.05 ? ' at-start' : (t - from) / span > 0.96 ? ' at-end' : ''}`, style: { left: P(t) } }, isMid(t) ? fmt.day(t + 0.01) : fmt.time(t + 0.001))), h('span', { class: 'tl__nowlab', style: { left: P(0) } }, 'Now')));
    const sea = tide && h('div', { class: 'tl__row tl__row--tide' }, h('div', { class: 'tl__h' }, h('b', {}, 'Tide'), h('span', {}, '0.3 to 3.1 m')), h('div', { class: 'tl__lane', role: 'img', 'aria-label': 'Height of tide over the same time' }, FE.raw(`<svg viewBox="0 0 1000 40" preserveAspectRatio="none"><path class="sea" d="${line(samples(from, to, 160).map((t) => [((t - from) / span) * 1000, 38 - ((PORT.tide(t) - 0.3) / 2.8) * 34]))}L1000 40L0 40Z"/></svg>`), grid(), now()));
    return h('div', { class: `tl${dense ? ' tl--dense' : ''}` }, h('div', { class: 'tl__in' }, head, rows, sea));
  };

  // Tide and clearance for one stay -------------------------------------------
  charts.tide = (call) => {
    const from = call.eta - 10; const to = Math.max(call.etd + 6, call.eta + 26);
    const win = FE.tideWindow(call); const H = 230;
    return charts.mount('tide', (el, w) => {
      const L = 36; const x = (t) => L + ((t - from) / (to - from)) * (w - L - 8); const y = (v) => H - 34 - (v / 3.5) * (H - 64);
      const every = w < 560 ? 12 : 6; const start = Math.ceil((from + 6 + 40 / 60) / every) * every - 6 - 40 / 60;
      const parts = [0, 1, 2, 3].map((v) => `<line class="grid" x1="${L}" x2="${w}" y1="${r1(y(v))}" y2="${r1(y(v))}"/><text class="tick" x="${L - 8}" y="${r1(y(v) + 4)}" text-anchor="end">${v}</text>`);
      if (win.need > 0) for (let t = from; t < to; t += 0.05) { if (PORT.tide(t) >= win.need) { let e = t; while (e < to && PORT.tide(e) >= win.need) e += 0.05; parts.push(`<rect class="okwin" x="${r1(x(t))}" y="${y(3.5)}" width="${r1(x(Math.min(e, to)) - x(t))}" height="${r1(y(0) - y(3.5))}"/>`); t = e; } }
      parts.push(`<path class="sea" d="${line(samples(from, to, 120).map((t) => [x(t), y(PORT.tide(t))]))}L${r1(x(to))} ${y(0)}L${L} ${y(0)}Z"/><path class="series" d="${line(samples(from, to, 120).map((t) => [x(t), y(PORT.tide(t))]))}"/>`);
      for (let t = start; t < to; t += every) { const mid = PORT.at(t + 0.01).getHours() === 0; if (x(t) > L + 10 && x(t) < w - 16) parts.push(`<text class="tick${mid ? ' mid' : ''}" x="${r1(x(t))}" y="${H - 16}" text-anchor="middle">${mid ? fmt.day(t + 0.01).slice(0, 6) : fmt.time(t + 0.001)}</text>`); }
      if (win.need > 0) parts.push(`<line class="ref" x1="${L}" x2="${w}" y1="${r1(y(win.need))}" y2="${r1(y(win.need))}"/><text class="reflab" x="${w - 4}" y="${r1(y(win.need) - 6)}" text-anchor="end">${esc(`${fmt.m(win.need)} needed`)}</text>`);
      parts.push(`<rect class="stayband" x="${r1(x(call.eta))}" y="${y(3.5) - 9}" width="${r1(Math.max(4, x(call.etd) - x(call.eta)))}" height="7" rx="3.500"/>`);
      if (from < 0 && to > 0) parts.push(`<line class="nowline" x1="${r1(x(0))}" x2="${r1(x(0))}" y1="${y(3.5)}" y2="${y(0)}"/>`);
      const cross = h('div', { class: 'cross', hidden: true });
      const svg = FE.raw(`<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="${esc(`Height of tide from ${fmt.date(from)} to ${fmt.date(to)}. ${win.need > 0 ? `High enough between ${fmt.time(win.start)} and ${fmt.time(win.end)}.` : 'Enough water at every tide.'}`)}">${parts.join('')}</svg>`);
      el.replaceChildren(svg, cross);
      el.onpointermove = (e) => {
        const box = el.getBoundingClientRect(); const t = from + ((e.clientX - box.left - L) / (w - L - 8)) * (to - from);
        if (t < from || t > to) { cross.hidden = true; ui.tip(); return; }
        cross.hidden = false; cross.style.left = `${x(t)}px`;
        ui.tip(e.clientX, box.top + y(PORT.tide(t)), [`${PORT.tide(t).toFixed(1)} m tide`, fmt.date(t), `${fmt.m(FE.clearance(call, t))} under the keel`]);
      };
      el.onpointerleave = () => { cross.hidden = true; ui.tip(); };
    });
  };
  charts.tideTable = (call) => {
    const times = samples(Math.round(call.eta), Math.round(call.eta) + 24, 12);
    return h('div', { class: 'tablebox' }, h('table', { class: 'tbl tbl--s' }, h('thead', {}, h('tr', {}, h('th', {}, 'Time'), h('th', { class: 'num' }, 'Tide'), h('th', { class: 'num' }, 'Under the keel'))), h('tbody', {}, times.map((t) => { const c = FE.clearance(call, t); return h('tr', {}, h('td', {}, fmt.date(t)), h('td', { class: 'num' }, `${PORT.tide(t).toFixed(1)} m`), h('td', { class: 'num' }, ui.status(fmt.m(c), c < 0 ? 1 : c < PORT.KEEL ? 2 : 3))); }))));
  };

  // The harbour, drawn as a small sea chart ------------------------------------
  const S = 0.42; // drawing units per metre
  const hull = (L, B, dir = 1) => { const b = B / 2; const t = Math.min(26, L * 0.2); return dir > 0 ? `M0 ${-b + 2}q0-2 2-2H${L - t}Q${L - 5} ${-b} ${L} 0Q${L - 5} ${b} ${L - t} ${b}H2q-2 0-2-2Z` : `M${L} ${-b + 2}q0-2-2-2H${t}Q5 ${-b} 0 0Q5 ${b} ${t} ${b}H${L - 2}q2 0 2-2Z`; };
  charts.hull = hull;
  const spots = { E1: [424, 150, 1], E2: [600, 150, 1], E3: [768, 150, 1], S1: [668, 402, -1], S2: [786, 402, -1], F1: [408, 402, -1], F2: [522, 402, -1], J1: [172, 262, 1] };
  charts.map = ({ at, open }) => {
    const land = 'M0 0H1000V560H930V478C905 460 900 440 860 420H400C384 420 380 440 360 452C330 474 334 520 300 560H1000V420H930V132H404C380 132 372 168 340 172C300 178 300 120 250 118C190 116 176 172 120 176C70 180 60 150 0 168Z';
    const calls = FE.store.calls.filter((c) => c.status !== 'Departed');
    const here = calls.filter((c) => c.eta <= at && c.etd > at);
    const seen = {};
    const ship = (c, x, y, dir, cls) => {
      const L = c.length * S; const B = c.beam * S; const crit = FE.critName[FE.check(c).crit];
      return `<g class="ship ${cls || ''} crit--${crit}" data-id="${c.id}" tabindex="0" role="button" aria-label="${esc(`${c.name}, ${c.status}, open port call`)}" transform="translate(${r1(x)} ${r1(y)})"><path class="ship__hit" d="M-6 -20H${r1(L + 6)}V20H-6Z"/><path class="ship__hull" d="${hull(L, B, dir)}"/><text x="${r1(L / 2)}" y="${4}" text-anchor="middle">${esc(c.name)}</text></g>`;
    };
    const berthed = here.map((c) => {
      const [x, y, dir] = spots[c.berth]; const n = (seen[c.berth] = (seen[c.berth] || 0) + 1) - 1; const down = y < 300 ? 1 : -1;
      return ship(c, x + (n ? 10 : 3), y + down * (n * 30) , dir, n ? 'ship--clash' : '');
    });
    const coming = calls.filter((c) => c.eta > at && c.eta - at <= 14).sort((a, b) => a.eta - b.eta);
    const anchor = coming.filter((c) => c.status === 'At anchor'); const sea = coming.filter((c) => c.status !== 'At anchor');
    const dots = sea.slice(0, 3).map((c, i) => `<g class="come" data-id="${c.id}" tabindex="0" role="button" aria-label="${esc(`${c.name}, arrives ${fmt.date(c.eta)}, open port call`)}" transform="translate(${72 + i * 9} ${544 - i * 25})"><path class="ship__hit" d="M-14 -13H190V13H-14Z"/><path class="come__v" d="M-9-5 3 -5 10 0 3 5 -9 5Z"/><text x="18" y="4.500">${esc(`${c.name}, ${fmt.time(c.eta)}`)}</text></g>`).join('');
    const names = Object.entries(spots).map(([id, [x, y]]) => { const b = PORT.berth(id); const up = y < 300; const yy = up ? y - 26 : y + 40; return `<g class="bth${here.filter((c) => c.berth === id).length > 1 ? ' bth--bad' : ''}"><path d="M${x} ${up ? y - 14 : y + 14}h${r1(b.length * S)}"/><text x="${r1(x + (b.length * S) / 2)}" y="${yy}" text-anchor="middle">${id}</text></g>`; }).join('');
    const svg = FE.raw(`<svg class="hmap" viewBox="0 0 1000 560" role="group" aria-label="Harbour plan at ${esc(fmt.date(at))}">
      <rect class="w1" width="1000" height="560"/><path class="w2" d="M0 250C120 236 180 330 330 318S700 250 930 262V330C760 336 560 330 420 352S250 440 210 560H0Z"/><path class="w3" d="M0 330C110 322 180 388 300 368S640 286 900 296 560 322 400 340 190 430 130 560H0Z"/>
      <path class="land" d="${land}"/><path class="shore" d="M0 168C60 150 70 180 120 176C176 172 190 116 250 118C300 120 300 178 340 172C372 168 380 132 404 132H930V420H860M400 420C384 420 380 440 360 452C330 474 334 520 300 560"/>
      <path class="quay" d="M404 134H926M404 418H880"/><path class="jetty" d="M150 172V246M150 246H326"/>
      <path class="lane" d="M18 560C60 420 190 330 380 292S760 270 900 276"/><path class="lane" d="M70 560C110 440 220 362 392 322S760 300 900 306"/>
      <circle class="anch" cx="252" cy="410" r="62"/><path class="anch" d="M252 384v26M243 392h18M240 402c1 8 6 11 12 11s11-3 12-11"/>
      ${names}<text class="place" x="664" y="62" text-anchor="middle">Eastquay</text><text class="place" x="760" y="500" text-anchor="middle">Saltworks</text><text class="place" x="492" y="500" text-anchor="middle">Ferry Gate</text><text class="place" x="212" y="72" text-anchor="middle">Long Jetty</text>
      ${anchor.slice(0, 2).map((c, i) => ship(c, 198 + i * 6, 434 + i * 26, 1, 'ship--anch')).join('')}${berthed.join('')}${dots}</svg>`);
    svg.addEventListener('click', (e) => { const g = e.target.closest('[data-id]'); if (g) open(g.dataset.id); });
    svg.addEventListener('keydown', (e) => { const g = e.target.closest('[data-id]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(g.dataset.id); } });
    return svg;
  };

  // Stowage plan: the vessel from the side, filled with its own cargo ------------
  charts.stowage = (call, { active, pick }) => {
    const state = call.items.map((_, i) => FE.itemState(call, i));
    const cell = (i, x, y, w, hh, full) => `<rect class="box s${i}${full ? '' : ' empty'}" x="${r1(x)}" y="${r1(y)}" width="${w}" height="${hh}" rx="1.500"/>`;
    let inside = '';
    const slot = (i, body) => `<g class="slot${active === i ? ' on' : ''}${active !== null && active !== i ? ' dim' : ''}" data-i="${i}">${body}</g>`;
    if (call.kind === 'Container') {
      const total = call.items.reduce((n, x) => n + x.quantity, 0) || 1; const cols = 30; let c0 = 0;
      call.items.forEach((it, i) => {
        const n = i === call.items.length - 1 ? cols - c0 : Math.max(2, Math.round((it.quantity / total) * cols)); const all = n * 7; const done = Math.round(state[i].done * all); let k = 0; let body = '';
        for (let cx = 0; cx < n; cx += 1) for (let t = 0; t < 7; t += 1) { const x = 196 + (c0 + cx) * 21 + (c0 + cx > 14 ? 10 : 0); const y = 52 + t * 15; if (x < 838) body += cell(i, x, y, 19, 13, k >= done); k += 1; }
        inside += slot(i, body); c0 += n;
      });
    } else if (call.kind === 'Ro-ro') {
      const order = [1, 0, 2];
      call.items.forEach((it, i) => { const row = order[i] === undefined ? i : order[i]; const n = Math.max(3, Math.round((it.quantity / call.amount) * 34)); const done = Math.round(state[i].done * n); let body = `<path class="deck" d="M190 ${82 + row * 28}H846"/>`; const long = i > 0; for (let k = 0; k < n && k < (long ? 17 : 34); k += 1) body += cell(i, 196 + k * (long ? 38 : 19), 66 + row * 28, long ? 33 : 15, 13, k >= done); inside += slot(i, body); });
    } else {
      const n = call.items.length; const w = 640 / n;
      call.items.forEach((it, i) => {
        const x = 196 + i * w; const left = 1 - state[i].done; const top = 66; const depth = 92; const level = top + 12 + (depth - 12) * (1 - left);
        const surface = call.kind === 'Bulk' && left > 0 ? `M${x + 4} ${level + 8}Q${x + w / 2} ${level - 16} ${x + w - 12} ${level + 8}V${top + depth}H${x + 4}Z` : `M${x + 4} ${level}H${x + w - 12}V${top + depth}H${x + 4}Z`;
        inside += slot(i, `<rect class="hold" x="${r1(x + 2)}" y="${top}" width="${r1(w - 12)}" height="${depth}" rx="4"/>${left > 0.01 ? `<path class="box s0" d="${surface}"/>` : ''}<text${left > 0.3 ? ' class="on-fill"' : ''} x="${r1(x + w / 2 - 4)}" y="${top + depth - 10}" text-anchor="middle">${esc(it.location)}</text>`);
      });
    }
    const draftLine = 176;
    const svg = FE.raw(`<svg class="stow" viewBox="0 0 1000 224" role="img" aria-label="${esc(`${call.name} from the side with its cargo. The list next to it has the same figures.`)}">
      <path class="stow__hull" d="M52 128H176V${call.kind === 'Container' ? 160 : 60}H852V108H962C950 150 928 196 880 206H112C78 206 58 176 52 128Z"/>
      <path class="stow__house" d="M92 128V34h62v94zM104 34V18h30v16M160 128V72h10v56"/><path class="stow__win" d="M100 46h46M100 62h46M100 78h46M100 94h46"/>
      ${inside}<path class="stow__sea" d="M0 ${draftLine}q25-7 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0V224H0Z"/>
      <text class="stow__d" x="500" y="${draftLine + 22}" text-anchor="middle">${esc(`Draft ${call.draft.toFixed(1)} m`)}</text></svg>`);
    svg.addEventListener('click', (e) => { const g = e.target.closest('[data-i]'); if (g) pick(Number(g.dataset.i)); });
    return svg;
  };
  // A tiny hull that shows where one cargo item sits. Used by a custom table column.
  charts.miniHull = (call, i) => {
    const n = call.items.length; const total = call.items.reduce((s, x) => s + x.quantity, 0) || 1;
    const start = call.items.slice(0, i).reduce((s, x) => s + x.quantity, 0) / total; const share = call.items[i].quantity / total;
    return FE.raw(`<svg class="minihull" viewBox="0 0 96 24" aria-hidden="true"><path class="minihull__h" d="M2 8h12V3h7v5h73q-3 9-9 12H9Q3 17 2 8Z"/><rect class="s${n > 4 || call.kind === 'Tanker' || call.kind === 'Bulk' ? 0 : i}" x="${r1(24 + start * 60)}" y="9.500" width="${r1(Math.max(4, share * 60 - 1.5))}" height="7" rx="1.500"/></svg>`);
  };

  // Header strip: tide for the next 24 hours with arrivals on it --------------------
  charts.dayStrip = (open) => charts.mount('strip', (el, w) => {
    const to = 24; const H = 72; const floor = H - 18; const x = (t) => 4 + (t / to) * (w - 8); const y = (v) => floor - 2 - ((v - 0.3) / 2.8) * 26;
    const arrivals = FE.store.calls.filter((c) => c.eta > 0 && c.eta <= to).sort((a, b) => a.eta - b.eta);
    const ticks = w < 500 ? [5.33, 11.33, 17.33] : [2.33, 5.33, 8.33, 11.33, 14.33, 17.33, 20.33, 23.33];
    const svg = FE.raw(`<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" aria-hidden="true"><path class="sea" d="${line(samples(0, to, 96).map((t) => [x(t), y(PORT.tide(t))]))}L${x(to)} ${floor}L${x(0)} ${floor}Z"/><path class="series" d="${line(samples(0, to, 96).map((t) => [x(t), y(PORT.tide(t))]))}"/>${ticks.map((t) => `<text class="tick" x="${r1(x(t))}" y="${H - 4}" text-anchor="middle">${fmt.time(t + 0.004)}</text>`).join('')}</svg>`);
    el.replaceChildren(svg, ...arrivals.map((c) => ui.withTip(h('button', { type: 'button', class: `strip__f crit--${FE.critName[FE.check(c).crit]}${x(c.eta) > w - 22 ? ' at-end' : ''}`, 'aria-label': `${c.name}, arrives ${fmt.time(c.eta)}. Open port call`, onclick: () => open(c.id), style: { left: `${x(c.eta)}px`, top: `${y(PORT.tide(c.eta)) - 21}px` } }, FE.raw(window.FLAGS.svg(c.code[0]))), [c.name, `Arrives ${fmt.time(c.eta)} at ${c.berth}`])));
  });
})();
