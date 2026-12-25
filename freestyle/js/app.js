// Starts everything, runs the loop and connects the parts.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { desk, chart, strip, slip, sound } = HL;
  const cam = HL.camera;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const small = () => window.innerWidth < 900;

  /* ---------- keep the chart's middle clear of the instruments ---------- */
  const goal = { top: 0, right: 0, bottom: 160, left: 0 };
  function insets() {
    const sheet = $('slip');
    const open = !sheet.hidden;
    if (small()) {
      const room = window.innerHeight - strip.height - $('masthead').offsetHeight;
      const tall = strip.isOpen() ? 0 : Math.min(Math.max(210, room * 0.56), 470);
      const up = open && tall ? tall : 0;
      root.style.setProperty('--slip-tall', `${Math.round(tall)}px`);
      root.style.setProperty('--slip-up', `${Math.round(up)}px`);
      root.style.setProperty('--slip-now', '0px');
      sheet.style.visibility = open && !tall ? 'hidden' : '';
      Object.assign(goal, { top: $('solve').classList.contains('shut') ? $('masthead').offsetHeight : 100, right: 0, left: 0, bottom: strip.height + up });
    } else {
      sheet.style.visibility = '';
      const width = open ? sheet.offsetWidth + 7 : 0;
      root.style.setProperty('--slip-now', `${width}px`);
      Object.assign(goal, { top: 0, right: width, bottom: strip.height,
        // A chosen vessel is centred in the water you can see, beside the list of problems.
        left: open && !$('solve').classList.contains('shut') ? $('masthead').offsetWidth : 0 });
    }
  }
  function followInsets(dt) {
    const k = desk.reduced ? 1 : 1 - Math.exp(-dt * 10);
    let moved = false;
    Object.keys(goal).forEach((side) => {
      const d = goal[side] - cam.inset[side];
      if (d === 0) return;
      cam.inset[side] = Math.abs(d) < 0.4 ? goal[side] : cam.inset[side] + d * k;
      moved = true;
    });
    return moved;
  }

  /* ---------- day and night for the instruments ---------- */
  let dark = null;
  function theme() {
    const now = desk.sun(desk.time).night > 0.5;
    if (now === dark) return;
    dark = now;
    root.dataset.light = now ? 'night' : 'day';
    document.querySelector('meta[name="theme-color"]').content = now ? '#0c1a2e' : '#ffffff';
  }

  /* ---------- a tide-bound vessel floats when the tide reaches its berth ---------- */
  let wet = null;
  function floatMoment() {
    const c = desk.selected && desk.call(desk.selected);
    const needs = c ? desk.needsTide(c, c.berth) : 0;
    if (!c || needs <= 0.31 || desk.time > c.eta) { wet = null; return; }
    const now = PORT.tide(desk.time) >= needs;
    if (wet === false && now && Math.abs(desk.speed) < 14) {
      const text = `${c.berth} now has enough water for ${c.name}.`;
      chart.burst(c.berth);
      strip.flash(text, 'fits');
      strip.say(text);
      sound.bell(1);
    }
    wet = now;
  }

  /* ---------- watching a solved problem play out ---------- */
  let show = null;
  function endShow() {
    if (!show) return;
    desk.rate = show.rate;
    show = null;
  }
  function watch(p) {
    chart.endOpening();
    endShow();
    const calls = p.ids.map((id) => desk.call(id)).sort((a, b) => a.eta - b.eta);
    const c = calls[calls.length - 1];
    const v = desk.voyages.get(c.id);
    const both = p.type === 'overlap' && calls[0].berth === c.berth;
    if (small()) { slip.shut(true); strip.setOpen(false); }
    desk.play(false);
    if (desk.selected) desk.select(null);
    desk.goTo(both ? desk.voyages.get(calls[0].id).leaveAt - 0.15 : v.berthAt - 1);
    const pose = HL.harbour.berthPose(c.berth, c);
    const q = HL.harbour.quayOf(c.berth);
    chart.following = false;
    const width = cam.width - cam.inset.left - cam.inset.right;
    chart.fly({ x: pose.x + q.out[0] * 420, y: pose.y + q.out[1] * 420, scale: Math.max(0.22, Math.min(0.62, width / 2300)),
      pitch: chart.raised ? 1.02 : 0, bearing: chart.raised ? (c.berth[0] === 'E' ? -0.95 : -0.5) : 0 }, 2.2);
    show = { until: v.berthAt + 0.6, rate: desk.rate, wait: 1.5, going: false };
  }
  function director(dt) {
    if (!show) return;
    if (!show.going) {
      show.wait -= dt;
      if (show.wait <= 0) { show.going = true; desk.rate = 0.28; desk.play(true); }
    } else if (!desk.playing || desk.time >= show.until) {
      endShow();
      desk.play(false);
    }
  }

  /* ---------- the address: #VM-2412 selects that call ---------- */
  function fromAddress(first) {
    let id = '';
    try { id = decodeURIComponent(window.location.hash.slice(1)).toUpperCase(); } catch { /* not a call */ }
    if (!PORT.call(id)) { if (!first) desk.select(null); return false; }
    if (desk.selected !== id) desk.select(id, first ? 'link' : 'address');
    const v = desk.voyages.get(id);
    // Go to a moment when the vessel is on the chart.
    if (!desk.pose(id)) desk.goTo(desk.time < v.starts ? v.berthAt - 0.9 : v.leaveAt - 0.5);
    return true;
  }

  /* ---------- loop ---------- */
  let last = 0;
  let running = false;
  let spoke = 0;
  function loop(now) {
    if (!running) return;
    window.requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = now;
    desk.tick(dt);
    if (followInsets(dt)) cam.keep();
    strip.frame(dt);
    chart.frame(dt);
    slip.frame(desk.time);
    theme();
    floatMoment();
    director(dt);
    sound.frame(desk.time);
    chart.measure(dt);
    $('needle').style.transform = `rotate(${((cam.bearing * 180) / Math.PI).toFixed(1)}deg)`;
    if (now - spoke > 1500) {
      spoke = now;
      const count = (...states) => chart.vessels().filter((v) => states.includes(v.state)).length;
      const text = `${desk.words.day(desk.time)}, ${desk.words.clock(desk.time)}. ${count('alongside')} vessels alongside, ${count('anchored', 'anchoring')} at anchor, ${count('inbound', 'outbound', 'berthing', 'leaving', 'weighing')} moving.`;
      if ($('chart-now').textContent !== text) $('chart-now').textContent = text;
    }
  }
  function run(yes) {
    if (yes === running) return;
    running = yes;
    if (yes) { last = performance.now(); window.requestAnimationFrame(loop); }
  }

  /* ---------- start ---------- */
  function start() {
    strip.start();
    insets();
    Object.assign(cam.inset, goal);
    chart.start($('scene'), $('sheet'));
    slip.start();
    if (!chart.solid) $('view-mode').hidden = true;

    ['strip', 'panel', 'opened'].forEach((name) => desk.on(name, insets));
    desk.on('view', (raised) => {
      $('view-mode').hidden = !chart.solid;
      const b = $('view-mode');
      b.dataset.raised = String(raised);
      b.title = raised ? 'Flat chart' : 'Raised view';
      b.setAttribute('aria-label', b.title);
    });
    desk.on('select', ({ id, from }) => {
      if (from !== 'address') { try { window.history.replaceState(null, '', id ? `#${id}` : window.location.pathname + window.location.search); } catch { /* opened as a file */ } }
      wet = null;
      if (id) endShow();
    });
    desk.on('plan', ({ solved = [], step, side }) => {
      insets();
      if (!solved.length || side !== 'after') return;
      const p = solved[0];
      const all = desk.problems.last.length ? '' : ' All problems are solved.';
      chart.burst(desk.call(step.id).berth);
      sound.bell(2);
      strip.solvedText = `Solved. ${p.type === 'overlap' ? `${p.berth} is clear.` : `High water is booked for ${desk.call(step.id).name}.`}${all}`;
      if (small()) slip.shut(false);
      const flags = document.querySelector('.solved .hoist');
      if (flags) setTimeout(() => flags.classList.add('ripple'), 900);
    });

    const click = (id, action) => $(id).addEventListener('click', () => { chart.endOpening(); action(); });
    click('view-mode', () => chart.setRaised(!chart.raised));
    click('north', () => chart.north());
    click('closer', () => chart.zoom(1.5, undefined, undefined, true));
    click('wider', () => chart.zoom(1 / 1.5, undefined, undefined, true));
    click('whole', () => chart.whole());
    $('sound').addEventListener('click', () => $('sound').setAttribute('aria-pressed', String(sound.toggle())));

    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.target.matches('input[type="search"]')) {
        const key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); strip.undo(); }
        else if (key === 'y' || key === 'z') { e.preventDefault(); desk.before(); const s = desk.redo(); if (s) strip.say(`${desk.call(s.id).name} moved again.`); }
        return;
      }
      if (e.key === ' ' && !e.target.matches('button, input, a')) { e.preventDefault(); chart.endOpening(); desk.play(); }
      if (e.key === 'Escape') {
        if (desk.drag) strip.drop(false);
        else if (slip.panel() === 'vessels' || slip.panel() === 'built') slip.openPanel(null);
        else if (desk.selected) desk.select(null);
        else chart.endOpening();
      }
    });
    window.addEventListener('hashchange', () => fromAddress(false));
    let wait;
    window.addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { strip.layout(); insets(); chart.resize(); cam.keep(); cam.update(); }, 60); });
    document.addEventListener('visibilitychange', () => { run(!document.hidden); sound.sleep(document.hidden); });
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => { desk.reduced = e.matches; });
    if (document.fonts && document.fonts.load) Promise.all(['600 14px Saira', '700 30px Saira'].map((f) => document.fonts.load(f))).then(() => strip.layout()).catch(() => {});

    theme();
    if (!fromAddress(true)) { chart.open(() => {}); slip.warm(); }
    run(!document.hidden);
  }
  HL.app = { watch };
  start();
})();
