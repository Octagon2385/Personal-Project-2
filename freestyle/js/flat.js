// The flat chart on a plain 2D canvas, for browsers without WebGL 2.
// Same harbour, same tide, same vessels, seen straight from above.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { lerp } = HL.math;
  const H = HL.harbour;
  const cam = HL.camera;
  let canvas;
  let g;
  let decor;
  const cache = new Map();

  // The outline of everything above a height, kept once it has been traced.
  function above(level) {
    const key = Math.round(level * 10) / 10;
    if (!cache.has(key)) {
      const path = new Path2D();
      H.contour(key).forEach((loop) => {
        const n = loop.length;
        const mid = (i) => [(loop[i % n][0] + loop[(i + 1) % n][0]) / 2, (loop[i % n][1] + loop[(i + 1) % n][1]) / 2];
        path.moveTo(...mid(0));
        for (let i = 1; i <= n; i++) path.quadraticCurveTo(...loop[i % n], ...mid(i));
        path.closePath();
      });
      cache.set(key, path);
    }
    return cache.get(key);
  }
  const outline = (poly) => { const p = new Path2D(); poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
  const mixed = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;

  function start(c) {
    canvas = c;
    g = canvas.getContext('2d', { alpha: false });
    decor = { land: [outline(H.northLand), outline(H.southLand)],
      works: [...H.breakwaters, H.jettyHead, HL.math.ribbon(H.trestle, 12), ...H.fingers.map((f) => HL.math.ribbon([f.root, f.tip], f.width))].map(outline),
      print: HL.models.surroundings() };
  }

  function lamp(x, y, r, a) {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, `rgba(255,214,140,${a})`);
    f.addColorStop(1, 'rgba(255,190,110,0)');
    g.fillStyle = f;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function ship(v, night) {
    const c = Math.cos(v.heading);
    const s = Math.sin(v.heading);
    const L = v.length;
    g.save();
    g.transform(c, s, -s, c, v.x, v.y);
    const steps = 18;
    const side = Array.from({ length: steps + 1 }, (_, i) => { const u = -1 + (2 * i) / steps; return [(u * L) / 2, HL.models.halfBeam(v, u, false)]; });
    const hull = outline(side.concat(side.map(([x, y]) => [x, -y]).reverse()));
    g.shadowColor = 'rgba(10,25,45,0.35)';
    g.shadowBlur = 6;
    g.shadowOffsetX = 3;
    g.shadowOffsetY = 3;
    g.fillStyle = `rgb(${(HL.models.hulls[v.agent] || [18, 38, 63]).join(',')})`;
    g.fill(hull);
    g.shadowColor = 'transparent';
    if (v.kind === 'Container') {
      const rand = HL.math.seeded(Number(v.id.slice(-4)));
      for (let x = -L * 0.47; x < L * 0.4; x += 14.4) {
        const wide = HL.models.halfBeam(v, (x * 2) / L, false) * 2 - 4;
        for (let y = -wide / 2; y < wide / 2 - 4; y += 5) { g.fillStyle = `rgb(${HL.models.boxes[Math.floor(rand() * 10)].join(',')})`; g.fillRect(x, y, 12.4, 4.6); }
      }
      g.fillStyle = '#fbfaf5';
      g.fillRect(-L * 0.29, -v.beam * 0.46, 14, v.beam * 0.92);
    } else {
      g.fillStyle = v.kind === 'Tanker' ? '#8f4a3c' : v.kind === 'Bulk' ? '#c9b08c' : '#fbfaf5';
      if (v.kind === 'Bulk') { const holds = Math.round(L / 34); const step = (L * 0.77) / holds; for (let i = 0; i < holds; i++) g.fillRect(-L * 0.32 + step * i, -v.beam * 0.28, step * 0.7, v.beam * 0.56); }
      else g.fillRect(-L * 0.46, -v.beam * 0.42, L * 0.84, v.beam * 0.84);
      g.fillStyle = v.kind === 'Ro-ro' ? '#1546a0' : '#fbfaf5';
      g.fillRect(-L * 0.42, -v.beam * 0.4, 14, v.beam * 0.8);
    }
    g.restore();
    if (night > 0.3) lamp(v.x, v.y, 60, night * 0.5);
  }

  function draw(frame) {
    const k = canvas.width / cam.width;
    const c = cam.centre();
    const tide = PORT.tide(frame.time);
    const { night } = frame;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = mixed([255, 255, 255], [22, 38, 70], night);
    g.fillRect(0, 0, canvas.width, canvas.height);
    const cos = Math.cos(cam.bearing) * cam.scale * k;
    const sin = Math.sin(cam.bearing) * cam.scale * k;
    g.setTransform(cos, sin, -sin, cos, c.x * k - (cos * cam.x - sin * cam.y), c.y * k - (sin * cam.x + cos * cam.y));
    [[10, [223, 241, 248], [18, 34, 66]], [5, [198, 230, 243], [15, 31, 62]], [2, [166, 213, 236], [12, 27, 56]]].forEach(([d, day, dark]) => { g.fillStyle = mixed(day, dark, night); g.fill(above(tide - d), 'evenodd'); });
    g.fillStyle = mixed([169, 201, 143], [30, 46, 44], night);
    g.fill(above(tide), 'evenodd');
    g.strokeStyle = mixed([90, 140, 175], [80, 120, 160], night);
    g.globalAlpha = 0.6;
    [[-2, 0.8], [-5, 1.1], [-10, 1.1], [-15, 0.7], [-20, 1]].forEach(([l, w]) => { g.lineWidth = w / cam.scale; g.stroke(above(l)); });
    g.globalAlpha = 1;
    g.fillStyle = mixed([242, 217, 139], [40, 40, 44], night);
    decor.land.forEach((p) => g.fill(p));
    g.lineWidth = 1.4 / cam.scale;
    g.strokeStyle = mixed([18, 38, 63], [120, 150, 180], night);
    decor.land.forEach((p) => g.stroke(p));
    g.fillStyle = mixed([214, 178, 112], [58, 56, 58], night);
    decor.print.footprints.forEach(([x, y, l, w, turn]) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillRect(-l / 2, -w / 2, l, w); g.restore(); });
    g.fillStyle = mixed([216, 208, 188], [70, 74, 84], night);
    decor.works.forEach((p) => { g.fill(p); g.stroke(p); });
    if (night > 0.05) { g.globalCompositeOperation = 'lighter'; decor.print.lamps.forEach(([x, y, , s]) => lamp(x, y, 40 + s * 50, night * 0.17 * s)); g.globalCompositeOperation = 'source-over'; }
    g.lineCap = 'round';
    frame.vessels.concat(frame.craft).forEach((v) => {
      if (!v.trail || v.trail.length < 2) return;
      g.strokeStyle = mixed([130, 190, 220], [170, 205, 235], night);
      g.lineWidth = 5;
      const off = (p, side) => { const d = (v.beam * 0.4 + p.back * 0.18) * side; return [p.x - Math.sin(p.heading) * d, p.y + Math.cos(p.heading) * d]; };
      for (let i = 0; i < v.trail.length - 1; i++) {
        const [a, b] = [v.trail[i], v.trail[i + 1]];
        g.globalAlpha = 0.5 * a.k * Math.exp(-a.back / 700);
        [1, -1].forEach((side) => { g.beginPath(); g.moveTo(...off(a, side)); g.lineTo(...off(b, side)); g.stroke(); });
      }
      g.globalAlpha = 1;
    });
    frame.craft.forEach((t) => { g.save(); g.translate(t.x, t.y); g.rotate(t.heading); g.fillStyle = t.kind === 'tug' ? '#d3202f' : '#f07a24'; g.beginPath(); g.ellipse(0, 0, t.length / 2, t.beam / 2, 0, 0, 7); g.fill(); g.restore(); });
    frame.vessels.forEach((v) => ship(v, night));
    if (night > 0.05) H.marks.forEach((m) => { if (HL.desk.reduced || H.shining(m.light, frame.seconds)) lamp(m.x, m.y, 50, night); });
  }
  HL.flat = { start, draw };
})();
