// Draws Velmere harbour as SVG at the exact size of the scene.
// CHART.build(svg, width, height, top) returns where the berths and lights are, how many pixels a
// metre is, and the outline of the land. Everything that moves is drawn on the canvas by scene.js.
// Places are given as (u, v): u runs 0 to 1 across the scene, v runs 0 to 1 from `top` to the bottom.
(() => {
  'use strict';

  const INK = '#12263f';
  const MAGENTA = '#b3207f';
  const LAND = '#f2d98b';
  const EASTQUAY = [['E1', 366], ['E2', 334], ['E3', 294]]; // the ships lying there, in metres

  const n = (value) => Math.round(value * 10) / 10;
  const random = (seed) => () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  // A smooth curve through points. Between two points marked sharp it is a straight line.
  function curve(points) {
    let d = `M${n(points[0][0])} ${n(points[0][1])}`;
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      if (a[2] && b[2]) {
        d += `L${n(b[0])} ${n(b[1])}`;
        continue;
      }
      const before = points[i - 1] || a;
      const after = points[i + 2] || b;
      const from = a[2] ? a : [a[0] + (b[0] - before[0]) / 6, a[1] + (b[1] - before[1]) / 6];
      const to = b[2] ? b : [b[0] - (after[0] - a[0]) / 6, b[1] - (after[1] - a[1]) / 6];
      d += `C${n(from[0])} ${n(from[1])} ${n(to[0])} ${n(to[1])} ${n(b[0])} ${n(b[1])}`;
    }
    return d;
  }

  function build(svg, W, H, T) {
    const V = H - T;
    const at = (u, v, sharp) => [u * W, T + v * V, sharp];
    const wide = W > 700;
    const quayX = W - Math.max(32, W * 0.085);
    const quayTop = T + V * 0.09;
    const gap = wide ? 14 : 9;
    const metres = EASTQUAY.reduce((sum, [, length]) => sum + length, 0);
    const metre = Math.min((V * 0.81 - gap * 3) / metres, W / 1180);
    const saltY = T + V * 0.06;
    const ferryY = T + V * 0.95;

    // Where a ship lies at each berth. `side` says which way the water is.
    const berths = {};
    let y = quayTop + gap;
    EASTQUAY.forEach(([id, length], i) => {
      berths[id] = { x: quayX, y: y + (length * metre) / 2, side: 'west', heading: i === 1 ? 90 : -90 };
      y += length * metre + gap;
    });
    const quayEnd = Math.min(y, ferryY);
    berths.S1 = { x: W * (wide ? 0.765 : 0.77), y: saltY, side: 'south', heading: 180 };
    berths.S2 = { x: W * (wide ? 0.665 : 0.52), y: saltY, side: 'south', heading: 180 };
    berths.F1 = { x: W * (wide ? 0.725 : 0.65), y: ferryY, side: 'north', heading: -90 };
    berths.F2 = { x: W * (wide ? 0.785 : 0.765), y: ferryY, side: 'north', heading: -90 };
    const jetty = at(0.585, 0.62);
    berths.J1 = { x: jetty[0], y: jetty[1], side: 'free', heading: 164 };

    // Land, clockwise from where the coast leaves the top of the scene.
    const land = [
      [W * 0.555, -20], [W * 0.562, T * 0.34], [W * 0.572, T * 0.7], [W * 0.595, T * 0.94], [W * 0.612, saltY, 1],
      [quayX, saltY, 1], [quayX, ferryY, 1], [W * 0.665, ferryY, 1],
      at(0.645, 0.972), at(0.615, 0.952), at(0.58, 0.972), at(0.545, 0.985), at(0.52, 1.02), at(0.5, 1.12),
      [W + 20, H + 80, 1], [W + 20, -20, 1], [W * 0.555, -20, 1],
    ];
    const mid = [
      [W * 0.41, -20], [W * 0.43, T * 0.5], at(0.375, 0.02), at(0.35, 0.16), at(0.39, 0.32), at(0.37, 0.46),
      at(0.325, 0.58), at(0.35, 0.76), at(0.31, 0.92), [W * 0.33, H + 20], [W + 20, H + 20, 1], [W + 20, -20, 1],
    ];
    const outer = [[W * 0.2, -20], at(0.225, 0), at(0.175, 0.22), at(0.215, 0.44), at(0.16, 0.62), at(0.19, 0.84), [W * 0.14, H + 20], [W + 20, H + 20, 1], [W + 20, -20, 1]];
    const north = [
      [W * 0.49, -20], [W * 0.51, T * 0.45], [W * 0.505, T * 0.85], at(0.53, 0.1), at(0.57, 0.18), at(0.615, 0.17),
      [W * 0.655, saltY, 1], [W * 0.7, -20, 1],
    ];
    const south = [
      [W * 0.42, H + 20], at(0.44, 0.94), at(0.48, 0.87), at(0.53, 0.885), at(0.57, 0.85), at(0.62, 0.86), at(0.655, 0.89),
      [W * 0.69, ferryY, 1], [W * 0.69, H + 20, 1],
    ];
    const bank = [at(0.455, 0.44), at(0.475, 0.4), at(0.5, 0.425), at(0.51, 0.5), at(0.49, 0.56), at(0.465, 0.53), at(0.455, 0.44), at(0.475, 0.4)];
    const landPath = `${curve(land)}Z`;

    // A light scatter of depths in metres and tenths, kept clear of the ships.
    const roll = random(77);
    const step = wide ? 118 : 74;
    let depths = '';
    for (let gy = T + V * 0.24; gy < H - 12; gy += step * 0.62) {
      for (let gx = step * 0.3; gx < quayX - 96; gx += step) {
        const x = gx + (roll() - 0.5) * step * 0.7;
        const sy = gy + (roll() - 0.5) * step * 0.4;
        const u = x / W;
        const depth = u < 0.5 ? 46 - u * 62 + roll() * 7 : 9.4 + roll() * 6.4;
        const byJetty = Math.hypot(x - jetty[0], (sy - jetty[1]) * 1.2) < 260 * metre + 20;
        if (roll() < 0.22 || byJetty || (u > 0.52 && sy > T + V * 0.72)) continue;
        depths += `<text x="${n(x)}" y="${n(sy)}">${Math.floor(depth)}<tspan dy="3" font-size="9">${Math.floor((depth % 1) * 10)}</tspan></text>`;
      }
    }

    // Containers stacked behind Eastquay.
    const paint = ['#d3202f', '#1546a0', '#ffffff', INK, '#d3202f', '#1546a0', '#ffcf1f'];
    const box = wide ? 14 : 7;
    let yard = '';
    for (let block = 0, by = quayTop + 6; by < quayEnd - box * 3; block += 1, by += box * 3.4) {
      for (let row = 0; row < 4; row += 1) {
        for (let xx = quayX + (wide ? 30 : 12); xx < W - (wide ? 34 : 8); xx += box + 1.5) {
          if (roll() < 0.2 + (block % 3) * 0.12) continue;
          yard += `<rect x="${n(xx)}" y="${n(by + row * box * 0.62)}" width="${box}" height="${n(box * 0.5)}" fill="${paint[Math.floor(roll() * paint.length)]}"/>`;
        }
      }
    }
    let cranes = '';
    for (let i = 0; i < 9; i += 1) {
      const cy = quayTop + gap + 24 + ((quayEnd - quayTop - 70) * i) / 8;
      cranes += `<path d="M${n(quayX + 4)} ${n(cy)}h${wide ? 16 : 6}m0 -4v8m${wide ? -11 : -4} -8v8"/>`;
    }

    // Finger piers at Ferry Gate, and the trestle out to Long Jetty.
    const pierLong = 199 * metre * 0.92;
    const piers = ['F1', 'F2'].map((id) => `<rect x="${n(berths[id].x + (wide ? 14 : 9))}" y="${n(ferryY - pierLong)}" width="${wide ? 8 : 4}" height="${n(pierLong + 1)}"/>`).join('');
    const headY = jetty[1] + 44 * metre * 0.65 + 8;
    const headHalf = 60 * metre + 22;
    const rootX = W * 0.607;
    const deck = `M${n(jetty[0] + 4)} ${n(headY + 3)}L${n(rootX)} ${n(T + V * 0.965)}`;

    // Two moles close the harbour mouth.
    const moles = [
      `M${n(W * 0.612)} ${n(saltY + 3)}C${n(W * 0.6)} ${n(T + V * 0.13)} ${n(W * 0.572)} ${n(T + V * 0.16)} ${n(W * 0.561)} ${n(T + V * 0.27)}`,
    ].map((d) => `<path d="${d}" stroke="${INK}" stroke-width="${wide ? 15 : 8}"/><path d="${d}" stroke="${LAND}" stroke-width="${wide ? 11 : 5}"/>`).join('');

    const lights = [
      { x: W * 0.425, y: T + V * 0.2, port: true, every: 4, text: 'Fl.R.4s' },
      { x: W * 0.44, y: T + V * 0.63, every: 4, shift: 2, text: 'Fl.G.4s' },
      { x: W * 0.56, y: T + V * 0.27, port: true, every: 2.5, text: '' },
      { x: W * 0.265, y: T + V * 0.27, port: true, every: 6, text: 'Fl.R.6s' },
      { x: W * 0.265, y: T + V * 0.63, every: 6, shift: 3, text: 'Fl.G.6s' },
    ];
    const buoys = lights.map((light) => `<g transform="translate(${n(light.x)} ${n(light.y)})">
      ${light.port ? `<rect x="-4.5" y="-12" width="9" height="10" fill="#d3202f" stroke="${INK}"/>` : `<path d="M-6 -2L0 -13L6 -2Z" fill="#1d7a4c" stroke="${INK}"/>`}
      <circle r="2.2" fill="#fff" stroke="${INK}"/>${wide ? `<text class="chart-light" x="11" y="0">${light.text}</text>` : ''}</g>`).join('');

    const place = (x, py, text, anchor = 'start') => `<text class="chart-place" text-anchor="${anchor}" x="${n(x)}" y="${n(py)}">${text}</text>`;

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.innerHTML = `
      <rect width="${W}" height="${H}" fill="#fff"/>
      <path d="${curve(outer)}Z" fill="#edf7fb"/>
      <path d="${curve(mid)}Z" fill="#d3ebf5"/>
      <path d="${curve(north)}Z" fill="#a6d5ec"/>
      <path d="${curve(south)}Z" fill="#a6d5ec"/>
      <path d="${curve(bank)}" fill="#a6d5ec"/>
      <g class="chart-depths">${depths}</g>
      <path d="${landPath}" fill="none" stroke="#a9c98f" stroke-width="${wide ? 16 : 9}" stroke-linejoin="round"/>
      <path d="M${n(W * 0.612)} ${n(saltY)}H${n(quayX)}V${n(ferryY)}H${n(W * 0.66)}" fill="none" stroke="#d3ebf5" stroke-width="${wide ? 17 : 10}"/>
      <path d="${landPath}" fill="${LAND}"/>
      <path d="M${n(W * 0.612)} ${n(saltY)}H${n(quayX)}V${n(ferryY)}H${n(W * 0.665)}" fill="none" stroke="${INK}" stroke-width="${wide ? 4 : 3}" stroke-linejoin="round"/>
      <path d="${deck}" stroke="${INK}" stroke-width="${wide ? 9 : 6}"/><path d="${deck}" stroke="${LAND}" stroke-width="${wide ? 5 : 3}"/>
      <rect x="${n(jetty[0] - headHalf)}" y="${n(headY)}" width="${n(headHalf * 2)}" height="${wide ? 9 : 5}" transform="rotate(-16 ${n(jetty[0])} ${n(headY)})" fill="${LAND}" stroke="${INK}" stroke-width="1.6"/>
      <g fill="${LAND}" stroke="${INK}" stroke-width="1.6">${piers}</g>
      <g>${yard}</g>
      <g fill="none" stroke="${INK}" stroke-width="${wide ? 2 : 1.2}">${cranes}</g>
      <g fill="none" stroke-linecap="round">${moles}</g>
      ${buoys}
      ${wide ? `${place(quayX, saltY - 10, 'Saltworks', 'end')}
        ${W > 1000 ? place(quayX - 10, ferryY - 11, 'Ferry Gate', 'end') : ''}
        ${place(W * 0.627, T + V * 0.8, 'Long Jetty')}
        <text class="chart-place" transform="translate(${n(W - 14)} ${n((quayTop + quayEnd) / 2)}) rotate(90)" text-anchor="middle">Eastquay</text>
        <text class="chart-note" x="${n(W * 0.27)}" y="${n(T + V * 0.965)}">Outer anchorage</text>` : ''}`;

    return { metre, berths, lights, wide, land: landPath, magenta: MAGENTA };
  }

  window.CHART = { build };
})();
