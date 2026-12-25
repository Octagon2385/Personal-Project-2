// The scene: fourteen vessels and one line. Left of the line a vessel is a table row, right of it
// a ship. What a vessel looks like depends only on where the line is, so the change follows the
// pointer exactly and can be stopped or reversed at any point.
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const scene = $('scene');
  const mast = $('mast');
  const canvas = $('fleet');
  const ctx = canvas.getContext('2d');
  const tableSide = $('tableSide');
  const grip = $('grip');
  const counters = $('counters');
  const picker = $('picker');
  const doors = [$('doorElements'), $('doorFreestyle')];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const INK = '#12263f';
  const RED = '#d3202f';
  const MAGENTA = '#b3207f';
  const TEXT = '"Atkinson Hyperlegible Next", "Segoe UI", sans-serif';
  const DISPLAY = 'Saira, "Arial Narrow", sans-serif';
  const HULL = { Container: '#1546a0', Bulk: '#d3202f', Tanker: '#12263f', 'Ro-ro': '#ffcf1f' };
  const DECK = { Container: '#6f93d6', Bulk: '#f6b7ae', Tanker: '#5c7391', 'Ro-ro': '#ffffff' };
  const CELLS = 6;

  // Motion. Every spring here can be retargeted while it is moving.
  const SPRING = {
    drop: { k: 210, damp: 0.62 }, // letting go of the line
    glide: { k: 80, damp: 0.86 }, // keys, clicks and door previews
    open: { k: 26, damp: 0.74 }, // the opening
    enter: { k: 60, damp: 1 }, // through a door
  };
  const CHANGE_RATE = 2.6; // how much of a full change a vessel can make in a second

  const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const ramp = (v, lo, hi) => smooth(clamp((v - lo) / (hi - lo)));

  /* ---------- Vessels ---------- */

  // Where the vessels that are not in a berth lie, as (u, v) on the chart.
  const AT_SEA = {
    'VM-2403': { from: [0.41, 0.17], to: [0.33, 0.11] },
    'VM-2409': { from: [0.625, 0.27], to: [0.695, 0.47] },
    'VM-2410': { from: [0.33, 0.35], to: [0.43, 0.29] },
    'VM-2412': { from: [0.235, 0.455], to: [0.33, 0.42] },
    'VM-2418': { from: [0.15, 0.635], to: [0.205, 0.61] },
    'VM-2416': { from: [0.125, 0.18], to: [0.205, 0.215] },
    'VM-2411': { from: [0.31, 0.79], heading: 196 },
    'VM-2415': { from: [0.415, 0.72], heading: 200 },
  };
  // A phone has less sea, so there they lie further apart.
  const AT_SEA_NARROW = {
    'VM-2403': { from: [0.52, 0.12], to: [0.46, 0.09] },
    'VM-2409': { from: [0.625, 0.27], to: [0.67, 0.44] },
    'VM-2410': { from: [0.42, 0.31], to: [0.47, 0.275] },
    'VM-2412': { from: [0.25, 0.46], to: [0.29, 0.44] },
    'VM-2418': { from: [0.25, 0.68], to: [0.28, 0.665] },
    'VM-2416': { from: [0.22, 0.13], to: [0.25, 0.15] },
    'VM-2411': { from: [0.31, 0.89], heading: 196 },
    'VM-2415': { from: [0.5, 0.8], heading: 200 },
  };
  const vessels = window.PORT.calls
    .filter((call) => call.status === 'Alongside' || AT_SEA[call.id])
    .sort((a, b) => a.eta - b.eta)
    .map((call, i) => ({
      call, i, p: 1, slot: 0, open: 0, openV: 0, point: 0, gust: 0, roll: { text: '', old: '', at: -9 },
    }));
  const day = (h) => {
    const date = window.PORT.at(h);
    const two = (v) => String(v).padStart(2, '0');
    return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()]} ${two(date.getHours())}:${two(date.getMinutes())}`;
  };

  /* ---------- Layout ---------- */

  let W = 0;
  let H = 0;
  let T = 0; // where the scene proper starts, under the heading
  let geo;
  let landPath;
  let table;
  let logo;
  const nodes = Array.from({ length: 13 }, () => ({ x: 0, v: 0 })); // the line, as a sprung string
  const line = { x: 0, v: 0, at: 0.5, spring: SPRING.glide, held: false, offset: 0 };

  function layout() {
    const old = W;
    W = scene.clientWidth;
    H = scene.clientHeight;
    T = mast.offsetTop + mast.offsetHeight + (W > 700 ? 16 : 10);
    geo = window.CHART.build($('chart'), W, H, T);
    landPath = new Path2D(geo.land);
    const sharp = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(7e6 / (W * H)));
    canvas.width = Math.round(W * sharp);
    canvas.height = Math.round(H * sharp);
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);

    const edge = parseFloat(getComputedStyle(mast).paddingLeft);
    const wide = geo.wide;
    const columns = wide
      ? [['Vessel', 204], ['Arrival', 108], ['Berth', 66], ['Status', 136], ['Cargo', 156], ['Quantity', 142], ['From', 122], ['To', 122], ['Agent', 150]]
      : [['Vessel', 142], ['Arrival', 88], ['Berth', 54], ['Status', 116]];
    const sum = (list) => list.reduce((total, [, width]) => total + width, 0);
    const spare = Math.max(0, W - edge * 2 - 30 - sum(columns)); // goes to the columns past the middle
    const half = W / 2 - edge - 30 - sum(columns.slice(0, 5));
    const widen = columns.map(([, width], i) => (i < 5 ? clamp(half, 0, spare * 0.6) / 5 : (spare - clamp(half, 0, spare * 0.6)) / (columns.length - 5)));
    let x = wide ? edge : 8;
    const left = x;
    table = { left, top: T + 34, columns: columns.map(([name, width], i) => { const col = { name, x, end: x + width + (wide ? widen[i] : 0) }; x = col.end; return col; }) };
    scene.style.setProperty('--table-top', `${T}px`);

    const flags = mast.querySelector('.port-flags').getBoundingClientRect();
    const box = scene.getBoundingClientRect();
    logo = { x: flags.left - box.left, y: flags.top - box.top, size: flags.height };

    const count = nodes.length - 1;
    nodes.forEach((node, i) => { node.y = (H * i) / count; });
    if (old) {
      line.x *= W / old;
      nodes.forEach((node) => { node.x *= W / old; });
    }
    vessels.forEach(place);
  }

  // Works out where a vessel lies on the chart right now, and how big it is there.
  function place(v) {
    const { call } = v;
    const k = geo.metre;
    v.L = call.length * k;
    v.B = Math.max(geo.wide ? 11 : 7, call.beam * k * 1.42);
    v.bow = v.L * (call.kind === 'Tanker' || call.kind === 'Bulk' ? 0.13 : call.kind === 'Ro-ro' ? 0.2 : 0.24);
    const sea = (geo.wide ? AT_SEA : AT_SEA_NARROW)[call.id];
    if (sea) {
      const V = H - T;
      const go = sea.to ? 1 - Math.exp(-clock / 46) : 0;
      const [u, w] = sea.to ? [mix(sea.from[0], sea.to[0], go), mix(sea.from[1], sea.to[1], go)] : sea.from;
      v.x = Math.max(u * W, edgeRoom() + v.L / 2 + 8);
      v.y = T + w * V;
      v.heading = sea.to
        ? Math.atan2((sea.to[1] - sea.from[1]) * V, (sea.to[0] - sea.from[0]) * W)
        : ((sea.heading + Math.sin(clock * 0.22 + v.i) * 4) * Math.PI) / 180;
      v.speed = sea.to ? 1 - go : 0;
    } else {
      const berth = geo.berths[call.berth];
      v.x = berth.x - (berth.side === 'west' ? v.B / 2 + 4 : 0);
      v.y = berth.y + (berth.side === 'south' ? v.B / 2 + 4 : berth.side === 'north' ? -v.L / 2 - 5 : 0);
      v.heading = (berth.heading * Math.PI) / 180;
      v.speed = 0;
    }
    const wide = Math.abs(Math.cos(v.heading)) * v.L + Math.abs(Math.sin(v.heading)) * v.B;
    // The line starts to change the vessel at `limit` and is done with it `span` further left.
    v.limit = Math.max(v.x - wide / 2 - (geo.wide ? 24 : 12), edgeRoom() + 70);
    v.span = Math.min(170, W * (geo.wide ? 0.118 : 0.14), v.limit - edgeRoom() - 6);
  }
  const edgeRoom = () => (geo.wide ? 28 : 16); // how close the line gets to either side

  /* ---------- Flags ---------- */

  const cloth = {};
  [...new Set(`VELMEREFU${vessels.map((v) => v.call.code).join('')}`)].forEach((letter) => {
    const source = window.FLAGS.svg(letter);
    const cut = /clip-path:(polygon\([^)]*\))/.test(source);
    const image = new Image();
    image.onload = () => {
      const size = 176;
      const sheet = document.createElement('canvas');
      sheet.width = size;
      sheet.height = size;
      const c = sheet.getContext('2d');
      if (cut) { // A and B are swallow-tailed
        c.beginPath();
        [[0, 0], [1, 0], [0.75, 0.5], [1, 1], [0, 1]].forEach(([x, y]) => c.lineTo(x * size, y * size));
        c.clip();
      }
      c.drawImage(image, 0, 0, size, size);
      cloth[letter] = sheet;
      wake();
    };
    image.src = `data:image/svg+xml,${encodeURIComponent(source.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" '))}`;
  });

  // One flag, blown from its left edge. `wind` 0 hangs still, 1 is a breeze, 3 is a gust.
  function flag(c, letter, x, y, size, wind, seed, edge) {
    const sheet = cloth[letter];
    if (!sheet) return;
    const slices = Math.max(6, Math.min(44, Math.round(size / 2)));
    const w = size / slices;
    const lift = size * 0.045 * wind;
    const wave = (s) => Math.sin(s * 5.4 - clock * (3.4 + wind) + seed) * lift * Math.min(1, s * 1.8);
    if (edge) {
      c.beginPath();
      const tail = letter === 'A' || letter === 'B';
      for (let i = 0; i <= slices; i += 1) c.lineTo(x + i * w, y + wave(i / slices));
      if (tail) c.lineTo(x + size * 0.75, y + size / 2 + wave(0.75));
      for (let i = slices; i >= 0; i -= 1) c.lineTo(x + i * w, y + size + wave(i / slices));
      c.closePath();
      c.strokeStyle = edge;
      c.lineWidth = size > 30 ? 5 : 2;
      c.lineJoin = 'round';
      c.stroke();
    }
    for (let i = 0; i < slices; i += 1) {
      const s = i / slices;
      const dy = wave(s);
      c.drawImage(sheet, s * 176, 0, 176 / slices, 176, x + i * w, y + dy, w + 0.4, size);
      if (size > 30) {
        const slope = Math.cos(s * 5.4 - clock * (3.4 + wind) + seed) * wind * Math.min(1, s * 1.8);
        c.fillStyle = slope > 0 ? `rgb(18 38 63 / ${slope * 0.16})` : `rgb(255 255 255 / ${-slope * 0.22})`;
        c.fillRect(x + i * w, y + dy, w + 0.4, size);
      }
    }
  }

  /* ---------- The line ---------- */

  const gripY = () => H - (parseFloat(grip.dataset.up) || 60);
  function lineAt(y) {
    const f = clamp(y / H) * (nodes.length - 1);
    const i = Math.min(nodes.length - 2, Math.floor(f));
    const at = (j) => nodes[clamp(j, 0, nodes.length - 1)].x;
    const t = f - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  function linePath(path) {
    for (let y = 0; y <= 24; y += 1) path.lineTo(lineAt((H * y) / 24), (H * y) / 24);
  }

  function goTo(fraction, spring = SPRING.glide) {
    line.at = clamp(fraction);
    line.spring = spring;
    if (still.matches) settle();
    wake();
  }

  // Doors and pointing can lean on the line without moving where the visitor left it.
  const lean = { to: 0, door: null };
  function restX() {
    const margin = lean.door === 'enter' ? 0 : edgeRoom();
    const at = lean.door ? lean.to : line.at;
    return clamp(at * W, margin, W - margin);
  }

  function stepLine(dt) {
    if (line.held) {
      line.offset *= Math.exp(-dt * 16);
      const x = clamp(line.pointer + line.offset, 0, W);
      line.v = mix(line.v, (x - line.x) / dt, 0.35);
      line.x = x;
    } else {
      const { k, damp } = line.spring;
      line.v += (k * (restX() - line.x) - 2 * damp * Math.sqrt(k) * line.v) * dt;
      line.x += line.v * dt;
    }
    const y = gripY();
    nodes.forEach((node) => { // the further from the hand, the later it follows
      const far = Math.abs(node.y - y) / H;
      const k = 2600 / (1 + far * far * 30);
      node.v += (k * (line.x - node.x) - 1.1 * Math.sqrt(k) * node.v) * dt;
      node.x += node.v * dt;
      if (far < 0.05) node.x = line.x;
    });
  }

  /* ---------- State ---------- */

  let clock = 0;
  let pointed = null; // the vessel being pointed at
  const preview = { elements: 0, freestyle: 0 };
  const hole = { r: 0, v: 0, x: 0, y: 0, vessel: null };
  const rings = [];

  const target = (v) => clamp((v.limit - lineAt(v.y)) / v.span);

  function step(dt) {
    clock += dt;
    for (let i = 0; i < 3; i += 1) stepLine(dt / 3);
    vessels.forEach((v) => {
      place(v);
      v.p += clamp(target(v) - v.p, -CHANGE_RATE * dt, CHANGE_RATE * dt);
      v.gust *= Math.exp(-dt * 1.6);
      v.point += ((v === pointed ? 1 : 0) - v.point) * (1 - Math.exp(-dt * 14));
      v.openV += (190 * ((v === pointed && v.p > 0.5 ? 1 : 0) - v.open) - 21 * v.openV) * dt;
      v.open = Math.max(0, v.open + v.openV * dt);
    });
    ['elements', 'freestyle'].forEach((name) => {
      preview[name] += ((lean.name === name ? 1 : 0) - preview[name]) * (1 - Math.exp(-dt * 7));
    });
    // The porthole: pointing at a row opens the table where its ship lies.
    const wanted = pointed && pointed.p < 0.5 && lineAt(pointed.y) > pointed.x + pointed.L * 0.6 ? pointed : null;
    if (wanted && hole.vessel !== wanted && hole.r < 8) hole.vessel = wanted;
    const size = wanted && hole.vessel === wanted ? wanted.L * 0.5 + (geo.wide ? 30 : 14) : 0;
    hole.v += (size ? 240 * (size - hole.r) - 20 * hole.v : -900 * hole.r - 60 * hole.v) * dt;
    hole.r = Math.max(0, hole.r + hole.v * dt);
    logo.gust = (logo.gust || 0) * Math.exp(-dt * 1.4);
    doors.forEach((door) => { door.wind = mix(door.wind || 1, door.near ? 3 : 1, 1 - Math.exp(-dt * 5)); });
    for (let i = rings.length - 1; i >= 0; i -= 1) if (clock - rings[i].at > 1.4) rings.splice(i, 1);
  }

  // Everything where it will end up, for visitors who asked for less motion.
  function settle() {
    line.x = line.held ? clamp(line.pointer, 0, W) : restX();
    line.v = 0;
    nodes.forEach((node) => { node.x = line.x; node.v = 0; });
    vessels.forEach((v) => {
      place(v);
      v.p = target(v) > 0.5 ? 1 : 0;
      v.point = v === pointed ? 1 : 0;
      v.open = v === pointed && v.p > 0.5 ? 1 : 0;
    });
    hole.vessel = pointed && pointed.p < 0.5 && line.x > pointed.x + pointed.L * 0.6 ? pointed : null;
    hole.r = hole.vessel ? pointed.L * 0.5 + (geo.wide ? 30 : 14) : 0;
    preview.elements = lean.name === 'elements' ? 1 : 0;
    preview.freestyle = lean.name === 'freestyle' ? 1 : 0;
    doors.forEach((door) => { door.wind = 1; });
    rings.length = 0;
  }

  /* ---------- Drawing ---------- */

  function hullPath(c, L, B, bow, blunt) {
    const r = Math.min(B * 0.3, 7);
    c.beginPath();
    c.moveTo(-bow, -B / 2);
    c.bezierCurveTo(-bow * mix(0.42, 0.2, blunt), -B / 2, 0, -B * mix(0.16, 0.34, blunt), 0, 0);
    c.bezierCurveTo(0, B * mix(0.16, 0.34, blunt), -bow * mix(0.42, 0.2, blunt), B / 2, -bow, B / 2);
    c.lineTo(-L + r, B / 2);
    c.quadraticCurveTo(-L, B / 2, -L, B / 2 - r);
    c.lineTo(-L, -B / 2 + r);
    c.quadraticCurveTo(-L, -B / 2, -L + r, -B / 2);
    c.closePath();
  }

  // The shape of a vessel part-way between a row (p = 0) and a ship (p = 1).
  function pose(v, p) {
    const row = v.row;
    const small = smooth(clamp(p / 0.55));
    const travel = smooth(clamp((p - 0.04) / 0.96));
    const cos = Math.cos(v.heading);
    const sin = Math.sin(v.heading);
    const [x0, y0] = [row.end + row.poke, row.y];
    const [x3, y3] = [v.x + (cos * v.L) / 2, v.y + (sin * v.L) / 2];
    const reach = clamp(Math.hypot(x3 - x0, y3 - y0) * 0.45, 30, 240);
    const xs = [x0, x0 + reach, x3 - cos * reach, x3];
    const ys = [y0, y0, y3 - sin * reach, y3];
    const bez = (a, t) => (1 - t) ** 3 * a[0] + 3 * (1 - t) ** 2 * t * a[1] + 3 * (1 - t) * t * t * a[2] + t ** 3 * a[3];
    const L = mix(row.end - table.left + row.poke, v.L, small);
    const x = bez(xs, travel);
    const y = bez(ys, travel);
    // The stern is where the bow was one ship's length ago, or still straight back in the row.
    let left = L;
    let [ax, ay] = [x, y];
    for (let i = 1; i <= 20 && travel > 0; i += 1) {
      const t = travel * (1 - i / 20);
      const [bx, by] = [bez(xs, t), bez(ys, t)];
      const far = Math.hypot(bx - ax, by - ay);
      if (far >= left) {
        ax += ((bx - ax) * left) / far;
        ay += ((by - ay) * left) / far;
        left = 0;
        break;
      }
      left -= far;
      [ax, ay] = [bx, by];
    }
    let angle = travel > 0 ? Math.atan2(y - ay, x - (ax - left)) : 0;
    let turn = v.heading - angle;
    turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
    angle += turn * ramp(travel, 0.7, 1);
    return {
      x, y, angle, L, B: mix(row.h, v.B, small), bow: mix(row.poke, v.bow, small), small, travel, lift: Math.sin(clamp(p) * Math.PI),
    };
  }

  const STACKS = ['#d3202f', '#ffffff', '#ffcf1f', '#6f93d6', '#d3202f', '#f2d98b', '#ffffff'];
  function drawVessel(c, v, at) {
    const { kind } = v.call;
    const { L, B, bow, small } = at;
    const blunt = kind === 'Tanker' || kind === 'Bulk' ? small : small * 0.12;
    c.save();
    c.translate(at.x, at.y);
    // Light comes from the upper left. The higher the vessel, the longer its shadow.
    const drop = 2.5 + at.lift * 13;
    c.save();
    c.translate(drop * 0.7, drop);
    c.rotate(at.angle);
    hullPath(c, L, B, bow, blunt);
    c.fillStyle = `rgb(18 38 63 / ${0.26 - at.lift * 0.08})`;
    c.fill();
    c.restore();
    c.rotate(at.angle);
    hullPath(c, L, B, bow, blunt);
    c.fillStyle = HULL[kind];
    c.fill();

    // The row's cells are the hatches of the ship.
    const body = L - bow;
    const rowBody = v.row.end - table.left;
    const step = (0.74 * L) / CELLS;
    const room = v.nameRoom || 0; // the name's cell gives way last
    const keep = mix(Math.min(room, table.columns[0].end - table.left), room, clamp(small * 4)) * (1 - ramp(small, 0.5, 0.85));
    for (let i = 0; i < CELLS; i += 1) {
      const column = table.columns[Math.min(i, table.columns.length - 1)];
      const last = i === CELLS - 1;
      const f0 = clamp((column.x - table.left) / rowBody);
      const f1 = last ? 1 : clamp((column.end - table.left) / rowBody);
      const shown = i < table.columns.length;
      const a = Math.max(i ? keep + small * 2 : 0, mix((shown ? f0 : 1) * body, L * 0.17 + i * step, small));
      const b = Math.max(keep, mix((shown ? f1 : 1) * body, L * 0.17 + (i + 1) * step - Math.max(1, step * 0.14), small));
      const turned = smooth(clamp(small * 2.2 - (1 - (i + 0.5) / CELLS) * 1.2)); // the bow end changes first
      const inset = mix(1.5, B * 0.17, turned);
      const x = -L + a + mix(i === 0 ? 5 : 0, 0, small);
      const w = -L + b - x + mix(0.6, 0, turned);
      if (w <= 0) continue;
      c.fillStyle = v.point > 0.02 && small < 0.5 ? `color-mix(in srgb, #fff, #ffe98f ${v.point * 100}%)` : '#fff';
      c.fillRect(x, -B / 2 + inset, w, B - inset * 2);
      if (turned > 0.01) {
        c.globalAlpha = turned;
        c.fillStyle = DECK[kind];
        c.fillRect(x, -B / 2 + inset, w, B - inset * 2);
        if (kind === 'Container') {
          const rows = 4;
          const h = (B - inset * 2) / rows;
          for (let r = 0; r < rows; r += 1) {
            for (let half = 0; half < 2; half += 1) {
              c.fillStyle = STACKS[(i * 5 + r * 3 + half * 4 + v.i) % STACKS.length];
              c.fillRect(x + (half * w) / 2 + 0.4, -B / 2 + inset + r * h + 0.4, w / 2 - 0.8, h - 0.8);
            }
          }
        } else if (kind === 'Tanker') {
          c.fillStyle = '#ffcf1f';
          c.fillRect(x, -B * 0.05, w + step * 0.14, B * 0.1);
          if (i === 2) c.fillRect(x + w * 0.4, -B * 0.4, w * 0.2, B * 0.8);
        } else if (kind === 'Ro-ro') {
          c.fillStyle = '#a6d5ec';
          c.fillRect(x + w * 0.2, -B * 0.08, w * 0.6, B * 0.16);
        } else {
          c.fillStyle = '#d3202f';
          c.fillRect(x + w / 2 - 0.5, -B / 2 + inset, 1, B - inset * 2);
        }
        c.globalAlpha = 1;
      }
    }
    const built = ramp(small, 0.55, 1);
    if (built > 0) { // the bridge rises last
      c.globalAlpha = built;
      c.fillStyle = '#fff';
      c.fillRect(-L * 0.945, -B * 0.42 * built, L * 0.085, B * 0.84 * built);
      c.fillStyle = HULL[kind] === '#ffcf1f' ? INK : RED;
      c.fillRect(-L * 0.92, -B * 0.13, L * 0.035, B * 0.26);
      c.globalAlpha = 1;
      c.lineWidth = 1.2;
      c.strokeStyle = `rgb(18 38 63 / ${built})`;
      hullPath(c, L, B, bow, blunt);
      c.stroke();
    }
    c.restore();
  }

  const nautical = (v) => {
    const berth = geo.berths[v.call.berth];
    return (Math.hypot(berth.x - v.x, berth.y - v.y) * 9.2) / W;
  };
  function values(v) {
    const { call } = v;
    const status = call.status === 'Inbound' ? `Inbound ${nautical(v).toFixed(1)} nm` : call.status;
    return [null, day(call.eta), call.berth, status, call.cargo, `${call.amount.toLocaleString('en-GB')} ${call.unit}`, call.from, call.to, call.agent];
  }

  function drawRowText(v, at, alpha) {
    const { row } = v;
    const size = geo.wide ? clamp(row.h * 0.36, 13, 19) : 13;
    const stop = Math.min(row.end - 10, at.x - at.bow) - preview.elements * (geo.wide ? 252 : 84);
    const from = at.x - at.L; // text is wiped away by the stern as it closes in
    ctx.font = `400 ${size}px ${TEXT}`;
    ctx.fillStyle = INK;
    values(v).forEach((text, i) => {
      const col = table.columns[i];
      if (!col || !text) return;
      const show = alpha * ramp(stop - col.end, -26, 0) * ramp(col.x - from, -50, 0);
      if (show <= 0.01) return;
      ctx.globalAlpha = show;
      const x = col.x + 12;
      if (i === 3) {
        if (v.roll.text !== text) {
          v.roll.old = v.roll.text;
          v.roll.text = text;
          v.roll.at = clock;
        }
        if (v.call.status === 'Delayed') ctx.fillStyle = '#b51525';
        const t = still.matches ? 1 : clamp((clock - v.roll.at) / 0.34);
        if (t < 1 && v.roll.old) { // the changed value rolls over like a counter
          ctx.save();
          ctx.beginPath();
          ctx.rect(col.x, row.y - row.h / 2 + 3, col.end - col.x, row.h - 6);
          ctx.clip();
          let same = 0;
          while (v.roll.old[same] === text[same] && same < text.length) same += 1;
          const stay = text.slice(0, same);
          const w = ctx.measureText(stay).width;
          ctx.fillText(stay, x, row.y + size * 0.35);
          ctx.fillText(v.roll.old.slice(same), x + w, row.y + size * 0.35 - smooth(t) * row.h);
          ctx.fillText(text.slice(same), x + w, row.y + size * 0.35 + (1 - smooth(t)) * row.h);
          ctx.restore();
        } else ctx.fillText(text, x, row.y + size * 0.35);
        ctx.fillStyle = INK;
      } else ctx.fillText(text, x, row.y + size * 0.35);
    });

    // The Fiori elements preview: one column of your own among the generated ones.
    const own = preview.elements * alpha;
    if (own > 0.01) {
      const w = geo.wide ? 238 : 74;
      const x = row.end - w - 6;
      const grow = ramp(preview.elements, v.slot * 0.04, 0.55 + v.slot * 0.04);
      const share = v.call.status === 'Alongside' ? clamp(-v.call.eta / (v.call.etd - v.call.eta)) : v.call.status === 'Departed' ? 1 : 0;
      ctx.globalAlpha = own;
      ctx.fillStyle = '#fbe3e1';
      ctx.fillRect(x, row.y - row.h / 2 + 1.5, w + 4, row.h - 3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 12, row.y - 4, w - 22, 8);
      ctx.fillStyle = RED;
      ctx.fillRect(x + 12, row.y - 4, (w - 22) * Math.max(0.02, share) * grow, 8);
    }
    ctx.globalAlpha = 1;
  }

  // Name and signal flags belong to the vessel in both forms, and travel with it.
  function drawName(v, at) {
    const { row, call } = v;
    const off = ramp(at.small, 0.5, 1);
    const roomy = (table.columns[0].end - table.left) / 204; // wider column, bigger name
    const size = mix(geo.wide ? clamp(row.h * 0.37, 13, 16 * roomy) : 13, geo.wide ? 14.5 : 12, off);
    const fly = mix(geo.wide ? clamp(row.h * 0.42, 12, 19 * roomy) : 10, geo.wide ? 14 : 9, off);
    ctx.font = `650 ${size}px ${TEXT}`;
    const width = ctx.measureText(call.name).width;
    const flags = fly * 3 + 3;
    const berth = geo.berths[call.berth];
    const side = AT_SEA[call.id] ? 'south' : berth.side;
    let sx = v.x - width / 2;
    let sy = v.y + Math.abs(Math.sin(v.heading)) * v.L * 0.5 + v.B * 0.5 + 8;
    if (side === 'west') { sx = v.x - v.B / 2 - 9 - width; sy = v.y - 12; }
    if (side === 'north') { sx = v.x - v.B / 2 - 8 - width; sy = v.y - 12; }
    if (side === 'free' && geo.wide) { sx = v.x + v.L / 2 + 12; sy = v.y - 8; }
    if (side === 'free' && !geo.wide) { sx = v.x - width * 0.4; sy = v.y - v.B - Math.abs(Math.sin(v.heading)) * v.L * 0.5 - fly - 14; }
    if (side === 'south' && !geo.wide) sx = Math.min(sx, geo.berths.E1.x - 24 - width);
    const right = side === 'west' || side === 'north';
    const left = table.left + (geo.wide ? 13 : 8);
    const [c, s] = [Math.cos(at.angle), Math.sin(at.angle)];
    const dx = at.x - (c * at.L) / 2 - v.x; // how far the hull still is from its place
    const dy = at.y - (s * at.L) / 2 - v.y;
    const rx = Math.max(left, at.x - c * at.L + left - table.left);
    const ry = at.y - s * at.L * 0.8;
    const fx = mix(rx, (right ? sx + width - flags : sx) + dx, off);
    const fy = mix(ry - fly / 2, sy + dy, off);
    const nx = mix(rx + flags + 8, sx + dx, ramp(off, 0.35, 1)); // first below the flags, then back under them
    const ny = mix(ry + size * 0.35, sy + dy + fly + size, ramp(off, 0, 0.6));
    const plain = !geo.wide && side === 'north'; // no room for a name between the piers on a phone
    const halo = Math.max(off, ramp(at.small, 0.2, 0.5));
    if (halo > 0.02 && !plain) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgb(255 255 255 / ${halo * 0.9})`;
      ctx.strokeText(call.name, nx, ny);
    }
    const wind = still.matches ? 0.8 : 0.9 + v.gust + at.lift * 1.6 + v.speed * 0.5;
    [...call.code].forEach((letter, i) => flag(ctx, letter, fx + i * (fly + 1.5), fy, fly, wind, v.i + i * 0.8, off > 0.5 ? '#fff' : 'rgb(18 38 63 / 0.35)'));
    ctx.fillStyle = INK;
    if (!plain || off < 0.5) ctx.fillText(call.name, nx, ny);
    v.nameRoom = flags + width + (geo.wide ? 30 : 20);
    v.label = { x: Math.min(fx, nx), y: fy, w: Math.max(width, flags), h: ny - fy + 4 };
  }

  function drawWater() {
    ctx.save();
    const water = new Path2D();
    water.moveTo(W + 10, -10);
    water.lineTo(lineAt(0), -10);
    linePath(water);
    water.lineTo(lineAt(H), H + 10);
    water.lineTo(W + 10, H + 10);
    water.closePath();
    ctx.clip(water);
    const sea = new Path2D(landPath);
    sea.rect(-60, -60, W + 120, H + 200);
    ctx.clip(sea, 'evenodd');

    // Swell rolling in from the open sea and flattening out behind the bank.
    const gap = geo.wide ? 60 : 38;
    const speed = 7;
    ctx.lineCap = 'round';
    for (let x0 = -gap * 2 + ((clock * speed) % gap), i = -Math.floor((clock * speed) / gap); x0 < W * 0.92; x0 += gap, i += 1) {
      const calm = 1 - ramp(x0 / W, 0.36, 0.72) * 0.6;
      if (x0 + 60 < line.x - 80) continue;
      const crest = new Path2D();
      for (let y = -24; y <= H + 48; y += 24) {
        const bend = Math.sin(y * 0.0085 + i * 0.32 + clock * 0.45) * 20 + Math.sin(y * 0.021 - clock * 0.7 + i * 0.6) * 6;
        crest.lineTo(x0 + bend * calm, y);
      }
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgb(47 127 184 / ${0.2 * calm})`;
      ctx.stroke(crest);
    }
    // Small waves that rise, catch the light and sink again.
    for (let i = 0; i < (geo.wide ? 64 : 26); i += 1) {
      const life = clock / (3.2 + (i % 7) * 0.4) + i * 0.37;
      const turn = Math.floor(life);
      const age = life - turn;
      const spot = (salt) => { const s = Math.sin(i * 127.1 + turn * 311.7 + salt) * 43758.5453; return s - Math.floor(s); };
      const x = spot(1) * W * 0.92 + age * 14;
      const y = spot(2) * H;
      if (x < line.x - 60) continue;
      const w = (geo.wide ? 9 : 6) + spot(3) * 7;
      ctx.globalAlpha = Math.sin(age * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = x / W > 0.36 ? '#fff' : '#a6d5ec';
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x - w / 2, y - 4, x, y);
      ctx.quadraticCurveTo(x + w / 2, y + 4, x + w, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    rings.forEach((ring) => {
      const age = clock - ring.at;
      for (let i = 0; i < 3; i += 1) {
        const r = (age - i * 0.13) * 130;
        if (r <= 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - age / 1.3) * 0.8;
        ctx.strokeStyle = '#1546a0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, r, 0, 7);
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;

    vessels.forEach((v) => {
      if (v.p <= 0) return;
      const at = v.at;
      const pace = Math.max(v.p === 1 ? v.speed * 0.75 : 0, at.lift);
      if (pace < 0.04 || (still.matches && !v.speed)) return;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle);
      for (let i = 0; i < 6; i += 1) { // the wake opens out astern
        const s = (i + ((clock * 0.9) % 1)) / 6;
        const back = -at.L * 0.25 - s * at.L * 1.35;
        const out = at.B * 0.5 + s * at.B * 1.5;
        ctx.globalAlpha = pace * (1 - s) * 0.95;
        ctx.strokeStyle = s < 0.3 ? '#fff' : '#5fa8d3';
        ctx.lineWidth = mix(2.4, 1.2, s);
        ctx.beginPath();
        ctx.moveTo(back + at.B * 0.9, -out + at.B * 0.4);
        ctx.quadraticCurveTo(back + 2, -out, back - at.B * 0.6, -out - at.B * 0.18);
        ctx.moveTo(back + at.B * 0.9, out - at.B * 0.4);
        ctx.quadraticCurveTo(back + 2, out, back - at.B * 0.6, out + at.B * 0.18);
        ctx.stroke();
      }
      ctx.restore();
    });
    ctx.globalAlpha = 1;

    // The freestyle preview: courses and planned berths, drawn over the chart.
    if (preview.freestyle > 0.01) {
      ctx.strokeStyle = MAGENTA;
      ctx.lineWidth = 2;
      vessels.forEach((v) => {
        if (v.p < 1 || !AT_SEA[v.call.id] || v.call.status === 'Departed') return;
        const berth = geo.berths[v.call.berth];
        const go = preview.freestyle;
        const sx = v.x + Math.cos(v.heading) * v.L * 0.6;
        const sy = v.y + Math.sin(v.heading) * v.L * 0.6;
        const bx = berth.x - (berth.side === 'west' ? v.B : 0);
        const by = berth.y + (berth.side === 'south' ? v.B / 2 + 4 : berth.side === 'north' ? -v.L / 2 - 5 : 0);
        const free = !vessels.some((other) => other.call.berth === v.call.berth && other.call.status === 'Alongside');
        ctx.globalAlpha = go * 0.9;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -clock * 14;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        const reach = Math.hypot(bx - sx, by - sy) * 0.4;
        ctx.bezierCurveTo(sx + Math.cos(v.heading) * reach, sy + Math.sin(v.heading) * reach, mix(sx, bx, 0.8 * go), mix(sy, by, 0.4 * go), mix(sx, bx, go), mix(sy, by, go));
        ctx.stroke();
        if (free) { // the outline it will fill when it arrives
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate((berth.heading * Math.PI) / 180);
          ctx.translate(v.L / 2, 0);
          hullPath(ctx, v.L, v.B, v.bow, 0);
          ctx.fillStyle = 'rgb(255 255 255 / 0.8)';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      });
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawLights() {
    geo.lights.forEach((light) => {
      const phase = ((clock + (light.shift || 0)) % light.every);
      const lit = still.matches ? 0.5 : phase < 0.5 ? Math.sin((phase / 0.5) * Math.PI) : 0;
      if (lit < 0.02 || light.x < lineAt(light.y) + 6) return;
      const glow = ctx.createRadialGradient(light.x, light.y - 8, 0, light.x, light.y - 8, 30);
      const tone = light.port ? '211 32 47' : '29 122 76';
      glow.addColorStop(0, `rgb(${tone} / ${0.75 * lit})`);
      glow.addColorStop(1, `rgb(${tone} / 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(light.x - 30, light.y - 38, 60, 60);
    });
  }

  function drawTableHead() {
    ctx.font = `600 ${geo.wide ? 15 : 13}px ${TEXT}`;
    ctx.fillStyle = '#fff';
    const end = lineAt(T + 16);
    const room = end - (geo.wide ? 108 : 78) - preview.elements * (geo.wide ? 150 : 20);
    table.columns.forEach((col) => {
      const fits = ramp(end - 10 - preview.elements * (geo.wide ? 252 : 84) - col.end, -26, 0); // as in the rows below
      const show = Math.min(fits, ramp(room - col.x - ctx.measureText(col.name).width - 12, -20, 0));
      if (!show) return;
      ctx.globalAlpha = show;
      ctx.fillText(col.name, col.x + (geo.wide ? 12 : 8), T + 21);
    });
    ctx.globalAlpha = 1;
  }

  function drawHole() {
    const v = hole.vessel;
    if (!v || hole.r < 1) return '';
    hole.x = v.x;
    hole.y = v.y;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, 7);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.clip();
    drawVessel(ctx, v, { x: v.x + (Math.cos(v.heading) * v.L) / 2, y: v.y + (Math.sin(v.heading) * v.L) / 2, angle: v.heading, L: v.L, B: v.B, bow: v.bow, small: 1, travel: 1, lift: 0 });
    ctx.font = `650 ${geo.wide ? 14.5 : 12}px ${TEXT}`;
    ctx.fillStyle = INK;
    const nx = v.x - ctx.measureText(v.call.name).width / 2;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeText(v.call.name, nx, v.y + hole.r * 0.62);
    ctx.fillText(v.call.name, nx, v.y + hole.r * 0.62);
    ctx.lineWidth = 14; // the table has thickness, so it shades the water below
    ctx.strokeStyle = 'rgb(18 38 63 / 0.2)';
    ctx.beginPath();
    ctx.arc(hole.x - 4, hole.y - 5, hole.r + 5, 0, 7);
    ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 6;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffcf1f';
    ctx.stroke();
    ctx.restore();
    const r = hole.r.toFixed(1);
    return `M${(hole.x - hole.r).toFixed(1)} ${hole.y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  }

  // Depths step aside for the names of ships passing over them.
  let checked = -1;
  function clearDepths() {
    if (clock >= checked && clock - checked < 0.2) return;
    checked = clock;
    const names = vessels.filter((v) => v.label && v.p > 0.5).map((v) => v.label);
    document.querySelectorAll('.chart-depths text').forEach((text) => {
      const [x, y] = [Number(text.getAttribute('x')), Number(text.getAttribute('y'))];
      const under = names.some((n) => x + 24 > n.x && x < n.x + n.w + 4 && y + 6 > n.y && y - 12 < n.y + n.h);
      text.classList.toggle('is-under', under);
    });
  }

  function draw() {
    clearDepths();
    // Rows make room in proportion to how much of a row each vessel still is.
    const weight = (v) => Math.max(1 - ramp(v.p, 0.3, 0.8), v.open);
    const total = vessels.reduce((sum, v) => sum + weight(v), 0);
    const pitch = Math.min(geo.wide ? clamp((H - table.top) / 9, 50, 66) : 40, (H - table.top - (geo.wide ? 16 : 8)) / Math.max(1, total));
    let y = table.top;
    let slot = 0;
    vessels.forEach((v) => {
      const w = weight(v);
      const mid = y + (pitch * Math.max(w, 0.001)) / 2;
      const h = Math.max(4, pitch - (pitch > 34 ? 6 : 4));
      const out = v.point * (v.p < 0.5 ? 1 : 0);
      v.row = { y: mid, h, end: Math.max(table.left + 40, lineAt(mid)), poke: h * 0.62 + out * 16 };
      v.slot = slot;
      y += pitch * w;
      slot += w;
      v.at = pose(v, v.p);
    });

    ctx.clearRect(0, 0, W, H);
    drawWater();
    drawLights();

    const ships = vessels.filter((v) => v.p === 1);
    ships.forEach((v) => {
      if (v.point > 0.02) {
        ctx.strokeStyle = MAGENTA;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.L * 0.6 + 6, -1.57, -1.57 + v.point * 6.29);
        ctx.stroke();
      }
      drawVessel(ctx, v, v.at);
    });
    ships.forEach((v) => drawName(v, v.at));

    // The table is a sheet lying on the chart: it has an edge and casts a shadow.
    const sheet = new Path2D();
    linePath(sheet);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.translate(7, 0);
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgb(18 38 63 / 0.14)';
    ctx.stroke(sheet);
    ctx.restore();
    ctx.lineWidth = line.held ? 6 : 4;
    ctx.strokeStyle = INK;
    ctx.stroke(sheet);
    drawTableHead();

    vessels.forEach((v) => { // the slot a ship would take as a row
      if (v.p !== 1 || v.open < 0.02) return;
      const { row } = v;
      ctx.globalAlpha = clamp(v.open);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.strokeRect(table.left, row.y - row.h / 2, Math.max(0, row.end - table.left - 14), row.h);
      ctx.strokeStyle = MAGENTA;
      const tip = { x: v.x, y: v.y };
      const dist = Math.hypot(tip.x - row.end, tip.y - row.y) || 1;
      const stop = 1 - (v.L * 0.6 + 8) / dist;
      if (stop > 0) {
        ctx.beginPath();
        ctx.moveTo(row.end + 4, row.y);
        ctx.lineTo(mix(row.end, tip.x, stop), mix(row.y, tip.y, stop));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${geo.wide ? 15 : 13}px ${TEXT}`;
      const names = [v.call.name, ...values(v).slice(1)];
      table.columns.forEach((col, i) => {
        if (col.end > row.end - 10 && i) return;
        ctx.fillText(names[i], col.x + 12, row.y + 5);
      });
      ctx.globalAlpha = 1;
    });

    vessels.filter((v) => v.p === 0).forEach((v) => {
      drawVessel(ctx, v, v.at);
      drawRowText(v, v.at, 1);
      drawName(v, v.at);
    });
    vessels.filter((v) => v.p > 0 && v.p < 1).sort((a, b) => a.p - b.p).forEach((v) => {
      drawVessel(ctx, v, v.at);
      const words = 1 - ramp(v.p, 0, 0.26);
      if (words > 0) drawRowText(v, v.at, words);
      drawName(v, v.at);
    });
    const own = preview.elements;
    if (own > 0.01) {
      ctx.globalAlpha = own;
      ctx.font = `600 ${geo.wide ? 15 : 12}px ${TEXT}`;
      ctx.fillStyle = '#fff';
      if (geo.wide) ctx.fillText('Loaded (custom)', lineAt(table.top + 10) - 232, T + 21);
      ctx.globalAlpha = 1;
    }

    const cut = drawHole();
    [...'VELMERE'].forEach((letter, i) => {
      const x = logo.x + i * (logo.size + 2);
      flag(ctx, letter, x, logo.y, logo.size, still.matches ? 0.8 : 0.8 + (logo.gust || 0), i * 0.7, x < lineAt(logo.y) ? '#fff' : 'rgb(18 38 63 / 0.55)');
    });

    let edge = '';
    for (let i = 0; i <= 24; i += 1) edge += `L${lineAt((H * i) / 24).toFixed(1)} ${i === 24 ? H + 2 : ((H * i) / 24 - (i ? 0 : 2)).toFixed(1)}`;
    tableSide.style.clipPath = `path(evenodd, "M-2 -2${edge}L-2 ${H + 2}Z${cut}")`;
    mast.style.clipPath = `path("M${W + 2} -2${edge}L${W + 2} ${H + 2}Z")`;
    grip.style.transform = `translate3d(${line.x.toFixed(2)}px, 0, 0)`;
    counters.style.transform = `translate3d(${lineAt(T + 16).toFixed(2)}px, 0, 0)`;
    count();
    drawDoors();
  }

  // The counts either side of the line, which roll when they change.
  const shown = {};
  function roll(id, value, word, words) {
    if (shown[id] === value) return;
    const box = $(id);
    const up = (shown[id] ?? value) < value;
    shown[id] = value;
    box.querySelectorAll('.old').forEach((old) => old.remove());
    const now = box.firstElementChild;
    if (now.textContent && !still.matches) {
      const old = now.cloneNode(true);
      old.className = 'old';
      box.append(old);
      const move = (el, from, to) => el.animate([{ transform: `translateY(${from}%)`, opacity: from ? 0 : 1 }, { transform: `translateY(${to}%)`, opacity: to ? 0 : 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
      now.getAnimations().forEach((a) => a.cancel());
      move(now, up ? 80 : -80, 0);
      move(old, 0, up ? -80 : 80).onfinish = () => old.remove();
    }
    now.textContent = value;
    $(`${id}Word`).textContent = value === 1 ? word : words;
  }
  function count() {
    const rows = vessels.filter((v) => v.p < 0.5).length;
    const ships = vessels.length - rows;
    if (shown.rows !== rows) grip.setAttribute('aria-valuetext', `${rows} vessels in the table, ${ships} on the chart`);
    roll('rows', rows, 'row', 'rows');
    roll('ships', ships, 'ship', 'ships');
    const value = Math.round((line.x / W) * 100);
    if (shown.value !== value) grip.setAttribute('aria-valuenow', shown.value = value);
  }

  function drawDoors() {
    doors.forEach((door, i) => {
      const sheet = door.querySelector('canvas');
      const size = sheet.clientWidth;
      if (!size) return;
      const sharp = Math.min(window.devicePixelRatio || 1, 2);
      if (sheet.width !== Math.round(size * sharp)) sheet.width = sheet.height = Math.round(size * sharp);
      const c = sheet.getContext('2d');
      c.setTransform(sharp, 0, 0, sharp, 0, 0);
      c.clearRect(0, 0, size, size);
      flag(c, i ? 'U' : 'F', size * 0.1, size * 0.12, size * 0.76, still.matches ? 0.8 : door.wind || 1, i * 2, i ? '#fff' : INK);
    });
  }

  /* ---------- The loop, asleep when nobody can see it ---------- */

  let frame = 0;
  let last = 0;
  let inView = true;
  function tick(now) {
    frame = 0;
    if (!inView || document.hidden) return;
    const dt = clamp((now - last) / 1000, 0.001, 0.034);
    last = now;
    if (still.matches) {
      settle();
      draw();
      return;
    }
    step(dt);
    draw();
    frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (frame || !geo) return;
    last = performance.now() - 16;
    frame = requestAnimationFrame(tick);
  }
  new IntersectionObserver((entries) => { inView = entries.at(-1).isIntersecting; wake(); }).observe(scene);
  document.addEventListener('visibilitychange', wake);
  still.addEventListener('change', wake);

  /* ---------- Pointing, dragging and keys ---------- */

  const spot = (event) => {
    const box = scene.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  function vesselAt({ x, y }, reach = 0) {
    const row = vessels.find((v) => v.p < 0.5 && x > table.left && x < v.row.end + v.row.poke && Math.abs(y - v.row.y) < v.row.h / 2 + 2);
    if (row) return row;
    let best = null;
    let near = Infinity;
    vessels.forEach((v) => {
      if (v.p < 0.5) return;
      const c = Math.cos(v.heading);
      const s = Math.sin(v.heading);
      const along = clamp((x - v.x) * c + (y - v.y) * s, -v.L / 2, v.L / 2);
      const off = Math.hypot(x - v.x - c * along, y - v.y - s * along) - v.B / 2;
      const { label } = v;
      const onLabel = label && x > label.x - 4 && x < label.x + label.w + 4 && y > label.y - 4 && y < label.y + label.h + 4;
      const d = onLabel ? 0 : off;
      if (d < 9 + reach && d < near) { best = v; near = d; }
    });
    return best;
  }
  function pointAt(v) {
    if (v === pointed) return;
    pointed = v;
    if (v) v.gust = 1.6;
    scene.classList.toggle('on-vessel', !!v);
    wake();
  }
  // Moves the line just far enough for this vessel to change sides.
  function sendAcross(v) {
    const now = v.p < 0.5;
    goTo((now ? v.limit - v.span - 6 : v.limit + 12) / W);
  }

  let press = null;
  let before = null;
  scene.addEventListener('pointerdown', (event) => {
    if (event.button || event.target.closest('a')) return;
    skipOpening();
    const at = spot(event);
    const onGrip = !!event.target.closest('.grip');
    press = { id: event.pointerId, ...at, onGrip, moved: false, touch: event.pointerType !== 'mouse', offset: line.x - at.x };
    scene.setPointerCapture(event.pointerId);
    if (onGrip) {
      grip.classList.add('pressed');
      hold(at.x);
    }
  });
  function hold(x) {
    line.held = true;
    line.pointer = x;
    line.offset = line.x - x;
    lean.door = null;
    lean.name = '';
    pointAt(null);
    scene.classList.add('dragging');
    grip.classList.add('pressed');
    wake();
  }
  scene.addEventListener('pointermove', (event) => {
    const at = spot(event);
    if (before) { // flags feel the pointer go by
      const speed = Math.min(1, Math.hypot(at.x - before.x, at.y - before.y) / 40);
      vessels.forEach((v) => {
        if (v.label && Math.hypot(at.x - v.label.x - v.label.w / 2, at.y - v.label.y - 6) < 60) v.gust = Math.min(2.6, v.gust + speed);
      });
      if (at.y < logo.y + 60 && at.x < logo.x + 280) logo.gust = Math.min(2.4, (logo.gust || 0) + speed * 0.6);
    }
    before = at;
    if (press && event.pointerId === press.id) {
      if (!line.held && Math.abs(at.x - press.x) > 5) hold(at.x);
      if (line.held) {
        press.moved = press.moved || Math.abs(at.x - press.x) > 5;
        line.pointer = at.x;
        wake();
      }
    } else if (event.pointerType === 'mouse') {
      pointAt(event.target.closest('a, .grip') ? null : vesselAt(at));
    }
  });
  function release(event) {
    if (!press || event.pointerId !== press.id) return;
    const { moved, touch, onGrip } = press;
    press = null;
    scene.classList.remove('dragging');
    grip.classList.remove('pressed');
    if (line.held) {
      line.held = false;
      line.v = clamp(line.v, -2600, 2600);
      goTo((line.x + (moved ? line.v * 0.14 : 0)) / W, SPRING.drop);
      if (moved || onGrip) return;
    }
    if (event.type === 'pointercancel' || moved) return;
    const at = spot(event);
    const v = vesselAt(at, touch ? 14 : 0);
    if (v && touch && v !== pointed) pointAt(v); // first tap shows the other side, the second goes there
    else if (v) { pointAt(null); sendAcross(v); }
    else {
      pointAt(null);
      if (!still.matches) rings.push({ ...at, at: clock });
      goTo(at.x / W);
    }
  }
  scene.addEventListener('pointerup', release);
  scene.addEventListener('pointercancel', release);
  scene.addEventListener('pointerleave', (event) => {
    before = null;
    if (!press && event.pointerType === 'mouse') pointAt(null); // a tap leaves too, but should stay pointed at
  });

  grip.addEventListener('keydown', (event) => {
    if (/^(Arrow|Page|Home|End)/.test(event.key)) skipOpening();
    const step = event.shiftKey ? 0.12 : 0.03;
    const at = {
      ArrowLeft: line.at - step, ArrowDown: line.at - step, ArrowRight: line.at + step, ArrowUp: line.at + step,
      PageDown: line.at - 0.15, PageUp: line.at + 0.15, Home: 0, End: 1,
    }[event.key];
    if (at === undefined) return;
    event.preventDefault();
    grip.classList.add('pressed');
    goTo(at);
  });
  ['keyup', 'blur'].forEach((type) => grip.addEventListener(type, () => { if (!line.held) grip.classList.remove('pressed'); }));

  // The same vessels as a list for keyboards and screen readers. One tab stop, arrows move along it.
  vessels.forEach((v, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = i ? -1 : 0;
    const { call } = v;
    button.textContent = `${call.name}, ${call.kind.toLowerCase()}, berth ${call.berth}, arrival ${day(call.eta)}, ${call.status.toLowerCase()}`;
    button.addEventListener('focus', () => { skipOpening(); if (button.matches(':focus-visible')) pointAt(v); });
    button.addEventListener('blur', () => pointAt(null));
    button.addEventListener('click', () => sendAcross(v));
    picker.append(button);
  });
  picker.addEventListener('keydown', (event) => {
    const all = [...picker.children];
    const i = all.indexOf(document.activeElement);
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const button = all[(next + all.length) % all.length];
    all.forEach((other) => { other.tabIndex = other === button ? 0 : -1; });
    button.focus();
  });

  /* ---------- Doors ---------- */

  let wait = 0;
  function previewDoor(i, on) {
    clearTimeout(wait);
    if (lean.door === 'enter') return;
    doors[i].near = on;
    wait = setTimeout(() => {
      skipOpening();
      lean.door = on ? 'preview' : null;
      lean.name = on ? ['elements', 'freestyle'][i] : '';
      lean.to = mix(line.at, i ? 0 : 1, 0.52);
      line.spring = SPRING.glide;
      wake();
    }, on ? 90 : 60);
  }
  doors.forEach((door, i) => {
    door.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') previewDoor(i, true); });
    door.addEventListener('pointerleave', () => previewDoor(i, door.matches(':focus-visible')));
    door.addEventListener('pointerdown', () => { door.classList.add('pressed'); previewDoor(i, true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => door.addEventListener(type, () => door.classList.remove('pressed')));
    door.addEventListener('focus', () => { if (door.matches(':focus-visible')) previewDoor(i, true); });
    door.addEventListener('blur', () => previewDoor(i, false));

    door.addEventListener('click', (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      door.style.viewTransitionName = 'door';
      if (still.matches || lean.door === 'enter') return;
      event.preventDefault();
      clearTimeout(wait);
      // The line runs to the far side, so the whole fleet becomes what is behind the door.
      lean.door = 'enter';
      lean.name = '';
      lean.to = i ? 0 : 1;
      line.held = false;
      line.spring = SPRING.enter;
      pointAt(null);
      door.classList.add('entering');
      wake();
      setTimeout(() => { location.href = door.href; }, 520);
    });
  });

  /* ---------- Opening ---------- */

  let opening = 0;
  function skipOpening() {
    if (!opening) return;
    clearTimeout(opening);
    opening = 0;
    line.at = rest();
    line.spring = SPRING.glide;
  }
  // The line comes to rest where one vessel is half row, half ship: Tobias Reed, or Hollin Bay on small screens.
  function rest() {
    const half = vessels.find((v) => v.call.id === (W > 1000 ? 'VM-2404' : 'VM-2409'));
    return clamp((half.limit - half.span * 0.24) / W, 0.46, 0.56);
  }
  function start(from) {
    lean.door = null;
    lean.name = '';
    doors.forEach((door) => { door.classList.remove('entering', 'pressed'); door.near = false; });
    line.at = rest();
    if (still.matches) {
      settle();
      wake();
      return;
    }
    line.x = from * W;
    line.v = 0;
    line.at = from;
    nodes.forEach((node) => { node.x = line.x; node.v = 0; });
    vessels.forEach((v) => { place(v); v.p = target(v); });
    opening = setTimeout(() => { opening = 0; goTo(rest(), SPRING.open); }, 420);
    wake();
  }

  layout();
  scene.classList.add('live');
  start(window.cameBackFrom() === 'doorElements' ? 1 : 0);
  document.fonts.ready.then(() => { layout(); wake(); });
  new ResizeObserver(() => {
    if (scene.clientWidth === W && scene.clientHeight === H) return;
    layout();
    wake();
  }).observe(scene);
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    const back = lean.to;
    doors.forEach((door) => { door.style.viewTransitionName = ''; });
    start(back);
  });
})();
