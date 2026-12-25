// The sheet at the side: one vessel in detail, the list of all vessels, or how the page is built.
// Also the short list of problems under the title.
(() => {
  'use strict';
  const { HL, PORT, FLAGS } = window;
  const { clamp } = HL.math;
  const { desk } = HL;
  const { clock, when, metres } = desk.words;
  const $ = (id) => document.getElementById(id);

  // Small helper: el('p', { class: 'x' }, 'text', child). Text is always set as text, never as HTML.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (k === 'html') node.innerHTML = v; // only for drawings made here from numbers
      else node.setAttribute(k, v === true ? '' : v);
    });
    children.flat().forEach((c) => { if (c !== null && c !== undefined) node.append(c); });
    return node;
  }
  const CROSS = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="m3 3 12 12M15 3 3 15"/></svg>';
  const n = (v) => Number(v).toLocaleString('en-GB');
  const KIND = { Container: 'Container ship', Bulk: 'Bulk carrier', 'Ro-ro': 'Ro-ro ferry', Tanker: 'Tanker' };

  let slip;
  let panel = null; // 'vessel', 'vessels', 'built'
  let live = null; // what has to follow the clock

  /* ---------- side view to scale ---------- */
  // Metres in, SVG out. x runs from stern to bow, y is height above chart datum, upside down.
  function profile(c, berth) {
    const L = c.length;
    const deck = HL.models.deckHeight(c) - c.draft; // above the waterline
    const hull = `rgb(${(HL.models.hulls[c.agent] || [18, 38, 63]).join(',')})`;
    const box = (x, y, w, h, fill, extra = '') => `<rect x="${x.toFixed(1)}" y="${(-y - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" ${extra}/>`;
    const s = -L / 2;
    const b = L / 2;
    let up = '';
    const house = (x, w, h) => {
      let art = box(x, deck, w, h, '#fbfaf5') + box(x - 1.5, deck + h, w + 5, 3.6, '#fbfaf5') + box(x - 1, deck + h + 1, w + 4, 1.5, '#38506c');
      for (let y = 3; y < h - 2; y += 3.4) art += box(x + 1.5, deck + y, w - 3, 1.1, '#9fb4c6');
      return `${art}${box(x + w * 0.4, deck + h + 3.6, 0.9, 11, '#8d9aa8')}${box(x + w * 0.4 - 3, deck + h + 10, 7, 0.8, '#8d9aa8')}`;
    };
    const funnel = (x, w, h) => box(x, deck, w, h, '#fbfaf5') + box(x + 1, deck + h, w - 2, 6, c.agent === 'Pell Ferries' ? '#1546a0' : hull) + box(x + 1, deck + h + 2, w - 2, 1.8, '#ffcf1f');
    if (c.kind === 'Container') {
      const rand = HL.math.seeded(Number(c.id.slice(-4)));
      const twin = L > 325;
      const islands = twin ? [L * 0.17, -L * 0.3] : [-L * 0.27];
      for (let x = -L * 0.475; x < L * 0.42; x += 14.4) {
        if (islands.some((at) => Math.abs(x - at) < 20)) continue;
        const tall = Math.round((3.4 + L / 95) * clamp((L * 0.47 - x) / (L * 0.22), 0.25, 1));
        for (let t = 0; t < tall; t++) up += box(x - 6.1, deck + 1.6 + t * 2.6, 12.2, 2.45, `rgb(${HL.models.boxes[Math.floor(rand() * 10)].join(',')})`);
      }
      const high = (3.4 + L / 95) * 2.6 + 9;
      up += twin ? house(L * 0.17 - 6, 13, high) + funnel(-L * 0.3 - 7, 14, high - 6) : house(-L * 0.265 - 6, 14, high) + funnel(-L * 0.265 - 22, 10, high + 2);
    } else if (c.kind === 'Bulk') {
      const holds = Math.round(L / 34);
      const step = (L * 0.77) / holds;
      for (let i = 0; i < holds; i++) {
        up += box(-L * 0.33 + step * (i + 0.16), deck, step * 0.68, 3, '#c9b08c');
        if (L < 200 && i > 0) up += box(-L * 0.33 + step * i - 1.6, deck, 3.2, 14, '#ffcf1f') + `<path d="M${-L * 0.33 + step * i} ${-deck - 13}l${i % 2 ? 19 : -19} -5" stroke="#ffcf1f" stroke-width="1.8"/>`;
      }
      up += house(-L * 0.4 - 6, 14, 17 + L * 0.012) + funnel(-L * 0.4 - 18, 10, 20);
    } else if (c.kind === 'Tanker') {
      up += box(-L * 0.31, deck + 2.4, L * 0.68, 1.4, '#8d9aa8');
      for (let i = 0; i < 12; i++) up += box(-L * 0.3 + i * L * 0.06, deck, 0.9, 2.6, '#8d9aa8');
      up += box(L * 0.03 - 5, deck, 14, 5, '#8d9aa8') + box(L * 0.03 + 8, deck, 1.6, 11, '#fbfaf5') + `<path d="M${L * 0.03 + 9} ${-deck - 10}l-17 -4" stroke="#fbfaf5" stroke-width="1.4"/>`;
      up += house(-L * 0.385 - 7, 16, 20 + L * 0.012) + funnel(-L * 0.385 - 20, 11, 22);
    } else {
      const edge = 'stroke="#c9d3da" stroke-width=".6"';
      up += box(-L * 0.475, deck, L * 0.86, 7.2, '#fbfaf5', edge) + box(-L * 0.225, deck + 7.2, L * 0.55, 5.6, '#fbfaf5', edge);
      up += box(L * 0.275, deck + 7.2, L * 0.07, 9, '#fbfaf5', edge) + box(L * 0.28, deck + 13, L * 0.066, 1.8, '#38506c');
      for (let x = -L * 0.45; x < L * 0.36; x += 5) up += box(x, deck + 3.4, 2.6, 1.4, '#9fb4c6');
      for (let x = -L * 0.2; x < L * 0.27; x += 5) up += box(x, deck + 9.4, 2.6, 1.4, '#9fb4c6');
      for (let i = 0; i < 4; i++) up += box(L * i * 0.065 - 4, deck + 7.4, 8.5, 2, '#f07a24');
      up += box(-L * 0.19 - 5, deck + 12.8, 11, 9, '#1546a0') + box(-L * 0.19 - 5, deck + 17, 11, 1.8, '#ffcf1f');
    }
    const d = c.draft;
    const bulb = c.kind === 'Ro-ro' ? 4 : 8;
    const lip = b - (c.kind === 'Bulk' || c.kind === 'Tanker' ? 5 : 11);
    const side = `M${s} ${-deck + 1}L${s + 1} -1.5L${lip} -1.5L${b - 1} ${-deck - 3}L${b - L * 0.13} ${-deck}L${s + 2} ${-deck}z`;
    const under = `M${s + 1} -1.5L${s + 6} ${d * 0.32}L${s + L * 0.07} ${d}L${b - L * 0.055} ${d}Q${b + bulb * 0.3} ${d} ${b - 2} ${d * 0.45}Q${b - 6} ${d * 0.2} ${lip} -1.5z`;
    const marks = [0, 2, 4].map((k) => `<path d="M${b - L * 0.07} ${k + 0.4}h5" stroke="#fff" stroke-width=".9"/>`).join('');
    const w = Math.max(berth.length, L) + 44;
    const top = 76;
    const low = berth.depth + 7;
    const x0 = -w / 2;
    let teeth = '';
    for (let x = x0 - 10; x < w / 2; x += 9) teeth += `<path d="M${x.toFixed(0)} ${berth.depth + 7}l7 -7" />`;
    const q = berth.length / 2;
    return `<svg viewBox="${x0} ${-top} ${w} ${top + low}" role="img" aria-label="Side view of the vessel at berth ${berth.id}, drawn to scale">
      <defs><linearGradient id="deepen" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6db7dc"/><stop offset="1" stop-color="#2d6f9f"/></linearGradient></defs>
      <rect x="${-q}" y="-4.6" width="${berth.length}" height="${berth.depth + 4.6}" fill="var(--ink-2)" opacity=".28"/>
      <g id="float"><rect x="${x0}" y="0" width="${w}" height="${low + 6}" fill="url(#deepen)" opacity=".62"/>
        ${up}<path d="${side}" fill="${hull}" stroke="var(--ink-2)" stroke-width=".8"/><path d="${under}" fill="#b0342f"/>${marks}
        <path d="M${x0} 0H${w / 2}" stroke="#fff" stroke-width="1.1" opacity=".9"/></g>
      <rect x="${x0}" y="${berth.depth}" width="${w}" height="9" fill="var(--paper)"/><path d="M${x0} ${berth.depth}H${w / 2}" stroke="var(--ink)" stroke-width="1.6"/><g stroke="var(--ink)" stroke-width=".8" opacity=".6">${teeth}</g>
      <path d="M${-q} -4.6V${-top + 12}M${q} -4.6V${-top + 12}" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="3 3" opacity=".5"/>
      <path d="M${-q} ${-top + 7}H${q}M${-q} ${-top + 3}v8M${q} ${-top + 3}v8" stroke="var(--ink)" stroke-width="1.2"/>
      <g font-family="Saira" font-size="14" font-weight="650" fill="var(--ink)" text-anchor="middle"><rect x="-58" y="${-top - 1}" width="116" height="16" fill="var(--paper)"/><text y="${-top + 12}">${berth.id}, ${berth.length} m</text></g>
    </svg>`;
  }

  /* ---------- water under the keel over time ---------- */
  function keelChart(c) {
    const W = 384;
    const Hh = 128;
    const from = Math.max(desk.FIRST, c.eta - 7);
    const to = Math.min(desk.LAST + 8, c.etd + 5);
    const x = (h) => ((h - from) / (to - from)) * W;
    const list = [];
    for (let h = from; h <= to; h += 0.2) list.push([h, desk.keel(c, h)]);
    const top = Math.max(4, ...list.map((p) => p[1])) + 0.9;
    const bottom = Math.min(0, ...list.map((p) => p[1])) - 0.35;
    const y = (v) => 14 + ((top - v) / (top - bottom)) * (Hh - 34);
    const line = list.map(([h, v], i) => `${i ? 'L' : 'M'}${x(h).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    const stay = [x(Math.max(from, c.eta)), x(Math.min(to, c.etd))];
    const hours = [];
    for (let h = Math.ceil((from + 6.6667) / 6) * 6 - 6.6667; h < to; h += 6) if (x(h) > 18 && x(h) < W - 18) hours.push(`<text x="${x(h)}" y="${Hh - 4}" text-anchor="middle" font-size="12" font-weight="500" fill="var(--ink-2)">${clock(h)}</text><path d="M${x(h)} ${Hh - 20}v4" stroke="var(--ink-2)"/>`);
    const svg = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Water under the keel at ${c.berth} during the stay">
      <defs><clipPath id="thin"><rect x="0" y="${y(PORT.KEEL)}" width="${W}" height="${Hh}"/></clipPath></defs>
      <rect x="${stay[0]}" y="8" width="${stay[1] - stay[0]}" height="${Hh - 28}" fill="var(--pencil)" opacity=".1"/>
      <path d="${line}V${y(0)}H0z" fill="var(--water)" opacity=".75"/>
      <path d="${line}V${y(0)}H0z" fill="var(--flag-red)" opacity=".5" clip-path="url(#thin)"/>
      <path d="${line}" fill="none" stroke="var(--good)" stroke-width="2.2"/>
      <path d="M0 ${y(0)}H${W}" stroke="var(--ink)" stroke-width="1.5"/>
      <path d="M0 ${y(PORT.KEEL)}H${W}" stroke="var(--alarm)" stroke-width="1.3" stroke-dasharray="5 4"/>
      <path d="M0 ${Hh - 20}H${W}" stroke="var(--line)"/>${hours.join('')}
      <path d="M${stay[0]} 8V${Hh - 20}M${stay[1]} 8V${Hh - 20}" stroke="var(--pencil)" stroke-width="1.3"/>
      <text x="${clamp(stay[0] + 5, 4, W - 90)}" y="20" font-size="12.5" font-weight="600" fill="var(--pencil)">At ${c.berth}</text>
      <g id="mark"><path d="M0 8V${Hh - 20}" stroke="var(--flag-red)" stroke-width="2"/><circle id="dot" r="4.5" fill="var(--paper)" stroke="var(--flag-red)" stroke-width="2.2"/></g></svg>`;
    return { svg, from, to, x, y };
  }

  /* ---------- the vessel ---------- */
  function vessel(id, entering) {
    const c = desk.call(id);
    const berth = PORT.berth(c.berth);
    const v = desk.voyages.get(id);
    const hoist = el('div', { class: 'halyard', html: FLAGS.hoist(c.code) });
    const doing = el('p', { class: 'doing' });
    const drawing = el('div', { class: 'profile', html: profile(c, berth) });
    const caption = el('p');
    drawing.append(caption);
    const chart = keelChart(c);
    const keelTitle = el('h3');
    const keel = el('div', { class: 'keel', html: chart.svg });
    const scrub = (e) => {
      const box = keel.getBoundingClientRect();
      desk.play(false);
      desk.goTo(chart.from + clamp((e.clientX - box.left) / box.width, 0, 1) * (chart.to - chart.from));
    };
    keel.addEventListener('pointerdown', (e) => { keel.setPointerCapture(e.pointerId); desk.held = true; scrub(e); });
    keel.addEventListener('pointermove', (e) => { if (keel.hasPointerCapture(e.pointerId)) scrub(e); });
    ['pointerup', 'pointercancel'].forEach((t) => keel.addEventListener(t, () => { desk.held = false; }));

    const steps = [[v.starts, 'Comes onto the chart']];
    if (v.anchored) steps.push([v.anchored.from, `Anchors at ${v.spot.name} in the roads`], [v.anchored.to, 'Lifts the anchor']);
    steps.push([v.berthAt, `Alongside ${c.berth}`], [v.leaveAt, c.unit === 't' && c.from !== 'Velmere' ? 'Unloaded, sails' : 'Loaded, sails'], [v.ends, 'Leaves the chart']);
    const stepList = el('ol', { class: 'steps' }, steps.filter(([h]) => h > desk.FIRST - 0.5 && h < desk.LAST + 0.5).map(([h, text]) => {
      const li = el('li', {}, el('button', { type: 'button', onclick: () => { desk.play(false); desk.goTo(h); HL.chart.goToVessel(id, 1.2); } }, el('b', {}, when(h)), el('span', {}, text)));
      li.dataset.at = h;
      return li;
    }));

    slip.replaceChildren(
      closeButton(() => desk.select(null)),
      el('div', { class: 'who' }, hoist, el('div', {},
        el('h2', { id: 'slip-title', tabindex: '-1' }, c.name),
        el('p', { class: 'kind' }, `${KIND[c.kind]}, ${c.length} m long, ${c.beam} m wide, ${metres(c.draft)} deep in the water`), doing)),
      el('div', { class: 'halves' },
        el('div', {}, drawing, keelTitle, keel, el('dl', { class: 'facts' },
          el('dt', {}, 'Cargo'), el('dd', {}, `${c.cargo}, ${n(c.amount)} ${c.unit}`),
          el('dt', {}, 'Route'), el('dd', {}, `${c.from} to ${c.to}`),
          el('dt', {}, 'Agent'), el('dd', {}, c.agent),
          el('dt', {}, 'Port call'), el('dd', {}, c.id))),
        el('div', {}, moveBox(c), el('h3', {}, 'Next steps'), stepList,
          el('a', { class: 'away', href: `../fiori-elements/index.html#${c.id}` }, `Open ${c.id} in Manage Port Calls`))),
    );
    const float = slip.querySelector('#float');
    const mark = slip.querySelector('#mark');
    const dot = slip.querySelector('#dot');
    const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    let last = null;
    live = (h) => {
      if (h === last) return;
      last = h;
      put(doing, desk.doing(id, h).text);
      const pose = desk.pose(id, h);
      float.setAttribute('transform', `translate(0 ${(-PORT.tide(h)).toFixed(2)})`);
      const under = desk.keel(c, h);
      put(caption, h > v.leaveAt ? `How it lay at ${c.berth}, drawn to scale.` : pose && pose.state === 'alongside' ? `Drawn to scale alongside ${c.berth}.` : `How it will lie at ${c.berth}, drawn to scale.`);
      put(keelTitle, under >= 0 ? `${metres(under)} of water under the keel at ${c.berth}` : `${metres(-under)} too shallow at ${c.berth} at ${clock(h)}`);
      keelTitle.style.color = under < PORT.KEEL ? 'var(--alarm)' : '';
      mark.setAttribute('transform', `translate(${chart.x(clamp(h, chart.from, chart.to)).toFixed(1)} 0)`);
      mark.setAttribute('opacity', h < chart.from || h > chart.to ? 0.35 : 1);
      dot.setAttribute('cy', chart.y(under).toFixed(1));
      stepList.querySelectorAll('li').forEach((li) => li.classList.toggle('past', Number(li.dataset.at) <= h + 0.01));
    };
    live(desk.time);
    show('vessel', entering);
  }

  // Move a call without dragging: pick a berth, nudge the time, put it there.
  function moveBox(c) {
    const stuck = desk.locked(c.id);
    const box = el('section', { class: 'movebox', 'aria-label': 'Move this call' }, el('h3', {}, 'Move this call'));
    if (stuck) { box.append(el('p', { class: 'verdict' }, `${stuck}, so it stays where it is.`)); return box; }
    const verdict = el('p', { class: 'verdict' });
    const time = el('output');
    const put = el('button', { type: 'button', class: 'act', onclick: () => { HL.strip.drop(true); } }, 'Put it there');
    const cancel = el('button', { type: 'button', class: 'act plain', onclick: () => { HL.strip.drop(false); } }, 'Put it back');
    const ready = () => { if (!desk.drag) HL.strip.lift(c.id, 'form'); };
    const nudge = (by, label, spoken) => el('button', { type: 'button', class: 'nudge', 'aria-label': spoken, onclick: () => { ready(); HL.strip.aim(desk.drag.berth, desk.drag.eta + by); } }, label);
    const chips = PORT.berths.filter((b) => b.kind === c.kind).map((b) => {
      const input = el('input', { type: 'radio', name: 'berth', value: b.id, onchange: () => { ready(); HL.strip.aim(b.id, desk.drag.eta); } });
      return el('label', {}, input, el('span', {}, b.id));
    });
    const nextFree = el('button', { type: 'button', class: 'act plain', onclick: () => {
      ready();
      const h = desk.nextFit(c.id, desk.drag.berth, desk.drag.judge.verdict === 'fits' ? desk.drag.eta + 0.25 : desk.drag.eta);
      if (h === null) { verdict.textContent = `${desk.drag.berth} has no time that fits before Saturday morning.`; verdict.className = 'verdict no'; } else HL.strip.aim(desk.drag.berth, h);
    } }, 'Next time that fits');
    const commit = el('div', { class: 'row' }, put, cancel);
    box.append(
      el('div', { class: 'row' }, el('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Berth' }, chips), nextFree),
      el('div', { class: 'row' }, nudge(-1, '−1 h', 'One hour earlier'), nudge(-0.25, '−15 min', '15 minutes earlier'), time, nudge(0.25, '+15 min', '15 minutes later'), nudge(1, '+1 h', 'One hour later')),
      verdict, commit);
    box.sync = () => {
      const d = desk.drag && desk.drag.id === c.id ? desk.drag : null;
      const now = desk.call(c.id);
      const judge = d ? d.judge : desk.judge(c.id);
      time.textContent = when(d ? d.eta : now.eta);
      chips.forEach((l) => { const i = l.querySelector('input'); i.checked = i.value === (d ? d.berth : now.berth); });
      verdict.textContent = judge.text;
      verdict.className = `verdict ${judge.verdict === 'clash' ? 'clash-tag' : judge.verdict}`;
      commit.hidden = !(d && (d.eta !== now.eta || d.berth !== now.berth));
      put.hidden = judge.verdict === 'no';
      if (d && d.by === 'form' && box.contains(document.activeElement)) HL.strip.say(`${d.berth}, ${when(d.eta)}. ${judge.text}`);
    };
    box.sync();
    return box;
  }

  /* ---------- all vessels: the chart in words ---------- */
  const GROUPS = [['moving', 'Moving now'], ['berth', 'Alongside'], ['anchor', 'At anchor'], ['sea', 'Still at sea'], ['gone', 'Sailed']];
  function vesselList(entering) {
    const find = el('input', { class: 'find', type: 'search', placeholder: 'Find a vessel, berth or cargo', 'aria-label': 'Find a vessel, berth or cargo' });
    const body = el('div');
    const title = el('p', { class: 'kind' });
    slip.replaceChildren(closeButton(() => openPanel(null)), el('h2', { id: 'slip-title', tabindex: '-1' }, 'Vessels'), title, find, body);
    let key = '';
    const fill = (h) => {
      const word = find.value.trim().toLowerCase();
      const rows = desk.calls.map((c) => ({ c, now: desk.doing(c.id, h) }))
        .filter(({ c }) => !word || [c.name, c.berth, c.id, c.cargo, c.agent, c.kind, c.from, c.to].join(' ').toLowerCase().includes(word));
      const next = `${word}|${desk.selected}|${rows.map((r) => r.now.text + r.c.eta).join('|')}`;
      title.textContent = `At ${when(h)}`;
      if (next === key) return;
      key = next;
      const focused = document.activeElement && document.activeElement.dataset.id;
      body.replaceChildren(...GROUPS.flatMap(([k, name]) => {
        const list = rows.filter((r) => r.now.key === k).sort((a, b) => a.c.eta - b.c.eta);
        if (!list.length) return [];
        return [el('h3', {}, `${name}, ${list.length}`), el('ul', { class: 'roster' }, list.map(({ c, now }) => el('li', {}, el('button', {
          type: 'button', 'data-id': c.id, 'aria-current': desk.selected === c.id ? 'true' : null,
          onclick: () => desk.select(c.id, 'list'), onpointerenter: () => desk.hover(c.id), onpointerleave: () => desk.hover(null), onfocus: () => desk.hover(c.id), onblur: () => desk.hover(null),
        }, el('b', {}, c.name), el('em', {}, `${c.berth}, ${when(c.eta)}`), el('small', {}, now.text)))))];
      }));
      if (!rows.length) body.append(el('p', { class: 'lead', style: 'margin-top:16px' }, 'No vessel matches. Try a name, a berth such as E2, or a cargo such as wheat.'));
      if (focused) { const again = body.querySelector(`[data-id="${focused}"]`); if (again) again.focus({ preventScroll: true }); }
    };
    find.addEventListener('input', () => fill(desk.time));
    let wait = 0;
    live = (h) => { const now = performance.now(); if (now - wait > 180) { wait = now; fill(h); } };
    fill(desk.time);
    show('vessels', entering);
  }

  /* ---------- how it's built ---------- */
  const PARTS = [
    ['Sea chart', 'A custom control that extends', 'sap.ui.core.Control', 'with its own renderer. It draws on canvas and WebGL after rendering, and hears about size changes through', 'sap.ui.core.ResizeHandler', '.'],
    ['One clock for everything', 'The chosen time sits in a', 'sap.ui.model.json.JSONModel', 'that the chart, the plan and the vessel sheet are all bound to.'],
    ['Tide curve', 'Another custom control. The standard slider,', 'sap.m.Slider', ', could set the time but not show the tide, the light and the weather.'],
    ['Berth plan', 'Built by hand here. In SAPUI5 you could start from', 'sap.gantt.simple.GanttChartWithTable', 'and its shapeDrop event, or add drag and drop to your own control with', 'sap.ui.core.dnd.DragDropInfo', '.'],
    ['Keyboard and speech', 'Arrow keys between bars are the job of', 'sap.ui.core.delegate.ItemNavigation', '. Spoken feedback goes through', 'sap.ui.core.InvisibleMessage', '.'],
    ['Vessel sheet', 'A layout such as', 'sap.ui.layout.DynamicSideContent', 'moves side content under the main content on small screens.'],
    ['Links to a call', 'Addresses such as #VM-2412 would be routes in', 'sap.ui.core.routing.Router', '.'],
  ];
  const KEYS = [['Space', 'Play or pause time'], ['Arrow keys on the tide', '15 minutes, with Shift one hour'], ['Page up, page down', 'Six hours'], ['M on a bar', 'Pick a call up and move it'], ['Ctrl Z, Ctrl Y', 'Undo and redo a move'], ['Arrow keys on the chart', 'Move the chart'], ['Plus, minus, 0', 'Zoom, whole harbour'], ['V', 'Raised or flat chart'], ['Escape', 'Close, or put a call back']];
  function built(entering) {
    slip.replaceChildren(closeButton(() => openPanel(null)), el('h2', { id: 'slip-title', tabindex: '-1' }, 'How it\'s built'),
      el('p', { class: 'lead' }, 'This page is a design mockup in plain HTML, CSS and JavaScript, not a UI5 app. In freestyle UI5 you would build it from these pieces:'),
      el('ul', { class: 'built', style: 'margin-top:14px' }, PARTS.map(([name, ...parts]) => el('li', {}, el('b', {}, name), el('p', {}, parts.flatMap((p, i) => {
        const glue = i && !/^[.,]/.test(p) ? ' ' : '';
        return p.startsWith('sap.') ? [glue, el('code', {}, p)] : [glue + p];
      }))))),
      el('h3', {}, 'Keys'), el('dl', { class: 'keys' }, KEYS.flatMap(([k, t]) => [el('dt', {}, k), el('dd', {}, t)])),
      el('h3', {}, 'Mouse and touch'), el('p', { class: 'lead' }, 'Drag to move the chart, scroll or pinch to zoom. Drag with the right button, or twist with two fingers, to turn it.'));
    live = null;
    show('built', entering);
  }

  /* ---------- opening and closing ---------- */
  function closeButton(action) { return el('button', { type: 'button', class: 'close', 'aria-label': 'Close', html: CROSS, onclick: action }); }
  function buttons() {
    document.querySelectorAll('.tools [data-panel]').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.panel === panel)));
  }
  let warming = false;
  // Draw the sheet once, unseen, while the page loads. The first real opening is then smooth.
  function warm() {
    if (!slip.hidden) return;
    warming = true;
    Object.assign(slip.style, { opacity: '0.01', pointerEvents: 'none' });
    slip.inert = true;
    vessel('VM-2412');
    slip.hidden = false;
    const end = () => {
      if (!warming) return;
      cool();
      hide();
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => window.requestAnimationFrame(end)));
  }
  function cool() {
    warming = false;
    slip.inert = false;
    Object.assign(slip.style, { opacity: '', pointerEvents: '' });
  }
  function show(name, entering) {
    if (warming && !desk.selected && name === 'vessel') return;
    if (warming) cool();
    const fresh = slip.hidden || entering;
    panel = name;
    slip.hidden = false;
    slip.scrollTop = 0;
    if (fresh) { slip.classList.remove('enter'); void slip.offsetWidth; slip.classList.add('enter'); }
    buttons();
    desk.emit('panel', name);
  }
  function hide() {
    panel = null;
    live = null;
    slip.hidden = true;
    slip.replaceChildren();
    buttons();
    desk.emit('panel', null);
  }
  function openPanel(name) {
    const was = panel;
    if (desk.drag && desk.drag.by === 'form') HL.strip.drop(false);
    if (name && window.innerWidth < 900) { HL.strip.setOpen(false); shut(true); } // there is room for one of the two
    if (name === 'vessels') vesselList(panel !== 'vessels');
    else if (name === 'built') built(panel !== 'built');
    else if (desk.selected) vessel(desk.selected);
    else hide();
    if (name) slip.querySelector('#slip-title').focus({ preventScroll: true });
    else if (was && was !== 'vessel') document.querySelector(`.tools [data-panel="${was}"]`).focus({ preventScroll: true });
  }

  /* ---------- problems, with the flags that mean them ---------- */
  // U: you are running into danger. X: hold off and watch for my signals. C: yes. BZ: well done.
  let settled = []; // solved during this visit, newest first
  function problems(solved = []) {
    const list = $('solve-list');
    const left = desk.problems.last;
    solved.forEach((p) => { settled = settled.filter((s) => s.key !== p.key); settled.unshift(p); });
    settled = settled.filter((s) => !left.some((p) => p.key === s.key));
    const count = left.length;
    $('solve-count').textContent = count ? `${count} ${count === 1 ? 'problem' : 'problems'} to solve` : 'All clear';
    const items = left.map((p) => {
      const [a, b] = p.ids.map((id) => desk.call(id));
      const title = p.type === 'overlap' ? `Two vessels, one berth: ${p.berth}` : `${a.name} needs the tide`;
      const why = p.type === 'overlap' ? `${a.name} stays until ${when(a.etd)}. ${b.name} arrives at ${when(b.eta)}.`
        : `${p.berth} is deep enough${p.window ? ` from ${when(p.window[0])} to ${when(p.window[1])}` : ' only near high water'}. Book high water.`;
      const button = el('button', { type: 'button', class: 'problem', 'aria-pressed': String(p.ids[p.ids.length - 1] === desk.selected), onclick: () => face(p) });
      button.innerHTML = FLAGS.hoist(p.type === 'overlap' ? 'U' : 'X');
      button.append(el('strong', {}, title), el('span', { class: 'why' }, why));
      return el('li', {}, button);
    });
    const done = [];
    settled.slice(0, count ? 1 : 2).forEach((p, i) => {
      const pair = p.ids.map((id) => desk.call(id)).sort((x, y) => x.eta - y.eta);
      const [a, b] = pair;
      const all = !count && i === 0;
      const follows = b && a.berth === b.berth;
      const box = el('li', { class: 'solved' });
      box.innerHTML = FLAGS.hoist(all ? 'BZ' : 'C');
      const text = !b ? `${a.name} comes in at ${when(a.eta)} on the high tide.` : follows ? `${b.name} now follows ${a.name}.` : `${a.name} is at ${a.berth}, ${b.name} at ${b.berth}.`;
      box.append(el('strong', {}, all ? 'Bravo Zulu: well done' : b ? `${p.berth} is clear` : 'High water is booked'), el('p', {}, text),
        el('button', { type: 'button', class: 'act', onclick: () => HL.app.watch(p) }, follows ? 'Watch the handover' : `Watch ${(b || a).name} come in`));
      done.push(box);
    });
    if (window.innerWidth < 900) items.unshift(...done); // good news first where there is little room
    else items.push(...done);
    if (!items.length) items.push(el('li', { class: 'solved' }, el('p', { style: 'grid-column:1/-1' }, 'Every call has a berth and enough water.')));
    list.replaceChildren(...items);
  }
  // Take the visitor to a problem: the right time, vessel and berth, with the plan open.
  function face(p) {
    const id = p.ids[p.ids.length - 1];
    HL.chart.endOpening();
    desk.play(false);
    HL.strip.setOpen(true);
    if (window.innerWidth < 900) shut(true);
    if (p.type === 'overlap') desk.goTo(p.from + 0.4);
    else if (p.window) desk.goTo(p.window[0] - 1); // before the tide reaches the berth
    if (desk.selected !== id) desk.select(id, 'problem');
    else HL.chart.goToVessel(id);
    HL.strip.say(p.type === 'overlap' ? `${desk.call(id).name} selected. Move it to a free time or berth.` : `${desk.call(id).name} selected. Move it to high water.`);
  }
  function shut(yes) {
    $('solve').classList.toggle('shut', yes);
    $('solve-toggle').setAttribute('aria-expanded', String(!yes));
    desk.emit('panel', panel);
  }

  function start() {
    slip = $('slip');
    document.querySelectorAll('.tools [data-panel]').forEach((b) => b.addEventListener('click', () => { HL.chart.endOpening(); openPanel(panel === b.dataset.panel ? null : b.dataset.panel); }));
    $('solve-toggle').addEventListener('click', () => shut(!$('solve').classList.contains('shut')));
    if (window.innerWidth < 900) shut(true);
    problems();
    desk.on('opened', () => { if (window.innerWidth < 900 && !slip.hidden) shut(true); });
    desk.on('select', ({ id }) => { if (id && window.innerWidth < 900) shut(true); if (id) vessel(id, panel !== 'vessel'); else if (panel === 'vessel') hide(); problems(); });
    desk.on('again', ({ id }) => { if (panel !== 'vessel') vessel(id, true); });
    desk.on('plan', ({ solved }) => {
      problems(solved);
      if (panel === 'vessel') { const top = slip.scrollTop; vessel(desk.selected); slip.scrollTop = top; }
    });
    desk.on('drag', () => { const box = slip.querySelector('.movebox'); if (box && box.sync) box.sync(); });
    desk.on('hover', ({ id }) => slip.querySelectorAll('.roster button').forEach((b) => b.classList.toggle('hover', b.dataset.id === id)));
  }
  HL.slip = { start, warm, frame: (h) => { if (live) live(h); }, openPanel, face, shut, panel: () => panel };
})();
