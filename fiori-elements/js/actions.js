// The dialogs behind the actions. The list and the object page both use them.
(() => {
  'use strict';
  const FE = window.FE;
  const PORT = window.PORT;
  const { h, icon, fmt, ui, store } = FE;
  const act = (FE.act = {});
  const changed = () => FE.emit('data');

  const names = (ids) => ids.map((id) => store.get(id).name);
  const sentence = (list) => (list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

  // Confirm berth: a bound action, so it runs on one call or on every selected call.
  act.confirm = async (ids) => {
    const open = ids.map(store.get).filter((c) => c.status !== 'Departed' && !c.confirmed);
    const bad = open.filter((c) => store.issues(c).some((i) => i.type !== 'tide'));
    const good = open.filter((c) => !bad.includes(c));
    const facts = (c) => h('li', {}, h('b', {}, c.name), h('span', {}, `${c.berth}, ${fmt.date(c.eta)}`), ui.status(FE.check(c).text, FE.check(c).crit));
    if (!open.length) { ui.toast(ids.length > 1 ? 'These berths are already confirmed' : 'This berth is already confirmed'); return; }
    if (bad.length) {
      const why = bad.map((c) => h('li', {}, h('b', {}, c.name), h('span', {}, store.issues(c).find((i) => i.type !== 'tide').text)));
      const fix = await ui.ask({ title: good.length ? 'Some berths can\u2019t be confirmed' : 'This berth can\u2019t be confirmed', state: 'negative', extra: h('ul', { class: 'plainlist' }, why), ok: good.length ? `Confirm the other ${good.length}` : 'Reassign berth', cancel: 'Close' });
      if (!fix) return;
      if (!good.length) { act.reassign(bad[0].id); return; }
    } else {
      const tide = good.filter((c) => store.issues(c).length);
      const ok = await ui.ask({ title: 'Confirm berth', state: tide.length ? 'critical' : 'info', text: good.length === 1 ? `Tell ${good[0].agent} that the berth is fixed?` : 'Tell the agents that these berths are fixed?', extra: h('ul', { class: 'plainlist' }, good.map(facts)), ok: 'Confirm berth' });
      if (!ok) return;
    }
    good.forEach((c) => { c.confirmed = true; if (store.drafts[c.id]) store.drafts[c.id].data.confirmed = true; store.log(c, `Berth ${c.berth} confirmed`, `Told ${c.agent}`, 'berth'); });
    changed();
    ui.toast(good.length === 1 ? `Berth ${good[0].berth} confirmed for ${good[0].name}` : `${good.length} berths confirmed`);
  };

  // Reassign berth: berth and arrival together, checked while you choose.
  act.reassign = (id, done) => {
    const draft = store.drafts[id];
    const call = store.view(id);
    const stay = call.etd - call.eta;
    const fits = PORT.berths.filter((b) => b.kind === call.kind);
    const slots = Object.fromEntries(fits.map((b) => [b.id, FE.freeSlot(call, b.id)]));
    const clash = store.issues(call).some((i) => i.type === 'overlap');
    // Suggest the berth with the shortest wait that has enough water, starting with the current one.
    const best = fits.filter((b) => call.length <= b.length).sort((a, b) => (slots[a.id] - slots[b.id]) || (a.id === call.berth ? -1 : 1))[0];
    const plan = { berth: clash && best ? best.id : call.berth, eta: clash && best ? slots[best.id] : call.eta };
    const verdict = h('div', { class: 'verdict', 'aria-live': 'polite' });
    const preview = h('div', { class: 'preview' });
    const time = h('input', { class: 'fld__in', type: 'datetime-local', id: 're-time', step: 300, value: fmt.input(plan.eta), oninput: () => { const t = fmt.fromInput(time.value); if (t !== null) { plan.eta = t; draw(); } } });
    const cards = h('div', { class: 'picks', role: 'radiogroup', 'aria-label': 'Berth' });
    let foot;
    const draw = () => {
      const next = { ...call, berth: plan.berth, eta: plan.eta, etd: plan.eta + stay };
      const issues = store.issues(next);
      const past = plan.eta < 0 && call.eta >= 0;
      cards.replaceChildren(...fits.map((b) => {
        const wait = slots[b.id] - call.eta; const short = call.length > b.length;
        return h('button', {
          type: 'button', class: 'pick', role: 'radio', 'aria-checked': String(plan.berth === b.id), tabindex: plan.berth === b.id ? '0' : '-1', 'data-fk': `pick:${b.id}`,
          onclick: () => { plan.berth = b.id; plan.eta = Math.max(slots[b.id], 0); time.value = fmt.input(plan.eta); FE.keepFocus(draw); },
        }, h('b', {}, b.id), h('span', { class: 'pick__t' }, b.terminal, b.id === call.berth ? ', planned now' : ''),
        h('span', { class: 'pick__s' }, `${b.length} m long, ${b.depth.toFixed(1)} m deep`),
        h('span', { class: 'pick__f' }, short ? 'Too short for this vessel' : wait < 0.02 ? 'Free at the planned time' : `Free from ${fmt.weekday(slots[b.id])} ${fmt.time(slots[b.id])}, ${fmt.dur(wait)} later`));
      }));
      const hard = issues.filter((i) => i.type !== 'tide'); const tide = issues.find((i) => i.type === 'tide');
      const state = past || hard.length ? 'negative' : tide ? 'critical' : 'positive';
      const win = FE.tideWindow(next);
      verdict.className = `verdict strip strip--${state}`;
      verdict.replaceChildren(icon(FE.critIcon[state]), h('div', {}, h('b', {}, past ? 'That time has passed' : hard.length ? 'This plan doesn\u2019t work' : tide ? 'Works with enough tide' : 'This plan works'),
        h('p', {}, past ? 'Choose an arrival after the current time.' : hard.length ? hard.map((i) => i.text).join('. ') : tide ? `${tide.text}, for example from ${fmt.time(win.start)} to ${fmt.time(win.end)}.` : `${plan.berth} is free from ${fmt.date(next.eta)} to ${fmt.date(next.etd)}.`)));
      preview.replaceChildren(FE.charts.timeline({ berths: fits, from: Math.min(call.eta, plan.eta) - 16, to: Math.max(call.etd, plan.eta + stay) + 10, ghost: next, focus: id, tide: false, dense: true }));
      if (foot) foot.disabled = past || hard.length > 0 || (plan.berth === call.berth && Math.abs(plan.eta - call.eta) < 0.02);
    };
    cards.addEventListener('keydown', (e) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const all = [...cards.children]; const n = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]; n.focus(); n.click(); });
    draw();
    const dlg = ui.dialog({
      title: `Reassign ${call.name}`, width: 720,
      body: [h('p', { class: 'dim' }, `${call.length} m ${call.kind.toLowerCase()} vessel, ${call.draft.toFixed(1)} m draft, ${fmt.dur(stay)} alongside.`), cards,
        h('div', { class: 'formrow' }, h('label', { for: 're-time' }, 'Arrival'), h('span', { class: 'fld' }, time), h('span', { class: 'dim' }, `The stay keeps its length of ${fmt.dur(stay)}.`)), verdict, preview],
      buttons: [{ label: 'Reassign', kind: 'emph', attrs: { 'data-ok': true }, run: (close) => {
        const from = call.berth; const target = [call, draft && store.get(id)].filter(Boolean);
        if (draft) { Object.assign(call, { berth: plan.berth, eta: plan.eta, etd: plan.eta + stay, confirmed: false }); draft.touched = true; } else {
          target.forEach((c) => Object.assign(c, { services: c.services.map((s) => ({ ...s, planned: s.planned + (plan.eta - c.eta) })) }));
          Object.assign(call, { berth: plan.berth, eta: plan.eta, etd: plan.eta + stay, confirmed: false });
          store.log(call, plan.berth === from ? `New time at ${plan.berth}` : `Moved from ${from} to ${plan.berth}`, `Arrival ${fmt.date(plan.eta)}`, 'berth');
        }
        close(); changed(); if (done) done();
        ui.toast(`${call.name} now planned at ${plan.berth}, ${fmt.date(plan.eta)}`);
      } }, { label: 'Cancel' }],
    });
    foot = dlg.el.querySelector('[data-ok]');
    draw();
    const on = cards.querySelector('[aria-checked="true"]'); if (on) on.focus();
  };

  // Custom action: compare tide windows for the selected calls.
  act.tideCheck = (ids) => {
    const rows = ids.map(store.get).map((c) => ({ c, win: FE.tideWindow(c), low: FE.lowest(c) }));
    ui.dialog({
      title: 'Tide window', width: 640, cls: 'dlg--flush',
      body: h('div', { class: 'tablebox' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Vessel', 'Berth', 'Tide needed', 'High enough'].map((t) => h('th', {}, t)))),
        h('tbody', {}, rows.map(({ c, win, low }) => h('tr', {}, h('td', {}, h('b', {}, c.name)), h('td', {}, c.berth), h('td', {}, win.need > 0 ? fmt.m(win.need) : 'None'),
          h('td', {}, win.need > 0 ? ui.status(`${fmt.weekday(win.start)} ${fmt.time(win.start)} to ${fmt.time(win.end)}`, 2) : ui.status(`Always, ${fmt.m(low.value)} left at the lowest`, 3))))))),
      buttons: [{ label: 'Close', kind: 'emph' }],
    });
  };

  // Custom header action: a message to the agent, filled in from the call.
  act.message = (id) => {
    const call = store.view(id); const a = FE.agents[call.agent]; const issue = store.issues(call)[0];
    const text = `Dear ${a.contact},\n\n${call.name} is planned at berth ${call.berth} from ${fmt.date(call.eta)} to ${fmt.date(call.etd)}.${issue ? `\n\nThere is one open point: ${issue.text.charAt(0).toLowerCase()}${issue.text.slice(1)}. Please tell us which change suits you.` : ''}\n\nPort of Velmere, berth planning`;
    const box = h('textarea', { class: 'fld__in', rows: 9, 'aria-label': 'Message', 'data-autofocus': true }); box.value = text;
    ui.dialog({
      title: 'Message agent', width: 560, body: [h('p', { class: 'dim' }, `To ${a.contact}, ${call.agent}`), h('span', { class: 'fld fld--area' }, box)],
      buttons: [{ label: 'Send', kind: 'emph', run: (close) => { const c = store.get(id); store.log(c, `Message sent to ${a.contact}`, `${box.value.trim().split('\n').filter(Boolean)[1] || ''}`.slice(0, 90), 'mail'); close(); changed(); ui.toast(`Message sent to ${a.contact}`); } }, { label: 'Cancel' }],
    });
  };

  // Share: the standard menu. The subject line is where share.adaptShareMetadata has its effect.
  act.share = (anchor, id) => {
    const call = id && store.get(id); const url = location.href;
    const subject = call && FE.ext.on('share') ? `${call.name} at ${call.berth}, ${fmt.date(call.eta)}` : 'Manage port calls';
    ui.menu(anchor, [
      { icon: 'mail', label: 'Send email', run: () => { const body = url; ui.dialog({ title: 'Send email', width: 520, body: [h('dl', { class: 'facts facts--rows' }, ui.fact('Subject', h('b', { 'data-share-subject': true }, subject)), ui.fact('Text', body))], buttons: [{ label: 'Open mail program', kind: 'emph', run: (close) => { location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; close(); } }, { label: 'Cancel' }] }); } },
      { icon: 'copy', label: 'Copy link', run: () => FE.copy(url, 'Link copied') },
    ], { label: 'Share' });
  };
  FE.copy = (text, done) => {
    const ok = () => ui.toast(done);
    const old = () => { const t = h('textarea', { class: 'sr' }); t.value = text; (document.querySelector('dialog[open]') || document.body).append(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) { ui.toast('Copying is blocked in this browser'); } t.remove(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, old); else old();
  };
  FE.sentence = sentence; FE.names = names;
})();
