// The invented harbour: coast, quays, depths, marks and names.
// World units are metres: x to the east, y to the south, z up from chart datum. Nothing is drawn here.
(() => {
  'use strict';
  const HL = (window.HL = window.HL || {});
  const { PORT } = window;

  const SHEET = { w: 10000, h: 6400 };

  /* ---------- small maths ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Repeatable random numbers, so the harbour is the same on every visit.
  const seeded = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hash = (i, j) => {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = smooth(0, 1, x - i);
    const v = smooth(0, 1, y - j);
    return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
  };
  const fractal = (x, y) => noise(x, y) * 0.6 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + noise(x * 4.3 + 19, y * 4.3 + 11) * 0.12;

  // A rounded line through points.
  function curve(points, step = 40, closed = false) {
    const out = [];
    const n = points.length;
    const at = (i) => (closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)]);
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const pieces = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let k = 0; k < pieces; k++) {
        const t = k / pieces;
        const t2 = t * t;
        const t3 = t2 * t;
        out.push([0, 1].map((a) => 0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t
          + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3)));
      }
    }
    if (!closed) out.push(points[n - 1]);
    return out;
  }

  // A band of constant width around a line.
  function ribbon(line, width) {
    const left = [];
    const right = [];
    line.forEach((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = (-(b[1] - a[1]) / d) * (width / 2);
      const ny = ((b[0] - a[0]) / d) * (width / 2);
      left.push([p[0] + nx, p[1] + ny]);
      right.push([p[0] - nx, p[1] - ny]);
    });
    return left.concat(right.reverse());
  }

  const inside = (poly, x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const yi = poly[i][1];
      const yj = poly[j][1];
      if (yi > y !== yj > y && x < ((poly[j][0] - poly[i][0]) * (y - yi)) / (yj - yi) + poly[i][0]) hit = !hit;
    }
    return hit;
  };
  const toLine = (line, x, y, closed) => {
    let best = Infinity;
    for (let i = closed ? 0 : 1, j = closed ? line.length - 1 : 0; i < line.length; j = i++) {
      const ax = line[j][0];
      const ay = line[j][1];
      const dx = line[i][0] - ax;
      const dy = line[i][1] - ay;
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const u = x - ax - dx * t;
      const v = y - ay - dy * t;
      const d = u * u + v * v;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  // Zero inside the shape, otherwise the distance to it.
  const toShape = (poly, x, y) => (inside(poly, x, y) ? 0 : toLine(poly, x, y, true));
  const boxOf = (poly) => poly.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);

  /* ---------- quays ---------- */
  const quays = {
    east: { a: [7990, 3190], b: [8240, 1950] },
    ferry: { a: [5180, 1642], b: [6010, 1680] },
    salt: { a: [6800, 4385], b: [7330, 4290] },
    jetty: { a: [5350, 3950], b: [5750, 3978] },
  };
  Object.values(quays).forEach((q) => {
    q.length = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
    q.dir = [(q.b[0] - q.a[0]) / q.length, (q.b[1] - q.a[1]) / q.length];
    q.out = [q.dir[1], -q.dir[0]]; // towards the water
  });
  quays.ferry.out = [-quays.ferry.dir[1], quays.ferry.dir[0]]; // this one looks south

  /* ---------- land ---------- */
  const northCoast = curve([[-700, 1230], [180, 1340], [640, 1190], [1120, 1340], [1480, 1600], [1880, 1660],
    [2230, 1890], [2400, 1800], [2470, 1520], [2700, 1290], [3050, 1190], [3440, 1240], [3790, 1410], [4140, 1500], [4480, 1555], [4840, 1600]]);
  const northLand = northCoast.concat([[5180, 1642], [6010, 1680]],
    curve([[6040, 1600], [6240, 1500], [6500, 1330], [6790, 1190], [7060, 930], [7420, 560], [7800, 150], [8080, -700]]), [[-700, -700]]);
  const eastBank = curve([[8640, -700], [8420, 0], [8150, 420], [7990, 760], [7970, 1090], [8080, 1430], [8215, 1760]]);
  const southShore = curve([[8060, 3290], [8330, 3400], [8560, 3620], [8440, 3890], [8150, 4060], [7820, 4170], [7420, 4215]]);
  const saltMarsh = curve([[6745, 4470], [6620, 4700], [6330, 4890], [5930, 4990], [5620, 4960], [5290, 4930], [5010, 4830], [4830, 4620],
    [4640, 4500], [4420, 4690], [4290, 5000], [4470, 5340], [4690, 5690], [4590, 6080], [4740, 6500], [4680, 7100]]);
  const southLand = eastBank.concat([[8240, 1950], [7990, 3190]], southShore, [[7330, 4290], [6800, 4385]], saltMarsh, [[10700, 7100], [10700, -700]]);

  const walls = {
    north: { line: curve([[4470, 1530], [4415, 1880], [4465, 2230], [4620, 2520]], 30), width: 44 },
    south: { line: curve([[4650, 4540], [4560, 4170], [4585, 3860], [4710, 3590]], 30), width: 44 },
  };
  const breakwaters = Object.values(walls).map((w) => ribbon(w.line, w.width));
  const trestle = [[5612, 4990], [5550, 3966]];
  const jettyHead = ribbon([quays.jetty.a, quays.jetty.b], 30);
  // Ferries lie on the east side of a finger pier, stern to the shore.
  const fingers = [{ berth: 'F1', x: 5450, length: 262 }, { berth: 'F2', x: 5720, length: 222 }].map((f) => {
    const y = 1642 + ((f.x - 5180) / 830) * 38;
    const { out } = quays.ferry;
    return { ...f, root: [f.x, y], tip: [f.x + out[0] * f.length, y + out[1] * f.length], width: 16 };
  });
  const solids = [northLand, southLand, ...breakwaters, jettyHead, ribbon(trestle, 12),
    ...fingers.map((f) => ribbon([f.root, f.tip], f.width))];

  /* ---------- where a vessel lies at each berth ---------- */
  const along = { E1: ['east', 235], E2: ['east', 652], E3: ['east', 1020], S1: ['salt', 145], S2: ['salt', 408], J1: ['jetty', 200] };
  const quayOf = (id) => ({ E: quays.east, S: quays.salt, J: quays.jetty, F: quays.ferry }[id[0]]);
  function berthPose(id, vessel) {
    const finger = fingers.find((f) => f.berth === id);
    const q = quayOf(id);
    if (finger) {
      const side = finger.width / 2 + vessel.beam / 2 + 5;
      const back = vessel.length / 2 + 9;
      return { x: finger.root[0] + q.dir[0] * side + q.out[0] * back, y: finger.root[1] + q.dir[1] * side + q.out[1] * back,
        heading: Math.atan2(q.out[1], q.out[0]) };
    }
    const s = along[id][1];
    const off = vessel.beam / 2 + (id[0] === 'J' ? 21 : 6);
    return { x: q.a[0] + q.dir[0] * s + q.out[0] * off, y: q.a[1] + q.dir[1] * s + q.out[1] * off,
      heading: Math.atan2(q.dir[1], q.dir[0]) };
  }
  // The four corners of a vessel-sized box at a position.
  function footprint(pose, length, beam) {
    const c = Math.cos(pose.heading);
    const s = Math.sin(pose.heading);
    return [[0.5, 0.5], [0.5, -0.5], [-0.5, -0.5], [-0.5, 0.5]].map(([u, v]) => [pose.x + u * length * c - v * beam * s, pose.y + u * length * s + v * beam * c]);
  }
  function berthBox(id, wide = 62) {
    const { length } = PORT.berth(id);
    return footprint(berthPose(id, { length, beam: wide }), length, wide);
  }

  /* ---------- dredged water ---------- */
  // Cut the corners off a shape a few times, until it is round.
  const rounded = (shape) => {
    for (let k = 0; k < 3; k++) shape = shape.flatMap((p, i) => { const q = shape[(i + 1) % shape.length]; return [[lerp(p[0], q[0], 0.22), lerp(p[1], q[1], 0.22)], [lerp(p[0], q[0], 0.78), lerp(p[1], q[1], 0.78)]]; });
    return shape;
  };
  const channel = curve([[-900, 3560], [800, 3440], [1800, 3355], [3000, 3195], [4000, 3095], [4730, 3045], [5600, 3065], [6500, 3080], [7300, 3060]], 160);
  const dredged = [
    { depth: 16.0, shape: curve([[6350, 2900], [6800, 2480], [7300, 2130], [7800, 1960], [8260, 1930], [8120, 2560], [8000, 3230], [7650, 3480], [7000, 3560], [6400, 3330]], 120, true) },
    { depth: 15.6, shape: [[5080, 3180], [6080, 3180], [5960, 3800], [5800, 3945], [5320, 3925], [5160, 3720]] },
    { depth: 12.4, shape: [[6420, 3180], [7280, 3380], [7400, 3900], [7350, 4300], [6780, 4400], [6640, 4150], [6480, 3700]] },
    { depth: 17.5, shape: [[600, 3700], [3650, 3700], [3650, 4300], [3150, 5050], [1700, 5050], [600, 4400]] }, // the roads
    { depth: 9.2, shape: [[5130, 2980], [6080, 2980], [6010, 1690], [5300, 1660], [5180, 2300]] },
  ].map((a) => ({ ...a, shape: rounded(a.shape), box: boxOf(a.shape) }));
  const pockets = PORT.berths.map((b) => {
    const pose = berthPose(b.id, { length: b.length, beam: 90 });
    const shape = footprint(pose, b.length + 26, 118);
    return { depth: b.depth, shape, box: boxOf(shape) };
  });
  const banks = [
    { x: 3080, y: 2470, rx: 690, ry: 200, turn: -0.12, top: 2.3 }, // The Grindle
    { x: 1330, y: 2180, rx: 330, ry: 120, turn: 0.35, top: 1.2 }, // Hen Bank
    { x: 6850, y: 1640, rx: 560, ry: 330, turn: 0.2, top: 2.5 }, // Vel Flats
    { x: 6170, y: 4330, rx: 330, ry: 430, turn: 0.1, top: 2.7 }, // Cockle Sand
    { x: 4020, y: 4560, rx: 420, ry: 250, turn: 0.9, top: 1.9 }, // Spit Sand
    { x: 4860, y: 2190, rx: 210, ry: 340, turn: 0, top: 1.5 },
  ];

  /* ---------- distance to the shore: positive in the water, negative on land ---------- */
  const PAD = 300;
  const COARSE = 50;
  const CX = Math.ceil((SHEET.w + 2 * PAD) / COARSE) + 2;
  const CY = Math.ceil((SHEET.h + 2 * PAD) / COARSE) + 2;
  const shore = new Float32Array(CX * CY);
  for (let j = 0; j < CY; j++) {
    for (let i = 0; i < CX; i++) {
      const x = i * COARSE - PAD;
      const y = j * COARSE - PAD;
      const d = Math.min(toLine(northLand, x, y, true), toLine(southLand, x, y, true));
      shore[j * CX + i] = inside(northLand, x, y) || inside(southLand, x, y) ? -d : d;
    }
  }
  const sampler = (grid, nx, ny, cell) => (x, y) => {
    const u = clamp((x + PAD) / cell, 0, nx - 1.001);
    const v = clamp((y + PAD) / cell, 0, ny - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const k = j * nx + i;
    return lerp(lerp(grid[k], grid[k + 1], u - i), lerp(grid[k + nx], grid[k + nx + 1], u - i), v - j);
  };
  const shoreDistance = sampler(shore, CX, CY, COARSE);

  // Hills, flattened where the terminals stand.
  const hills = new Float32Array(CX * CY);
  for (let j = 0; j < CY; j++) {
    for (let i = 0; i < CX; i++) {
      const x = i * COARSE - PAD;
      const y = j * COARSE - PAD;
      const inland = Math.max(0, -shore[j * CX + i] - 60);
      const works = Math.max(
        smooth(8950, 8500, x) * smooth(7700, 8000, x) * smooth(1500, 1800, y) * smooth(3900, 3500, y),
        smooth(6400, 6700, x) * smooth(7900, 7600, x) * smooth(5100, 4900, y) * smooth(4000, 4200, y),
        smooth(4800, 5000, x) * smooth(6300, 6100, x) * smooth(1050, 1300, y) * smooth(1900, 1700, y),
        smooth(5100, 5300, x) * smooth(6200, 6000, x) * smooth(5500, 5300, y) * smooth(4500, 4700, y));
      const headland = 1 + 0.9 * Math.exp(-(((x - 1950) / 900) ** 2 + ((y - 1350) / 700) ** 2));
      hills[j * CX + i] = 78 * (1 - Math.exp(-inland / 620)) * headland * (1 + fractal(x / 950, y / 950) * 0.75) * (1 - 0.97 * works);
    }
  }
  const hill = sampler(hills, CX, CY, COARSE);
  const LAND = 4.6; // height of a quay above chart datum
  const ground = (x, y) => LAND + hill(x, y);

  /* ---------- the seabed ---------- */
  const CELL = 25;
  const NX = Math.round((SHEET.w + 2 * PAD) / CELL) + 1;
  const NY = Math.round((SHEET.h + 2 * PAD) / CELL) + 1;
  const near = (b, x, y, by) => x > b[0] - by && x < b[2] + by && y > b[1] - by && y < b[3] + by;

  function seabed(x, y) {
    const d = shoreDistance(x, y);
    if (d < -60) return 6;
    const rough = fractal(x / 520, y / 520);
    const open = 1 - smooth(4150, 5050, x + (y > 4600 ? 500 : 0)); // 1 at sea, 0 inside the breakwaters
    const reach = Math.max(0, d) * (1 + rough * 0.45);
    let z = 3.5 - Math.min(0, d) * 0.04 - lerp(6.4 * (1 - Math.exp(-reach / 330)), 25 * (1 - Math.exp(-reach / 1150)) + 5 * smooth(3200, 600, x), open);
    z += rough * lerp(0.5, 2.1, open) * smooth(0, 500, d);
    banks.forEach((b) => {
      const c = Math.cos(b.turn);
      const s = Math.sin(b.turn);
      const u = ((x - b.x) * c + (y - b.y) * s) / b.rx;
      const v = (-(x - b.x) * s + (y - b.y) * c) / b.ry;
      const k = Math.exp(-(u * u + v * v) * 1.1);
      if (k > 0.02) z = lerp(z, b.top + rough * 0.7, k);
    });
    if (y > 2550 && y < 4000 && x < 7600) z = Math.min(z, -16.5 - rough * 0.3 + Math.max(0, toLine(channel, x, y) - 190) / 11);
    dredged.forEach((a) => {
      if (near(a.box, x, y, 260)) z = Math.min(z, -a.depth - rough * 0.25 + toShape(a.shape, x, y) / 13);
    });
    pockets.forEach((p) => {
      if (!near(p.box, x, y, 130)) return;
      const gap = toShape(p.shape, x, y);
      z = gap === 0 ? -p.depth : Math.min(z, -p.depth + gap / 8);
    });
    return z;
  }
  const field = new Float32Array(NX * NY);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) field[j * NX + i] = seabed(i * CELL - PAD, j * CELL - PAD);
  const bed = sampler(field, NX, NY, CELL);

  /* ---------- contour tracing (marching squares), used by the flat chart ---------- */
  // Closed loops around everything higher than `level`.
  function contour(level) {
    const V = NX * NY; // edges: horizontal ones first, then vertical ones
    const next = new Int32Array(V * 2).fill(-1);
    const val = (i, j) => (i === 0 || j === 0 || i === NX - 1 || j === NY - 1 ? -999 : field[j * NX + i]);
    for (let j = 0; j < NY - 1; j++) {
      for (let i = 0; i < NX - 1; i++) {
        const c = (val(i, j) > level ? 1 : 0) | (val(i + 1, j) > level ? 2 : 0)
          | (val(i + 1, j + 1) > level ? 4 : 0) | (val(i, j + 1) > level ? 8 : 0);
        if (c === 0 || c === 15) continue;
        const T = j * NX + i;
        const B = T + NX;
        const L = V + T;
        const R = L + 1;
        switch (c) {
          case 1: next[L] = T; break;
          case 2: next[T] = R; break;
          case 3: next[L] = R; break;
          case 4: next[R] = B; break;
          case 5: next[L] = T; next[R] = B; break;
          case 6: next[T] = B; break;
          case 7: next[L] = B; break;
          case 8: next[B] = L; break;
          case 9: next[B] = T; break;
          case 10: next[T] = R; next[B] = L; break;
          case 11: next[B] = R; break;
          case 12: next[R] = L; break;
          case 13: next[R] = T; break;
          default: next[T] = L;
        }
      }
    }
    const point = (e) => {
      const upright = e >= V;
      const k = upright ? e - V : e;
      const i = k % NX;
      const j = (k - i) / NX;
      const a = val(i, j);
      const b = upright ? val(i, j + 1) : val(i + 1, j);
      const t = clamp((level - a) / (b - a), 0.02, 0.98);
      return upright ? [i * CELL - PAD, (j + t) * CELL - PAD] : [(i + t) * CELL - PAD, j * CELL - PAD];
    };
    const loops = [];
    for (let e = 0; e < next.length; e++) {
      if (next[e] < 0) continue;
      const loop = [];
      let k = e;
      while (next[k] >= 0) {
        loop.push(point(k));
        const to = next[k];
        next[k] = -1;
        k = to;
      }
      if (loop.length > 5) loops.push(loop);
    }
    return loops;
  }

  /* ---------- names, soundings, marks ---------- */
  const names = [
    { text: 'Velmere Bay', x: 1250, y: 2830, size: 30, water: true, rank: 0 },
    { text: 'Velmere Channel', x: 3560, y: 3140, size: 15, water: true, rank: 1 },
    { text: 'The Grindle', x: 3080, y: 2480, size: 15, water: true, rank: 1, dries: true },
    { text: 'Hollow Bay', x: 3060, y: 1480, size: 14, water: true, rank: 1 },
    { text: 'Hen Bank', x: 1330, y: 2190, size: 12, water: true, rank: 2, dries: true },
    { text: 'Cockle Sand', x: 6180, y: 4400, size: 13, water: true, rank: 2, dries: true },
    { text: 'Vel Flats', x: 6790, y: 1640, size: 13, water: true, rank: 1, dries: true },
    { text: 'Spit Sand', x: 4060, y: 4640, size: 12, water: true, rank: 2, dries: true },
    { text: 'River Vel', x: 7640, y: 730, size: 14, water: true, rank: 2 },
    { text: 'Turning basin', x: 7060, y: 2790, size: 12, water: true, rank: 2 },
    { text: 'Velmere Roads', x: 2560, y: 4410, size: 14, water: true, rank: 1 },
    { text: 'Skerne Head', x: 1960, y: 1500, size: 17, rank: 1 },
    { text: 'Ferry Gate', x: 5600, y: 1330, size: 18, rank: 1 },
    { text: 'Eastquay', x: 8620, y: 2560, size: 20, rank: 0 },
    { text: 'Saltworks', x: 7060, y: 4700, size: 18, rank: 1 },
    { text: 'Long Jetty', x: 5760, y: 4500, size: 16, rank: 1 },
    { text: 'Velmere', x: 9250, y: 1500, size: 28, rank: 0 },
    { text: 'Marsh End', x: 5250, y: 5350, size: 14, rank: 2 },
    { text: 'Low Skerne', x: 1050, y: 840, size: 14, rank: 2 },
  ];
  const rand = seeded(2412);
  const soundings = [];
  for (let row = 0, y = 90; y < SHEET.h; y += 215, row++) {
    for (let x = 90 + (row % 2) * 124, col = 0; x < SHEET.w; x += 248, col++) {
      const px = x + (rand() - 0.5) * 90;
      const py = y + (rand() - 0.5) * 80;
      if (shoreDistance(px, py) < 55) continue;
      if (names.some((n) => n.water && Math.abs(px - n.x) < n.text.length * n.size * 2.2 && Math.abs(py - n.y) < n.size * 6)) continue;
      if (solids.some((s, i) => i > 1 && toShape(s, px, py) < 60)) continue;
      if (pockets.some((p) => near(p.box, px, py, 60) && toShape(p.shape, px, py) < 45)) continue;
      soundings.push({ x: px, y: py, z: bed(px, py), tier: row % 2 ? 2 : col % 2 });
    }
  }

  // wave: when the light shows, in seconds within its period.
  const marks = [
    { type: 'safe', x: 950, y: 3440, light: { char: 'LFl.10s', wave: [[0, 2]], period: 10, colour: 'w' }, name: 'Velmere' },
    { type: 'port', x: 2050, y: 3110, light: { char: 'Fl.R.3s', wave: [[0, 0.7]], period: 3, colour: 'r' }, name: 'No 2' },
    { type: 'starboard', x: 2100, y: 3600, light: { char: 'Fl.G.3s', wave: [[0, 0.7]], period: 3, colour: 'g' }, name: 'No 1' },
    { type: 'port', x: 3100, y: 2955, light: { char: 'Fl(2)R.6s', wave: [[0, 0.6], [1.4, 2]], period: 6, colour: 'r' }, name: 'No 4' },
    { type: 'starboard', x: 3130, y: 3440, light: { char: 'Fl(2)G.6s', wave: [[0, 0.6], [1.4, 2]], period: 6, colour: 'g' }, name: 'No 3' },
    { type: 'port', x: 4080, y: 2860, light: { char: 'Q.R', wave: [[0, 0.4]], period: 1, colour: 'r' }, name: 'No 6' },
    { type: 'starboard', x: 4110, y: 3340, light: { char: 'Q.G', wave: [[0, 0.4]], period: 1, colour: 'g' }, name: 'No 5' },
    { type: 'north', x: 3060, y: 2190, light: { char: 'Q', wave: [[0, 0.35]], period: 1, colour: 'w' }, name: 'Grindle' },
    { type: 'west', x: 2230, y: 2590, light: { char: 'Q(9)15s', wave: Array.from({ length: 9 }, (_, i) => [i, i + 0.35]), period: 15, colour: 'w' }, name: 'Grindle Spit' },
    { type: 'port', x: 5080, y: 2790, light: { char: 'Fl.R.5s', wave: [[0, 0.8]], period: 5, colour: 'r' }, name: 'No 8' },
    { type: 'starboard', x: 6215, y: 3460, light: { char: 'Fl.G.5s', wave: [[0, 0.8]], period: 5, colour: 'g' }, name: 'No 7' },
    { type: 'port', x: 6260, y: 2740, light: { char: 'Fl(3)R.10s', wave: [[0, 0.6], [1.6, 2.2], [3.2, 3.8]], period: 10, colour: 'r' }, name: 'No 10' },
    { type: 'special', x: 3820, y: 3890, light: { char: 'Fl.Y.5s', wave: [[0, 0.8]], period: 5, colour: 'y' }, name: 'Roads' },
  ];
  const lights = [
    { kind: 'house', x: 2170, y: 1780, z: 42, char: 'Fl(3)15s42m18M', wave: [[0, 0.7], [2.2, 2.9], [4.4, 5.1]], period: 15, colour: 'w', name: 'Skerne Head' },
    { kind: 'post', x: 4612, y: 2505, z: 13, char: 'Fl.R.4s9m5M', wave: [[0, 0.9]], period: 4, colour: 'r' },
    { kind: 'post', x: 4702, y: 3605, z: 13, char: 'Fl.G.4s9m5M', wave: [[0, 0.9]], period: 4, colour: 'g' },
    { kind: 'lead', x: 8800, y: 3010, z: 24, char: 'Oc.W.6s', wave: [[0, 4.5]], period: 6, colour: 'w' },
    { kind: 'lead', x: 9240, y: 2992, z: 38, char: 'Oc.W.6s', wave: [[0, 4.5]], period: 6, colour: 'w' },
    { kind: 'post', x: 5353, y: 3950, z: 11, char: '2F.R', wave: [[0, 1]], period: 1, colour: 'r' },
    { kind: 'post', x: 5747, y: 3978, z: 11, char: '', wave: [[0, 1]], period: 1, colour: 'r' },
  ];
  const shining = (light, seconds) => {
    const t = seconds % light.period;
    return light.wave.some(([a, b]) => t >= a && t < b);
  };
  const anchorages = [[2560, 4060], [3300, 4060], [1820, 4060], [2930, 4780], [2190, 4780], [1080, 4060]].map(([x, y], i) => ({ x, y, name: `V${i + 1}` }));

  HL.math = { clamp, lerp, smooth, seeded, noise, fractal, curve, ribbon, inside, toLine, toShape };
  HL.harbour = {
    SHEET, LAND, quays, quayOf, northLand, southLand, breakwaters, walls, trestle, jettyHead, fingers, solids, channel,
    berthPose, berthBox, footprint, ground, hill, bed, contour, shoreDistance, soundings, names, marks, lights, shining, anchorages,
    grid: { field, nx: NX, ny: NY, cell: CELL, pad: PAD },
  };
})();
