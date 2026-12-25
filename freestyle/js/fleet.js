// What is out there at a given moment: vessels with their wakes, tugs, the pilot boat and the cranes.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, smooth } = HL.math;
  const H = HL.harbour;
  const { desk } = HL;

  const TUG_HOME = [[5985, 1752], [5938, 1750], [5891, 1748]];
  const PILOT_HOME = [1230, 3960];
  let jobs = [];

  // Two tugs for every big vessel, in and out. Three pairs to go round.
  function assignTugs() {
    const list = [];
    desk.calls.forEach((c) => {
      const v = desk.voyages.get(c.id);
      if (c.kind === 'Ro-ro' || c.length < 200) return;
      list.push({ id: c.id, from: v.berthAt - 1.15, to: v.berthAt + 0.42, push: [v.berthAt - 0.52, v.berthAt - 0.2] });
      list.push({ id: c.id, from: v.leaveAt - 0.42, to: v.leaveAt + 1.0, push: null });
    });
    const busy = [-99, -99, -99];
    jobs = list.sort((a, b) => a.from - b.from).filter((job) => {
      const pair = busy.findIndex((until) => until < job.from);
      if (pair < 0) return false;
      busy[pair] = job.to;
      job.pair = pair;
      return true;
    });
  }

  function tugAt(pair, which, h) {
    const home = [TUG_HOME[pair][0], TUG_HOME[pair][1] + which * 17];
    const job = jobs.find((j) => j.pair === pair && h >= j.from && h <= j.to);
    if (!job) return { x: home[0], y: home[1], heading: 0.04 };
    const c = desk.call(job.id);
    const p = desk.voyages.get(job.id).pose(h) || { x: home[0], y: home[1], heading: 0 };
    const { out } = H.quayOf(c.berth);
    const [cs, sn] = [Math.cos(p.heading), Math.sin(p.heading)];
    const berth = H.berthPose(c.berth, c);
    const wet = Math.sign(out[0] * -Math.sin(berth.heading) + out[1] * Math.cos(berth.heading)) || 1;
    const push = job.push ? smooth(job.push[0], job.push[1], h) : 1 - smooth(job.from + 0.42, job.from + 0.8, h) * 0.6;
    const u = (which ? -0.33 : 0.31) * c.length;
    const w = wet * (c.beam / 2 + lerp(34, 19, push));
    const at = { x: p.x + u * cs - w * sn, y: p.y + u * sn + w * cs, heading: p.heading + push * -wet * (Math.PI / 2) };
    const go = smooth(job.from, job.from + 0.4, h) * smooth(job.to, job.to - 0.4, h);
    return { x: lerp(home[0], at.x, go), y: lerp(home[1], at.y, go), heading: at.heading, go };
  }
  function pilotAt(h) {
    const loiter = { x: PILOT_HOME[0] + 70 * Math.cos(h * 3), y: PILOT_HOME[1] + 45 * Math.sin(h * 3), heading: h * 3 + Math.PI / 2 };
    let best = loiter;
    desk.calls.forEach((c) => {
      const v = desk.voyages.get(c.id);
      if (v.anchored) return;
      const meet = v.starts + 0.17;
      const go = smooth(meet - 0.2, meet - 0.04, h) * smooth(meet + 0.3, meet + 0.08, h);
      const p = go > 0 && v.pose(h);
      if (!p) return;
      const w = c.beam / 2 + 14;
      best = { x: lerp(loiter.x, p.x - Math.sin(p.heading) * w, go), y: lerp(loiter.y, p.y + Math.cos(p.heading) * w, go), heading: p.heading, go };
    });
    return best;
  }
  function craft(h) {
    const list = [];
    const add = (kind, at, length, beam) => {
      const now = at(h);
      const was = at(h - 0.006);
      const [dx, dy] = [now.x - was.x, now.y - was.y];
      const speed = Math.hypot(dx, dy) / 0.006;
      // A small boat points where it is going, unless it is busy pushing.
      const heading = speed > 700 && (now.go === undefined || now.go < 0.995) ? Math.atan2(dy, dx) : now.heading;
      const trail = [];
      if (speed > 1500) {
        let back = 0;
        let last = null;
        for (let k = 0; k < 9; k++) {
          const p = at(h - k * 0.007);
          if (last) back += Math.hypot(p.x - last.x, p.y - last.y);
          last = p;
          trail.push({ x: p.x, y: p.y, heading, back: back + 6, k: clamp(speed / 9000, 0, 0.7) });
        }
      }
      list.push({ kind, x: now.x, y: now.y, heading, length, beam, trail });
    };
    [0, 1, 2].forEach((pair) => [0, 1].forEach((which) => add('tug', (t) => tugAt(pair, which, t), 36, 13)));
    add('pilot', pilotAt, 24, 7);
    return list;
  }

  // Tonnes off, vessel up. Dorothea Lunn loads here, so she goes down instead.
  function draught(c, progress) {
    if (c.unit !== 't') return c.draft;
    return c.draft * (1 - 0.36 * (c.from === 'Velmere' ? 1 - progress : progress));
  }

  function vessels(h) {
    const tide = PORT.tide(h);
    const list = [];
    desk.calls.forEach((c) => {
      const v = desk.voyages.get(c.id);
      const p = v.pose(h);
      if (!p) return;
      const cargo = desk.cargo(c.id, h);
      const draft = draught(c, cargo.progress);
      const trail = [];
      let speed = 0;
      const moving = p.state === 'inbound' || p.state === 'outbound';
      if (moving) {
        const q = v.pose(h - 0.008) || v.pose(h + 0.008);
        speed = Math.hypot(p.x - q.x, p.y - q.y) / 0.008;
        const k = clamp(speed / 7600, 0, 1) ** 1.3;
        if (k > 0.03) {
          let back = 0;
          let last = null;
          for (let i = 0; i < 20; i++) {
            const s = v.pose(h - i * 0.0095);
            if (!s || (s.state !== p.state && i > 0)) break;
            const bow = { x: s.x + Math.cos(s.heading) * c.length * 0.48, y: s.y + Math.sin(s.heading) * c.length * 0.48 };
            if (last) back += Math.hypot(bow.x - last.x, bow.y - last.y);
            last = bow;
            trail.push({ ...bow, heading: s.heading, back, k });
          }
        }
      }
      list.push({ id: c.id, name: c.name, kind: c.kind, agent: c.agent, length: c.length, beam: c.beam, draft: c.draft, berth: c.berth,
        x: p.x, y: p.y, z: tide - draft, heading: p.heading, state: p.state, cargo, trail, speed });
    });
    return list;
  }

  // Cranes work a vessel for as long as it lies alongside. `seconds` runs in real time.
  function cranes(h, seconds) {
    const list = [];
    PORT.berths.forEach((b) => {
      if (b.kind !== 'Container' && b.kind !== 'Bulk') return;
      const q = H.quayOf(b.id);
      const mid = H.berthPose(b.id, { length: b.length, beam: 0 });
      const s0 = (mid.x - q.a[0]) * q.dir[0] + (mid.y - q.a[1]) * q.dir[1];
      let work = 0;
      let length = b.length;
      desk.calls.forEach((c) => {
        if (c.berth !== b.id) return;
        const v = desk.voyages.get(c.id);
        const k = smooth(v.berthAt + 0.05, v.berthAt + 0.5, h) * smooth(v.leaveAt - 0.05, v.leaveAt - 0.5, h);
        if (k > work) { work = k; length = c.length; }
      });
      for (let i = 0; i < b.cranes; i++) {
        const share = (i + 0.5) / b.cranes - 0.5;
        const s = s0 + lerp(share * b.length * 0.92, share * length * 0.72 + 13 * Math.sin(h * 0.9 + i * 2.1), work);
        const cycle = (((seconds * 0.075 + i * 0.37 + s0 * 0.013) % 1) + 1) % 1;
        // Down to the ship, up, across, down to the quay, up, back.
        const over = cycle < 0.42 ? 1 : cycle < 0.54 ? 1 - smooth(0.42, 0.54, cycle) : cycle < 0.88 ? 0 : smooth(0.88, 1, cycle);
        const dip = (from, to) => (cycle > from && cycle < to ? Math.sin((Math.PI * (cycle - from)) / (to - from)) ** 0.8 : 0);
        list.push({ kind: b.kind === 'Container' ? 'E' : 'S', x: q.a[0] + q.dir[0] * s, y: q.a[1] + q.dir[1] * s, out: q.out,
          lift: 1 - work, busy: work > 0.98, trolley: lerp(0.05, over > 0 ? 0.52 + 0.24 * Math.sin(i + Math.floor(seconds * 0.075)) : 0.05, over), hook: 1 - 0.62 * dip(0.04, 0.42) - 0.86 * dip(0.56, 0.86) });
      }
    });
    return list;
  }

  desk.on('plan', assignTugs);
  assignTugs();
  HL.fleet = { vessels, craft, cranes, draught };
})();
