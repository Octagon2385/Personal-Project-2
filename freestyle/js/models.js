// Solid shapes for the raised view: vessels to each call's true length, beam and draught,
// cranes, terminals, the town. Plain triangles, no drawing here.
// Local axes for vessels: x towards the bow, y to starboard, z up from the keel.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, seeded, noise, inside, toLine } = HL.math;
  const H = HL.harbour;

  // What a surface is made of. The shader treats each one differently.
  const PLAIN = 0;
  const WALL = 1; // has windows that light up at night
  const BOX = 2; // stacked containers
  const LAMP = 3; // shines at night

  const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const C = Object.fromEntries(Object.entries({
    white: '#fbfaf5', ivory: '#f3e9cf', stone: '#dcd6c6', concrete: '#e3dfd3', dark: '#2a3443', ink: '#12263f', steel: '#8d9aa8',
    blue: '#1546a0', red: '#d3202f', yellow: '#ffcf1f', orange: '#f07a24', boot: '#a8322f', deck: '#6f7f86', rust: '#8f4a3c',
    green: '#2f6f5b', rock: '#b3a88f', timber: '#b88a58', salt: '#ffffff', glass: '#38506c',
  }).map(([k, v]) => [k, rgb(v)]));
  const BOXES = ['#1546a0', '#d3202f', '#f2efe6', '#f0b429', '#1f6f78', '#24344d', '#7fa6c4', '#b4532a', '#e9e2cf', '#2e7d5b'].map(rgb);
  const HULLS = { 'Osk & Daughters': rgb('#17305e'), 'Larch Marine': rgb('#1d5b50'), 'Brandvik Agency': rgb('#232b36'), 'Union of Skarn': rgb('#9c2630'), 'Pell Ferries': rgb('#f4f3ee') };
  const shade = (c, k) => c.map((v) => clamp(v * k, 0, 255));

  /* ---------- a bag of triangles ---------- */
  class Mesh {
    constructor() { this.v = []; this.n = 0; }

    vertex(p, n, c, mat, a, b) {
      this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], mat, a, b);
      this.n++;
    }

    // Four corners in order. `away` is a point the face looks away from.
    quad(p, q, r, s, colour, mat = PLAIN, away = null, a = 0, b = 0) {
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const w = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      let d = Math.hypot(...n);
      if (d < 1e-9) {
        const t = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
        n = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]];
        d = Math.hypot(...n) || 1;
      }
      n = n.map((x) => x / d);
      if (away) {
        const m = [(p[0] + r[0]) / 2 - away[0], (p[1] + r[1]) / 2 - away[1], (p[2] + r[2]) / 2 - away[2]];
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) n = n.map((x) => -x);
      } else if (n[2] < 0) n = n.map((x) => -x);
      [p, q, r, p, r, s].forEach((x) => this.vertex(x, n, colour, mat, a, b));
    }

    // A box standing on (x, y, z), `l` along its heading and `w` across.
    box(x, y, z, l, w, h, colour, { turn = 0, mat = PLAIN, top = colour, topMat = PLAIN, a = 0, b = 0 } = {}) {
      const c = Math.cos(turn) / 2;
      const s = Math.sin(turn) / 2;
      const at = (i, j, k) => [x + i * l * c - j * w * s, y + i * l * s + j * w * c, z + k * h];
      const mid = [x, y, z + h / 2];
      this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), top, topMat, mid, a, b);
      [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([i, j, k, m]) => {
        this.quad(at(i, j, 0), at(k, m, 0), at(k, m, 1), at(i, j, 1), colour, mat, mid, a, b);
      });
    }

    // A house: walls and a pitched roof.
    house(x, y, z, l, w, h, turn, wall, roof) {
      const c = Math.cos(turn) / 2;
      const s = Math.sin(turn) / 2;
      const at = (i, j, k) => [x + i * l * c - j * w * s, y + i * l * s + j * w * c, z + k];
      const mid = [x, y, z + h / 2];
      const rise = h + w * 0.36;
      [[-1, -1, 1, -1], [1, 1, -1, 1]].forEach(([i, j, k, m]) => this.quad(at(i, j, 0), at(k, m, 0), at(k, m, h), at(i, j, h), wall, WALL, mid));
      [1, -1].forEach((i) => {
        this.quad(at(i, -1, 0), at(i, 1, 0), at(i, 1, h), at(i, -1, h), wall, WALL, mid);
        this.quad(at(i, -1, h), at(i, 1, h), at(i, 0, rise), at(i, 0, rise), wall, PLAIN, mid);
        this.quad(at(-1, i, h), at(1, i, h), at(1, 0, rise), at(-1, 0, rise), roof, PLAIN, mid);
      });
    }

    // A round shape: radius r0 at the bottom and r1 at the top.
    drum(x, y, z, r0, r1, h, colour, sides = 14, top = colour, mat = PLAIN) {
      const ring = (r, k, zz) => [x + Math.cos((k / sides) * Math.PI * 2) * r, y + Math.sin((k / sides) * Math.PI * 2) * r, zz];
      for (let k = 0; k < sides; k++) {
        this.quad(ring(r0, k, z), ring(r0, k + 1, z), ring(r1, k + 1, z + h), ring(r1, k, z + h), colour, mat, [x, y, z + h * 0.3]);
        if (r1 > 0.05) this.quad(ring(r1, k, z + h), ring(r1, k + 1, z + h), [x, y, z + h], [x, y, z + h], top, PLAIN, [x, y, z]);
      }
    }

    // A straight bar between two points.
    beam(p, q, t, colour, mat = PLAIN) {
      const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const l = Math.hypot(...d);
      const f = d.map((v) => v / l);
      const side = Math.abs(f[2]) > 0.95 ? [1, 0, 0] : [-f[1], f[0], 0];
      const m = Math.hypot(...side);
      const a = side.map((v) => (v / m) * (t / 2));
      const b = [f[1] * a[2] - f[2] * a[1], f[2] * a[0] - f[0] * a[2], f[0] * a[1] - f[1] * a[0]];
      const at = (o, i, j) => [o[0] + a[0] * i + b[0] * j, o[1] + a[1] * i + b[1] * j, o[2] + a[2] * i + b[2] * j];
      const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].forEach(([i, j, k, n]) => this.quad(at(p, i, j), at(p, k, n), at(q, k, n), at(q, i, j), colour, mat, mid));
    }

    // Slab along a line, for quays and breakwaters.
    slab(line, width, z0, z1, colour, top = colour) {
      const poly = HL.math.ribbon(line, width);
      const n = line.length;
      for (let i = 0; i < n - 1; i++) {
        const [a, b, c, d] = [poly[i], poly[i + 1], poly[2 * n - 2 - i], poly[2 * n - 1 - i]];
        const mid = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (z0 + z1) / 2];
        this.quad([...a, z1], [...b, z1], [...c, z1], [...d, z1], top);
        this.quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], colour, PLAIN, mid);
        this.quad([...c, z0], [...d, z0], [...d, z1], [...c, z1], colour, PLAIN, mid);
        if (i === 0) this.quad([...a, z0], [...d, z0], [...d, z1], [...a, z1], colour, PLAIN, mid);
        if (i === n - 2) this.quad([...b, z0], [...c, z0], [...c, z1], [...b, z1], colour, PLAIN, mid);
      }
    }

    // Packed for the graphics card: 28 bytes a corner.
    pack() {
      const buffer = new ArrayBuffer(this.n * 28);
      const f = new Float32Array(buffer);
      const i8 = new Int8Array(buffer);
      const u8 = new Uint8Array(buffer);
      for (let i = 0; i < this.n; i++) {
        const s = i * 12;
        const o = i * 7;
        const v = this.v;
        f[o] = v[s]; f[o + 1] = v[s + 1]; f[o + 2] = v[s + 2];
        i8[i * 28 + 12] = v[s + 3] * 127; i8[i * 28 + 13] = v[s + 4] * 127; i8[i * 28 + 14] = v[s + 5] * 127;
        u8[i * 28 + 16] = v[s + 6]; u8[i * 28 + 17] = v[s + 7]; u8[i * 28 + 18] = v[s + 8]; u8[i * 28 + 19] = v[s + 9];
        f[o + 5] = v[s + 10]; f[o + 6] = v[s + 11];
      }
      return { buffer, count: this.n };
    }
  }

  /* ---------- vessels ---------- */
  // Height of the main deck above the keel.
  const deckHeight = (c) => ({ Container: c.draft + 3.5 + c.length * 0.032, Bulk: c.draft + 2.8 + c.length * 0.022, Tanker: c.draft + 2.6 + c.length * 0.02, 'Ro-ro': c.draft + 8.6 })[c.kind];
  // Half the width of the hull at `u`, from -1 at the stern to 1 at the bow.
  function halfBeam(c, u, low) {
    const full = c.beam / 2;
    const from = low ? 0.52 : c.kind === 'Bulk' || c.kind === 'Tanker' ? 0.74 : 0.6;
    const power = low ? 1.8 : c.kind === 'Bulk' || c.kind === 'Tanker' ? 2.3 : 2;
    if (u > from) return full * Math.max(0.015, (1 - ((u - from) / (1 - from)) ** power) ** (low ? 1 : 0.8));
    const aft = low ? -0.62 : -0.9;
    if (u < aft) return full * (1 - (low ? 0.62 : 0.14) * ((aft - u) / (1 + aft)) ** 1.6);
    return full;
  }

  function vessel(c) {
    const m = new Mesh();
    const rand = seeded(Number(c.id.slice(-4)) * 7 + c.length);
    const L = c.length;
    const B = c.beam;
    const deck = deckHeight(c);
    const hull = HULLS[c.agent] || C.ink;
    const N = 30;
    const stations = Array.from({ length: N + 1 }, (_, i) => {
      const u = -1 + 2 * (i / N) ** 0.92;
      return u > 1 ? 1 : u;
    });
    const sheer = (u) => deck + (u > 0.72 ? ((u - 0.72) / 0.28) * (c.kind === 'Ro-ro' ? 1 : 3) : 0);
    const rings = [
      { z: () => 0, b: (u) => halfBeam(c, u, true) * 0.86, x: (u) => (u * L) / 2 - (u > 0.9 ? (u - 0.9) * L * 0.16 : 0) },
      { z: () => c.draft + 0.7, b: (u) => halfBeam(c, u, true), x: (u) => (u * L) / 2 - (u > 0.9 ? (u - 0.9) * L * 0.11 : 0) },
      { z: sheer, b: (u) => halfBeam(c, u, false), x: (u) => (u * L) / 2 },
    ];
    const deckColour = c.kind === 'Tanker' ? C.rust : c.kind === 'Bulk' ? rgb('#8b5a4a') : c.kind === 'Container' ? rgb('#5f6e7a') : rgb('#cfd8dc');
    for (let i = 0; i < N; i++) {
      const [u, w] = [stations[i], stations[i + 1]];
      for (let k = 0; k < 2; k++) {
        const [a, b] = [rings[k], rings[k + 1]];
        [1, -1].forEach((side) => m.quad([a.x(u), side * a.b(u), a.z(u)], [a.x(w), side * a.b(w), a.z(w)], [b.x(w), side * b.b(w), b.z(w)], [b.x(u), side * b.b(u), b.z(u)],
          k === 0 ? C.boot : hull, PLAIN, [((u + w) * L) / 4, 0, a.z(u)]));
      }
      const t = rings[2];
      m.quad([t.x(u), -t.b(u), t.z(u)], [t.x(w), -t.b(w), t.z(w)], [t.x(w), t.b(w), t.z(w)], [t.x(u), t.b(u), t.z(u)], deckColour);
    }
    [0, 1].forEach((k) => {
      const [a, b] = [rings[k], rings[k + 1]];
      m.quad([a.x(-1), -a.b(-1), a.z(-1)], [a.x(-1), a.b(-1), a.z(-1)], [b.x(-1), b.b(-1), b.z(-1)], [b.x(-1), -b.b(-1), b.z(-1)], k === 0 ? C.boot : hull, PLAIN, [0, 0, a.z(-1)]);
    });
    // A white line along the hull, just under the deck.
    if (c.kind !== 'Ro-ro') {
      for (let i = 0; i < N; i++) {
        const [u, w] = [stations[i], stations[i + 1]];
        const t = rings[2];
        [1, -1].forEach((side) => m.quad([t.x(u), side * (t.b(u) + 0.15), t.z(u) - 0.9], [t.x(w), side * (t.b(w) + 0.15), t.z(w) - 0.9], [t.x(w), side * (t.b(w) + 0.15), t.z(w) + 0.5], [t.x(u), side * (t.b(u) + 0.15), t.z(u) + 0.5],
          C.white, PLAIN, [((u + w) * L) / 4, 0, deck]));
      }
    }

    const tower = (x, height, length, funnel = true) => {
      m.box(x, 0, deck, length, B * 0.84, height, C.white, { mat: WALL });
      m.box(x + length * 0.2, 0, deck + height, length * 0.55, B * 1.02, 3.4, C.white, { mat: WALL });
      m.box(x + length * 0.2, 0, deck + height + 3.4, length * 0.3, B * 0.3, 1.6, C.white);
      m.beam([x + length * 0.2, 0, deck + height + 4], [x + length * 0.2, 0, deck + height + 15], 0.9, C.white);
      m.beam([x + length * 0.2, -4, deck + height + 11], [x + length * 0.2, 4, deck + height + 11], 0.7, C.white);
      if (funnel) smoke(x - length * 0.95, height + 4, length * 0.7);
    };
    const smoke = (x, height, length) => {
      m.box(x, 0, deck, length, B * 0.24, height, C.white);
      m.box(x, 0, deck + height, length * 0.9, B * 0.2, 4.4, hull === HULLS['Pell Ferries'] ? C.blue : hull, { top: C.dark });
      m.box(x, 0, deck + height + 1.2, length * 0.94, B * 0.205, 1.2, C.yellow);
    };

    if (c.kind === 'Container') {
      const twin = L > 325;
      const islands = twin ? [[L * 0.17, 15], [-L * 0.3, 15]] : [[-L * 0.27, 16]];
      const pitch = 14.4;
      const bays = [];
      for (let x = -L * 0.475; x < L * 0.42; x += pitch) if (!islands.some(([at, w]) => Math.abs(x - at) < w + 5)) bays.push(x);
      bays.forEach((x, i) => {
        const wide = Math.min(halfBeam(c, ((x - 6) * 2) / L, false), halfBeam(c, ((x + 7) * 2) / L, false)) * 2 - 1.6;
        const pairs = Math.max(1, Math.floor(wide / 5.05));
        const order = ((i * 7) % bays.length) / bays.length;
        const bow = clamp((L * 0.47 - x) / (L * 0.22), 0.25, 1);
        const tall = Math.round((3.4 + L / 95) * bow);
        for (let k = 0; k < pairs; k++) {
          const tiers = Math.max(1, tall - (rand() < 0.3 ? 1 : 0) - (rand() < 0.12 ? 1 : 0));
          const y = (k - (pairs - 1) / 2) * 5.05;
          const colour = BOXES[Math.floor(rand() * BOXES.length)];
          m.box(x, y, deck + 1.6, 12.4, 4.86, tiers * 2.6, colour, { mat: BOX, top: shade(colour, 1.06), topMat: BOX, a: order, b: deck + 1.6 });
        }
        m.box(x, 0, deck, 13.4, wide, 1.5, rgb('#75848f'));
      });
      const high = (3.4 + L / 95) * 2.6 + 9;
      if (twin) { tower(L * 0.17, high, 13, false); smoke(-L * 0.3, high - 6, 15); } else tower(-L * 0.265, high, 14, true);
    } else if (c.kind === 'Bulk') {
      const holds = Math.round(L / 34);
      const from = -L * 0.33;
      const step = (L * 0.77) / holds;
      for (let i = 0; i < holds; i++) {
        const x = from + step * (i + 0.5);
        const w = Math.min(B * 0.58, halfBeam(c, ((x + step * 0.35) * 2) / L, false) * 1.3);
        m.box(x, 0, deck, step * 0.68, w, 2.6, rgb('#c9b08c'), { top: rgb('#dcc6a2') });
        m.box(x, 0, deck + 2.6, step * 0.64, 0.7, 0.5, rgb('#a98f6b'));
        if (L < 200 && i % 1 === 0 && i > 0) {
          const cx = from + step * i;
          m.drum(cx, 0, deck, 1.9, 1.7, 13, C.yellow, 8);
          m.beam([cx, 0, deck + 13], [cx + (i % 2 ? 19 : -19), 4, deck + 17], 1.5, C.yellow);
        }
      }
      tower(-L * 0.4, 17 + L * 0.012, 14, true);
    } else if (c.kind === 'Tanker') {
      [-0.12, -0.05, 0.05, 0.12].forEach((k) => m.box(L * 0.03, B * k, deck, L * 0.68, 1.1, 1.5, C.steel, { top: rgb('#b9c4cc') }));
      m.box(L * 0.03, 0, deck, 5, B * 0.86, 2.4, C.steel, { top: rgb('#b9c4cc') });
      m.box(L * 0.05, 0, deck, 3, B * 0.86, 2, C.steel, { top: rgb('#b9c4cc') });
      for (let i = -3; i <= 4; i++) m.box(L * 0.03 + i * L * 0.085, 0, deck, 1.4, B * 0.9, 0.9, rgb('#a65d4b'));
      [1, -1].forEach((s) => { m.drum(L * 0.03 + 9, s * B * 0.3, deck, 1.3, 1.1, 9, C.white, 8); m.beam([L * 0.03 + 9, s * B * 0.3, deck + 9], [L * 0.03 - 8, s * B * 0.34, deck + 12], 1, C.white); });
      m.drum(L * 0.27, 0, deck, B * 0.27, B * 0.27, 0.6, C.green, 20, rgb('#3b8a70'));
      m.drum(L * 0.27, 0, deck + 0.6, B * 0.2, B * 0.2, 0.25, C.yellow, 20);
      m.drum(L * 0.27, 0, deck + 0.85, B * 0.16, B * 0.16, 0.2, C.green, 20, rgb('#3b8a70'));
      tower(-L * 0.385, 20 + L * 0.012, 16, true);
    } else {
      m.box(-L * 0.045, 0, deck, L * 0.86, B * 0.98, 7.2, C.white, { mat: WALL });
      m.box(-L * 0.045, 0, deck - 1.1, L * 0.862, B * 1.0, 1.1, C.blue);
      m.box(L * 0.05, 0, deck + 7.2, L * 0.55, B * 0.86, 5.6, C.white, { mat: WALL, top: rgb('#dfe7ea') });
      m.box(L * 0.31, 0, deck + 7.2, L * 0.07, B * 1.06, 8.8, C.white, { mat: WALL });
      for (let i = 0; i < 3; i++) for (let k = -2; k <= 2; k++) m.box(-L * 0.42 + i * 16, k * 4.6, deck + 7.2, 13, 2.7, 3.6, BOXES[(i * 3 + k + 7) % BOXES.length]);
      [1, -1].forEach((s) => {
        m.box(-L * 0.19, s * B * 0.3, deck + 12.8, 11, 4.6, 9, C.blue, { top: C.dark });
        m.box(-L * 0.19, s * B * 0.3, deck + 18, 11.2, 4.8, 1.6, C.yellow);
        for (let i = 0; i < 4; i++) m.box(L * (0.0 + i * 0.065), s * B * 0.47, deck + 8.4, 8.5, 2.6, 2.4, C.orange);
      });
      m.box(-L * 0.485, 0, c.draft + 1.2, 7, B * 0.6, 1, C.steel);
      m.beam([L * 0.31, 0, deck + 16], [L * 0.31, 0, deck + 25], 0.9, C.white);
    }
    if (c.kind !== 'Ro-ro') {
      m.beam([L * 0.455, 0, sheer(0.92)], [L * 0.455, 0, sheer(0.92) + 10], 0.8, C.white);
      m.box(L * 0.44, 0, sheer(0.9), 7, 5, 1.6, C.steel);
    }
    return { ...m.pack(), deck, top: deck + 24 };
  }

  function smallCraft(kind) {
    const m = new Mesh();
    const [L, B, hull, trim] = kind === 'tug' ? [36, 13, rgb('#1d2b3f'), C.red] : [24, 7, C.orange, C.white];
    const c = { length: L, beam: B, kind: 'Container' };
    const N = 12;
    for (let i = 0; i < N; i++) {
      const [u, w] = [-1 + (2 * i) / N, -1 + (2 * (i + 1)) / N];
      const [a, b] = [halfBeam(c, u), halfBeam(c, w)];
      const [x, y] = [(u * L) / 2, (w * L) / 2];
      [1, -1].forEach((s) => {
        m.quad([x, s * a * 0.85, 0], [y, s * b * 0.85, 0], [y, s * b, 4.4], [x, s * a, 4.4], hull, PLAIN, [(x + y) / 2, 0, 2]);
        m.quad([x, s * a, 3.7], [y, s * b, 3.7], [y, s * (b + 0.5), 4.7], [x, s * (a + 0.5), 4.7], C.dark, PLAIN, [(x + y) / 2, 0, 2]);
      });
      m.quad([x, -a, 4.4], [y, -b, 4.4], [y, b, 4.4], [x, a, 4.4], rgb('#b06a4a'));
    }
    m.quad([-L / 2, -B * 0.35, 0], [-L / 2, B * 0.35, 0], [-L / 2, B * 0.43, 4.4], [-L / 2, -B * 0.43, 4.4], hull, PLAIN, [0, 0, 2]);
    m.box(L * 0.08, 0, 4.4, L * 0.34, B * 0.62, 3.4, C.white, { mat: WALL });
    m.box(L * 0.1, 0, 7.8, L * 0.2, B * 0.5, 3, C.white, { mat: WALL, top: trim });
    if (kind === 'tug') [1, -1].forEach((s) => m.box(-L * 0.12, s * B * 0.2, 4.4, 3, 2.2, 6.4, C.yellow, { top: C.dark }));
    m.beam([L * 0.08, 0, 10.8], [L * 0.08, 0, 16], 0.5, C.white);
    return m.pack();
  }

  /* ---------- quay cranes: x along the quay, y out over the water, z from the quay ---------- */
  function crane(scale, colour) {
    const frame = new Mesh();
    const boom = new Mesh();
    const trolley = new Mesh();
    const k = scale;
    [-9, 9].forEach((x) => {
      [-4, -32].forEach((y) => {
        frame.beam([x * k, y * k, 0], [x * k, y * k, 45 * k], 1.9 * k, colour);
        frame.box(x * k, y * k, 0, 7 * k, 2.4 * k, 2.4 * k, C.dark);
      });
      frame.beam([x * k, -4 * k, 14 * k], [x * k, -32 * k, 14 * k], 1.5 * k, colour);
      frame.beam([x * k, -4 * k, 14 * k], [x * k, -32 * k, 44 * k], 1 * k, colour);
      frame.beam([x * k, -4 * k, 45 * k], [x * k * 0.4, -9 * k, 74 * k], 1.4 * k, colour);
      frame.beam([x * k * 0.4, -9 * k, 74 * k], [x * k, -32 * k, 45 * k], 1 * k, colour);
    });
    [-4, -32].forEach((y) => [14, 45].forEach((z) => frame.beam([-9 * k, y * k, z * k], [9 * k, y * k, z * k], 1.6 * k, colour)));
    [-3.2, 3.2].forEach((x) => {
      frame.beam([x * k, 0, 46 * k], [x * k, -56 * k, 46 * k], 1.7 * k, colour);
      boom.beam([x * k, 0, 0], [x * k, 64 * k, 0], 1.7 * k, colour);
      boom.beam([x * k, 60 * k, 0.8 * k], [x * k * 0.5, -8 * k, 27 * k], 0.5 * k, colour);
      boom.beam([x * k, 30 * k, 0.8 * k], [x * k * 0.5, -8 * k, 27 * k], 0.5 * k, colour);
    });
    boom.beam([-3.2 * k, 64 * k, 0], [3.2 * k, 64 * k, 0], 1.7 * k, colour);
    for (let y = 12; y < 60; y += 14) boom.beam([-3.2 * k, y * k, 0], [3.2 * k, y * k, 0], 1 * k, colour);
    frame.box(0, -42 * k, 47 * k, 9 * k, 15 * k, 7 * k, C.white);
    trolley.box(0, 0, -2.4 * k, 5.4 * k, 5 * k, 2.4 * k, C.yellow);
    trolley.box(5 * k, 0, -5 * k, 2.6 * k, 3 * k, 3 * k, C.white, { mat: WALL });
    const load = new Mesh();
    load.beam([-2, 0, 0], [-2, 0, 60], 0.35, C.dark);
    load.beam([2, 0, 0], [2, 0, 60], 0.35, C.dark);
    load.box(0, 0, -1.2, 12.2 * k, 2.5, 1.2, C.yellow);
    load.box(0, 0, -3.8, 12.2 * k, 2.5, 2.6, C.red, { mat: k > 0.9 ? BOX : PLAIN, topMat: PLAIN });
    return { frame: frame.pack(), boom: boom.pack(), trolley: trolley.pack(), load: load.pack(), height: 46 * k, reach: 60 * k };
  }

  /* ---------- everything that stands still ---------- */
  function surroundings() {
    const m = new Mesh();
    const lamps = []; // x, y, z, strength: warm lights at night
    const footprints = []; // for soft shade at the foot of buildings
    const rand = seeded(77);
    const put = (x, y, l, w, h, turn, wall, extra = {}) => {
      m.box(x, y, H.ground(x, y) - 1, l, w, h + 1, wall, { turn, ...extra });
      footprints.push([x, y, l, w, turn]);
    };

    // Quays.
    const { east, ferry, salt, jetty } = H.quays;
    const deck = H.LAND + 0.15;
    const shift = (q, by) => [q.a, q.b].map(([x, y]) => [x - q.out[0] * by, y - q.out[1] * by]);
    const longer = (line, by) => {
      const [a, b] = line;
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [[a[0] - ((b[0] - a[0]) / d) * by, a[1] - ((b[1] - a[1]) / d) * by], [b[0] + ((b[0] - a[0]) / d) * by, b[1] + ((b[1] - a[1]) / d) * by]];
    };
    m.slab(longer(shift(east, 26), 8), 52, -8, deck, C.stone, C.concrete);
    m.slab(longer(shift(salt, 22), 8), 44, -8, deck, C.stone, C.concrete);
    m.slab(longer(shift(ferry, 20), 10), 40, -8, deck, C.stone, C.concrete);
    m.slab([jetty.a, jetty.b], 30, 4.4, 7.4, C.stone, C.concrete);
    m.slab(H.trestle, 12, 5.4, 7.2, C.stone, C.concrete);
    H.fingers.forEach((f) => m.slab([f.root, f.tip], f.width, -6, deck + 0.6, C.stone, C.concrete));
    // Rails and the edge line on the crane quays.
    [[east, 4], [east, 32], [salt, 3], [salt, 21]].forEach(([q, by]) => m.slab(shift(q, by), 0.9, deck, deck + 0.12, C.steel));
    [east, salt, ferry].forEach((q) => m.slab(shift(q, 1.2), 1.1, deck, deck + 0.9, C.yellow));
    // Piles under the jetty.
    for (let t = 0.02; t < 1; t += 0.028) {
      const x = lerp(H.trestle[0][0], H.trestle[1][0], t);
      const y = lerp(H.trestle[0][1], H.trestle[1][1], t);
      [-4.5, 4.5].forEach((s) => m.box(x + s, y, -9, 1.4, 1.4, 15, C.stone));
    }
    for (let t = 0; t <= 1.001; t += 0.1) [-11, 11].forEach((s) => m.box(lerp(jetty.a[0], jetty.b[0], t), lerp(jetty.a[1], jetty.b[1], t) + s, -15, 2.4, 2.4, 20, C.stone));
    [0.38, 0.46, 0.54, 0.62].forEach((t) => {
      const x = lerp(jetty.a[0], jetty.b[0], t);
      const y = lerp(jetty.a[1], jetty.b[1], t);
      m.beam([x, y, 7.4], [x, y, 22], 1.4, C.blue);
      m.beam([x, y, 22], [x + 1, y - 17, 17], 1, C.blue);
      m.beam([x + 1, y - 17, 17], [x + 1, y - 21, 27], 0.9, C.blue);
    });
    m.box(5560, 3976, 7.4, 26, 9, 7, C.white, { mat: WALL });
    lamps.push([5400, 3956, 16, 0.9], [5480, 3962, 16, 0.9], [5560, 3968, 16, 1], [5640, 3973, 16, 0.9], [5710, 3978, 16, 0.9]);
    for (let t = 0.1; t < 1; t += 0.11) lamps.push([lerp(H.trestle[0][0], H.trestle[1][0], t), lerp(H.trestle[0][1], H.trestle[1][1], t), 12, 0.35]);

    // Breakwaters: a wall with rough rock on both sides.
    Object.values(H.walls).forEach((w) => {
      m.slab(w.line, 13, -4, 8.2, C.stone, C.concrete);
      for (let i = 0; i < w.line.length - 1; i++) {
        const [a, b] = [w.line[i], w.line[i + 1]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = 0; s < d; s += 5.5) {
          const t = s / d;
          [-1, 1].forEach((side) => [9.5, 15, 20].forEach((off, k) => {
            const nx = (-(b[1] - a[1]) / d) * side * (off + rand() * 3);
            const ny = ((b[0] - a[0]) / d) * side * (off + rand() * 3);
            const size = 4 + rand() * 3.4;
            m.box(lerp(a[0], b[0], t) + nx + rand() * 3, lerp(a[1], b[1], t) + ny + rand() * 3, -7, size, size * 0.85, 7 + [6.2, 3.6, 1.4][k] + rand() * 1.4, shade(C.rock, 0.86 + rand() * 0.3), { turn: rand() * 3 });
          }));
        }
      }
    });
    H.lights.filter((l) => l.kind === 'post' && l.char && !l.char.startsWith('2')).forEach((l) => {
      m.drum(l.x, l.y, 7.5, 3.2, 2.5, 8, l.colour === 'r' ? C.red : rgb('#17804a'), 10);
      m.drum(l.x, l.y, 15.5, 1.8, 1.4, 2, C.white, 8);
    });
    // The lighthouse at Skerne Head and the two leading lights.
    H.lights.forEach((l) => {
      const z = H.ground(l.x, l.y);
      if (l.kind === 'house') {
        m.drum(l.x, l.y, z - 1, 8.4, 6.6, 12, C.white, 16);
        m.drum(l.x, l.y, z + 11, 6.6, 5.6, 9, C.red, 16);
        m.drum(l.x, l.y, z + 20, 5.6, 4.7, 9, C.white, 16);
        m.drum(l.x, l.y, z + 29, 6.6, 6.6, 1, C.dark, 16);
        m.drum(l.x, l.y, z + 30, 3.4, 3.4, 4.6, C.glass, 12);
        m.drum(l.x, l.y, z + 34.6, 4, 0.1, 3.4, C.red, 12);
        l.z = z + 32;
        m.house(l.x - 34, l.y - 14, z - 1, 24, 11, 6, 0.3, C.white, C.red);
        m.house(l.x - 40, l.y + 16, z - 1, 16, 9, 5, 0.3, C.white, C.red);
        footprints.push([l.x, l.y, 16, 16, 0], [l.x - 34, l.y - 14, 24, 11, 0.3]);
      } else if (l.kind === 'lead') {
        m.beam([l.x, l.y, z - 1], [l.x, l.y, z + l.z], 3, C.white);
        m.box(l.x - 1, l.y, z + l.z - 14, 2, 9, 12, C.orange);
        l.z += z;
      }
    });

    // Eastquay container yard: blocks behind the crane rails.
    const inland = (q, s, off) => [q.a[0] + q.dir[0] * s - q.out[0] * off, q.a[1] + q.dir[1] * s - q.out[1] * off];
    const turnE = Math.atan2(east.dir[1], east.dir[0]);
    for (let row = 0; row < 6; row++) {
      for (let block = 0; block < 8; block++) {
        const from = 24 + block * 154;
        for (let i = 0; i < 9; i++) {
          for (let k = 0; k < 3; k++) {
            if (rand() < 0.1) continue;
            const [x, y] = inland(east, from + 14 + i * 13.4, 78 + row * 40 + k * 7.6);
            if (H.shoreDistance(x, y) > -14) continue;
            const colour = BOXES[Math.floor(rand() ** 1.2 * BOXES.length)];
            m.box(x, y, H.LAND, 12.6, 7, 2.6 * (1 + Math.floor(rand() * (3.2 + noise(row * 0.9, block * 0.7)))), colour, { turn: turnE, mat: BOX, top: shade(colour, 1.06), topMat: BOX });
          }
        }
        const [lx, ly] = inland(east, from + 138, 86 + row * 40);
        if (row % 2 === 0) { m.beam([lx, ly, H.LAND], [lx, ly, H.LAND + 32], 1, C.steel); lamps.push([lx, ly, H.LAND + 32, 1.5]); }
        const [fx, fy] = inland(east, from + 60, 86 + row * 40);
        footprints.push([fx, fy, 122, 26, turnE]);
      }
    }
    for (let s = 30; s < east.length; s += 78) { const [x, y] = inland(east, s, 42); lamps.push([x, y, H.LAND + 24, 1.15]); }
    [[180, 340], [560, 340], [960, 330]].forEach(([s, off], i) => { const [x, y] = inland(east, s, off); put(x, y, [130, 90, 110][i], 44, [12, 22, 12][i], turnE, C.white, { mat: WALL, top: rgb('#d8dfe2') }); });

    // Saltworks: sheds, a conveyor and the salt itself.
    const turnS = Math.atan2(salt.dir[1], salt.dir[0]);
    const s0 = (s, off) => inland(salt, s, off);
    [[70, 96, 42, 27], [150, 104, 50, 32], [236, 98, 45, 29], [320, 108, 54, 35], [408, 98, 42, 27], [488, 104, 36, 23]].forEach(([s, off, r, h]) => {
      const [x, y] = s0(s, off);
      m.drum(x, y, H.ground(x, y) - 0.5, r, r * 0.05, h, C.salt, 26);
      m.drum(x, y, H.ground(x, y) - 0.5, r * 1.12, r * 0.9, 2.5, rgb('#f3f1ea'), 26);
      footprints.push([x, y, r * 1.8, r * 1.8, 0.4]);
    });
    [[60, 210, 120, 44, 16], [210, 214, 130, 48, 18], [360, 210, 110, 44, 15], [470, 206, 70, 40, 13]].forEach(([s, off, l, w, h]) => {
      const [x, y] = s0(s, off);
      m.house(x, y, H.ground(x, y) - 1, l, w, h, turnS, C.ivory, rgb('#9fb3bd'));
      footprints.push([x, y, l, w, turnS]);
    });
    { const [a, b] = [s0(20, 44), s0(510, 44)]; m.beam([...a, H.LAND + 13], [...b, H.LAND + 13], 4, rgb('#9fb3bd')); for (let s = 30; s < 510; s += 40) { const [x, y] = s0(s, 44); m.beam([x, y, H.LAND], [x, y, H.LAND + 12], 1.3, C.steel); } }
    [30, 125, 220, 315, 410, 505].forEach((s) => { const [x, y] = s0(s, 38); lamps.push([x, y, H.LAND + 20, 1.05]); });
    [90, 260, 430].forEach((s) => { const [x, y] = s0(s, 170); lamps.push([x, y, H.LAND + 18, 0.8]); });

    // Tank farm behind the Long Jetty.
    [[5330, 5120, 27], [5410, 5110, 27], [5330, 5200, 27], [5410, 5190, 27], [5490, 5180, 22], [5500, 5250, 22], [5700, 5130, 30], [5790, 5140, 30], [5700, 5225, 30], [5790, 5235, 30], [5880, 5190, 22]].forEach(([x, y, r]) => {
      m.drum(x, y, H.ground(x, y) - 1, r, r, 19, C.white, 26, rgb('#e8ecec'));
      m.drum(x, y, H.ground(x, y) + 18, r * 0.99, r * 0.3, 2.4, rgb('#e8ecec'), 26);
      footprints.push([x, y, r * 1.9, r * 1.9, 0]);
    });
    lamps.push([5370, 5160, 26, 0.9], [5455, 5215, 26, 0.7], [5745, 5180, 26, 1], [5600, 5080, 20, 0.8]);
    put(5600, 5110, 46, 22, 10, 0.05, C.white, { mat: WALL });

    // Ferry Gate: terminal hall, linkspans, lorries waiting in lanes.
    const turnF = Math.atan2(ferry.dir[1], ferry.dir[0]);
    put(5590, 1530, 150, 40, 15, turnF, C.white, { mat: WALL, top: rgb('#cfe3ec') });
    put(5640, 1524, 34, 46, 25, turnF, C.white, { mat: WALL, top: rgb('#cfe3ec') });
    H.fingers.forEach((f, i) => {
      m.slab([[f.root[0] + 24, f.root[1] - 6], [f.root[0] + 23, f.root[1] + 14]], 17, 3, 5.6, C.steel, rgb('#7e8b96'));
      for (let lane = 0; lane < 5; lane++) {
        for (let k = 0; k < 6; k++) {
          if (rand() < 0.28) continue;
          m.box(5270 + i * 560 + k * 17, 1555 + lane * 7 + i * 20, H.LAND, 13, 3, 3.8, BOXES[Math.floor(rand() * BOXES.length)], { turn: turnF });
        }
      }
      lamps.push([f.root[0], f.root[1] - 30, 20, 1.1], [lerp(f.root[0], f.tip[0], 0.45), lerp(f.root[1], f.tip[1], 0.45), 15, 0.8], [f.tip[0], f.tip[1] - 8, 15, 0.8]);
    });
    lamps.push([5250, 1600, 20, 0.9], [5930, 1610, 20, 0.9], [5830, 1560, 20, 0.8]);

    // Houses. Dense in the middle of Velmere, thinner towards the edge.
    const roofs = ['#d79a6c', '#c58356', '#e2b588', '#b6a78c', '#cc8f67', '#a9b6bb'].map(rgb);
    const walls = ['#fbf5e4', '#f3e9cf', '#fffdf6', '#efe1bd', '#e9eef0'].map(rgb);
    const settle = (cx, cy, reach, turn, dense, tall) => {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      for (let i = -reach; i <= reach; i += 33) {
        for (let k = -reach; k <= reach; k += 27) {
          const row = Math.round((k + reach) / 27);
          const col = Math.round((i + reach) / 33);
          if (row % 4 === 3 || col % 7 === 6) continue; // streets
          const near = 1 - Math.hypot(i, k) / reach;
          if (near < 0 || rand() > near * dense + 0.12) continue;
          const x = cx + i * c - k * s + (rand() - 0.5) * 5;
          const y = cy + i * s + k * c + (rand() - 0.5) * 5;
          if (H.shoreDistance(x, y) > -46 || x > 10600) continue;
          if (inside(H.southLand, x, y) && x < 8560 && y > 1850) continue;
          const l = 15 + rand() * 13;
          const w = 11 + rand() * 7;
          const h = 6 + rand() * 5 + near * near * tall * rand();
          const square = rand() < 0.5 ? 0 : Math.PI / 2;
          const z = H.ground(x, y) - 2;
          m.house(x, y, z, l, w, h + 2, turn + square, walls[Math.floor(rand() * walls.length)], roofs[Math.floor(rand() * roofs.length)]);
          footprints.push([x, y, l, w, turn + square]);
          if (rand() < 0.3) lamps.push([x + 14, y + 12, z + 9, 0.32 + rand() * 0.2]);
        }
      }
    };
    settle(9220, 1330, 690, -0.24, 1.25, 15);
    settle(9360, 3560, 420, 0.3, 0.6, 5);
    settle(5760, 1120, 360, 0.08, 0.7, 6);
    settle(1120, 980, 260, 0.4, 0.6, 3);
    settle(3380, 960, 210, -0.2, 0.5, 3);
    settle(5230, 5560, 230, 0.2, 0.55, 3);
    { // The church
      const [x, y] = [9130, 1400];
      const z = H.ground(x, y) - 2;
      m.house(x + 24, y, z, 44, 18, 18, 0, C.white, rgb('#8fa3ad'));
      m.box(x, y, z, 14, 14, 40, C.white, { mat: WALL });
      m.drum(x, y, z + 40, 9.4, 0.1, 30, rgb('#5f7f8c'), 8);
      lamps.push([x - 14, y + 14, z + 14, 0.9]);
    }

    // Trees.
    const greens = ['#8fae74', '#7c9d66', '#a3bd83', '#6f9264'].map(rgb);
    for (let i = 0, tries = 0; i < 620 && tries < 9000; tries++) {
      const x = rand() * 10300 - 100;
      const y = rand() * 6700 - 150;
      const d = H.shoreDistance(x, y);
      if (d > -85 || noise(x / 330 + 5, y / 330) < 0.12) continue;
      if (H.hill(x, y) < 9 || toLine([[9220, 1330], [9221, 1331]], x, y) < 520) continue;
      const r = 6 + rand() * 6;
      const z = H.ground(x, y) - 1;
      const colour = greens[Math.floor(rand() * greens.length)];
      m.drum(x, y, z, r * 0.75, r, r * 0.7, shade(colour, 0.88), 7);
      m.drum(x, y, z + r * 0.7, r, 0.1, r * 1.25, colour, 7);
      footprints.push([x, y, r * 1.6, r * 1.6, 0]);
      i++;
    }
    return { ...m.pack(), lamps, footprints };
  }

  HL.models = { Mesh, vessel, smallCraft, crane, surroundings, deckHeight, halfBeam, colours: C, boxes: BOXES, hulls: HULLS, LAMP };
})();
