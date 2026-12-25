// The chart itself: puts the scene, the lettering, the camera and your hands together.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, smooth, inside } = HL.math;
  const H = HL.harbour;
  const { desk } = HL;
  const cam = HL.camera;
  const { clock, metres } = desk.words;

  const RAISED = (50 * Math.PI) / 180;
  const FONT = 'Saira, "Arial Narrow", sans-serif';
  const still = () => desk.reduced;

  let scenery; // canvas with the harbour
  let sheet; // canvas with the lettering
  let g;
  let ratio = 1;
  let draws; // scene or flat
  let seconds = 0;
  let vessels = [];
  let hits = [];
  let route = null; // the selected vessel's line, and the one it is changing from
  const chart = { ink: 1, reveal: 20000, raised: true, following: false, opening: null, solved: null };

  /* ---------- sizes ---------- */
  function resize() {
    const box = scenery.parentElement.getBoundingClientRect();
    cam.width = Math.max(1, box.width);
    cam.height = Math.max(1, box.height);
    fitPixels();
  }
  function fitPixels() {
    const cap = [0.75, 1, 1.5, 2][chart.quality];
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const fine = Math.min(window.devicePixelRatio || 1, cap);
    scenery.width = Math.round(cam.width * fine);
    scenery.height = Math.round(cam.height * fine);
    sheet.width = Math.round(cam.width * ratio);
    sheet.height = Math.round(cam.height * ratio);
  }

  /* ---------- camera moves ---------- */
  let flight = null;
  let glide = null;
  const ease = (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
  const softOut = (t) => 1 - (1 - t) ** 3;
  const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function fly(to, length = 1.5, options = {}) {
    glide = null;
    const from = { x: cam.x, y: cam.y, scale: cam.scale, pitch: cam.pitch, bearing: cam.bearing };
    const goal = { ...from, ...to };
    goal.bearing = from.bearing + angle(goal.bearing - from.bearing);
    if (still()) length = 0;
    flight = { from, goal, at: 0, length, ...options };
    if (!length) step(1);
  }
  function step(dt) {
    if (flight) {
      flight.at += dt;
      const t = flight.length ? clamp(flight.at / flight.length, 0, 1) : 1;
      const k = (flight.ease || ease)(t);
      const { from, goal } = flight;
      if (flight.track) Object.assign(goal, flight.track());
      const far = Math.hypot(goal.x - from.x, goal.y - from.y) * Math.min(from.scale, goal.scale);
      const dip = clamp((far - 500) / 1400, 0, 0.55) * Math.sin(Math.PI * k); // rise a little on long moves
      cam.scale = Math.exp(lerp(Math.log(from.scale), Math.log(goal.scale), k) - dip);
      // Move over the ground at an even pace on screen, whatever the zoom does.
      const zoom = goal.scale / from.scale;
      const m = Math.abs(zoom - 1) < 0.02 ? k : (1 - zoom ** -k) / (1 - 1 / zoom);
      cam.x = lerp(from.x, goal.x, m);
      cam.y = lerp(from.y, goal.y, m);
      cam.pitch = lerp(from.pitch, goal.pitch, k);
      cam.bearing = lerp(from.bearing, goal.bearing, k);
      if (t >= 1) { const { done } = flight; flight = null; if (done) done(); }
    } else if (glide) {
      cam.x += glide.x * dt;
      cam.y += glide.y * dt;
      const k = Math.exp(-dt * 4.2);
      glide.x *= k;
      glide.y *= k;
      if (Math.hypot(glide.x, glide.y) * cam.scale < 6) glide = null;
    } else if (chart.following && desk.selected) {
      const spot = focus(desk.selected);
      if (spot.pose) {
        const k = still() ? 1 : 1 - Math.exp(-dt * 7);
        cam.x = lerp(cam.x, spot.x, k);
        cam.y = lerp(cam.y, spot.y, k);
      }
    }
    if (!flight || !flight.free) cam.keep();
    cam.update();
  }
  const stop = () => { flight = null; glide = null; };

  function overview() {
    const w = cam.width - cam.inset.left - cam.inset.right;
    const h = cam.height - cam.inset.top - cam.inset.bottom;
    const pitch = chart.raised ? RAISED : 0;
    const tall = h > w * 1.05;
    const scale = tall ? Math.max(w / 3500, h / 5200) : chart.raised ? Math.max(w / 8400, Math.min(w / 6500, h / 2650)) : Math.max(w / 7600, h / 3900);
    // A tall screen looks up the channel to the east, so the harbour fills its height.
    if (tall && chart.raised) return { x: 6000, y: 3010, scale: Math.max(w / 3900, h / 5600), pitch: 0.8, bearing: -1.34 };
    return tall ? { x: 7030, y: 3100, scale, pitch, bearing: 0 }
      : { x: chart.raised ? 5750 : 5500, y: chart.raised ? 2980 : 3000, scale, pitch, bearing: chart.raised ? -0.16 : 0 };
  }
  // Where to look for a call: the vessel if it is on the chart, otherwise its berth.
  function focus(id) {
    const c = desk.call(id);
    const pose = desk.pose(id);
    const p = pose || H.berthPose(c.berth, c);
    return { x: p.x, y: p.y, heading: p.heading, pose, call: c };
  }
  function goToVessel(id, length = 1.9) {
    const spot = focus(id);
    const w = cam.width - cam.inset.left - cam.inset.right;
    const h = cam.height - cam.inset.top - cam.inset.bottom;
    const scale = clamp((Math.min(w, h * 1.5) * 0.52) / spot.call.length, 0.3, 1.5);
    chart.following = true;
    // Raised: come round to look across the vessel from off its bow.
    let { bearing } = cam;
    if (chart.raised) {
      const options = [0.85, -0.85, Math.PI - 0.85, Math.PI + 0.85].map((a) => -spot.heading - Math.PI / 2 + a + Math.PI);
      bearing = options.reduce((best, b) => (Math.abs(angle(b)) < Math.abs(angle(best)) ? b : best));
    } else bearing = 0;
    fly({ x: spot.x, y: spot.y, scale, pitch: chart.raised ? RAISED + 0.1 : 0, bearing }, length, { track: () => { const f = focus(id); return { x: f.x, y: f.y }; } });
  }
  function setRaised(yes) {
    chart.raised = yes;
    const spot = desk.selected && chart.following;
    if (spot) goToVessel(desk.selected, 1.3);
    else { const o = overview(); fly({ pitch: o.pitch, bearing: o.bearing }, 1.3); }
    desk.emit('view', yes);
  }
  function zoom(by, px, py, smoothly) {
    const c = cam.centre();
    const at = cam.ground(px === undefined ? c.x : px, py === undefined ? c.y : py);
    const scale = clamp(cam.scale * by, cam.minScale(), cam.MAX);
    const k = 1 - cam.scale / scale;
    const to = { scale, x: chart.following ? cam.x : cam.x + (at.x - cam.x) * k, y: chart.following ? cam.y : cam.y + (at.y - cam.y) * k };
    if (smoothly) fly(to, 0.35, { ease: softOut });
    else { stop(); Object.assign(cam, to); cam.keep(); cam.update(); }
  }

  /* ---------- hands ---------- */
  function touchable() {
    const fingers = new Map();
    let start = null;
    let last = null;
    let speed = { x: 0, y: 0 };
    let far = 0;
    const local = (e) => { const b = sheet.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const pinch = () => {
      const [a, b] = [...fingers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    const pan = (from, to) => {
      const a = cam.ground(from.x, from.y);
      const b = cam.ground(to.x, to.y);
      const [dx, dy] = [a.x - b.x, a.y - b.y];
      const limit = 900 / cam.scale;
      cam.x += clamp(dx, -limit, limit);
      cam.y += clamp(dy, -limit, limit);
      cam.keep();
      cam.update();
    };
    sheet.addEventListener('pointerdown', (e) => {
      const p = local(e);
      fingers.set(e.pointerId, p);
      try { sheet.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      stop();
      endOpening();
      start = p;
      last = { ...p, time: performance.now() };
      speed = { x: 0, y: 0 };
      if (fingers.size === 1) far = 0;
      last.pinch = fingers.size === 2 ? pinch() : null;
      last.orbit = e.button === 2 || e.ctrlKey || e.shiftKey;
    });
    sheet.addEventListener('pointermove', (e) => {
      const p = local(e);
      if (!fingers.has(e.pointerId)) {
        const id = pick(p, e.pointerType);
        desk.hover(id);
        sheet.style.cursor = id ? 'pointer' : 'grab';
        return;
      }
      const before = fingers.get(e.pointerId);
      fingers.set(e.pointerId, p);
      far += Math.hypot(p.x - before.x, p.y - before.y);
      if (fingers.size === 2) {
        const now = pinch();
        const old = last.pinch;
        zoom(now.d / old.d, now.x, now.y);
        chart.following = false;
        pan(old, now);
        if (cam.pitch > 0.2) { cam.bearing += angle(now.turn - old.turn); cam.update(); }
        last.pinch = now;
        return;
      }
      if (far < 5) return;
      sheet.style.cursor = 'grabbing';
      if (last.orbit) {
        cam.bearing -= (p.x - before.x) * 0.005;
        cam.pitch = clamp(cam.pitch - (p.y - before.y) * 0.004, 0, 1.12);
        cam.keep();
        cam.update();
        const raised = cam.pitch > 0.12;
        if (raised !== chart.raised) { chart.raised = raised; desk.emit('view', raised); }
        return;
      }
      chart.following = false;
      const a = { x: cam.x, y: cam.y };
      pan(before, p);
      const now = performance.now();
      const dt = Math.max(1, now - last.time) / 1000;
      speed = { x: lerp(speed.x, (cam.x - a.x) / dt, 0.35), y: lerp(speed.y, (cam.y - a.y) / dt, 0.35) };
      last.time = now;
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) { far = 99; last = { ...[...fingers.values()][0], time: performance.now() }; return; }
      sheet.style.cursor = 'grab';
      if (far < 6 && e.type === 'pointerup' && !last.orbit) {
        const id = pick(start, e.pointerType);
        if (id) desk.select(id, 'chart');
      } else if (e.type === 'pointerup' && !last.orbit && !still() && performance.now() - last.time < 60) glide = speed;
    };
    sheet.addEventListener('pointerup', up);
    sheet.addEventListener('pointercancel', up);
    sheet.addEventListener('pointerleave', () => { if (!fingers.size) desk.hover(null); });
    sheet.addEventListener('contextmenu', (e) => e.preventDefault());
    sheet.addEventListener('wheel', (e) => {
      e.preventDefault();
      endOpening();
      const p = local(e);
      zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -220, 220) * (e.ctrlKey ? 0.008 : 0.0016)), p.x, p.y);
    }, { passive: false });
    sheet.addEventListener('dblclick', (e) => { const p = local(e); if (!pick(p)) zoom(1.8, p.x, p.y, true); });
    sheet.addEventListener('keydown', (e) => {
      const by = 90 / cam.scale;
      const [c, s] = [Math.cos(cam.bearing), Math.sin(cam.bearing)];
      const move = (x, y) => { endOpening(); chart.following = false; fly({ x: cam.x + (x * c + y * s) * by, y: cam.y + (y * c - x * s) * by }, 0.22, { ease: softOut }); };
      const keys = {
        ArrowLeft: () => move(-1, 0), ArrowRight: () => move(1, 0), ArrowUp: () => move(0, -1), ArrowDown: () => move(0, 1),
        '+': () => zoom(1.35, undefined, undefined, true), '=': () => zoom(1.35, undefined, undefined, true), '-': () => zoom(1 / 1.35, undefined, undefined, true),
        0: () => whole(), v: () => setRaised(!chart.raised),
        ']': () => next(1), '[': () => next(-1), Enter: () => { if (desk.selected) goToVessel(desk.selected); },
      };
      if (keys[e.key] && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); keys[e.key](); }
    });
  }
  function next(by) {
    const list = vessels.slice().sort((a, b) => a.x - b.x);
    if (!list.length) return;
    const i = list.findIndex((v) => v.id === desk.selected);
    desk.select(list[(i + by + list.length + (i < 0 && by < 0 ? 1 : 0)) % list.length].id, 'chart');
  }
  function whole() { chart.following = false; fly(overview(), 1.3); }

  function pick(p, type) {
    const reach = type === 'touch' ? 26 : 9;
    let best = null;
    let near = Infinity;
    hits.forEach((hit) => {
      if (hit.box && p.x > hit.box[0] - 4 && p.x < hit.box[2] + 4 && p.y > hit.box[1] - 4 && p.y < hit.box[3] + 4) { best = hit.id; near = -1; }
      if (near < 0) return;
      if (inside(hit.poly, p.x, p.y)) { best = hit.id; near = 0; return; }
      const d = HL.math.toLine(hit.poly, p.x, p.y, true);
      if (d < reach && d < near) { best = hit.id; near = d; }
    });
    return best;
  }

  /* ---------- lettering ---------- */
  let night = 0;
  const colours = () => (night > 0.5
    ? { ink: '#f2f7fc', halo: 'rgba(8,18,34,0.86)', depth: '#a9cdea', dry: '#c4dcae', note: '#ff9ad2', plate: '#0c1a2e', red: '#ff7a78', blue: '#8fc8ff' }
    : { ink: '#12263f', halo: 'rgba(255,255,255,0.86)', depth: '#2d5f88', dry: '#3d5a2a', note: '#a3176f', plate: '#ffffff', red: '#c2182a', blue: '#1546a0' });
  let pen;
  function write(text, x, y, { size = 13, weight = 600, width = 'normal', italic = false, colour = pen.ink, halo = 3, align = 'left', alpha = 1, spacing = 0 } = {}) {
    g.font = `${italic ? 'italic ' : ''}${weight} ${width === 'normal' ? '' : `${width} `}${size}px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = `${spacing}px`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.globalAlpha = alpha;
    if (halo) {
      g.strokeStyle = pen.halo;
      g.lineWidth = halo;
      g.lineJoin = 'round';
      g.strokeText(text, x, y);
    }
    g.fillStyle = colour;
    g.fillText(text, x, y);
    g.globalAlpha = 1;
  }
  const visible = (p, m = 30) => p && p.x > -m && p.x < cam.width + m && p.y > -m && p.y < cam.height + m;
  const shown = (x, y) => smooth(chart.reveal, chart.reveal - 700, Math.hypot(x - 5900, y - 2900)) * chart.ink;

  function depths(tide) {
    // Numbers show the water there is right now, not just what the chart prints.
    g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    const limits = [0.1, 0.17, 0.3];
    let lastSize = 0;
    H.soundings.forEach((s) => {
      const p = cam.project(s.x, s.y, Math.max(tide, s.z));
      if (!visible(p) || p.size < limits[s.tier]) return;
      const a = shown(s.x, s.y) * smooth(limits[s.tier], limits[s.tier] * 1.25, p.size);
      if (a < 0.05) return;
      if (vessels.some((v) => Math.hypot(v.x - s.x, v.y - s.y) < v.length * 0.5 + 16 / p.size)) return;
      const d = tide - s.z;
      const size = Math.round(clamp(9 + p.size * 7, 10, 15) * 2) / 2;
      if (size !== lastSize) { g.font = `500 condensed ${size}px ${FONT}`; lastSize = size; }
      g.globalAlpha = a * 0.86;
      g.fillStyle = d < 0 ? pen.dry : pen.depth;
      const v = Math.abs(d);
      const whole = Math.floor(v + 0.05);
      const text = String(whole);
      g.textAlign = 'left';
      const w = g.measureText(text).width;
      g.fillText(text, p.x - w / 2, p.y);
      if (v < 20) {
        g.font = `500 condensed ${size * 0.72}px ${FONT}`;
        g.fillText(String(Math.floor((v + 0.05 - whole) * 10)), p.x + w / 2 + 0.5, p.y + size * 0.26);
        lastSize = 0;
      }
      if (d < 0) g.fillRect(p.x - w / 2, p.y + size * 0.55, w, 1);
    });
    g.globalAlpha = 1;
  }

  function placeNames() {
    H.names.forEach((n) => {
      const p = cam.project(n.x, n.y, n.water ? 2 : H.ground(n.x, n.y));
      if (!visible(p, 120)) return;
      const a = shown(n.x, n.y) * smooth([0.05, 0.1, 0.16][n.rank], [0.07, 0.13, 0.2][n.rank], p.size) * smooth(2.2, 1.3, p.size);
      if (a < 0.03) return;
      const size = clamp(n.size * (0.62 + p.size * 1.5), 11, n.size * 1.7);
      write(n.text, p.x, p.y, { size, weight: n.water ? 500 : 650, italic: !!n.water, width: n.water ? 'normal' : 'expanded', colour: n.water ? pen.depth : pen.ink, align: 'center', alpha: a, spacing: n.water && n.rank === 0 ? 4 : 0, halo: 4 });
      if (!n.water && a > 0.4) { const half = g.measureText(n.text).width / 2; plates.push([p.x - half, p.y - size * 0.5, p.x + half, p.y + size * 0.5]); }
    });
  }

  const MARK = { port: '#d3202f', starboard: '#12834a', north: '#15181c', west: '#ffcf1f', special: '#ffcf1f', safe: '#d3202f' };
  function buoys(tide) {
    H.marks.forEach((m) => {
      const p = cam.project(m.x, m.y, tide);
      if (!visible(p) || p.size < 0.07) return;
      const a = shown(m.x, m.y);
      if (a < 0.05) return;
      const k = clamp(0.62 + p.size * 1.1, 0.7, 1.7);
      const lean = still() ? 0 : Math.sin(seconds * 1.3 + m.x) * 0.06;
      g.save();
      g.globalAlpha = a;
      g.translate(p.x, p.y);
      g.rotate(lean);
      g.scale(k, k);
      g.lineWidth = 1.2;
      g.strokeStyle = night > 0.5 ? '#dbe9f6' : '#12263f';
      g.fillStyle = MARK[m.type];
      g.beginPath();
      if (m.type === 'port') g.rect(-3.6, -9, 7.2, 9);
      else if (m.type === 'starboard') { g.moveTo(-4.6, 0); g.lineTo(0, -10); g.lineTo(4.6, 0); g.closePath(); }
      else if (m.type === 'safe') g.arc(0, -4.6, 4.6, 0, Math.PI * 2);
      else g.rect(-2.3, -9, 4.6, 9);
      g.fill();
      g.stroke();
      if (m.type === 'safe') { g.fillStyle = '#fff'; g.fillRect(-1.5, -8.9, 3, 8.6); }
      if (m.type === 'north' || m.type === 'west') {
        g.fillStyle = m.type === 'north' ? '#ffcf1f' : '#15181c';
        g.fillRect(-2.3, m.type === 'north' ? -4.5 : -6, 4.6, m.type === 'north' ? 4.5 : 3);
        g.fillStyle = night > 0.5 ? '#dbe9f6' : '#15181c';
        [0, 1].forEach((i) => { const up = m.type === 'north' || i === 1; const y = -11 - i * 4.6; g.beginPath(); g.moveTo(-2.8, up ? y : y - 4); g.lineTo(2.8, up ? y : y - 4); g.lineTo(0, up ? y - 4 : y); g.fill(); });
      }
      g.restore();
      if (p.size > 0.42) write(`${m.light.char}  ${m.name}`, p.x + 11 * k, p.y - 5, { size: 11.5, width: 'condensed', weight: 550, colour: pen.note, alpha: a * smooth(0.42, 0.52, p.size) });
    });
    H.lights.forEach((l) => {
      if (!l.char) return;
      const p = cam.project(l.x, l.y, l.z);
      if (!visible(p) || p.size < 0.3) return;
      write(l.char, p.x + 9, p.y - 6, { size: 11.5, width: 'condensed', weight: 550, colour: pen.note, alpha: shown(l.x, l.y) * smooth(0.3, 0.4, p.size) });
    });
  }

  const trace = (points, z = 0) => {
    g.beginPath();
    let on = false;
    points.forEach(([x, y]) => {
      const p = cam.project(x, y, z);
      if (!p) { on = false; return; }
      if (on) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
      on = true;
    });
  };
  let plates = []; // where the berth signs are, so vessel names keep off them
  const area = (points, z) => { trace(points.concat([points[0]]), z); };

  function berths(tide, clash) {
    plates = [];
    PORT.berths.forEach((b) => {
      const box = H.berthBox(b.id, 62);
      const drag = desk.drag;
      const bad = clash.find((c) => c.berth === b.id);
      const q = H.quayOf(b.id);
      const mid = H.berthPose(b.id, { length: b.length, beam: 0 });
      if (drag) {
        const c = desk.call(drag.id);
        const target = drag.berth === b.id;
        const j = target ? drag.judge : desk.judge(drag.id, { berth: b.id, eta: drag.eta });
        area(box, tide + 0.6);
        g.strokeStyle = j.verdict === 'fits' ? pen.blue : pen.red;
        g.fillStyle = j.verdict === 'fits' ? 'rgba(40,120,230,0.26)' : 'rgba(211,32,47,0.22)';
        g.globalAlpha = target ? 1 : j.verdict === 'fits' ? 0.55 : 0.18;
        g.fill();
        g.lineWidth = target ? 2.5 : 1.2;
        g.stroke();
        if (target) {
          area(H.footprint(H.berthPose(b.id, c), c.length, c.beam), tide + 1.2);
          g.setLineDash([6, 4]);
          g.strokeStyle = pen.note;
          g.stroke();
          g.setLineDash([]);
        }
        g.globalAlpha = 1;
      } else if (bad && desk.time > bad.from - 5 && desk.time < bad.to + 1) {
        area(box, tide + 0.6);
        const beat = still() ? 0.6 : 0.45 + 0.35 * Math.sin(seconds * 3.2);
        g.strokeStyle = pen.red;
        g.lineWidth = 2.5;
        g.globalAlpha = 0.4 + beat * 0.6;
        g.setLineDash([9, 5]);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      }
      const p = cam.project(mid.x - q.out[0] * (b.id[0] === 'E' ? 56 : b.id[0] === 'F' ? 26 : b.id[0] === 'J' ? -8 : 60), mid.y - q.out[1] * (b.id[0] === 'E' ? 56 : b.id[0] === 'F' ? (b.length / 2 + 26) : b.id[0] === 'J' ? -8 : 60), H.LAND + 1);
      if (!visible(p) || p.size < 0.1) return;
      const a = smooth(0.1, 0.13, p.size) * chart.ink;
      const size = clamp(11 + p.size * 9, 12, 19);
      g.font = `700 ${size}px ${FONT}`;
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const w = g.measureText(b.id).width + size * 0.7;
      if (a > 0.3) plates.push([p.x - w / 2, p.y - size * 0.68, p.x + w / 2, p.y + size * 0.68]);
      g.globalAlpha = a;
      g.fillStyle = bad ? '#c2182a' : '#12263f';
      g.beginPath();
      g.roundRect(p.x - w / 2, p.y - size * 0.68, w, size * 1.36, 3);
      g.fill();
      g.globalAlpha = 1;
      write(b.id, p.x, p.y + 0.5, { size, weight: 700, colour: '#fff', halo: 0, align: 'center', alpha: a });
    });
  }

  // The selected vessel's course, pencilled in like a navigator would, with times on it.
  function course(tide) {
    if (!route) return;
    const v = desk.voyages.get(route.id);
    const drawn = still() ? 1 : clamp((seconds - route.born) / 0.9, 0, 1);
    const lines = (list, alpha, from, to, colour) => {
      list.forEach((line) => {
        const n = line.length;
        const [a, b] = [Math.floor(from * (n - 1)), Math.ceil(to * (n - 1))];
        if (b <= a) return;
        trace(line.slice(a, b + 1), tide + 0.8);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.globalAlpha = alpha * 0.8;
        g.strokeStyle = pen.halo;
        g.lineWidth = 4.5;
        g.stroke();
        g.globalAlpha = alpha;
        g.strokeStyle = colour;
        g.lineWidth = 2;
        g.stroke();
      });
    };
    if (route.old && drawn < 1) lines(route.old, 0.5 * (1 - drawn), ease(drawn), 1, pen.note);
    const list = v.legs.filter((l) => l.route).map((l) => l.route.line);
    // The part that belongs to this hour is solid, the rest is faint.
    const now = v.legs.findIndex((l) => desk.time <= l.to);
    const legs = v.legs.map((l, i) => ({ l, i })).filter((x) => x.l.route);
    legs.forEach(({ l, i }, k) => lines([list[k]], i < now ? 0.25 : k === 0 || legs[k - 1].i < now ? 1 : 0.4, 0, ease(drawn), pen.note));
    g.globalAlpha = 1;
    // Fixes: a small ring and the time.
    if (drawn > 0.8) {
      const step = 0.25;
      let last = null;
      legs.forEach(({ l, i }) => {
        if (i < now) return;
        for (let h = Math.ceil(l.from / step) * step; h < l.to; h += step) {
          const p = l.pose(clamp((h - l.from) / (l.to - l.from), 0, 1), h);
          const q = cam.project(p.x, p.y, tide + 0.8);
          if (!visible(q) || (last && Math.hypot(q.x - last.x, q.y - last.y) < 92)) continue;
          if (vessels.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.length * 0.6)) continue;
          last = q;
          g.beginPath();
          g.arc(q.x, q.y, 4, 0, Math.PI * 2);
          g.fillStyle = pen.plate;
          g.fill();
          g.strokeStyle = pen.note;
          g.lineWidth = 1.8;
          g.stroke();
          write(clock(h), q.x + 9, q.y - 9, { size: 12, width: 'condensed', weight: 600, colour: pen.note });
        }
      });
    }
    // Its place at the berth, drawn to size, with the water it needs.
    const c = desk.call(route.id);
    const pose = desk.pose(route.id);
    if (!pose || pose.state !== 'alongside') {
      if (desk.time < v.berthAt && !desk.drag) {
        const box = H.footprint(H.berthPose(c.berth, c), c.length, c.beam);
        const needs = desk.needsTide(c, c.berth);
        const spare = PORT.tide(desk.time) - needs;
        const short = needs > 0.31 && spare < 0;
        area(box, tide + 0.8);
        g.fillStyle = short ? 'rgba(211,32,47,0.24)' : 'rgba(40,120,230,0.2)';
        g.fill();
        g.setLineDash([7, 5]);
        g.strokeStyle = short ? pen.red : pen.note;
        g.lineWidth = 2;
        g.stroke();
        g.setLineDash([]);
        if (needs > 0.31) {
          const m = cam.project(...Object.values(H.berthPose(c.berth, c)).slice(0, 2), tide);
          if (visible(m)) write(short ? `${metres(-spare)} too shallow now` : `${metres(spare)} to spare now`, m.x, m.y - 26, { size: 14, weight: 650, colour: short ? pen.red : pen.blue, align: 'center', halo: 5 });
        }
      }
    }
  }

  // The chain and the anchor of vessels lying in the roads.
  function anchors(tide) {
    vessels.forEach((v) => {
      if (v.state !== 'anchored') return;
      const { spot } = desk.voyages.get(v.id);
      const bow = cam.project(v.x + Math.cos(v.heading) * v.length * 0.49, v.y + Math.sin(v.heading) * v.length * 0.49, tide + 1);
      const p = cam.project(spot.x, spot.y, tide);
      if (!visible(p) || !bow || p.size < 0.16) return;
      const a = chart.ink * smooth(0.16, 0.24, p.size);
      g.globalAlpha = a;
      g.strokeStyle = pen.note;
      g.lineWidth = 1.4;
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(bow.x, bow.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      g.setLineDash([]);
      const k = clamp(0.8 + p.size * 0.5, 0.9, 1.5);
      g.save();
      g.translate(p.x, p.y);
      g.scale(k, k);
      g.lineCap = 'round';
      const shape = () => { g.beginPath(); g.arc(0, -7, 2, 0, 7); g.moveTo(0, -5); g.lineTo(0, 7); g.moveTo(-3.5, -2); g.lineTo(3.5, -2); g.moveTo(-6, 2); g.quadraticCurveTo(-4.5, 7, 0, 7); g.quadraticCurveTo(4.5, 7, 6, 2); g.stroke(); };
      g.strokeStyle = pen.halo; g.lineWidth = 5; shape();
      g.strokeStyle = pen.note; g.lineWidth = 1.8; shape();
      g.restore();
      g.globalAlpha = 1;
    });
  }

  function labels() {
    hits = [];
    const taken = plates.slice();
    const free = (b) => taken.every((t) => b[2] < t[0] || b[0] > t[2] || b[3] < t[1] || b[1] > t[3]);
    const order = vessels.slice().sort((a, b) => (b.id === desk.selected) - (a.id === desk.selected) || (b.id === desk.hovered) - (a.id === desk.hovered) || b.length - a.length);
    order.forEach((v) => {
      const top = v.z + HL.models.deckHeight(v) + 6;
      const p = cam.project(v.x, v.y, top);
      const poly = H.footprint(v, v.length, v.beam).map(([x, y]) => cam.project(x, y, top)).filter(Boolean).map((q) => [q.x, q.y]);
      if (!visible(p, 200) || poly.length < 4) return;
      const hit = { id: v.id, poly };
      hits.push(hit);
      const selected = v.id === desk.selected;
      const hovered = v.id === desk.hovered;
      if (selected || hovered) {
        const k = selected && !still() ? softOut(clamp((seconds - chosenAt) / 0.5, 0, 1)) : 1;
        const grow = selected ? lerp(120, 26, k) : 16;
        area(H.footprint(v, v.length + grow, v.beam + grow), v.z + v.draft + 1);
        g.lineJoin = 'round';
        g.strokeStyle = pen.halo;
        g.lineWidth = 5;
        g.globalAlpha = k * 0.7;
        g.stroke();
        g.strokeStyle = pen.note;
        g.lineWidth = selected ? 2.5 : 1.6;
        g.globalAlpha = k;
        g.stroke();
        g.globalAlpha = 1;
      }
      const long = Math.max(...poly.map((q) => q[0])) - Math.min(...poly.map((q) => q[0]));
      const high = Math.max(...poly.map((q) => q[1])) - Math.min(...poly.map((q) => q[1]));
      if (Math.max(long, high) < 16 && !selected) return;
      const size = selected ? 15 : 12.5;
      const weight = selected ? 700 : 620;
      g.font = `${weight} ${size}px ${FONT}`;
      if ('letterSpacing' in g) g.letterSpacing = '0px';
      const w = g.measureText(v.name).width;
      const stack = cam.project(v.x, v.y, top + 26);
      const lift = Math.max(14, p.y - (stack ? stack.y : p.y) + 12);
      const spots = [
        [p.x - w / 2, Math.min(...poly.map((q) => q[1])) - lift * 0.55],
        [Math.max(...poly.map((q) => q[0])) + 9, p.y],
        [Math.min(...poly.map((q) => q[0])) - w - 9, p.y],
        [p.x - w / 2, Math.max(...poly.map((q) => q[1])) + 15],
      ];
      const moored = v.state === 'alongside' && (v.berth[0] === 'E' || v.berth[0] === 'F');
      const tries = moored && Math.abs(Math.sin(cam.bearing)) < 0.7 ? [2, 1, 0, 3] : [0, 3, 1, 2];
      for (const i of tries) {
        const [x, y] = spots[i];
        const box = [x - 5, y - size * 0.7, x + w + 5, y + size * 0.7];
        if (!selected && !free(box)) continue;
        taken.push(box);
        hit.box = box;
        g.globalAlpha = chart.ink;
        g.fillStyle = selected ? (night > 0.5 ? '#ff9ad2' : '#a3176f') : pen.plate;
        g.globalAlpha = chart.ink * (selected ? 1 : 0.88);
        g.beginPath();
        g.roundRect(box[0], box[1], box[2] - box[0], box[3] - box[1], 2);
        g.fill();
        write(v.name, x, y + 0.5, { size, weight, colour: selected ? (night > 0.5 ? '#0c1a2e' : '#fff') : hovered ? pen.note : pen.ink, halo: 0, alpha: chart.ink });
        break;
      }
    });
  }

  // The graduated border of a sea chart, always showing the latitude and longitude at the edge.
  function border() {
    const { inset } = cam;
    const [x0, y0, x1, y1] = [0, 0, cam.width, cam.height - inset.bottom];
    const band = 7;
    const strip = (length, at, value, across) => {
      // Follow the edge and change colour at every tenth of a minute (or finer when close).
      const px = across ? cam.scale * 1852 * 0.539 : cam.scale * 1852;
      const unit = [1, 0.5, 0.2, 0.1, 0.05, 0.02].find((u) => px * u < 90) || 0.01;
      const step = 6;
      let from = 0;
      let last = null;
      const notes = [];
      for (let s = 0; s <= length + step; s += step) {
        const q = Math.min(s, length);
        const [x, y] = at(q);
        const world = cam.ground(x, y);
        const v = value(world) / unit;
        const k = Math.floor(v);
        if (last !== null && k !== last) {
          paintBand(from, q, last, across);
          if (Math.max(k, last) % 5 === 0) notes.push([q, Math.max(k, last) * unit]);
          from = q;
        }
        last = k;
        if (q === length) break;
      }
      paintBand(from, length, last, across);
      return notes;
    };
    let side;
    const paintBand = (a, b, k, across) => {
      const on = ((k % 2) + 2) % 2;
      g.fillStyle = on ? (night > 0.5 ? '#c7d8e8' : '#12263f') : (night > 0.5 ? '#0c1a2e' : '#fff');
      if (across) g.fillRect(x0 + a, side, b - a, band);
      else g.fillRect(side, y0 + a, band, b - a);
    };
    g.globalAlpha = 1;
    const lon = (p) => 60 * 3 + 14.2 - p.x / (1852 * 0.539);
    const lat = (p) => 60 * 57 + 21.6 - p.y / 1852;
    side = y1 - band;
    const bottom = strip(x1 - x0, (s) => [x0 + s, y1 - band - 1], lon, true);
    side = x0;
    const left = strip(y1 - y0, (s) => [x0 + band + 1, y0 + s], lat, false);
    side = x1 - band;
    strip(y1 - y0, (s) => [x1 - band - 1, y0 + s], lat, false);
    g.strokeStyle = night > 0.5 ? '#c7d8e8' : '#12263f';
    g.lineWidth = 1;
    g.strokeRect(x0 + band + 0.5, y0 - 2, x1 - x0 - 2 * band - 1, y1 - y0 - band + 1.5);
    const minute = (v) => { const m = ((v % 60) + 60) % 60; return `${Math.floor(v / 60)}° ${m.toFixed(1)}′`; };
    if (cam.width > 700) {
      let lastX = -999;
      bottom.forEach(([s, v]) => { if (s > 60 && s < x1 - 60 && s - lastX > 150) { lastX = s; write(`${minute(v)} W`, x0 + s, y1 - band - 11, { size: 11, width: 'condensed', weight: 550, align: 'center' }); } });
      let lastY = -999;
      left.forEach(([s, v]) => { if (s > 250 && s < y1 - 40 && s - lastY > 130) { lastY = s; write(`${minute(v)} N`, x0 + band + 7, y0 + s, { size: 11, width: 'condensed', weight: 550 }); } });
    }
  }

  // A straight scale bar only makes sense from above.
  function scaleBar() {
    const flat = smooth(0.35, 0.1, cam.pitch);
    if (flat < 0.05 || cam.width < 700) return;
    const m = [2000, 1000, 500, 200, 100, 50].find((v) => v * cam.scale < 190) || 20;
    const w = m * cam.scale;
    const x = 26;
    const y = cam.height - cam.inset.bottom - 40;
    g.globalAlpha = flat;
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? pen.plate : pen.ink;
      g.fillRect(x + (w / 4) * i, y, w / 4, 5);
    }
    g.strokeStyle = pen.ink;
    g.lineWidth = 1;
    g.strokeRect(x, y, w, 5);
    write(m >= 1000 ? `${m / 1000} km` : `${m} m`, x + w + 8, y + 3, { size: 12, width: 'condensed', alpha: flat });
  }

  // A short ring of light on the water when a problem is solved.
  function celebrate(tide) {
    if (!chart.solved) return;
    const t = (seconds - chart.solved.at) / 1.6;
    if (t > 1 || still()) { chart.solved = null; return; }
    const pose = H.berthPose(chart.solved.berth, { length: 300, beam: 40 });
    for (let i = 0; i < 3; i++) {
      const k = clamp(t * 1.4 - i * 0.18, 0, 1);
      if (k <= 0 || k >= 1) continue;
      const r = 60 + 420 * softOut(k);
      trace(Array.from({ length: 49 }, (_, a) => [pose.x + Math.cos((a / 24) * Math.PI) * r, pose.y + Math.sin((a / 24) * Math.PI) * r]), tide + 0.8);
      g.globalAlpha = (1 - k) * 0.9;
      g.strokeStyle = night > 0.5 ? '#8fc8ff' : '#1546a0';
      g.lineWidth = 3 * (1 - k) + 1;
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /* ---------- frame ---------- */
  let chosenAt = -9;
  function frame(dt) {
    seconds += Math.min(dt, 0.1);
    chart.seconds = seconds;
    if (chart.opening) chart.opening(dt);
    step(Math.min(dt, 0.05));
    const h = desk.time;
    const tide = PORT.tide(h);
    night = desk.sun(h).night;
    vessels = HL.fleet.vessels(h);
    draws.draw({ time: h, seconds: still() ? 4 : seconds, vessels, craft: HL.fleet.craft(h), cranes: HL.fleet.cranes(h, still() ? 0 : seconds), ink: chart.ink, reveal: chart.reveal, night });
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, cam.width, cam.height);
    pen = colours();
    const clash = desk.problems.last.filter((p) => p.type === 'overlap');
    if (chart.ink > 0.01) {
      depths(tide);
      buoys(tide);
      berths(tide, clash);
      course(tide);
      anchors(tide);
      placeNames();
      labels();
      celebrate(tide);
    }
    border();
    scaleBar();
  }

  /* ---------- the opening: night on the water, then the sun comes up on this morning ---------- */
  function open(done) {
    const end = overview();
    if (still()) { Object.assign(cam, end); cam.keep(); cam.update(); done(); return; }
    const length = 4.6;
    let at = 0;
    Object.assign(cam, { x: 4300, y: 3080, scale: end.scale * 2.5, pitch: 1.2, bearing: -1.38 });
    chart.ink = 0;
    chart.reveal = 0;
    desk.goTo(-2.6, true);
    desk.goal = 0;
    fly(end, length, { free: true, ease: (t) => { const k = t * t * (3 - 2 * t); return lerp(k, ease(t), 0.35); } });
    chart.opening = (dt) => {
      at += dt;
      const t = clamp(at / length, 0, 1);
      desk.time = lerp(-2.6, 0, smooth(0.02, 0.86, t));
      desk.goal = desk.time;
      desk.speed = 0;
      chart.ink = smooth(0.45, 0.8, t);
      chart.reveal = lerp(0, 9500, smooth(0.42, 1, t));
      if (t >= 1) endOpening();
    };
    chart.opening.done = done;
  }
  function endOpening() {
    if (!chart.opening) return;
    const { done } = chart.opening;
    chart.opening = null;
    chart.ink = 1;
    chart.reveal = 20000;
    desk.goTo(0, true);
    if (flight && flight.free) { const { goal } = flight; fly(goal, 0.7, { ease: softOut }); }
    done();
  }

  function start(sceneCanvas, sheetCanvas) {
    scenery = sceneCanvas;
    sheet = sheetCanvas;
    g = sheet.getContext('2d');
    chart.quality = Math.min(window.innerWidth, window.innerHeight) < 600 ? 2 : 3;
    const wanted = new URLSearchParams(window.location.search).get('flat') === null;
    const solid = wanted && HL.scene.start(scenery);
    draws = solid ? HL.scene : HL.flat;
    chart.solid = solid;
    if (!solid) { HL.flat.start(scenery); chart.raised = false; chart.quality = 3; }
    resize();
    Object.assign(cam, overview());
    cam.keep();
    cam.update();
    touchable();
  }

  // Slower machines get fewer pixels, then plainer light, then the flat chart. The lettering stays sharp.
  let slow = 0;
  let calm = 0;
  function measure(dt) {
    if (!chart.solid) return;
    calm += dt;
    slow = lerp(slow, Math.min(dt, 0.045), 1 - Math.exp(-dt / 0.45)); // a single long frame does not count
    if (chart.quality > 0 ? calm < 0.9 || slow < 0.024 : calm < 1.6 || slow < 0.042) return;
    if (chart.quality === 0) { goFlat(); return; }
    chart.quality = dt > 0.15 ? 0 : chart.quality - 1;
    HL.scene.quality = chart.quality;
    fitPixels();
    calm = 0;
    slow = 0.012;
  }
  function goFlat() {
    const plain = scenery.cloneNode(false); // a canvas can't change from WebGL to 2D
    scenery.replaceWith(plain);
    scenery = plain;
    HL.flat.start(plain);
    draws = HL.flat;
    chart.solid = false;
    chart.quality = 1;
    fitPixels();
    endOpening();
    setRaised(false);
    if (!chart.following) whole();
  }

  desk.on('select', ({ id, was, from }) => {
    chosenAt = seconds;
    route = id ? { id, born: seconds, old: null } : null;
    if (chart.opening) endOpening();
    if (id && from !== 'quiet') goToVessel(id);
    else if (!id && was) { chart.following = false; fly(overview(), 1.4); }
  });
  desk.on('again', ({ id }) => goToVessel(id, 1.2));
  let before = null;
  desk.before = () => { before = desk.selected ? desk.voyages.get(desk.selected).legs.filter((l) => l.route).map((l) => l.route.line) : null; };
  desk.on('plan', () => { if (route) { route = { id: route.id, born: seconds, old: before }; before = null; } });

  Object.assign(chart, { start, frame, resize, open, endOpening, fly, whole, zoom, setRaised, goToVessel, overview, measure, stop,
    vessels: () => vessels, north: () => fly({ bearing: 0 }, 0.6),
    burst: (berth) => { chart.solved = { berth, at: seconds }; } });
  HL.chart = chart;
})();
