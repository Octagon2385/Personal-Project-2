// Controls: buttons, menus, popovers, dialogs, toasts and fields.
(() => {
  'use strict';
  const FE = window.FE;
  const { h, icon, uid } = FE;
  const ui = (FE.ui = {});

  ui.btn = (label, onclick, { kind = '', iconName, title, disabled, fk, attrs = {} } = {}) => h('button', {
    type: 'button', class: `btn ${kind ? `btn--${kind}` : ''} ${label ? '' : 'btn--icon'}`, onclick, disabled, title: title || null,
    'aria-label': label ? null : title, 'data-fk': fk || null, ...attrs,
  }, iconName && icon(iconName), label && h('span', {}, label));

  ui.status = (text, crit, { showIcon = true, big } = {}) => {
    const name = FE.critName[crit] || 'neutral';
    return h('span', { class: `status status--${name}${big ? ' status--big' : ''}` }, showIcon && icon(FE.critIcon[name]), h('span', {}, text));
  };

  // Popovers use the browser's own popover layer: Escape and a click outside close them.
  const recent = new WeakMap();
  ui.popover = (anchor, content, { label, cls = '', width, onclose, focus = true, align = 'start', role = 'dialog' } = {}) => {
    if (recent.get(anchor) > performance.now() - 250) return null;
    const pop = h('div', { class: `pop ${cls}`, popover: 'auto', role, 'aria-label': label || null }, content);
    if (width) pop.style.width = `min(${width}px, calc(100vw - 16px))`;
    (anchor.closest('dialog') || document.body).append(pop);
    const place = () => {
      if (!anchor.isConnected) return;
      const a = anchor.getBoundingClientRect();
      const p = pop.getBoundingClientRect();
      const gap = 6;
      const left = align === 'end' ? a.right - p.width : align === 'center' ? a.left + a.width / 2 - p.width / 2 : a.left;
      pop.style.left = `${Math.max(8, Math.min(left, innerWidth - p.width - 8))}px`;
      const below = innerHeight - a.bottom - gap;
      const under = below >= p.height || below >= a.top;
      pop.style.maxHeight = `${Math.max(160, (under ? below : a.top) - 14)}px`;
      const height = pop.getBoundingClientRect().height;
      pop.style.top = `${under ? a.bottom + gap : Math.max(8, a.top - gap - height)}px`;
    };
    const close = () => { if (pop.isConnected) { try { pop.hidePopover(); } catch (e) { pop.remove(); } } };
    pop.addEventListener('toggle', (e) => {
      if (e.newState !== 'closed') return;
      const inside = pop.contains(document.activeElement) || document.activeElement === document.body;
      recent.set(anchor, performance.now());
      anchor.setAttribute('aria-expanded', 'false');
      removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
      pop.remove();
      if (inside && anchor.isConnected && anchor.focus) anchor.focus({ preventScroll: true });
      if (onclose) onclose();
    });
    pop.showPopover();
    anchor.setAttribute('aria-expanded', 'true');
    place();
    addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    if (focus) {
      const first = pop.querySelector('[autofocus], input, button, a[href], [tabindex="0"]');
      if (first) first.focus({ preventScroll: true });
    }
    return { el: pop, close, place };
  };

  const arrows = (root, selector) => root.addEventListener('keydown', (e) => {
    const list = [...root.querySelectorAll(selector)].filter((x) => !x.disabled && x.offsetParent !== null);
    const at = list.indexOf(document.activeElement);
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (go === undefined || !list.length) return;
    e.preventDefault();
    list[(go + list.length) % list.length].focus();
  });
  ui.arrows = arrows;

  ui.menu = (anchor, items, { label, align = 'end' } = {}) => {
    let ref;
    const list = h('div', { class: 'menu', role: 'menu', 'aria-label': label || null }, items.filter(Boolean).map((it) => {
      if (it.divider) return h('div', { class: 'menu__line', role: 'separator' });
      if (it.heading) return h('div', { class: 'menu__head' }, it.heading);
      const role = it.checked === undefined ? 'menuitem' : 'menuitemradio';
      const body = [h('span', { class: 'menu__ic' }, it.checked ? icon('check') : it.icon ? icon(it.icon) : null), h('span', {}, it.label)];
      if (it.href) return h('a', { class: 'menu__item', role, href: it.href, tabindex: '-1', onclick: () => ref.close() }, body);
      return h('button', {
        type: 'button', class: 'menu__item', role, 'aria-checked': it.checked === undefined ? null : String(it.checked), disabled: it.disabled, tabindex: '-1',
        onclick: () => { ref.close(); it.run(); },
      }, body);
    }));
    arrows(list, '.menu__item');
    ref = ui.popover(anchor, list, { cls: 'pop--menu', label, align, focus: false, role: 'presentation' });
    if (ref) { const first = list.querySelector('.menu__item:not(:disabled)'); if (first) first.focus({ preventScroll: true }); }
    return ref;
  };

  // Dialogs use the native dialog element, which keeps focus inside and makes the rest inert.
  ui.dialog = ({ title, body, buttons = [], width = 480, state, cls = '', onclose, describedby }) => {
    const id = uid('dlg');
    const back = document.activeElement;
    const backKey = back && back.dataset ? back.dataset.fk : null;
    const el = h('dialog', { class: `dlg ${cls}`, 'aria-labelledby': id, 'aria-describedby': describedby || null });
    el.style.setProperty('--dlg-w', `${width}px`);
    let result = null;
    const close = (value) => { result = value === undefined ? null : value; el.close(); };
    FE.add(el, [
      h('header', { class: 'dlg__head' }, state && h('span', { class: `status--${state}` }, icon(FE.critIcon[state])), h('h2', { id }, title)),
      h('div', { class: 'dlg__body' }, body),
      h('footer', { class: 'dlg__foot' }, buttons.map((b) => ui.btn(b.label, () => (b.run ? b.run(close) : close(b.value)), { kind: b.kind, disabled: b.disabled, attrs: b.attrs }))),
    ]);
    el.addEventListener('close', () => {
      el.remove();
      const target = backKey ? document.querySelector(`[data-fk="${CSS.escape(backKey)}"]`) : back;
      if (target && target.isConnected && target !== document.body) target.focus({ preventScroll: true });
      if (onclose) onclose(result);
    });
    document.body.append(el);
    el.showModal();
    const auto = el.querySelector('[data-autofocus]') || el.querySelector('.dlg__body input, .dlg__body textarea, .dlg__body select') || el.querySelector('.dlg__foot .btn--emph') || el.querySelector('button');
    if (auto) auto.focus({ preventScroll: true });
    return { el, close };
  };
  ui.ask = ({ title, text, ok = 'OK', cancel = 'Cancel', state = 'critical', kind = 'emph', extra }) => new Promise((resolve) => {
    ui.dialog({
      title, state, width: 440, body: [text && h('p', {}, text), extra],
      buttons: [{ label: ok, kind, value: true }, cancel && { label: cancel, value: false }].filter(Boolean),
      onclose: (v) => resolve(!!v),
    });
  });

  let toastEl; let toastTimer;
  ui.toast = (text) => {
    if (!toastEl) { toastEl = h('div', { class: 'toast', popover: 'manual', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
    clearTimeout(toastTimer);
    const host = document.querySelector('dialog[open]') || document.body;
    if (toastEl.parentElement !== host) host.append(toastEl);
    try { toastEl.hidePopover(); } catch (e) { /* not open */ }
    toastEl.textContent = text;
    toastEl.showPopover();
    toastTimer = setTimeout(() => { try { toastEl.hidePopover(); } catch (e) { /* already closed */ } if (toastEl.parentElement !== document.body) document.body.append(toastEl); }, 3600);
  };

  ui.switch = (label, checked, onchange, { fk, hideLabel, cls = '' } = {}) => {
    const input = h('input', { type: 'checkbox', role: 'switch', class: 'sw__in', checked, 'data-fk': fk || null, 'aria-label': hideLabel ? label : null, onchange: () => onchange(input.checked) });
    return h('label', { class: `sw ${cls}` }, input, h('span', { class: 'sw__track' }), !hideLabel && h('span', { class: 'sw__text' }, label));
  };
  ui.segmented = (label, options, value, onpick, { fk } = {}) => {
    const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, options.map((o) => h('button', {
      type: 'button', class: 'seg__b', role: 'radio', 'aria-checked': String(o.value === value), tabindex: o.value === value ? '0' : '-1',
      title: o.icon ? o.label : null, 'aria-label': o.icon && !o.text ? o.label : null, 'data-fk': fk ? `${fk}:${o.value}` : null,
      onclick: () => onpick(o.value),
    }, o.icon && icon(o.icon), (!o.icon || o.text) && h('span', {}, o.text || o.label))));
    group.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = options.findIndex((o) => o.value === value);
      const next = options[(i + step + options.length) % options.length];
      const target = [...group.children][options.indexOf(next)];
      target.focus(); target.click();
    });
    return group;
  };
  ui.select = (label, options, value, onchange, { fk, hideLabel, id } = {}) => {
    const sel = h('select', { class: 'fld__in', 'aria-label': hideLabel ? label : null, 'data-fk': fk || null, id: id || null, onchange: () => onchange(sel.value) },
      options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
    return h('span', { class: 'fld fld--sel' }, sel, icon('down'));
  };

  // A field with several values: tokens, typing to narrow the list, and a checkbox list.
  ui.multi = ({ label, options, value, onchange, fk, help, id }) => {
    const text = (k) => (options.find((o) => o.key === k) || { text: k }).text;
    let ref = null; let list = null;
    const input = h('input', {
      class: 'fld__in', type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-haspopup': 'listbox', autocomplete: 'off', id: id || null,
      'aria-label': label, 'data-fk': fk, placeholder: value.length ? '' : 'All',
      oninput: () => open(input.value), onclick: () => open(input.value),
      onkeydown: (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); open(input.value); const first = list && list.querySelector('.opt'); if (first) first.focus(); }
        if (e.key === 'Backspace' && !input.value && value.length) onchange(value.slice(0, -1));
        if (e.key === 'Enter' && input.value) { const hit = options.find((o) => o.text.toLowerCase().startsWith(input.value.toLowerCase())); if (hit) { if (ref) ref.close(); input.value = ''; onchange(toggle(hit.key)); } }
        if (e.key === 'F4' && help) { e.preventDefault(); help(); }
      },
    });
    const toggle = (k) => (value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
    const draw = (filter) => {
      const rows = options.filter((o) => o.text.toLowerCase().includes((filter || '').toLowerCase()));
      list.replaceChildren(...rows.map((o) => h('button', {
        type: 'button', class: 'opt', role: 'option', 'aria-selected': String(value.includes(o.key)), tabindex: '-1', 'data-key': o.key,
        onclick: () => { value = toggle(o.key); onchange(value); const b = list.querySelector(`[data-key="${CSS.escape(o.key)}"]`); if (b) b.setAttribute('aria-selected', String(value.includes(o.key))); },
      }, h('span', { class: 'box' }, icon('check')), h('span', { class: 'opt__t' }, o.text), o.info && h('span', { class: 'opt__i' }, o.info))));
      if (!rows.length) list.append(h('p', { class: 'pop__empty' }, 'No match'));
    };
    const open = (filter) => {
      if (!ref) {
        list = h('div', { class: 'opts', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': label });
        arrows(list, '.opt');
        draw(filter);
        const anchor = document.querySelector(`[data-fk="${CSS.escape(fk)}"]`) || input;
        ref = ui.popover(anchor.closest('.fld'), list, { cls: 'pop--list', width: Math.max(240, anchor.closest('.fld').offsetWidth), focus: false, role: 'presentation', onclose: () => { ref = null; } });
      } else draw(filter);
    };
    const shown = value.slice(0, 1);
    return h('span', { class: `fld fld--multi${value.length ? ' has-value' : ''}` },
      shown.map((k) => h('span', { class: 'token' }, h('span', { class: 'token__t' }, text(k)), h('button', { type: 'button', class: 'token__x', 'aria-label': `Remove ${text(k)}`, onclick: () => onchange(value.filter((x) => x !== k)) }, icon('close')))),
      value.length > 1 && h('button', { type: 'button', class: 'token token--more', onclick: () => open('') }, `${value.length - 1} more`),
      input,
      h('button', { type: 'button', class: 'fld__b', tabindex: '-1', 'aria-label': help ? `Open value help for ${label}` : `Show options for ${label}`, onclick: () => (help ? help() : open('')) }, icon(help ? 'valuehelp' : 'down')));
  };

  // Value help: the dialog an input opens when Common.ValueList has no fixed values.
  ui.valueHelp = ({ title, columns, rows, value, multi, onpick }) => {
    let picked = [].concat(value || []);
    let filter = '';
    const body = h('tbody');
    const chosen = h('p', { class: 'vh__sel', 'aria-live': 'polite' });
    const draw = () => {
      const list = rows.filter((r) => columns.some((c) => String(r[c.key]).toLowerCase().includes(filter.toLowerCase())));
      body.replaceChildren(...list.map((r) => {
        const on = picked.includes(r.key);
        const tr = h('tr', { class: 'row', tabindex: '0', 'aria-selected': String(on), onclick: () => pick(r.key), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(r.key); } } },
          multi && h('td', { class: 'c-sel' }, h('span', { class: `box${on ? ' on' : ''}` }, icon('check'))),
          columns.map((c) => h('td', { class: c.num ? 'num' : '' }, r[c.key])));
        return tr;
      }));
      if (!list.length) body.append(h('tr', {}, h('td', { colspan: columns.length + 1, class: 'nodata' }, 'Nothing matches this search.')));
      chosen.textContent = multi ? `${FE.plural(picked.length, 'item')} selected` : '';
    };
    const pick = (key) => {
      if (!multi) { onpick(key); dlg.close(); return; }
      const at = [...body.children].indexOf(document.activeElement);
      picked = picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key];
      draw();
      if (at >= 0 && body.children[at]) body.children[at].focus();
    };
    const search = h('input', { class: 'fld__in', type: 'search', 'aria-label': `Search ${title.toLowerCase()}`, placeholder: 'Search', 'data-autofocus': true, oninput: () => { filter = search.value; draw(); } });
    const dlg = ui.dialog({
      title, width: 620, cls: 'dlg--flush',
      body: [h('div', { class: 'vh__bar' }, h('span', { class: 'fld' }, search, icon('search'))), h('div', { class: 'vh__wrap' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, multi && h('th', { class: 'c-sel' }, h('span', { class: 'sr' }, 'Selected')), columns.map((c) => h('th', { class: c.num ? 'num' : '' }, c.label)))), body)), chosen],
      buttons: multi ? [{ label: 'OK', kind: 'emph', run: (close) => { onpick(picked); close(); } }, { label: 'Cancel' }] : [{ label: 'Cancel' }],
    });
    draw();
  };
  ui.agentRows = () => Object.entries(FE.agents).map(([key, a]) => ({ key, name: key, contact: a.contact, phone: a.phone }));
  ui.berthRows = () => window.PORT.berths.map((b) => ({ key: b.id, id: b.id, terminal: b.terminal, kind: b.kind, length: `${b.length} m`, depth: `${b.depth.toFixed(1)} m` }));
  const all = {
    agent: { title: 'Agent', rows: ui.agentRows, columns: [{ key: 'name', label: 'Agent' }, { key: 'contact', label: 'Contact' }, { key: 'phone', label: 'Phone' }] },
    berth: { title: 'Berth', rows: ui.berthRows, columns: [{ key: 'id', label: 'Berth' }, { key: 'terminal', label: 'Terminal' }, { key: 'kind', label: 'Vessel kind' }, { key: 'length', label: 'Length', num: true }, { key: 'depth', label: 'Depth', num: true }] },
  };
  ui.helpFor = (what, { value, multi, onpick }) => ui.valueHelp({ title: all[what].title, columns: all[what].columns, rows: all[what].rows(), value, multi, onpick });

  // Actions that don't fit move into a menu at the end of the bar.
  ui.overflow = (bar) => {
    const more = ui.btn('', () => ui.menu(more, hidden().map((b) => ({ label: b.dataset.short || b.textContent.trim() || b.getAttribute('aria-label') || b.title, disabled: b.disabled, run: () => b.click() })), { label: 'More actions' }), { iconName: 'more', title: 'More actions', kind: 'ghost', attrs: { class: 'btn btn--ghost btn--icon bar__more', 'aria-haspopup': 'menu' } });
    bar.append(more);
    const hidden = () => [...bar.querySelectorAll('.is-over')].flatMap((x) => (x.matches('button') ? [x] : [...x.querySelectorAll('button')]));
    const fit = () => {
      const items = [...bar.children].filter((x) => x !== more);
      items.forEach((x) => x.classList.remove('is-over'));
      more.hidden = true;
      if (!bar.clientWidth) return;
      const can = items.filter((x) => !x.hasAttribute('data-keep') && x.offsetParent !== null).sort((a, b) => (Number(b.dataset.prio || 5) - Number(a.dataset.prio || 5)) || items.indexOf(b) - items.indexOf(a));
      while (bar.scrollWidth > bar.clientWidth + 1 && can.length) { can.shift().classList.add('is-over'); more.hidden = false; }
      if (!hidden().length) more.hidden = true;
    };
    const watch = new ResizeObserver(fit);
    watch.observe(bar);
    bar.refit = fit;
    return bar;
  };

  // One tooltip for every chart.
  let tip;
  ui.tip = (x, y, lines) => {
    if (!tip) { tip = h('div', { class: 'tip', 'aria-hidden': 'true' }); document.body.append(tip); }
    if (!lines) { tip.classList.remove('on'); return; }
    tip.replaceChildren(...lines.map((l, i) => h('div', { class: i ? 'tip__s' : 'tip__v' }, l)));
    tip.classList.add('on');
    const r = tip.getBoundingClientRect();
    tip.style.transform = `translate(${Math.max(8, Math.min(x - r.width / 2, innerWidth - r.width - 8))}px, ${y - r.height - 12 < 8 ? y + 16 : y - r.height - 12}px)`;
  };
  ui.withTip = (el, lines) => {
    const show = (e) => { const r = el.getBoundingClientRect(); ui.tip(e.clientX || r.left + r.width / 2, e.clientY || r.top, typeof lines === 'function' ? lines() : lines); };
    el.addEventListener('pointermove', show); el.addEventListener('focus', show);
    el.addEventListener('pointerleave', () => ui.tip()); el.addEventListener('blur', () => ui.tip());
    return el;
  };

  ui.fact = (label, value) => h('div', { class: 'fact' }, h('dt', {}, label), h('dd', {}, value));

  // Quick views: what a link on a berth or an agent opens.
  ui.link = (text, onclick, extra = {}) => h('button', { type: 'button', class: 'link', onclick: (e) => { e.stopPropagation(); onclick(e.currentTarget); }, ...extra }, text);
  ui.quickView = (what, key, anchor, call) => {
    let content;
    if (what === 'agent') {
      const a = FE.agents[key];
      content = h('div', { class: 'qv' }, h('div', { class: 'qv__top' }, h('span', { class: 'qv__av', 'aria-hidden': 'true' }, a.contact.split(' ').map((x) => x[0]).join('')), h('div', {}, h('h3', {}, a.contact), h('p', {}, a.role))),
        h('dl', { class: 'facts' }, ui.fact('Company', key), ui.fact('Phone', h('a', { class: 'link', href: `tel:${a.phone.replace(/\s/g, '')}` }, a.phone)), ui.fact('Email', h('a', { class: 'link', href: `mailto:${a.email}` }, a.email)), ui.fact('Office', a.office)));
    } else {
      const b = window.PORT.berth(key);
      const next = FE.store.calls.filter((c) => c.berth === key && c.status !== 'Departed').sort((x, y) => x.eta - y.eta).slice(0, 4);
      content = h('div', { class: 'qv' }, h('div', { class: 'qv__top' }, h('span', { class: 'qv__av qv__av--berth', 'aria-hidden': 'true' }, b.id), h('div', {}, h('h3', {}, `Berth ${b.id}`), h('p', {}, b.terminal))),
        h('dl', { class: 'facts' }, ui.fact('Handles', b.kind), ui.fact('Length', `${b.length} m`), ui.fact('Depth', FE.fmt.m(b.depth)), ui.fact('Cranes', b.cranes || 'None')),
        h('h4', {}, 'Planned here'),
        h('ul', { class: 'qv__list' }, next.map((c) => h('li', {}, h('a', { class: 'link', href: `#${c.id}`, onclick: () => ref && ref.close() }, c.name), h('span', {}, `${FE.fmt.weekday(c.eta)} ${FE.fmt.time(c.eta)} to ${FE.fmt.weekday(c.etd)} ${FE.fmt.time(c.etd)}`)))),
        // The link list is where intentBasedNavigation.adaptNavigationTargets has its effect.
        FE.ext && FE.ext.on('navTargets') && call && h('p', { class: 'qv__more', 'data-ext': 'navTargets' }, h('a', { class: 'link', href: `../freestyle/index.html#${call}` }, 'Show in Harbour Live')));
    }
    const ref = ui.popover(anchor, content, { width: 340, label: what === 'agent' ? `Contact at ${key}` : `Berth ${key}` });
  };
})();
