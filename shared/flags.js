// International signal flags A to Z as inline SVG.
// FLAGS.svg('A') is one flag. FLAGS.hoist('MLT') is a group of them.
(() => {
  'use strict';
  const c = { r: '#d3202f', y: '#ffcf1f', b: '#1546a0', w: '#ffffff', k: '#15181c' };
  const box = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c[f]}"/>`;
  const poly = (points, f) => `<polygon points="${points}" fill="${c[f]}"/>`;
  const all = (f) => box(0, 0, 60, 60, f);
  const across = (colours) => [...colours].map((f, i, a) => box(0, (60 / a.length) * i, 60, 60 / a.length, f)).join('');
  const down = (colours) => [...colours].map((f, i, a) => box((60 / a.length) * i, 0, 60 / a.length, 60, f)).join('');
  const saltire = (f) => `<path d="M0 0 60 60M60 0 0 60" stroke="${c[f]}" stroke-width="13"/>`;
  const cross = (f) => box(23, 0, 14, 60, f) + box(0, 23, 60, 14, f);
  const quarters = (a, b, d, e) => box(0, 0, 30, 30, a) + box(30, 0, 30, 30, b) + box(0, 30, 30, 30, d) + box(30, 30, 30, 30, e);
  const checks = Array.from({ length: 16 }, (_, i) => box((i % 4) * 15, Math.floor(i / 4) * 15, 15, 15, (i + Math.floor(i / 4)) % 2 ? 'w' : 'b')).join('');
  const slants = all('y') + [0, 2, 4, 6, 8].map((i) => poly(`${i * 12 + 12},0 ${i * 12 + 24},0 0,${i * 12 + 24} 0,${i * 12 + 12}`, 'r')).join('');
  const art = {
    A: down('wb'), B: all('r'), C: across('bwrwb'), D: '<g>' + box(0, 0, 60, 60, 'y') + box(0, 15, 60, 30, 'b') + '</g>',
    E: across('br'), F: all('w') + poly('30,0 60,30 30,60 0,30', 'r'), G: down('ybybyb'), H: down('wr'),
    I: all('y') + `<circle cx="30" cy="30" r="14" fill="${c.k}"/>`, J: across('bwb'), K: down('yb'),
    L: quarters('y', 'k', 'k', 'y'), M: all('b') + saltire('w'), N: checks,
    O: all('r') + poly('0,0 60,60 0,60', 'y'), P: all('b') + box(17, 17, 26, 26, 'w'), Q: all('y'),
    R: all('r') + cross('y'), S: all('w') + box(17, 17, 26, 26, 'b'), T: down('rwb'), U: quarters('r', 'w', 'w', 'r'),
    V: all('w') + saltire('r'), W: all('b') + box(10, 10, 40, 40, 'w') + box(21, 21, 18, 18, 'r'),
    X: all('w') + cross('b'), Y: slants,
    Z: poly('0,0 60,0 30,30', 'y') + poly('60,0 60,60 30,30', 'b') + poly('0,60 60,60 30,30', 'r') + poly('0,0 0,60 30,30', 'k'),
  };
  // A and B are swallow-tailed.
  const shape = (letter) => (letter === 'A' || letter === 'B' ? 'polygon(0 0,100% 0,75% 50%,100% 100%,0 100%)' : 'none');
  const svg = (letter) => `<svg class="flag" viewBox="0 0 60 60" aria-hidden="true" style="clip-path:${shape(letter)}">${art[letter] || ''}</svg>`;
  const hoist = (code) => `<span class="hoist" role="img" aria-label="Signal flags ${[...code].join(' ')}">${[...code].map(svg).join('')}</span>`;
  window.FLAGS = { svg, hoist, colours: c };
})();
