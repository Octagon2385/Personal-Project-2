// The app's data in memory: active port calls, drafts, and everything derived from them.
// The shared data in ../shared/port.js is copied, never changed.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;

  FE.agents = {
    'Osk & Daughters': { contact: 'Mirre Osk', role: 'Vessel agent', phone: '+00 40 555 0112', email: 'mirre@osk-daughters.example', office: 'Quay House, Eastquay' },
    'Pell Ferries': { contact: 'Jonah Pell', role: 'Terminal liaison', phone: '+00 40 555 0127', email: 'jonah@pell-ferries.example', office: 'Ferry Gate, room 2' },
    'Brandvik Agency': { contact: 'Sunniva Brandvik', role: 'Bulk cargo agent', phone: '+00 40 555 0134', email: 'sunniva@brandvik.example', office: 'Saltworks office' },
    'Larch Marine': { contact: 'Teo Larch', role: 'Vessel agent', phone: '+00 40 555 0148', email: 'teo@larch-marine.example', office: 'Long Jetty gatehouse' },
    'Union of Skarn': { contact: 'Ines Adair', role: 'Fleet agent', phone: '+00 40 555 0155', email: 'ines@union-skarn.example', office: 'Harbour office, floor 1' },
  };
  FE.critOf = { Alongside: 3, Inbound: 5, Expected: 0, 'At anchor': 2, Delayed: 1, Departed: 0 };
  FE.critName = { 0: 'neutral', 1: 'negative', 2: 'critical', 3: 'positive', 5: 'info', Neutral: 'neutral', Negative: 'negative', Critical: 'critical', Positive: 'positive', Information: 'info' };
  FE.critIcon = { neutral: 'neutral', negative: 'negative', critical: 'critical', positive: 'good', info: 'info' };

  const splits = {
    'Mixed containers': [['Dry boxes, 40 ft', 0.52], ['Dry boxes, 20 ft', 0.24], ['Refrigerated boxes', 0.16], ['Hazardous goods', 0.08]],
    'Refrigerated fruit': [['Citrus', 0.46], ['Bananas', 0.34], ['Stone fruit', 0.2]],
    Furniture: [['Flat-pack furniture', 0.62], ['Mattresses', 0.23], ['Empty boxes', 0.15]],
    'Machine parts': [['Turbine parts', 0.41], ['Bearings and gears', 0.35], ['Tooling', 0.24]],
    Textiles: [['Cloth on rolls', 0.55], ['Clothing', 0.45]],
    Electronics: [['Household appliances', 0.48], ['Network equipment', 0.3], ['Batteries, class 9', 0.22]],
    'Cars and trailers': [['Passenger cars', 0.72], ['Caravans', 0.11], ['Trailers', 0.17]],
    'Freight trailers': [['Curtain trailers', 0.58], ['Refrigerated trailers', 0.27], ['Tank trailers', 0.15]],
  };
  const places = {
    Container: ['Bays 1 to 3', 'Bays 4 to 6', 'Bays 7 and 8', 'Bays 9 and 10'],
    'Ro-ro': ['Deck 3', 'Deck 4', 'Deck 2'],
  };
  function cargoItems(call) {
    const list = splits[call.cargo];
    const parts = list || (call.kind === 'Tanker' ? [0.22, 0.28, 0.28, 0.22] : [0.18, 0.21, 0.22, 0.21, 0.18])
      .map((share) => [call.cargo, share]);
    let left = call.amount;
    return parts.map(([description, share], i) => {
      const quantity = i === parts.length - 1 ? left : Math.round((call.amount * share) / 5) * 5;
      left -= quantity;
      const location = list ? places[call.kind][i] : `${call.kind === 'Tanker' ? 'Tank' : 'Hold'} ${i + 1}`;
      return { key: `${call.id}-${i + 1}`, slot: i, description, location, quantity, unit: call.unit };
    });
  }
  const crews = { Container: ['Crane crew', 'Eastquay Stevedores'], Bulk: ['Grab crew', 'Saltworks Stevedores'], Tanker: ['Hose crew', 'Long Jetty Operations'], 'Ro-ro': ['Ramp crew', 'Ferry Gate Operations'] };
  // Which services are still only requested, for calls where something is open.
  const open = { 'VM-2411': [1, 4], 'VM-2412': [1, 3], 'VM-2413': [0, 1, 3, 4], 'VM-2415': [3], 'VM-2416': [0, 1, 2], 'VM-2418': [4], 'VM-2419': [0, 1, 3], 'VM-2420': [0, 1, 3, 4], 'VM-2421': [0, 1, 2, 3], 'VM-2423': [0, 1, 3, 4], 'VM-2424': [0, 1, 2, 3, 4], 'VM-2422': [2] };
  function services(call) {
    const [crew, crewBy] = crews[call.kind];
    const rows = [
      ['Pilot', 'Velmere Pilots', call.eta - 1.25], [`Tugs, ${call.length > 300 ? 3 : call.length > 230 ? 2 : 1}`, 'Inner Harbour Towage', call.eta - 0.75],
      ['Mooring crew', 'Quayside Line Handlers', call.eta - 0.25], [crew, crewBy, call.eta + 0.75], ['Waste collection', 'Greenwater', (call.eta + call.etd) / 2],
    ];
    return rows.map(([service, provider, planned], i) => ({
      key: `${call.id}-s${i + 1}`, service, provider, planned,
      state: planned < 0 ? 'Done' : (open[call.id] || []).includes(i) ? 'Requested' : 'Booked',
    }));
  }
  const notes = {
    'VM-2411': 'Waiting at the outer anchorage for the tide. Unloading has to start before the water drops again.',
    'VM-2412': 'Agent asked for a fixed berth on E2. The next vessel is planned before this one leaves.',
    'VM-2413': 'Planned on E2 behind Kestrel Point. The agent can accept a later arrival.',
    'VM-2416': 'Delayed by weather off Skarn. New arrival time given by the agent at 05:15.',
    'VM-2418': 'Longest vessel on the quay this week. Uses all four cranes on E1.',
  };
  function history(call) {
    const list = [
      { at: call.eta - 96, kind: 'plan', title: 'Call announced', by: call.agent, text: `${call.cargo}, ${FE.fmt.num(call.amount)} ${call.unit}` },
      { at: call.eta - 60, kind: 'berth', title: `Berth ${call.berth} planned`, by: 'Berth planning', text: `Arrival ${FE.fmt.date(call.eta)}` },
    ];
    if (call.status === 'Delayed') list.push({ at: -1.4, kind: 'issue', title: 'Delay reported', by: call.agent, text: 'Weather off Skarn' });
    if (call.id === 'VM-2412' || call.id === 'VM-2413') list.push({ at: -2.1, kind: 'issue', title: 'Overlap found on E2', by: 'Planning check', text: 'Kestrel Point and Orla Jayne share E2 for 5 hours' });
    if (call.id === 'VM-2411') list.push({ at: -3.4, kind: 'issue', title: 'Anchored to wait for tide', by: 'Velmere Pilots', text: 'Needs 1.5 m of tide at S1' });
    if (call.eta < 0) list.push({ at: call.eta, kind: 'move', title: `Alongside at ${call.berth}`, by: 'Quayside Line Handlers', text: 'All lines fast' });
    if (call.status === 'Departed') list.push({ at: call.etd, kind: 'move', title: 'Departed', by: 'Velmere Pilots', text: `Bound for ${call.to}` });
    return list.filter((e) => e.at <= 0.01 || e.at < call.eta - 50).filter((e) => e.at <= 0).sort((a, b) => b.at - a.at);
  }

  const confirmed = ['VM-2409', 'VM-2410', 'VM-2415', 'VM-2418'];
  const seed = () => PORT.calls.map((c) => ({
    ...c, notes: notes[c.id] || '', confirmed: c.eta < 0 || confirmed.includes(c.id),
    items: cargoItems(c), services: services(c), history: history(c),
  }));

  const store = (FE.store = {
    calls: seed(), drafts: {},
    get: (id) => store.calls.find((c) => c.id === id),
    // What the object page shows: the draft while editing, otherwise the active call.
    view: (id) => (store.drafts[id] ? store.drafts[id].data : store.get(id)),
    issues: (call, changes = {}) => PORT.issues(call, changes, store.calls),
    reset: () => { store.calls = seed(); store.drafts = {}; },
    log: (call, title, text, kind = 'plan') => call.history.unshift({ at: 0, kind, title, by: 'You', text }),
  });

  // Computed properties, by the names the annotations use.
  FE.check = (call) => {
    const issues = store.issues(call);
    const has = (t) => issues.find((i) => i.type === t);
    if (call.status === 'Departed') return { text: 'Closed', crit: 0, issues };
    if (has('overlap')) return { text: 'Overlap', crit: 1, issues };
    if (has('kind') || has('length')) return { text: "Doesn't fit", crit: 1, issues };
    if (has('tide')) return { text: 'Needs tide', crit: 2, issues };
    return call.confirmed ? { text: 'Confirmed', crit: 3, issues } : { text: 'Not confirmed', crit: 0, issues };
  };
  FE.checkTexts = ['Overlap', "Doesn't fit", 'Needs tide', 'Not confirmed', 'Confirmed', 'Closed'];
  FE.clearance = (call, h) => PORT.berth(call.berth).depth + PORT.tide(h) - call.draft;
  FE.lowest = (call) => {
    let best = { value: Infinity, at: call.eta };
    for (let h = call.eta; h <= call.etd + 0.001; h += 0.25) { const v = FE.clearance(call, h); if (v < best.value) best = { value: v, at: h }; }
    return best;
  };
  // The first stretch, from `from` on, when the tide is high enough to come in.
  FE.tideWindow = (call, from = call.eta) => {
    const need = call.draft + PORT.KEEL - PORT.berth(call.berth).depth;
    if (need <= 0) return { need: 0, start: null, end: null };
    const ok = (h) => PORT.tide(h) >= need;
    let t = from;
    if (ok(t)) { while (ok(t - 0.02) && t > from - 12) t -= 0.02; } else { while (!ok(t) && t < from + 48) t += 0.02; if (!ok(t)) return { need, start: null, end: null, never: true }; }
    let e = t; while (ok(e + 0.02)) e += 0.02;
    return { need, start: t, end: e };
  };
  FE.ready = (call) => ({ ready: call.services.filter((s) => s.state !== 'Requested').length, total: call.services.length });
  FE.value = (call, p) => {
    const meta = FE.props[p];
    if (meta && meta.raw) return call[meta.raw];
    if (p === 'berth.terminal') return PORT.berth(call.berth).terminal;
    if (p === 'berthCheck') return FE.check(call).text;
    if (p === 'berthDepth') return PORT.berth(call.berth).depth;
    if (p === 'stayHours') return call.etd - call.eta;
    if (p === 'tideNeeded') return Math.max(0, call.draft + PORT.KEEL - PORT.berth(call.berth).depth);
    if (p === 'lowestClearance') return FE.lowest(call).value;
    if (p === 'servicesReady') return FE.ready(call).ready;
    return '';
  };
  FE.critFor = (call, p) => (p === 'status_code' ? FE.critOf[call.status] : p === 'berthCheck' ? FE.check(call).crit : p === 'servicesReady' ? (FE.ready(call).ready === FE.ready(call).total ? 3 : 2) : 0);
  // Text for a value, following Common.Text and UI.TextArrangement.
  FE.text = (call, p) => {
    const v = FE.value(call, p);
    const meta = FE.props[p];
    const text = FE.model.text[p];
    if (v === '' || v === null || v === undefined) return '';
    if (text && p === 'berth_ID') {
      const t = PORT.berth(v).terminal;
      return { TextFirst: `${t} (${v})`, TextLast: `${v} (${t})`, TextOnly: t, TextSeparate: v }[text.arrangement];
    }
    if (meta.type === 'time') return FE.fmt.date(v);
    if (meta.type === 'number') return `${FE.fmt.num(v, meta.digits || 0).replace('-', '\u2212')} ${meta.unitPath ? call[meta.unitPath] : meta.unit}`;
    return String(v);
  };
  // How far cargo work has come, from 0 to 1, by the clock.
  FE.progress = (call) => Math.max(0, Math.min(1, (0 - call.eta - 0.75) / (call.etd - call.eta - 1.5)));
  FE.itemState = (call, i) => {
    const total = call.items.reduce((n, x) => n + x.quantity, 0) || 1;
    const before = call.items.slice(0, i).reduce((n, x) => n + x.quantity, 0) / total;
    const share = call.items[i].quantity / total;
    const done = Math.max(0, Math.min(1, (FE.progress(call) - before) / (share || 1)));
    if (call.status === 'Departed' || done >= 1) return { text: 'Handled', crit: 3, done: 1 };
    if (done > 0) return { text: 'In progress', crit: 5, done };
    return { text: 'Planned', crit: 0, done: 0 };
  };
  // First time each fitting berth is free for this call's length of stay.
  FE.freeSlot = (call, berthId, from) => {
    const stay = call.etd - call.eta;
    const others = store.calls.filter((c) => c.id !== call.id && c.berth === berthId && c.status !== 'Departed').sort((a, b) => a.eta - b.eta);
    let start = Math.max(from === undefined ? call.eta : from, 0);
    others.forEach((c) => { if (c.eta < start + stay && start < c.etd) start = c.etd; });
    return start;
  };
})();
