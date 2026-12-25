// The comparison: one app screen, redrawn as you look at each way of building it.
// Yellow pieces are generated from annotations, red pieces are your own code.
(() => {
  'use strict';

  const drawing = document.getElementById('drawing');
  const app = document.getElementById('app');
  const modes = [...document.querySelectorAll('.mode')];
  const marker = document.querySelector('.marker');
  const narrow = matchMedia('(max-width: 860px)');

  const box = (x, y, w, h, kind = '', more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${kind}" ${more}/>`;
  const text = (x, y, words, kind = '') => `<text x="${x}" y="${y}" class="${kind}">${words}</text>`;
  // `name` picks the piece's movement in the style sheet, `late` staggers it.
  const piece = (name, late, art) => `<g class="piece ${name}" style="--late:${late}">${art}</g>`;
  const range = (count) => Array.from({ length: count }, (_, i) => i);

  const filters = box(24, 62, 524, 52, 'sap') + range(3).map((i) => box(38 + i * 120, 76, 106, 24, 'paper')).join('');
  const columns = range(4).map((c) => piece('column', c, box(24 + c * 131, 162, 127, 26, 'sap')
    + range(5).map((r) => box(24 + c * 131, 192 + r * 32, 127, 28, 'paper') + box(34 + c * 131, 203 + r * 32, [74, 52, 88, 60, 70][(r + c) % 5], 6, 'ink')).join(''))).join('');
  const header = box(572, 62, 564, 74, 'sap') + box(588, 78, 190, 12, 'ink') + box(588, 102, 120, 8, 'ink')
    + range(2).map((i) => box(900 + i * 116, 76, 102, 46, 'paper')).join('');
  const form = box(572, 146, 564, 26, 'sap') + range(6).map((i) => box(588 + (i % 3) * 184, 186 + Math.floor(i / 3) * 34, 66, 6, 'ink') + box(588 + (i % 3) * 184, 197 + Math.floor(i / 3) * 34, 128, 10, 'paper')).join('');
  const bars = box(572, 256, 564, 94, 'paper') + range(10).map((i) => box(592 + i * 53, 340 - [38, 58, 30, 70, 48, 62, 26, 54, 74, 44][i], 32, [38, 58, 30, 70, 48, 62, 26, 54, 74, 44][i], 'sap')).join('');

  const ship = (x, y, turn, size = 1) => `<path class="chalk" transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" d="M-34 -8H14C26 -8 34 -3 38 0C34 3 26 8 14 8H-34Z"/>`;
  const own = box(24, 62, 1112, 288, 'own')
    + '<path class="stroke" d="M24 262C120 226 190 292 280 246S430 170 548 196M24 304C140 268 220 330 330 280S470 214 548 236"/>'
    + '<path class="chalk" d="M548 62V350H500C470 318 520 292 486 262C452 236 470 200 500 186C528 170 486 128 506 104C516 88 500 76 508 62Z"/>'
    + `<path class="stroke dash" d="M92 118C190 96 250 178 404 160"/>${ship(150, 112, 4, 1.15)}${ship(300, 158, 14, 0.95)}${ship(408, 226, -82, 1)}${ship(206, 216, -20, 0.8)}`
    + range(5).map((r) => `<path class="stroke" d="M572 ${106 + r * 52}H1112"/>`).join('')
    + [[590, 72, 210], [830, 72, 170], [640, 124, 290], [572, 176, 150], [780, 176, 240], [690, 228, 180], [900, 228, 190], [600, 280, 330]]
      .map(([x, y, w]) => `<path class="chalk" d="M${x} ${y}H${x + w - 14}L${x + w} ${y + 13}L${x + w - 14} ${y + 26}H${x}Z"/>`).join('')
    + '<path class="now" d="M812 62V350"/>';

  drawing.innerHTML = `
    ${box(0, 0, 1160, 372, 'frame')}${box(3, 3, 1154, 41, 'bar')}
    ${piece('title-elements', 0, text(24, 31, 'Manage Port Calls', 'bar-text'))}${piece('title-own', 0, text(24, 31, 'Harbour Live', 'bar-text'))}
    ${piece('filters', 0, filters)}
    ${piece('toolbar', 1, text(24, 149, 'Port calls', 'label'))}
    ${columns}
    ${piece('header', 1, header)}${piece('form', 2, form)}${piece('bars', 3, bars)}
    ${piece('own-action', 0, box(414, 126, 134, 28, 'own') + text(481, 146, 'Your action', 'own-text middle'))}
    ${piece('own-column', 1, box(430, 162, 118, 26, 'own') + text(489, 181, 'Your column', 'own-text middle')
      + range(5).map((r) => box(430, 192 + r * 32, 118, 28, 'own-soft') + box(440, 202 + r * 32, 98, 8, 'paper') + box(440, 202 + r * 32, [98, 60, 34, 82, 14][r], 8, 'own')).join(''))}
    ${piece('own-section', 2, box(862, 256, 274, 94, 'own') + text(876, 277, 'Your section', 'own-text') + ship(918, 316, -8, 1.05)
      + box(980, 268, 144, 70, 'sap') + text(990, 287, 'Building block', 'label small') + range(3).map((r) => box(990, 296 + r * 13, 124, 8, 'paper')).join(''))}
    ${piece('own-page', 0, own)}`;

  let chosen = 'generated';
  function show(mode) {
    app.dataset.mode = mode;
    const i = modes.findIndex((el) => el.dataset.mode === mode);
    modes.forEach((el, j) => el.classList.toggle('shown', i === j));
    marker.style.transform = `translateX(${i * 100}%)`;
  }
  function choose(mode) {
    chosen = mode;
    modes.forEach((el) => el.querySelector('button').setAttribute('aria-pressed', el.dataset.mode === mode));
    show(mode);
  }
  modes.forEach((el) => {
    const { mode } = el.dataset;
    el.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') show(mode); });
    el.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') show(chosen); });
    el.addEventListener('click', () => choose(mode));
    el.querySelector('button').addEventListener('focus', () => show(mode));
    el.querySelector('button').addEventListener('blur', () => show(chosen));
  });

  // On a phone the columns are stacked and the sketch stays in view, so it follows the scrolling.
  const reading = new IntersectionObserver((entries) => {
    const now = entries.filter((entry) => entry.isIntersecting).at(-1);
    if (now && narrow.matches) choose(now.target.dataset.mode);
  }, { rootMargin: '-62% 0px -37% 0px' });
  modes.forEach((el) => reading.observe(el));
  const fit = () => drawing.setAttribute('viewBox', narrow.matches ? '0 0 572 372' : '0 0 1160 372');
  narrow.addEventListener('change', fit);
  fit();
  show(chosen);
})();
