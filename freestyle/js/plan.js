// The harbour master's desk: chosen time, plan, selection, undo and the list of problems.
// Everything on the page reads from here and listens for changes.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, smooth } = HL.math;

  const FIRST = -24;
  const LAST = 48;
  const STEP = 0.25; // calls are planned in quarter hours

  /* ---------- words for times ---------- */
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const two = (n) => String(n).padStart(2, '0');
  const dateAt = (h) => PORT.at(Math.round(h * 60) / 60);
  const clock = (h) => { const d = dateAt(h); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
  const day = (h) => { const d = dateAt(h); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const when = (h) => (dateAt(h).getDate() === PORT.now.getDate() ? clock(h) : `${DAYS[dateAt(h).getDay()].slice(0, 3)} ${clock(h)}`);
  const span = (hours) => {
    const m = Math.round(Math.abs(hours) * 60);
    if (m < 60) return `${m} min`;
    return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
  };
  const metres = (m, digits = 1) => `${m.toFixed(digits)} m`;

  /* ---------- sun ---------- */
  const RISE = 6.1;
  const DAYLIGHT = 12.2;
  function sun(h) {
    const t = (((PORT.now.getHours() + PORT.now.getMinutes() / 60 + h) % 24) + 24) % 24;
    const share = ((t - RISE + 24) % 24) / DAYLIGHT; // 0 at sunrise, 1 at sunset
    const height = share <= 1 ? 34 * Math.sin(Math.PI * share) : -34 * Math.sin((Math.PI * (share - 1) * DAYLIGHT) / (24 - DAYLIGHT));
    const azimuth = ((90 + (((t - RISE + 24) % 24) / 24) * 360) * Math.PI) / 180;
    return { height, azimuth, night: 1 - smooth(-7, 2, height), low: 1 - smooth(3, 17, Math.abs(height)) };
  }

  /* ---------- state ---------- */
  const listeners = {};
  const on = (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); };
  const emit = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));

  const plan = new Map(PORT.calls.map((c) => [c.id, { berth: c.berth, eta: c.eta, etd: c.etd }]));
  const booked = new Set(); // tide-bound calls whose high water has been booked
  const history = [];
  const future = [];
  let voyages;
  let calls;

  const desk = {
    FIRST, LAST, STEP,
    time: 0, goal: 0, speed: 0, playing: false, rate: 0.5, held: false,
    selected: null, hovered: null, drag: null,
    reduced: window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
    on, emit,
    words: { clock, day, when, span, metres, dateAt },
    sun,
  };

  function refresh() {
    calls = PORT.calls.map((c) => ({ ...c, ...plan.get(c.id) }));
    voyages = HL.voyages.sailAll(calls);
    desk.calls = calls;
    desk.voyages = voyages;
  }
  desk.call = (id) => calls.find((c) => c.id === id);
  desk.pose = (id, h = desk.time) => voyages.get(id).pose(h);

  /* ---------- rules ---------- */
  // A vessel that unloads rises in the water. Metres per hour.
  const lift = (c, stay) => (c.unit === 't' ? c.amount / (c.length * c.beam * 0.87) / stay : 0);
  desk.lift = (c) => lift(c, c.etd - c.eta);
  // Water under the keel at a berth, in metres.
  desk.keel = (c, h) => PORT.berth(c.berth).depth + PORT.tide(h) - c.draft
    + (h > c.eta && PORT.berth(c.berth).depth < c.draft + PORT.KEEL ? lift(c, c.etd - c.eta) * (Math.min(h, c.etd) - c.eta) : 0);
  const needsTide = (c, berth) => c.draft + PORT.KEEL - PORT.berth(berth).depth;
  desk.needsTide = needsTide;
  function floats(c, berth, eta, stay) {
    const needs = needsTide(c, berth);
    if (needs <= 0) return { ok: true };
    for (let h = eta - 0.25; h < eta + stay; h += 0.2) {
      const spare = PORT.tide(h) + (h > eta ? lift(c, stay) * (h - eta) : 0) - needs;
      if (spare < 0) return { ok: false, at: h, short: -spare, arriving: h <= eta + 0.2 };
    }
    return { ok: true };
  }
  // Times a vessel can arrive and stay afloat, as [from, to] pairs.
  desk.tideWindows = (c, berth, stay = c.etd - c.eta) => {
    const list = [];
    let open = null;
    for (let h = FIRST - 6; h <= LAST + 12; h += 0.1) {
      const ok = floats(c, berth, h, stay).ok;
      if (ok && open === null) open = h;
      if (!ok && open !== null) { list.push([open, h]); open = null; }
    }
    if (open !== null) list.push([open, LAST + 12]);
    return list;
  };

  desk.locked = (id) => {
    const c = desk.call(id);
    if (c.etd <= 0) return `${c.name} has already sailed`;
    if (c.eta <= 0) return `${c.name} is already alongside`;
    if (PORT.call(id).eta - HL.voyages.PASSAGE < 0) return `${c.name} is already in the channel with a pilot on board`;
    return '';
  };

  // Does a call fit there and then? verdict: 'fits', 'clash' (allowed, but unresolved) or 'no'.
  desk.judge = (id, change = {}) => {
    const c = desk.call(id);
    const berth = change.berth || c.berth;
    const eta = change.eta === undefined ? c.eta : change.eta;
    const stay = c.etd - c.eta;
    const etd = eta + stay;
    const found = PORT.issues(c, { berth, eta, etd }, calls);
    const has = (type) => found.find((f) => f.type === type);
    if (has('kind')) return { verdict: 'no', text: `${has('kind').text}.` };
    if (has('length')) return { verdict: 'no', text: `Too long. ${has('length').text}.` };
    if (eta < HL.voyages.PASSAGE) return { verdict: 'no', text: `Too soon. ${c.name} needs ${span(HL.voyages.PASSAGE)} to come up the channel.` };
    const water = floats(c, berth, eta, stay);
    if (!water.ok) {
      const next = desk.tideWindows(c, berth, stay).find(([, to]) => to > eta);
      const again = next ? ` Come in between ${when(Math.max(next[0], 0))} and ${when(next[1])}.` : '';
      return { verdict: 'no', type: 'tide', text: `Too shallow at ${when(water.at)}. ${c.name} needs ${metres(needsTide(c, berth))} of tide at ${berth}.${again}` };
    }
    const clash = has('overlap');
    if (clash) {
      const other = desk.call(clash.with);
      const text = other.eta <= eta ? `${other.name} is at ${berth} until ${when(other.etd)}.` : `${other.name} comes to ${berth} at ${when(other.eta)}.`;
      return { verdict: 'clash', type: 'overlap', with: other.id, text: `Clash. ${text}` };
    }
    const late = eta - PORT.call(id).eta;
    const needs = needsTide(c, berth);
    let extra = '';
    if (needs > 0.31) extra = ` ${metres(PORT.tide(eta))} of tide, ${metres(needs)} needed.`;
    else if (late >= 1.3) extra = ` It waits ${span(late)} at anchor first.`;
    return { verdict: 'fits', text: `Fits. ${when(eta)} to ${when(etd)} at ${berth}.${extra}` };
  };
  // The first time from `from` on when the call fits, or null.
  desk.nextFit = (id, berth, from) => {
    for (let h = Math.ceil(from / STEP) * STEP; h < LAST; h += STEP) if (desk.judge(id, { berth, eta: h }).verdict === 'fits') return h;
    return null;
  };

  /* ---------- problems to solve ---------- */
  desk.problems = () => {
    const list = [];
    calls.forEach((c) => {
      PORT.issues(c, {}, calls).forEach((f) => {
        if (f.type === 'overlap') {
          const other = desk.call(f.with);
          if (c.eta > other.eta || (c.eta === other.eta && c.id > other.id)) {
            list.push({ key: `overlap ${[c.id, other.id].sort().join(' ')}`, type: 'overlap', ids: [other.id, c.id], berth: c.berth, from: c.eta, to: Math.min(c.etd, other.etd) });
          }
        } else if (f.type === 'tide' && needsTide(c, c.berth) > 0.31 && !booked.has(c.id)) {
          list.push({ key: `tide ${c.id}`, type: 'tide', ids: [c.id], berth: c.berth, needs: needsTide(c, c.berth), window: desk.tideWindows(c, c.berth).find(([, to]) => to > c.eta) });
        }
      });
    });
    return list;
  };

  /* ---------- changes ---------- */
  function apply(step, side) {
    plan.set(step.id, { ...step[side].place });
    if (step[side].booked) booked.add(step.id);
    else booked.delete(step.id);
    const before = desk.problems.last || [];
    refresh();
    desk.problems.last = desk.problems();
    const left = new Set(desk.problems.last.map((p) => p.key));
    const solved = before.filter((p) => !left.has(p.key));
    emit('plan', { id: step.id, side, step, solved });
  }
  const snapshot = (id) => ({ place: { ...plan.get(id) }, booked: booked.has(id) });
  desk.move = (id, change) => {
    const from = snapshot(id);
    const c = desk.call(id);
    const eta = change.eta === undefined ? c.eta : change.eta;
    const to = { place: { berth: change.berth || c.berth, eta, etd: eta + (c.etd - c.eta) }, booked: false };
    to.booked = needsTide(c, to.place.berth) > 0.31; // the times were checked before the move
    if (from.place.berth === to.place.berth && from.place.eta === eta && from.booked === to.booked) return;
    const step = { id, before: from, after: to };
    history.push(step);
    future.length = 0;
    apply(step, 'after');
  };
  desk.undo = () => {
    const step = history.pop();
    if (!step) return null;
    future.push(step);
    apply(step, 'before');
    return step;
  };
  desk.redo = () => {
    const step = future.pop();
    if (!step) return null;
    history.push(step);
    apply(step, 'after');
    return step;
  };
  desk.reset = () => {
    history.length = 0;
    future.length = 0;
    booked.clear();
    PORT.calls.forEach((c) => plan.set(c.id, { berth: c.berth, eta: c.eta, etd: c.etd }));
    refresh();
    desk.problems.last = desk.problems();
    emit('plan', { solved: [], reset: true });
  };
  desk.changed = () => history.length > 0;
  desk.canRedo = () => future.length > 0;

  desk.select = (id, from) => {
    if (id && !desk.call(id)) return;
    if (desk.selected === id) { if (id) emit('again', { id, from }); return; }
    const was = desk.selected;
    desk.selected = id;
    emit('select', { id, was, from });
  };
  desk.hover = (id) => {
    if (desk.hovered === id) return;
    desk.hovered = id;
    emit('hover', { id });
  };

  /* ---------- time ---------- */
  desk.goTo = (h, instant) => {
    desk.goal = clamp(h, FIRST, LAST);
    if (instant || desk.reduced) { desk.time = desk.goal; desk.speed = 0; }
  };
  desk.play = (yes = !desk.playing) => {
    if (yes && desk.goal >= LAST - 0.01) desk.goTo(FIRST);
    desk.playing = yes;
    emit('play', yes);
  };
  let tickWait = 0;
  desk.tick = (dt) => {
    if (desk.playing) {
      if (desk.reduced) {
        // Calm version: a quarter of an hour at a time.
        tickWait += dt;
        if (tickWait > 0.125 / desk.rate) { tickWait = 0; desk.goTo(desk.goal + 0.25); }
      } else desk.goal = Math.min(LAST, desk.goal + desk.rate * dt);
      if (desk.goal >= LAST) desk.play(false);
    }
    // A damped spring: time has weight, catches up fast and settles softly.
    const stiff = desk.held ? 420 : 130;
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < steps; i++) {
      const s = dt / steps;
      desk.speed += (stiff * (desk.goal - desk.time) - 2 * Math.sqrt(stiff) * desk.speed) * s;
      if (!desk.held) desk.speed = clamp(desk.speed, -40, 40); // long jumps take their time
      desk.time += desk.speed * s;
    }
    if (Math.abs(desk.goal - desk.time) < 0.0004 && Math.abs(desk.speed) < 0.002) { desk.time = desk.goal; desk.speed = 0; }
    desk.time = clamp(desk.time, FIRST - 0.2, LAST + 0.2);
  };

  /* ---------- plain words for what a vessel is doing ---------- */
  desk.doing = (id, h = desk.time) => {
    const c = desk.call(id);
    const v = voyages.get(id);
    const pose = v.pose(h);
    if (!pose) {
      if (h > v.ends) return { key: 'gone', text: `Sailed for ${c.to}` };
      return { key: 'sea', text: `At sea, on the chart in ${span(v.starts - h)}` };
    }
    const late = v.berthAt > c.eta + 0.7;
    switch (pose.state) {
      case 'anchored': case 'anchoring': return { key: 'anchor', text: late && h >= c.eta ? `At anchor, waiting for ${c.berth} to clear` : `At anchor until ${when(v.anchored.to)}` };
      case 'weighing': return { key: 'moving', text: 'Lifting the anchor' };
      case 'inbound': return { key: 'moving', text: v.anchored && h < v.anchored.from ? 'Heading for the anchorage' : `In the channel, alongside at ${when(v.berthAt)}` };
      case 'berthing': return { key: 'moving', text: `Coming alongside ${c.berth}` };
      case 'alongside': return { key: 'berth', text: `Alongside ${c.berth} until ${when(v.leaveAt)}` };
      case 'leaving': return { key: 'moving', text: `Leaving ${c.berth}` };
      default: return { key: 'moving', text: `Outbound for ${c.to}` };
    }
  };
  // Share of the cargo on board, 1 to 0 and, for box ships and ferries, back to 1.
  desk.cargo = (id, h = desk.time) => {
    const c = desk.call(id);
    const v = voyages.get(id);
    const p = clamp((h - v.berthAt) / (v.leaveAt - v.berthAt), 0, 1);
    return { progress: p, returns: c.unit !== 't' };
  };

  refresh();
  desk.problems.last = desk.problems();
  HL.desk = desk;
})();
