// Where every vessel is at any time. Give it the plan, ask for a position.
// A voyage is a list of legs: sail along a line, swing round, slide alongside, lie moored, ride at anchor.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, smooth, curve } = HL.math;
  const { berthPose, anchorages, quayOf } = HL.harbour;

  const SAIL = 1.3; // hours from the edge of the chart to the basin
  const SWING = 0.36;
  const SLIDE = 0.2;
  const PASSAGE = SAIL + SWING + SLIDE;
  const CLEAR = 1; // a berth needs this long between two vessels
  // These two came early and have been waiting in the roads.
  const EARLY = { 'VM-2411': 16, 'VM-2415': 13 };

  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (t) => smooth(0, 1, t);

  /* ---------- lines through the water ---------- */
  function route(points) {
    const line = curve(points, 30);
    const at = [0];
    for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    return { line, at, length: at[at.length - 1] };
  }
  function onRoute(r, s) {
    s = clamp(s, 0, r.length);
    let lo = 0;
    let hi = r.at.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (r.at[mid] <= s) lo = mid;
      else hi = mid;
    }
    const t = (s - r.at[lo]) / (r.at[hi] - r.at[lo] || 1);
    return { x: lerp(r.line[lo][0], r.line[hi][0], t), y: lerp(r.line[lo][1], r.line[hi][1], t) };
  }
  // The heading looks a little ahead and behind, so turns are round and never twitch.
  function sailing(r, s) {
    const p = onRoute(r, s);
    const a = onRoute(r, s - 70);
    const b = onRoute(r, s + 70);
    return { ...p, heading: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  // Share of the line covered after share `u` of the time: steady, then slowing right down.
  const SLOW_FROM = 0.52;
  const END_SPEED = 0.12;
  const TOTAL = SLOW_FROM + (1 - SLOW_FROM) * (1 + END_SPEED) * 0.5;
  const slowing = (u) => {
    if (u <= SLOW_FROM) return u / TOTAL;
    const v = u - SLOW_FROM;
    return (SLOW_FROM + v - ((1 - END_SPEED) * v * v) / (2 * (1 - SLOW_FROM))) / TOTAL;
  };
  const gathering = (u) => 1 - slowing(1 - u);

  // Vessels keep to the right: in on the south side, out on the north side.
  const laneIn = [[-520, 3640], [800, 3520], [1800, 3438], [3000, 3275], [4000, 3172], [4740, 3122]];
  const laneOut = [[4740, 2962], [4000, 3018], [3000, 3115], [1800, 3272], [800, 3358], [-520, 3470]];

  function approach(id, vessel) {
    const pose = berthPose(id, vessel);
    const q = quayOf(id);
    const off = (metres) => ({ x: pose.x + q.out[0] * metres, y: pose.y + q.out[1] * metres, heading: pose.heading });
    switch (id) {
      case 'E1': return { pose, stand: off(150), into: [[5600, 3135], [6500, 3130], [7130, 3040], [7420, 2985]], away: [7230, 2900], out: [[6500, 2985], [5600, 2985]], turnOut: -1 };
      case 'E2': return { pose, stand: off(170), into: [[5600, 3135], [6450, 3150], [7060, 3040], [7430, 2860]], away: [7360, 2500], out: [[6900, 2690], [6420, 2900], [5600, 2985]], turnOut: -1 };
      case 'E3': return { pose, stand: off(170), into: [[5600, 3135], [6400, 3110], [7000, 2840], [7500, 2470]], away: [7340, 2560], out: [[6600, 2930], [5600, 2985]], turnOut: -1 };
      case 'S1': return { pose, stand: off(150), into: [[5500, 3135], [6150, 3160], [6560, 3420], [6760, 3790]], away: [6800, 3850], out: [[6700, 3450], [6330, 3090], [5600, 2985]], turnOut: -1 };
      case 'S2': return { pose, stand: off(150), into: [[5500, 3135], [6180, 3160], [6640, 3400], [6900, 3760]], away: [6950, 3800], out: [[6780, 3420], [6360, 3090], [5600, 2985]], turnOut: -1 };
      case 'J1': return { pose, stand: off(170), into: [[5000, 3190], [5230, 3380]], away: [5660, 3330], out: [[5260, 3080]], turnOut: -1 };
      case 'F1': return { pose, stand: off(430), into: [[5080, 3010], [5330, 2760]], out: [[pose.x - 6, pose.y + 330], [pose.x - 80, pose.y + 640], [5180, 2820]], turnIn: 1 };
      default: return { pose, stand: off(440), into: [[5180, 3060], [5560, 2800]], out: [[pose.x - 6, pose.y + 330], [pose.x - 90, pose.y + 640], [5330, 2840]], turnIn: 1 };
    }
  }

  /* ---------- riding at anchor ---------- */
  // Vessels point into the stream: seaward on the flood, landward on the ebb.
  const stream = (h) => -Math.sin(((h - 5.8) / 12.42) * 2 * Math.PI); // 1 is full flood, -1 full ebb
  function riding(spot, vessel, h, seed) {
    const heading = -Math.PI * (0.5 + 0.5 * Math.tanh(stream(h) * 3.2)) - 0.12 + 0.05 * Math.sin(h * 4.1 + seed);
    const scope = vessel.length / 2 + 80;
    return { x: spot.x - Math.cos(heading) * scope, y: spot.y - Math.sin(heading) * scope, heading };
  }
  const blend = (a, b, t, turn) => {
    let d = wrap(b.heading - a.heading);
    if (turn > 0 && d < 0) d += 2 * Math.PI;
    if (turn < 0 && d > 0) d -= 2 * Math.PI;
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), heading: a.heading + d * t };
  };

  /* ---------- one voyage ---------- */
  function voyage(call, berthAt, leaveAt, waitFrom, spot, seed) {
    const way = approach(call.berth, call);
    const legs = [];
    const add = (from, length, state, pose, extra) => legs.push({ from, to: from + length, state, pose, ...extra });

    let line;
    if (spot) {
      // In from sea to the roads, wait there, then up the channel.
      const ride = (h) => riding(spot, call, h, seed);
      const there = waitFrom + 0.62;
      const end = ride(there);
      const inward = route([[-520, 3640], [Math.min(500, end.x - 1100), 3700], [lerp(0, end.x, 0.6), lerp(3700, end.y, 0.62)], [end.x, end.y]]);
      add(waitFrom, 0.62, 'inbound', (u) => sailing(inward, inward.length * slowing(u)), { route: inward });
      const last = sailing(inward, inward.length);
      add(there, 0.4, 'anchoring', (u, h) => blend(last, ride(h), ease(u)));
      const up = berthAt - SLIDE - SWING - 1.0;
      const start = ride(up - 0.3);
      line = route([[start.x, start.y], [start.x + 130, start.y - 300], [Math.max(start.x + 520, 3300), 3420], [4000, 3185], [4740, 3122], ...way.into]);
      const first = sailing(line, 0);
      add(there + 0.4, Math.max(0.01, up - 0.3 - there - 0.4), 'anchored', (u, h) => ride(h));
      add(up - 0.3, 0.3, 'weighing', (u, h) => blend(ride(h), first, ease(u)));
      add(up, 1.0, 'inbound', (u) => sailing(line, line.length * lerp(gathering(u), slowing(u), ease(u))), { route: line });
    } else {
      line = route([...laneIn, ...way.into]);
      add(berthAt - PASSAGE, SAIL, 'inbound', (u) => sailing(line, line.length * slowing(u)), { route: line });
    }
    const basin = sailing(line, line.length);
    add(berthAt - SLIDE - SWING, SWING, 'berthing', (u) => blend(basin, way.stand, ease(u), way.turnIn));
    add(berthAt - SLIDE, SLIDE, 'berthing', (u) => blend(way.stand, way.pose, ease(u)));
    add(berthAt, leaveAt - berthAt, 'alongside', () => way.pose);

    if (way.away) {
      const outLine = route([way.away, ...way.out, ...laneOut]);
      const first = sailing(outLine, 0);
      add(leaveAt, SLIDE, 'leaving', (u) => blend(way.pose, way.stand, ease(u)));
      add(leaveAt + SLIDE, SWING, 'leaving', (u) => blend(way.stand, first, ease(u), way.turnOut));
      add(leaveAt + SLIDE + SWING, SAIL, 'outbound', (u) => sailing(outLine, outLine.length * gathering(u)), { route: outLine });
    } else {
      const outLine = route([[way.pose.x, way.pose.y], ...way.out, ...laneOut]);
      add(leaveAt, SAIL, 'outbound', (u) => blend(way.pose, sailing(outLine, outLine.length * gathering(u)), smooth(0, 0.3, u)), { route: outLine });
    }
    const starts = legs[0].from;
    const ends = legs[legs.length - 1].to;
    function pose(h) {
      if (h < starts || h > ends) return null;
      const leg = legs.find((l) => h <= l.to) || legs[legs.length - 1];
      const p = leg.pose(clamp((h - leg.from) / (leg.to - leg.from || 1), 0, 1), h);
      return { x: p.x, y: p.y, heading: p.heading, state: leg.state };
    }
    const upChannel = legs.filter((l) => l.state === 'inbound').pop().from;
    return { id: call.id, legs, starts, ends, pose, berthAt, leaveAt, spot, upChannel, anchored: legs.find((l) => l.state === 'anchored') };
  }

  /* ---------- the whole plan ---------- */
  function sailAll(calls) {
    const voyages = new Map();
    const ready = [];
    PORT.berths.forEach((b) => {
      let free = -Infinity;
      calls.filter((c) => c.berth === b.id).sort((x, y) => x.eta - y.eta || x.id.localeCompare(y.id)).forEach((c) => {
        // Two vessels can't lie in one berth: the second one waits until the first has gone.
        const berthAt = Math.max(c.eta, free + CLEAR);
        const leaveAt = Math.max(c.etd, berthAt + Math.min(3, c.etd - c.eta));
        ready.push({ c, berthAt, leaveAt, arrives: PORT.call(c.id).eta - PASSAGE - (EARLY[c.id] || 0) });
        free = leaveAt;
      });
    });
    const taken = anchorages.map(() => []);
    ready.sort((x, y) => x.arrives - y.arrives).forEach(({ c, berthAt, leaveAt, arrives }) => {
      let spot = null;
      const up = berthAt - PASSAGE + 0.3;
      if (up - arrives > 1.3) {
        const k = taken.findIndex((list) => list.every(([a, b]) => b < arrives - 0.4 || a > up + 0.4));
        if (k >= 0) {
          taken[k].push([arrives, up]);
          spot = anchorages[k];
        }
      }
      voyages.set(c.id, voyage(c, berthAt, leaveAt, arrives, spot, Number(c.id.slice(-2))));
    });
    return voyages;
  }

  HL.voyages = { sailAll, stream, PASSAGE, CLEAR };
})();
