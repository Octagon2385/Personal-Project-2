// The Port of Velmere: one made-up data set that all three pages share.
// Every vessel, company and place here is invented.
// Times are hours from PORT.now. The clock is fixed so the story always lines up.
(() => {
  'use strict';

  const now = new Date(2027, 2, 18, 6, 40); // Thursday 18 March 2027, 06:40 local time

  // depth is metres of water alongside at the lowest tide (chart datum).
  const berths = [
    { id: 'E1', terminal: 'Eastquay', kind: 'Container', length: 400, depth: 15.5, cranes: 4 },
    { id: 'E2', terminal: 'Eastquay', kind: 'Container', length: 380, depth: 15.5, cranes: 4 },
    { id: 'E3', terminal: 'Eastquay', kind: 'Container', length: 300, depth: 13.0, cranes: 2 },
    { id: 'S1', terminal: 'Saltworks', kind: 'Bulk', length: 260, depth: 12.0, cranes: 2 },
    { id: 'S2', terminal: 'Saltworks', kind: 'Bulk', length: 220, depth: 10.5, cranes: 1 },
    { id: 'F1', terminal: 'Ferry Gate', kind: 'Ro-ro', length: 240, depth: 8.5, cranes: 0 },
    { id: 'F2', terminal: 'Ferry Gate', kind: 'Ro-ro', length: 200, depth: 7.5, cranes: 0 },
    { id: 'J1', terminal: 'Long Jetty', kind: 'Tanker', length: 330, depth: 14.0, cranes: 0 },
  ];

  // code is the three-letter harbour code a vessel flies in signal flags.
  const rows = [
    // id, name, code, kind, length, beam, draft, agent, cargo, amount, unit, from, to, berth, eta, etd, status
    ['VM-2401', 'Marrow Light', 'MLT', 'Container', 366, 48, 14.2, 'Osk & Daughters', 'Mixed containers', 3120, 'TEU', 'Carrow Sound', 'Tessaly', 'E1', -19, 5, 'Alongside'],
    ['VM-2402', 'Hollin Bay', 'HBY', 'Ro-ro', 199, 27, 6.4, 'Pell Ferries', 'Cars and trailers', 412, 'vehicles', 'Ister Head', 'Ister Head', 'F1', -15, -9, 'Departed'],
    ['VM-2403', 'Quiet Anna', 'QAN', 'Bulk', 190, 30, 9.8, 'Brandvik Agency', 'Road salt', 28400, 't', 'Skarn', 'Lowmark', 'S2', -30, -4, 'Departed'],
    ['VM-2404', 'Tobias Reed', 'TRD', 'Tanker', 274, 44, 12.9, 'Larch Marine', 'Methanol', 61000, 't', 'Port Amsel', 'Orrin', 'J1', -11, 9, 'Alongside'],
    ['VM-2405', 'Copper Wren', 'CWR', 'Container', 294, 32, 11.6, 'Osk & Daughters', 'Refrigerated fruit', 1840, 'TEU', 'San Belo', 'Carrow Sound', 'E3', -8, 7, 'Alongside'],
    ['VM-2406', 'Ister Maid', 'IMD', 'Ro-ro', 186, 26, 6.1, 'Pell Ferries', 'Freight trailers', 146, 'vehicles', 'Ister Head', 'Ister Head', 'F2', -3, 2, 'Alongside'],
    ['VM-2407', 'Ganymede Rose', 'GRS', 'Bulk', 225, 32, 11.4, 'Brandvik Agency', 'Wheat', 52500, 't', 'Lowmark', 'Dunmere', 'S1', -26, 3, 'Alongside'],
    ['VM-2408', 'Fenna Vos', 'FVS', 'Container', 334, 43, 13.8, 'Larch Marine', 'Mixed containers', 2660, 'TEU', 'Tessaly', 'San Belo', 'E2', -13, 6, 'Alongside'],
    ['VM-2409', 'Hollin Bay', 'HBY', 'Ro-ro', 199, 27, 6.4, 'Pell Ferries', 'Cars and trailers', 388, 'vehicles', 'Ister Head', 'Ister Head', 'F1', 1.5, 7, 'Inbound'],
    ['VM-2410', 'Pilgrim Oak', 'POK', 'Bulk', 182, 29, 9.6, 'Union of Skarn', 'Timber', 21700, 't', 'Skarn', 'Dunmere', 'S2', 0.6, 20, 'Inbound'],
    ['VM-2411', 'Ulla Brandt', 'UBR', 'Bulk', 249, 43, 13.0, 'Brandvik Agency', 'Iron ore', 74200, 't', 'Orrin', 'Skarn', 'S1', 5.5, 31, 'At anchor'],
    ['VM-2412', 'Kestrel Point', 'KPT', 'Container', 347, 45, 14.0, 'Osk & Daughters', 'Mixed containers', 2985, 'TEU', 'Port Amsel', 'Tessaly', 'E2', 8, 26, 'Inbound'],
    ['VM-2413', 'Orla Jayne', 'OJN', 'Container', 299, 40, 12.7, 'Larch Marine', 'Furniture', 1975, 'TEU', 'Dunmere', 'Carrow Sound', 'E2', 21, 37, 'Expected'],
    ['VM-2414', 'Ister Maid', 'IMD', 'Ro-ro', 186, 26, 6.1, 'Pell Ferries', 'Freight trailers', 158, 'vehicles', 'Ister Head', 'Ister Head', 'F2', 13, 18, 'Expected'],
    ['VM-2415', 'Vesper Lane', 'VLN', 'Tanker', 249, 44, 12.2, 'Larch Marine', 'Rapeseed oil', 47800, 't', 'Lowmark', 'Port Amsel', 'J1', 11, 29, 'At anchor'],
    ['VM-2416', 'Juno Halloway', 'JHW', 'Container', 260, 32, 10.9, 'Union of Skarn', 'Machine parts', 1420, 'TEU', 'Skarn', 'San Belo', 'E3', 12, 25, 'Delayed'],
    ['VM-2417', 'Hollin Bay', 'HBY', 'Ro-ro', 199, 27, 6.4, 'Pell Ferries', 'Cars and trailers', 405, 'vehicles', 'Ister Head', 'Ister Head', 'F1', 17, 23, 'Expected'],
    ['VM-2418', 'Zephyr Dahl', 'ZDL', 'Container', 385, 54, 14.9, 'Osk & Daughters', 'Mixed containers', 4210, 'TEU', 'San Belo', 'Port Amsel', 'E1', 10, 38, 'Inbound'],
    ['VM-2419', 'Lark Ascending', 'LAS', 'Bulk', 178, 28, 9.2, 'Brandvik Agency', 'Fertiliser', 19900, 't', 'Dunmere', 'Lowmark', 'S2', 24, 43, 'Expected'],
    ['VM-2420', 'Noor Tide', 'NTD', 'Container', 270, 37, 11.9, 'Larch Marine', 'Textiles', 1610, 'TEU', 'Tessaly', 'Skarn', 'E3', 30, 44, 'Expected'],
    ['VM-2421', 'Ymir Coast', 'YCS', 'Tanker', 183, 32, 10.4, 'Union of Skarn', 'Biodiesel', 33600, 't', 'Skarn', 'Orrin', 'J1', 33, 46, 'Expected'],
    ['VM-2422', 'Ister Maid', 'IMD', 'Ro-ro', 186, 26, 6.1, 'Pell Ferries', 'Freight trailers', 131, 'vehicles', 'Ister Head', 'Ister Head', 'F2', 29, 34, 'Expected'],
    ['VM-2423', 'Dorothea Lunn', 'DLN', 'Bulk', 215, 32, 11.0, 'Osk & Daughters', 'Sea salt', 44100, 't', 'Velmere', 'Tessaly', 'S1', 35, 47, 'Expected'],
    ['VM-2424', 'Xanthe Moor', 'XMR', 'Container', 320, 43, 13.4, 'Brandvik Agency', 'Electronics', 2380, 'TEU', 'Carrow Sound', 'Dunmere', 'E1', 41, 56, 'Expected'],
  ];
  const keys = ['id', 'name', 'code', 'kind', 'length', 'beam', 'draft', 'agent', 'cargo', 'amount',
    'unit', 'from', 'to', 'berth', 'eta', 'etd', 'status'];
  const calls = rows.map((row) => Object.fromEntries(row.map((value, i) => [keys[i], value])));

  const KEEL = 0.5; // metres of water a vessel must keep under its keel

  // Height of tide in metres above chart datum, `h` hours from now. High water is at 5.8 h.
  const tide = (h) => 1.7 + 1.4 * Math.cos(((h - 5.8) / 12.42) * 2 * Math.PI);

  const berth = (id) => berths.find((item) => item.id === id);
  const call = (id) => calls.find((item) => item.id === id);
  const at = (h) => new Date(now.getTime() + h * 3600000);

  // Problems with a call as planned, or as it would be with changes, for example
  // PORT.issues(call, { berth: 'E3', eta: 12, etd: 30 }, otherCalls).
  function issues(subject, changes = {}, others = calls) {
    const plan = { ...subject, ...changes };
    const place = berth(plan.berth);
    if (plan.status === 'Departed') return [];
    const found = [];
    others.forEach((other) => {
      if (other.id !== plan.id && other.berth === plan.berth && other.eta < plan.etd && plan.eta < other.etd) {
        found.push({ type: 'overlap', with: other.id, text: `${plan.berth} is taken by ${other.name} for part of this stay` });
      }
    });
    if (place.kind !== plan.kind) found.push({ type: 'kind', text: `${plan.berth} can't handle ${plan.kind.toLowerCase()} vessels` });
    if (plan.length > place.length) found.push({ type: 'length', text: `${plan.length} m vessel, ${place.length} m berth` });
    const needs = plan.draft + KEEL - place.depth;
    if (needs > 0) found.push({ type: 'tide', needs, text: `Needs ${needs.toFixed(1)} m of tide to float at ${plan.berth}` });
    return found;
  }

  window.PORT = { name: 'Port of Velmere', now, berths, calls, KEEL, tide, berth, call, at, issues };
})();
