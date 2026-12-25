// The time strip: clock, tide curve and, on the same time axis, the berth plan.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, smooth } = HL.math;
  const { desk } = HL;
  const { clock, day, when, span, metres } = desk.words;
  const { FIRST, LAST, STEP } = desk;
  const $ = (id) => document.getElementById(id);
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const ui = {};
  const bars = new Map();
  const lanes = new Map();
  let wide = 1; // width of the visible part
  let hour = 17; // pixels per hour
  let rolling = false; // on narrow screens the curve slides under a fixed marker
  let tall = 100; // height of the tide part
  let open = 0;
  let openGoal = 0;
  let full = 0.1;
  const MINI = 0.016;

  const xOf = (h) => (h - FIRST) * hour;
  const slide = () => (rolling ? wide / 2 - xOf(desk.time) : 0);
  const timeAt = (px) => FIRST + (px - slide()) / hour;

  /* ---------- clock: four wheels that turn like an odometer ---------- */
  const wheels = [];
  function buildClock() {
    [3, 10, 0, 6, 10].forEach((n) => {
      if (!n) { ui.clock.append(make('span', 'dots', ':')); return; }
      const wheel = make('span', 'wheel');
      const digits = Array.from({ length: n }, (_, i) => { const s = make('span', '', String(i)); wheel.append(s); return s; });
      wheels.push({ digits, n, last: null });
      ui.clock.append(wheel);
    });
  }
  function turnClock(h) {
    const start = PORT.now.getHours() * 60 + PORT.now.getMinutes();
    const t = (((start + h * 60) % 1440) + 1440) % 1440;
    const m = Math.round(t * 1000) / 1000;
    const roll = desk.reduced ? 0 : smooth(0.55, 1, m % 1);
    const ones = Math.floor(m) % 10;
    const tens = Math.floor(m / 10) % 6;
    const hours = Math.floor(m / 60);
    const c1 = ones === 9 ? roll : 0;
    const c2 = tens === 5 ? c1 : 0;
    const c3 = hours % 10 === 9 || hours === 23 ? c2 : 0;
    const values = [Math.floor(hours / 10) + c3, (hours % 10) + c2, tens + c1, ones + roll];
    wheels.forEach((w, i) => {
      const v = values[i];
      if (w.last === v) return;
      w.last = v;
      w.digits.forEach((d, k) => {
        // hours go back to 00 from 23
        const n = i === 1 && hours === 23 && c2 > 0 ? 4 : w.n;
        let off = k - v;
        if (off < -n / 2) off += n;
        if (off > n / 2) off -= n;
        const near = Math.abs(off) < 1;
        d.style.transform = `translateY(${near ? off * 100 : 200}%)`;
      });
    });
  }

  /* ---------- tide curve ---------- */
  const css = (c) => `rgb(${c.map((v) => Math.round(clamp(v, 0, 1) * 255)).join(',')})`;
  const base = () => tall - 23; // where the water stands on the axis
  const yOf = (height) => base() - 6 - (height / 3.2) * (base() - 40);
  function drawTide() {
    const w = xOf(LAST);
    const sky = [];
    const sea = [];
    for (let h = FIRST; h <= LAST; h += 0.75) {
      const l = HL.scene.light(h);
      const at = ((h - FIRST) / (LAST - FIRST)).toFixed(4);
      sky.push(`<stop offset="${at}" stop-color="${css(l.horizon.map((v, i) => lerp(v, l.sky[i], 0.45)))}"/>`);
      sea.push(`<stop offset="${at}" stop-color="${css([0.56, 0.82, 0.94].map((v, i) => v * (l.ambient[i] + l.sun[i]) * lerp(1, 1.5, l.night)))}"/>`);
    }
    let curve = '';
    for (let h = FIRST; h <= LAST + 0.01; h += 0.25) curve += `${curve ? 'L' : 'M'}${xOf(h).toFixed(1)} ${yOf(PORT.tide(h)).toFixed(1)}`;
    const dark = (h) => desk.sun(h).night > 0.42;
    const ink = (h) => (dark(h) ? '#ffffff' : '#12263f');
    let marks = '';
    const midnight = 24 - PORT.now.getHours() - PORT.now.getMinutes() / 60; // hours from now to the next midnight
    for (let h = midnight - 48; h < LAST; h += 3) {
      const a = Math.max(FIRST, h);
      const b = Math.min(LAST, h + 3);
      if (b <= a) continue;
      const k = Math.round((h - midnight) / 3);
      if (((k % 2) + 2) % 2) marks += `<rect x="${xOf(a)}" y="${base()}" width="${xOf(b) - xOf(a)}" height="6" fill="var(--ink)"/>`;
      if (h >= FIRST && ((k % 2) + 2) % 2 === 0) marks += `<text x="${xOf(h)}" y="${base() + 19}" font-size="12.5" font-weight="550" text-anchor="middle" fill="var(--ink-2)">${clock(h)}</text>`;
    }
    let days = '';
    [FIRST, midnight - 24, midnight, midnight + 24].forEach((h, i) => {
      if (i && h > FIRST) days += `<path d="M${xOf(h)} 0V${base()}" stroke="${ink(h)}" stroke-opacity="0.5" stroke-width="1"/>`;
      days += `<text x="${xOf(h) + 8}" y="17" font-size="14" font-weight="650" fill="${ink(h + 0.4)}">${day(h + 0.1)}</text>`;
    });
    let turns = '';
    for (let k = -5; k < 9; k++) {
      const h = 5.8 + k * 6.21;
      if (h < FIRST + 1 || h > LAST - 1) continue;
      const y = yOf(PORT.tide(h));
      const high = k % 2 === 0;
      turns += `<text class="turn" data-x="${xOf(h)}" paint-order="stroke" stroke="${dark(h) ? '#12263f' : '#ffffff'}" stroke-opacity="0.55" stroke-width="3" stroke-linejoin="round" x="${xOf(h)}" y="${high ? y + 19 : y - 9}" text-anchor="middle" font-size="13" fill="${ink(h)}"><tspan font-weight="700">${clock(h)}</tspan> <tspan font-weight="500">${PORT.tide(h).toFixed(1)} m</tspan></text>`;
    }
    const weather = HL.scene.WEATHER.map((s) => {
      const x = xOf(s.from + 0.35);
      const inkHere = ink(s.from + 1.1);
      const art = s.kind === 'rain' ? [0, 1, 2].map((i) => `<path d="M${x + 4 + i * 5} 27l-3 9" />`).join('') : [0, 1, 2].map((i) => `<path d="M${x + i * 1.5} ${28 + i * 4}h13"/>`).join('');
      return `<g stroke="${inkHere}" stroke-width="1.600" stroke-linecap="round">${art}</g><text x="${x + 21}" y="37" font-size="13" font-weight="550" fill="${inkHere}">${s.kind === 'rain' ? 'Rain' : 'Fog'}</text>`;
    }).join('');
    ui.roll.style.width = `${w}px`;
    ui.roll.innerHTML = `<svg width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}" aria-hidden="true">
      <defs><linearGradient id="sky">${sky.join('')}</linearGradient><linearGradient id="sea">${sea.join('')}</linearGradient></defs>
      <rect width="${w}" height="${base()}" fill="url(#sky)"/>
      <path d="${curve}V${base()}H0z" fill="url(#sea)"/><path d="${curve}" fill="none" stroke="#fff" stroke-width="3" stroke-opacity="0.9"/>
      ${days}${weather}${turns}
      <rect x="0" y="${base()}" width="${w}" height="6" fill="var(--paper)"/>${marks}<path d="M0 ${base() + 0.5}H${w}M0 ${base() + 6}H${w}" stroke="var(--ink)" stroke-width="1"/>
      <path d="M${xOf(0)} ${base()}v-7l-4-5h8l-4 5" fill="var(--ink)" stroke="var(--ink)"/></svg>`;
    ui.turns = [...ui.roll.querySelectorAll('.turn')].map((node) => ({ node, x: Number(node.dataset.x), hide: null }));
  }

  /* ---------- lanes and bars ---------- */
  function buildPlan() {
    PORT.berths.forEach((b) => {
      const label = make('div', 'berth');
      label.style.setProperty('--len', b.length);
      label.append(make('b', '', b.id), make('span', '', `${b.length} m, ${b.depth} m deep`));
      ui.berths.append(label);
      const lane = make('div', 'lane');
      lane.style.setProperty('--len', b.length);
      lane.dataset.berth = b.id;
      lane.setAttribute('role', 'group');
      lane.setAttribute('aria-label', `Berth ${b.id}, ${b.terminal}, ${b.kind.toLowerCase()}, ${b.length} metres`);
      const windows = make('div', 'windows');
      const why = make('span', 'why');
      lane.append(windows, why);
      ui.laneRoll.append(lane);
      lanes.set(b.id, { lane, label, windows, why, berth: b });
    });
    ui.cursor = make('div', 'cursor');
    ui.live = make('div', 'clash live');
    ui.live.append(make('span'));
    ui.live.hidden = true;
    PORT.calls.forEach((c) => {
      const bar = make('button', 'bar');
      bar.type = 'button';
      bar.dataset.id = c.id;
      bar.tabIndex = -1;
      bar.style.setProperty('--len', c.length);
      const inside = () => { const n = make('span', 'name'); n.append(make('span', '', c.name)); return n; };
      const done = make('span', 'done');
      done.setAttribute('aria-hidden', 'true');
      done.append(inside());
      bar.append(inside(), done);
      bars.set(c.id, { bar, done, share: null, x: 0, y: 0, vx: 0, vy: 0, w: 0, tilt: 0 });
      bar.addEventListener('pointerenter', () => desk.hover(c.id));
      bar.addEventListener('pointerleave', () => desk.hover(null));
      bar.addEventListener('focus', () => { desk.hover(c.id); reveal(c.id); });
      bar.addEventListener('blur', () => { desk.hover(null); if (desk.drag && desk.drag.by === 'keys') drop(false); });
      bar.addEventListener('pointerdown', (e) => grab(e, c.id));
      bar.addEventListener('keydown', (e) => keys(e, c.id));
      bar.addEventListener('click', (e) => { if (e.detail === 0 && !desk.drag) desk.select(c.id, 'plan'); });
    });
  }

  // Keep a name in sight while its bar slides off the left edge.
  function tuck(item, shift) {
    const cut = -(item.x + shift);
    const pad = Math.round(clamp(cut > 0 ? cut + (rolling ? 34 : 9) : 9, 9, Math.max(9, item.w - 40)));
    if (pad === item.pad) return;
    item.pad = pad;
    item.names.forEach((n) => { n.style.paddingLeft = `${pad}px`; });
  }
  function placeBars() {
    const order = [];
    desk.calls.forEach((c) => {
      const item = bars.get(c.id);
      const { lane } = lanes.get(c.berth);
      if (item.bar.parentElement !== lane) {
        const focused = document.activeElement === item.bar;
        lane.append(item.bar);
        if (focused) item.bar.focus({ preventScroll: true });
      }
      item.x = xOf(c.eta);
      item.w = Math.max(6, (c.etd - c.eta) * hour);
      item.bar.style.width = `${item.w}px`;
      item.bar.style.transform = `translateX(${item.x}px)`;
      // Bars that begin before the strip does still show their name.
      item.names = [...item.bar.querySelectorAll('.name')];
      item.pad = null;
      tuck(item, slide());
      const stuck = desk.locked(c.id);
      item.bar.classList.toggle('movable', !stuck);
      const p = desk.problems.last.find((q) => q.ids.includes(c.id));
      const trouble = p ? (p.type === 'overlap' ? ` Clashes with ${desk.call(p.ids.find((i) => i !== c.id)).name}.` : ` Needs ${metres(p.needs)} of tide.`) : '';
      item.bar.setAttribute('aria-label', `${c.name}, ${c.kind.toLowerCase()}, ${c.length} metres, at ${c.berth} from ${when(c.eta)} to ${when(c.etd)}.${trouble}${stuck ? ` ${stuck}.` : ' Press M to move it.'}`);
      order.push(c);
    });
    order.sort((a, b) => a.eta - b.eta).forEach((c) => { // the reading order follows the clock
      const { lane } = lanes.get(c.berth);
      if (bars.get(c.id).bar !== document.activeElement) lane.append(bars.get(c.id).bar);
    });
    if (![...bars.values()].some((b) => b.bar.tabIndex === 0)) bars.get(desk.selected || 'VM-2412').bar.tabIndex = 0;
    lanes.forEach(({ windows }, id) => {
      windows.replaceChildren();
      desk.calls.filter((c) => c.berth === id && desk.needsTide(c, id) > 0.31).forEach((c) => drawWindows(windows, c, id, true));
    });
    ui.laneRoll.append(ui.cursor);
    drawClashes();
  }
  function drawWindows(box, c, berth, quiet) {
    desk.tideWindows(c, berth).forEach(([a, b], i, all) => {
      if (b < FIRST || a > LAST) return;
      const node = make('div', 'window');
      node.style.left = `${xOf(a)}px`;
      node.style.width = `${(b - a) * hour}px`;
      if (!quiet || (all.findIndex(([, t]) => t > c.eta) === i)) { const s = make('span', '', quiet ? `Tide for ${c.name}` : 'Enough tide'); const room = quiet && c.eta > a ? (c.eta - a) * hour : (b - a) * hour; if (room > (quiet ? 110 : 62)) node.append(s); }
      box.append(node);
    });
  }
  const clashes = new Map();
  function drawClashes() {
    const now = desk.problems.last.filter((p) => p.type === 'overlap');
    clashes.forEach((node, key) => {
      if (now.some((p) => p.key === key)) return;
      node.classList.add('gone');
      clashes.delete(key);
      setTimeout(() => node.remove(), desk.reduced ? 0 : 700);
    });
    now.forEach((p) => {
      let node = clashes.get(p.key);
      if (!node) { node = make('div', 'clash'); node.append(make('span')); clashes.set(p.key, node); }
      node.style.left = `${xOf(p.from)}px`;
      node.style.width = `${(p.to - p.from) * hour}px`;
      node.firstChild.textContent = (p.to - p.from) * hour > 66 ? `${span(p.to - p.from)} clash` : 'Clash';
      lanes.get(p.berth).lane.append(node);
    });
  }

  // While a call is in the hand, the hatching follows it.
  function liveClash() {
    const { drag } = desk;
    clashes.forEach((node, key) => { node.style.opacity = drag && key.includes(drag.id) ? 0 : ''; });
    const other = drag && drag.judge.verdict === 'clash' ? desk.call(drag.judge.with) : null;
    ui.live.hidden = !other;
    if (!other) return;
    const c = desk.call(drag.id);
    const from = Math.max(drag.eta, other.eta);
    const to = Math.min(drag.eta + c.etd - c.eta, other.etd);
    ui.live.style.left = `${xOf(from)}px`;
    ui.live.style.width = `${(to - from) * hour}px`;
    ui.live.firstChild.textContent = (to - from) * hour > 66 ? `${span(to - from)} clash` : 'Clash';
    const { lane } = lanes.get(drag.berth);
    if (ui.live.parentElement !== lane) lane.append(ui.live);
  }

  /* ---------- moving a call ---------- */
  let hold = null; // the pointer that is dragging
  let tagShown = false;
  let lastSaid = '';
  const say = (text) => { if (text && text !== lastSaid) { lastSaid = text; ui.say.textContent = text; } };

  function lift(id, by) {
    const c = desk.call(id);
    desk.play(false);
    desk.drag = { id, by, berth: c.berth, eta: c.eta, judge: desk.judge(id) };
    const item = bars.get(id);
    item.bar.classList.add('lifted');
    ui.home = make('div', 'home');
    ui.home.style.setProperty('--len', c.length);
    ui.home.style.left = `${item.x}px`;
    ui.home.style.width = `${item.w}px`;
    lanes.get(c.berth).lane.append(ui.home);
    Object.assign(item, { px: item.x, py: 0, vx: 0, vy: 0, tilt: 0 });
    markLanes();
    desk.emit('drag', desk.drag);
  }
  function markLanes() {
    const { drag } = desk;
    lanes.forEach(({ lane, windows, why, berth }, id) => {
      lane.classList.remove('no');
      if (!drag) return;
      const c = desk.call(drag.id);
      const reason = berth.kind !== c.kind ? `${berth.kind} only` : c.length > berth.length ? `${berth.length} m, too short` : '';
      lane.classList.toggle('no', !!reason);
      why.textContent = reason;
      if (!reason && desk.needsTide(c, id) > 0.31) { windows.replaceChildren(); drawWindows(windows, c, id, false); }
    });
  }
  function aim(berth, eta) {
    const { drag } = desk;
    eta = Math.round(clamp(eta, 0, LAST - 1) / STEP) * STEP;
    if (drag.berth === berth && drag.eta === eta) return;
    drag.berth = berth;
    drag.eta = eta;
    drag.judge = desk.judge(drag.id, { berth, eta });
    hint();
    desk.emit('drag', drag);
  }
  // Let go: true to put it there, false to put it back.
  function drop(yes) {
    const { drag } = desk;
    if (!drag) return false;
    const { id, judge } = drag;
    const item = bars.get(id);
    const c = desk.call(id);
    const changed = drag.berth !== c.berth || drag.eta !== c.eta;
    const done = yes && changed && judge.verdict !== 'no';
    desk.drag = null;
    ui.home.remove();
    lanes.forEach(({ lane }) => lane.classList.remove('no'));
    item.bar.classList.remove('lifted', 'no');
    item.bar.style.removeProperty('rotate');
    if (done) {
      const from = lanes.get(c.berth).lane.offsetTop;
      desk.before();
      desk.move(id, { berth: drag.berth, eta: drag.eta });
      // Settle from where the hand let go.
      settle(item, item.px - item.x, item.py + from - lanes.get(drag.berth).lane.offsetTop, true);
      say(strip.solvedText || `Moved. ${judge.text}`);
      strip.solvedText = '';
    } else {
      placeBars();
      settle(item, item.px - item.x, item.py, false);
      if (yes && changed) { say(`Not moved. ${judge.text}`); flash(`Not moved. ${judge.text}`, 'no'); }
    }
    desk.emit('drag', null);
    if (!(yes && changed && !done)) hint();
    return done;
  }
  function settle(item, dx, dy, locked) {
    if (desk.reduced) return;
    item.bar.animate([{ transform: `translate(${item.x + dx}px, ${dy}px)` }, { transform: `translate(${item.x - dx * 0.04}px, ${-dy * 0.04}px)`, offset: 0.7 }, { transform: `translateX(${item.x}px)` }],
      { duration: locked ? 260 : 420, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    if (locked) {
      item.bar.classList.remove('locked-in');
      void item.bar.offsetWidth;
      item.bar.classList.add('locked-in');
    }
  }

  function grab(e, id) {
    if (e.button || hold) return;
    const { bar } = bars.get(id);
    const touch = e.pointerType !== 'mouse';
    const ready = !touch || desk.selected === id; // on touch: tap first, then drag, so the page still scrolls
    hold = { id, x: e.clientX, y: e.clientY, at: e.pointerId, moved: false, ready, time: desk.goal };
    const c = desk.call(id);
    const top = bar.getBoundingClientRect();
    hold.offY = e.clientY - (top.top + top.height / 2);
    const move = (m) => {
      if (m.pointerId !== hold.at) return;
      const dx = m.clientX - hold.x;
      const dy = m.clientY - hold.y;
      if (!hold.moved) {
        if (Math.hypot(dx, dy) < (touch ? 9 : 4)) return;
        if (!hold.ready) { if (Math.abs(dx) > Math.abs(dy)) hold.pan = true; hold.moved = true; }
        else {
          hold.moved = true;
          const stuck = desk.locked(id);
          if (stuck) { hold.stuck = true; desk.select(id, 'quiet'); flash(`${stuck}.`, 'no'); say(`${stuck}.`); shake(bar); return; }
          bar.setPointerCapture(m.pointerId);
          desk.select(id, 'quiet');
          lift(id, 'pointer');
        }
      }
      if (hold.pan && rolling) { desk.goTo(hold.time - dx / hour); return; }
      if (hold.stuck || !desk.drag) return;
      hold.px = m.clientX;
      hold.py = m.clientY;
      track();
    };
    const up = (m) => {
      if (m.pointerId !== hold.at) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      const was = hold;
      hold = null;
      if (desk.drag && desk.drag.by === 'pointer') drop(m.type === 'pointerup');
      else if (!was.moved && m.type === 'pointerup') { desk.select(id, 'plan'); setFocus(id); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    void c;
  }
  // Work out berth and time under the hand.
  function track() {
    const c = desk.call(hold.id);
    const box = ui.laneRoll.getBoundingClientRect();
    const y = hold.py - box.top - hold.offY;
    let berth = null;
    let best = Infinity;
    lanes.forEach(({ lane }, id) => { const d = Math.abs(lane.offsetTop + lane.offsetHeight / 2 - y); if (d < best) { best = d; berth = id; } });
    hold.rawX = xOf(c.eta) + (hold.px - hold.x) + (rolling ? (desk.time - hold.time) * hour : 0);
    hold.rawY = y - (lanes.get(c.berth).lane.offsetTop + lanes.get(c.berth).lane.offsetHeight - (c.length * full) / 2);
    aim(berth, FIRST + hold.rawX / hour);
  }
  function shake(bar) {
    if (!desk.reduced) bar.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '3px' }, { translate: '-2px' }, { translate: '0' }], { duration: 260 });
  }

  function keys(e, id) {
    const c = desk.call(id);
    if (desk.drag && desk.drag.id === id && desk.drag.by === 'keys') {
      const d = desk.drag;
      const list = PORT.berths.map((b) => b.id);
      const by = e.shiftKey ? 1 : STEP;
      const act = {
        ArrowLeft: () => aim(d.berth, d.eta - by), ArrowRight: () => aim(d.berth, d.eta + by),
        ArrowUp: () => aim(list[Math.max(0, list.indexOf(d.berth) - 1)], d.eta), ArrowDown: () => aim(list[Math.min(list.length - 1, list.indexOf(d.berth) + 1)], d.eta),
        f: () => { const h = desk.nextFit(id, d.berth, d.eta + STEP); if (h !== null) aim(d.berth, h); },
        Enter: () => { if (drop(true)) setFocus(id); }, ' ': () => { if (drop(true)) setFocus(id); }, m: () => { if (drop(true)) setFocus(id); }, Escape: () => { drop(false); say('Put back.'); },
      }[e.key];
      if (act) { e.preventDefault(); e.stopPropagation(); act(); if (desk.drag) say(`${desk.drag.berth}, ${when(desk.drag.eta)}. ${desk.drag.judge.text}`); }
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      const stuck = desk.locked(id);
      if (stuck) { flash(`${stuck}.`, 'no'); say(`${stuck}.`); shake(bars.get(id).bar); return; }
      desk.select(id, 'quiet');
      lift(id, 'keys');
      hint();
      say(`Moving ${c.name}. Arrow keys change the time and the berth, F finds the next free time, Enter puts it there, Escape puts it back.`);
      return;
    }
    const near = (list) => list.sort((a, b) => Math.abs(a.eta - c.eta) - Math.abs(b.eta - c.eta))[0];
    const row = desk.calls.filter((o) => o.berth === c.berth).sort((a, b) => a.eta - b.eta);
    const list = PORT.berths.map((b) => b.id);
    const jump = (dir) => { for (let i = list.indexOf(c.berth) + dir; i >= 0 && i < list.length; i += dir) { const o = near(desk.calls.filter((q) => q.berth === list[i] && q.etd > FIRST)); if (o) return o; } return null; };
    const to = { ArrowLeft: () => row[row.indexOf(c) - 1], ArrowRight: () => row[row.indexOf(c) + 1], ArrowUp: () => jump(-1), ArrowDown: () => jump(1) }[e.key];
    if (to) { e.preventDefault(); const o = to(); if (o) setFocus(o.id); }
  }
  function setFocus(id) {
    bars.forEach((b, k) => { b.bar.tabIndex = k === id ? 0 : -1; });
    if (open > 0.5 || openGoal) bars.get(id).bar.focus({ preventScroll: true });
  }
  // On narrow screens bring the bar under the marker.
  function reveal(id) {
    if (!rolling || desk.drag || hold) return;
    const c = desk.call(id);
    if (desk.time < c.eta - 2 || desk.time > c.etd + 2) desk.goTo(clamp(c.eta, FIRST, LAST));
  }

  /* ---------- notes under and beside the bars ---------- */
  let flashUntil = 0;
  function flash(text, kind) {
    ui.hint.textContent = text;
    ui.hint.className = kind;
    flashUntil = performance.now() + 5200;
  }
  function hint() {
    if (performance.now() < flashUntil && !desk.drag) return;
    ui.hint.className = '';
    if (desk.drag) {
      ui.hint.textContent = desk.drag.by === 'keys' ? 'Arrow keys move it, F finds the next free time, Enter puts it there, Escape puts it back.' : desk.drag.judge.text;
      return;
    }
    const c = desk.selected && desk.call(desk.selected);
    const stuck = c && desk.locked(c.id);
    if (c && stuck) ui.hint.textContent = `${stuck}. It can't be moved.`;
    else if (c) ui.hint.textContent = rolling ? `Drag ${c.name} to another time or berth.` : `Drag ${c.name} to another time or berth, or press M to move it with the keyboard.`;
    else ui.hint.textContent = rolling ? 'Tap a vessel, then drag it to another time or berth.' : 'Drag a vessel to another time or berth. Bars are as tall as the vessels are long.';
  }
  function placeTag() {
    const { drag } = desk;
    const show = drag && drag.by !== 'form';
    if (!show) { if (tagShown) { ui.tag.hidden = true; tagShown = false; } return; }
    const { verdict, text } = drag.judge;
    const [head, ...rest] = text.split('. ');
    const label = `${drag.berth}, ${when(drag.eta)}`;
    const key = `${label}|${text}`;
    if (ui.tag.dataset.key !== key) {
      ui.tag.dataset.key = key;
      ui.tag.className = `tag ${verdict === 'clash' ? 'clash-tag' : verdict}`;
      ui.tag.replaceChildren(make('b', '', label), document.createTextNode(`${head}${rest.length ? '. ' : ''}${rest.join('. ')}`));
    }
    ui.tag.hidden = false;
    tagShown = true;
    const item = bars.get(drag.id);
    const b = item.bar.getBoundingClientRect();
    const s = ui.strip.getBoundingClientRect();
    const w = ui.tag.offsetWidth;
    const h = ui.tag.offsetHeight;
    const x = clamp(b.left - s.left, 8, s.width - w - 8);
    let y = b.top - s.top - h - 12;
    if (y < 4 - Math.min(s.top, 160)) y = b.bottom - s.top + 12;
    ui.tag.style.transform = `translate(${x}px, ${y}px)`;
  }

  /* ---------- each frame ---------- */
  let shownDate = '';
  let shownLevel = '';
  let shownTime = null;
  let spoken = 0;
  let lean = 0;
  function frame(dt) {
    const h = desk.time;
    // Open and close with a little weight.
    if (Math.abs(open - openGoal) > 0.001) {
      open = desk.reduced ? openGoal : lerp(open, openGoal, 1 - Math.exp(-dt * 11));
      if (Math.abs(open - openGoal) <= 0.001) open = openGoal;
      size();
    }
    const shift = slide();
    if (shownTime !== h || rolling) {
      const move = `translateX(${shift.toFixed(2)}px)`;
      if (rolling) { ui.roll.style.transform = move; ui.laneRoll.style.transform = move; if (open > 0) bars.forEach((item) => tuck(item, shift)); }
      const x = xOf(h);
      ui.cursor.style.transform = `translateX(${x.toFixed(2)}px)`;
      ui.playhead.style.transform = `translateX(${(x + shift).toFixed(2)}px)`;
    }
    if (shownTime !== h) {
      turnClock(h);
      const date = day(h);
      if (date !== shownDate) { shownDate = date; ui.date.textContent = date; }
      const tide = PORT.tide(h);
      const up = PORT.tide(h + 0.05) > tide;
      const level = `Tide ${metres(tide)}, ${up ? 'rising' : 'falling'}`;
      if (level !== shownLevel) { shownLevel = level; ui.level.textContent = level; }
      ui.level.classList.toggle('left', xOf(h) + shift > wide - 160);
      desk.calls.forEach((c) => {
        const item = bars.get(c.id);
        const share = clamp((h - c.eta) / (c.etd - c.eta), 0, 1);
        if (share === item.share) return;
        item.share = share;
        item.done.style.clipPath = share >= 1 ? 'none' : `inset(0 ${((1 - share) * 100).toFixed(2)}% 0 0)`;
      });
      shownTime = h;
    }
    // Times on the curve make way for the buoy and its note.
    const at = xOf(h);
    const left = ui.level.classList.contains('left');
    ui.turns.forEach((t) => {
      const d = t.x - at;
      const hide = left ? d > -190 && d < 60 : d > -60 && d < 190;
      if (hide !== t.hide) { t.hide = hide; t.node.style.opacity = hide ? 0 : 1; }
    });
    // The buoy rides on the curve and leans with the slope and the speed.
    const slope = Math.atan2(yOf(PORT.tide(h + 0.1)) - yOf(PORT.tide(h - 0.1)), hour * 0.2);
    lean = lerp(lean, clamp(slope * 0.8 - desk.speed * 0.05, -0.7, 0.7), 1 - Math.exp(-dt * 9));
    const bob = desk.reduced ? 0 : Math.sin(HL.chart.seconds * 2) * 1.2;
    const y = yOf(PORT.tide(h)) + bob;
    ui.buoySvg.style.transform = `translateY(${(y - 32).toFixed(1)}px)`;
    ui.buoy.style.transform = `rotate(${lean.toFixed(3)}rad)`;
    ui.level.style.transform = `translateY(${clamp(y - 36, 24, base() - 26).toFixed(1)}px)`;

    const { drag } = desk;
    if (drag) {
      if (hold && desk.drag.by === 'pointer') {
        // Near the edge of a phone, time slides along.
        if (rolling && hold.px !== undefined) {
          const box = ui.lanes.getBoundingClientRect();
          const edge = hold.px < box.left + 44 ? -1 : hold.px > box.right - 44 ? 1 : 0;
          if (edge) { desk.goTo(desk.goal + edge * dt * 9); track(); }
        }
      }
      const c = desk.call(drag.id);
      const item = bars.get(drag.id);
      const homeTop = lanes.get(c.berth).lane;
      const target = lanes.get(drag.berth).lane;
      const laneY = target.offsetTop + target.offsetHeight - homeTop.offsetTop - homeTop.offsetHeight;
      let x = xOf(drag.eta);
      let yy = laneY;
      const byHand = drag.by === 'pointer' && hold && hold.rawX !== undefined;
      if (drag.judge.verdict === 'no' && byHand) {
        // It resists where it can't lie: it lags behind the hand and leans back.
        if (drag.judge.type === 'tide') {
          const windows = desk.tideWindows(c, drag.berth);
          const eta = FIRST + hold.rawX / hour;
          const near = windows.reduce((m, [a, b]) => { const v = clamp(eta, a, b); return Math.abs(v - eta) < Math.abs(m - eta) ? v : m; }, 1e9);
          x = lerp(xOf(near), hold.rawX, 0.42);
          yy = lerp(laneY, hold.rawY, 0.2);
        } else {
          x = hold.rawX;
          yy = hold.rawY * 0.4;
        }
      } else if (byHand) { x = lerp(x, hold.rawX, 0.22); yy = lerp(laneY, hold.rawY, 0.12); }
      const k = desk.reduced ? 1 : 1 - Math.exp(-dt * 24);
      const lastX = item.px;
      item.px = lerp(item.px, x, k);
      item.py = lerp(item.py, yy, k);
      const goal = drag.judge.verdict === 'no' ? -1.6 : clamp((item.px - lastX) * 0.05, -1.4, 1.4);
      item.tilt = desk.reduced ? 0 : lerp(item.tilt, goal, 0.2);
      item.bar.style.transform = `translate(${item.px.toFixed(2)}px, ${item.py.toFixed(2)}px) rotate(${item.tilt.toFixed(2)}deg)`;
      item.bar.classList.toggle('no', drag.judge.verdict === 'no');
      if (rolling || drag.by === 'keys') lanes.forEach(({ why }) => why.style.setProperty('--why', `${rolling ? 34 - shift : 12}px`));
    }
    placeTag();
    // Screen readers hear the time when it comes to rest, not on every frame.
    const now = performance.now();
    if (now - spoken > 400) {
      spoken = now;
      const text = `${day(h)}, ${clock(h)}, ${shownLevel.toLowerCase()}`;
      if (ui.playhead.dataset.text !== text) { ui.playhead.dataset.text = text; ui.playhead.setAttribute('aria-valuenow', h.toFixed(2)); ui.playhead.setAttribute('aria-valuetext', text); }
      if (!desk.drag && flashUntil && now > flashUntil) { flashUntil = 0; hint(); }
    }
  }

  /* ---------- hands on the curve ---------- */
  function scrubbing() {
    let grip = null;
    ui.tide.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const box = ui.tide.getBoundingClientRect();
      const px = e.clientX - box.left;
      ui.tide.setPointerCapture(e.pointerId);
      HL.chart.endOpening();
      desk.play(false);
      desk.held = true;
      grip = { id: e.pointerId, x: px, from: desk.goal, last: px, time: performance.now(), v: 0, near: Math.abs(px - (xOf(desk.time) + slide())) < 26 };
      grip.off = grip.near ? px - (xOf(desk.time) + slide()) : 0;
      if (!rolling) { desk.held = grip.near; desk.goTo(timeAt(px - grip.off)); }
      ui.playhead.focus({ preventScroll: true, focusVisible: false });
    });
    ui.tide.addEventListener('pointermove', (e) => {
      if (!grip || e.pointerId !== grip.id) return;
      const px = e.clientX - ui.tide.getBoundingClientRect().left;
      const now = performance.now();
      const dt = Math.max(1, now - grip.time) / 1000;
      grip.v = lerp(grip.v, (px - grip.last) / dt, 0.4);
      if (px !== grip.last) { grip.time = now; desk.held = true; }
      grip.last = px;
      desk.goTo(rolling ? grip.from - (px - grip.x) / hour : timeAt(px - grip.off));
    });
    const release = (e) => {
      if (!grip || e.pointerId !== grip.id) return;
      desk.held = false;
      // The curve keeps some way on, like the water it stands for.
      const v = performance.now() - grip.time < 70 ? grip.v / hour : 0;
      if (rolling) {
        if (Math.abs(e.clientX - ui.tide.getBoundingClientRect().left - grip.x) < 5) desk.goTo(timeAt(grip.last));
        else desk.goTo(desk.goal - clamp(v * 0.42, -16, 16));
      } else desk.goTo(desk.goal + clamp(v * 0.05, -2, 2));
      grip = null;
    };
    ui.tide.addEventListener('pointerup', release);
    ui.tide.addEventListener('pointercancel', release);
    ui.tide.addEventListener('wheel', (e) => {
      e.preventDefault();
      HL.chart.endOpening();
      desk.play(false);
      desk.goTo(desk.goal + clamp((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1), -240, 240) * 0.009);
    }, { passive: false });
    ui.playhead.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -STEP, ArrowDown: -STEP, ArrowRight: STEP, ArrowUp: STEP, PageDown: -6, PageUp: 6 }[e.key];
      let to = null;
      if (by) to = desk.goal + by * (e.shiftKey ? 4 : 1);
      if (e.key === 'Home') to = FIRST;
      if (e.key === 'End') to = LAST;
      if (to === null) return;
      e.preventDefault();
      HL.chart.endOpening();
      desk.play(false);
      desk.goTo(to);
    });
  }

  /* ---------- sizes ---------- */
  function size() {
    const root = document.documentElement.style;
    root.setProperty('--open', open.toFixed(3));
    root.setProperty('--metre', `${lerp(MINI, full, open).toFixed(4)}px`);
    root.setProperty('--gap', `${lerp(2, rolling ? 5 : 4, open).toFixed(2)}px`);
    const b = ui.strip.offsetHeight;
    root.setProperty('--strip-now', `${b}px`);
    strip.height = b;
    desk.emit('strip', b);
  }
  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    rolling = w < 900;
    tall = ui.tide.offsetHeight;
    wide = ui.tide.clientWidth;
    hour = rolling ? 15 : (wide - 12) / (LAST - FIRST);
    full = rolling ? clamp((h - 380) / 2330, 0.115, 0.16) : clamp((h - 520) / 2330 / 1.45, 0.082, 0.128);
    if (!rolling) { ui.roll.style.transform = ''; ui.laneRoll.style.transform = ''; }
    ui.laneRoll.style.width = `${xOf(LAST)}px`;
    shownTime = null;
    drawTide();
    placeBars();
    size();
    hint();
  }
  function setOpen(yes, focus) {
    openGoal = yes ? 1 : 0;
    ui.strip.classList.toggle('open', yes);
    document.documentElement.classList.toggle('plan-is-open', yes);
    ui.openPlan.setAttribute('aria-expanded', String(yes));
    [ui.lanes, ui.bar].forEach((n) => { n.inert = !yes; });
    if (yes && focus) setFocus(desk.selected || [...bars.keys()].find((k) => bars.get(k).bar.tabIndex === 0));
    if (!yes && focus) ui.openPlan.focus();
    desk.emit('opened', yes);
  }

  function start() {
    Object.assign(ui, { strip: $('strip'), clock: $('clock'), date: $('date'), tide: $('tide'), roll: $('roll'), playhead: $('playhead'), buoy: $('buoy'), level: $('level'),
      berths: $('berths'), lanes: $('lanes'), laneRoll: $('lane-roll'), bar: $('plan-bar'), hint: $('plan-hint'), undo: $('undo'), reset: $('reset'), openPlan: $('open-plan'), tag: $('tag'), say: $('say'), play: $('play') });
    ui.buoySvg = ui.playhead.querySelector('svg');
    buildClock();
    buildPlan();
    scrubbing();
    ui.openPlan.addEventListener('click', () => setOpen(true, true));
    $('close-plan').addEventListener('click', () => setOpen(false, true));
    ui.undo.addEventListener('click', undo);
    ui.reset.addEventListener('click', () => { desk.before(); desk.reset(); say('The plan is back to how it started.'); });
    ui.play.addEventListener('click', () => { HL.chart.endOpening(); desk.play(); });
    $('now').addEventListener('click', () => { HL.chart.endOpening(); desk.play(false); desk.goTo(0); });
    $('rate').addEventListener('change', (e) => { desk.rate = Number(e.target.value); });
    desk.on('play', (yes) => { ui.play.classList.toggle('on', yes); ui.play.setAttribute('aria-label', yes ? 'Pause time' : 'Play time'); });
    desk.on('plan', () => {
      placeBars();
      shownTime = null;
      bars.forEach((b) => { b.share = null; });
      ui.undo.disabled = !desk.changed();
      ui.reset.disabled = !desk.changed();
      hint();
    });
    desk.on('select', ({ id, was }) => {
      if (was) bars.get(was).bar.classList.remove('selected');
      if (id) bars.get(id).bar.classList.add('selected');
      bars.forEach((b, k) => { if (id) b.bar.tabIndex = k === id ? 0 : -1; });
      flashUntil = 0;
      hint();
    });
    desk.on('drag', liveClash);
    desk.on('hover', ({ id }) => bars.forEach((b, k) => b.bar.classList.toggle('hover', k === id)));
    layout();
    setOpen(window.innerWidth >= 900 && window.innerHeight >= 1000);
    open = openGoal;
    size();
  }
  function undo() {
    desk.before();
    const step = desk.undo();
    if (step) { settle(bars.get(step.id), 0, 0, true); say(`Undone. ${desk.call(step.id).name} is back at ${step.before.place.berth}, ${when(step.before.place.eta)}.`); }
  }

  const strip = { start, frame, layout, setOpen, undo, drop, lift, aim, say, flash, height: 160, isOpen: () => openGoal === 1, isRolling: () => rolling, setFocus };
  HL.strip = strip;
})();
