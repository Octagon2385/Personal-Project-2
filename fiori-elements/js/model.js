// The annotation model. The screens are drawn from this object, and the CDS and
// XML shown in X-ray are written from the same object, so they can't disagree.
(() => {
  'use strict';
  const FE = window.FE;
  const NS = 'PortService';
  FE.NS = NS;

  // Common.Label and field behaviour for every property of PortCalls.
  FE.props = {
    ID: { label: 'Port call', raw: 'id' },
    vesselName: { label: 'Vessel', raw: 'name' },
    signalCode: { label: 'Signal code', raw: 'code' },
    status_code: { label: 'Status', raw: 'status', element: 'status', crit: 'statusCriticality' },
    kind: { label: 'Vessel kind', raw: 'kind' },
    length: { label: 'Length', raw: 'length', unit: 'm', type: 'number' },
    beam: { label: 'Beam', raw: 'beam', unit: 'm', type: 'number' },
    draft: { label: 'Draft', raw: 'draft', unit: 'm', type: 'number', digits: 1, edit: 'decimal', required: true },
    agent_ID: { label: 'Agent', raw: 'agent', element: 'agent', link: 'agent', edit: 'agent', required: true },
    cargo: { label: 'Cargo', raw: 'cargo', edit: 'text', required: true },
    amount: { label: 'Quantity', raw: 'amount', unitPath: 'unit', type: 'number', edit: 'integer', required: true },
    origin: { label: 'From', raw: 'from', edit: 'text', required: true },
    destination: { label: 'To', raw: 'to', edit: 'text', required: true },
    berth_ID: { label: 'Berth', raw: 'berth', element: 'berth', link: 'berth', edit: 'berth', required: true },
    'berth.terminal': { label: 'Terminal', entity: 'Berths', element: 'terminal' },
    arrival: { label: 'Arrival', raw: 'eta', type: 'time', edit: 'time', required: true },
    departure: { label: 'Departure', raw: 'etd', type: 'time', edit: 'time', required: true },
    stayHours: { label: 'Length of stay', type: 'number', unit: 'h' },
    berthCheck: { label: 'Berth check', crit: 'checkCriticality' },
    berthDepth: { label: 'Depth at berth', type: 'number', unit: 'm', digits: 1 },
    tideNeeded: { label: 'Tide needed', type: 'number', unit: 'm', digits: 1 },
    lowestClearance: { label: 'Lowest water under keel', type: 'number', unit: 'm', digits: 1 },
    servicesReady: { label: 'Services ready' },
    notes: { label: 'Notes', raw: 'notes', edit: 'multiline', wide: true },
  };

  const col = (id, value, imp, extra = {}) => ({ id, value, imp, on: true, ...extra });
  FE.defaults = {
    selectionFields: ['status_code', 'berth.terminal', 'kind', 'agent_ID', 'arrival'],
    filterable: ['status_code', 'berth.terminal', 'kind', 'agent_ID', 'arrival', 'berth_ID', 'berthCheck', 'cargo', 'origin', 'destination'],
    valueList: {
      status_code: { fixed: true, path: 'PortCallStatuses', key: 'code', local: 'status_code', show: [], label: 'Status' },
      'berth.terminal': { fixed: true, path: 'Terminals', key: 'name', local: 'terminal', show: [], label: 'Terminal' },
      kind: { fixed: true, path: 'VesselKinds', key: 'name', local: 'kind', show: [], label: 'Vessel kind' },
      agent_ID: { fixed: false, path: 'Agents', key: 'ID', local: 'agent_ID', show: ['name', 'contact', 'phone'], label: 'Agent' },
      berth_ID: { fixed: false, path: 'Berths', key: 'ID', local: 'berth_ID', show: ['terminal', 'kind', 'length', 'depth'], label: 'Berth' },
      berthCheck: { fixed: true, path: 'BerthChecks', key: 'name', local: 'berthCheck', show: [], label: 'Berth check' },
    },
    text: { berth_ID: { path: 'berth.terminal', arrangement: 'TextLast' }, agent_ID: { path: 'agent.name', arrangement: 'TextOnly' } },
    lineItem: {
      cols: [
        col('vessel', null, 'High', { target: '@UI.FieldGroup#VesselName', label: 'Vessel' }),
        col('status', 'status_code', 'High', { crit: 'statusCriticality', rep: 'WithIcon' }),
        col('check', 'berthCheck', 'High', { crit: 'checkCriticality', rep: 'WithIcon' }),
        col('berth', 'berth_ID', 'High'),
        col('arrival', 'arrival', 'High'),
        col('departure', 'departure', 'Medium'),
        col('agent', 'agent_ID', 'Medium'),
        col('cargo', 'cargo', null),
        col('amount', 'amount', 'Low'),
        col('services', null, 'Low', { target: '@UI.DataPoint#services', label: 'Services' }),
        col('kind', 'kind', null, { on: false }),
        col('length', 'length', null, { on: false }),
        col('draft', 'draft', null, { on: false }),
        col('origin', 'origin', null, { on: false }),
        col('destination', 'destination', null, { on: false }),
      ],
      rowCrit: true,
      actions: { confirmBerth: true, reassignBerth: true },
    },
    presentation: { sort: 'arrival', desc: false, group: null },
    chart: { type: 'Column', dim: 'berth_ID', measure: 'hours', title: 'Time at berth' },
    headerInfo: { typeName: 'Port call', plural: 'Port calls', title: 'vesselName', description: 'ID' },
    identification: { confirmBerth: true, reassignBerth: true },
    headerFacets: [
      { id: 'status', on: true, target: '@UI.DataPoint#status', label: 'Status' },
      { id: 'check', on: true, target: '@UI.DataPoint#check', label: 'Berth check' },
      { id: 'plan', on: true, target: '@UI.FieldGroup#Plan', label: 'Plan' },
      { id: 'services', on: true, target: '@UI.DataPoint#services', label: 'Services' },
      { id: 'keel', on: true, target: 'keelReadings/@UI.Chart#keel', label: 'Water under keel' },
      { id: 'fit', on: false, target: '@UI.Chart#fit', label: 'Fit at the berth' },
    ],
    servicesPoint: { viz: 'Progress', crit: true },
    keelChart: 'Area',
    facets: [
      { id: 'General', on: true, label: 'General information', groups: ['Voyage', 'Vessel', 'Notes'] },
      { id: 'Stay', on: true, label: 'Berth and tide', groups: ['Stay'] },
      { id: 'Cargo', on: true, label: 'Cargo', target: 'cargoItems/@UI.LineItem' },
      { id: 'Services', on: true, label: 'Services', target: 'services/@UI.LineItem' },
    ],
    groups: {
      VesselName: { label: 'Vessel', fields: ['vesselName', 'ID'], options: ['vesselName', 'ID', 'signalCode', 'kind'] },
      Plan: { label: 'Plan', fields: ['berth_ID', 'arrival', 'agent_ID'], options: ['berth_ID', 'arrival', 'departure', 'agent_ID', 'cargo', 'origin'] },
      Voyage: { label: 'Voyage', fields: ['agent_ID', 'cargo', 'amount', 'origin', 'destination'], options: ['agent_ID', 'cargo', 'amount', 'origin', 'destination', 'ID'] },
      Vessel: { label: 'Vessel', fields: ['vesselName', 'kind', 'length', 'beam', 'draft'], options: ['vesselName', 'signalCode', 'kind', 'length', 'beam', 'draft'] },
      Notes: { label: 'Notes', fields: ['notes'], options: ['notes'] },
      Stay: { label: 'Stay', fields: ['berth_ID', 'arrival', 'departure', 'stayHours', 'berthDepth', 'tideNeeded'], options: ['berth_ID', 'berth.terminal', 'arrival', 'departure', 'stayHours', 'berthDepth', 'tideNeeded', 'lowestClearance'] },
    },
    cargoCols: { description: true, location: true, quantity: true, state: true },
    serviceCols: { service: true, provider: true, planned: true, state: true },
  };
  FE.model = FE.clone(FE.defaults);

  // The few pieces annotations are made of.
  const path = (p) => ({ t: 'path', p });
  const prop = (p) => ({ t: 'prop', p });
  const anno = (p) => ({ t: 'anno', p });
  const en = (type, m) => ({ t: 'enum', type, m });
  const note = (text) => ({ t: 'note', text });
  const rec = (type, props, annos) => ({ t: 'rec', type, props, annos: annos || {} });
  const imp = (level) => (level ? { 'UI.Importance': en('UI.ImportanceType', level) } : {});
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));

  // CAP CDS
  const pad = (n) => '    '.repeat(n);
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  function cds(v, d) {
    if (typeof v === 'string') return q(v);
    if (typeof v !== 'object') return String(v);
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every((x) => x.t === 'prop' || typeof x === 'string') && v.length < 2) return `[${v.map((x) => cds(x, 0)).join(', ')}]`;
      return `[\n${v.map((x) => (x.t === 'note' ? `${pad(d + 1)}// ${x.text}` : `${pad(d + 1)}${cds(x, d + 1)},`)).join('\n')}\n${pad(d)}]`;
    }
    if (v.t === 'path' || v.t === 'prop') return v.p;
    if (v.t === 'anno') return q(v.p);
    if (v.t === 'enum') return `#${v.m}`;
    const parts = [];
    if (v.type) parts.push(`$Type: ${q(v.type)}`);
    Object.entries(v.props).forEach(([k, x]) => parts.push(`${k}: ${cds(x, d + 1)}`));
    Object.entries(v.annos).forEach(([k, x]) => parts.push(`@${k}: ${cds(x, d + 1)}`));
    const flat = `{ ${parts.join(', ')} }`;
    if (parts.length <= 2 && flat.length < 66 && !flat.includes('\n')) return flat;
    return `{\n${parts.map((p) => `${pad(d + 1)}${p},`).join('\n')}\n${pad(d)}}`;
  }

  // OData XML
  const xp = (p) => p.replace(/\./g, '/');
  const xe = FE.esc;
  const inline = (v) => {
    if (typeof v === 'string') return `String="${xe(v)}"`;
    if (typeof v === 'boolean') return `Bool="${v}"`;
    if (typeof v === 'number') return `${Number.isInteger(v) ? 'Int' : 'Decimal'}="${v}"`;
    if (v.t === 'path') return `Path="${xp(v.p)}"`;
    if (v.t === 'prop') return `PropertyPath="${xp(v.p)}"`;
    if (v.t === 'anno') return `AnnotationPath="${xe(v.p)}"`;
    if (v.t === 'enum') return `EnumMember="${v.type}/${v.m}"`;
    return null;
  };
  function xml(v, d) {
    if (Array.isArray(v)) return `${pad(d)}<Collection>\n${v.map((x) => xml(x, d + 1)).join('\n')}\n${pad(d)}</Collection>`;
    if (v.t === 'note') return `${pad(d)}<!-- ${xe(v.text)} -->`;
    if (v.t === 'prop') return `${pad(d)}<PropertyPath>${xp(v.p)}</PropertyPath>`;
    if (v.t === 'anno') return `${pad(d)}<AnnotationPath>${xe(v.p)}</AnnotationPath>`;
    if (typeof v === 'string') return `${pad(d)}<String>${xe(v)}</String>`;
    const kids = Object.entries(v.props).map(([k, x]) => {
      const attr = inline(x);
      return attr ? `${pad(d + 1)}<PropertyValue Property="${k}" ${attr}/>` : `${pad(d + 1)}<PropertyValue Property="${k}">\n${xml(x, d + 2)}\n${pad(d + 1)}</PropertyValue>`;
    });
    Object.entries(v.annos).forEach(([k, x]) => kids.push(`${pad(d + 1)}<Annotation Term="${k}" ${inline(x)}/>`));
    return `${pad(d)}<Record${v.type ? ` Type="${v.type}"` : ''}>\n${kids.join('\n')}\n${pad(d)}</Record>`;
  }

  // blocks: [{ on: 'PortCalls', element: 'status', path: 'status_code', items: [{ term, q, value, annos }] }]
  FE.toCds = (blocks) => blocks.map((b) => {
    const depth = b.element ? 2 : 1;
    const items = b.items.flatMap((it) => {
      const name = it.term + (it.q ? ` #${it.q}` : '');
      return [`${pad(depth)}${name}: ${cds(it.value, depth)}`]
        .concat(Object.entries(it.annos || {}).map(([k, v]) => `${pad(depth)}${it.term}.@${k}: ${cds(v, depth)}`));
    }).join(',\n');
    return b.element
      ? `annotate ${NS}.${b.on} with {\n    ${b.element} @(\n${items}\n    );\n};`
      : `annotate ${NS}.${b.on} with @(\n${items}\n);`;
  }).join('\n\n');
  FE.toXml = (blocks) => blocks.map((b) => {
    const items = b.items.map((it) => {
      const open = `    <Annotation Term="${it.term}"${it.q ? ` Qualifier="${it.q}"` : ''}`;
      const attr = Array.isArray(it.value) ? null : inline(it.value);
      if (attr) return `${open} ${attr}/>`;
      const extra = Object.entries(it.annos || {}).map(([k, v]) => `\n        <Annotation Term="${k}" ${inline(v)}/>`).join('');
      return `${open}>\n${xml(it.value, 2)}${extra}\n    </Annotation>`;
    }).join('\n');
    return `<Annotations Target="${NS}.${b.on}${b.element ? `/${b.path || b.element}` : ''}">\n${items}\n</Annotations>`;
  }).join('\n\n');

  // Annotation builders. Each returns blocks for the two writers above.
  const M = () => FE.model;
  const field = (p, extra = {}) => rec('UI.DataField', clean({ Value: path(p), ...extra }));
  const action = (name, label) => rec('UI.DataFieldForAction', { Action: `${NS}.${name}`, Label: label });
  FE.actionLabels = { confirmBerth: 'Confirm berth', reassignBerth: 'Reassign berth' };

  const critValue = (c) => (c.crit === undefined || c.crit === null ? undefined : /Criticality$/.test(c.crit) ? path(c.crit) : en('UI.CriticalityType', c.crit));
  const lineRecord = (c) => (c.target
    ? rec('UI.DataFieldForAnnotation', { Target: anno(c.target), Label: c.label }, imp(c.imp))
    : rec('UI.DataField', clean({
      Value: path(c.value), Label: c.label, Criticality: critValue(c),
      CriticalityRepresentation: c.crit && c.rep ? en('UI.CriticalityRepresentationType', c.rep) : undefined,
    }), imp(c.imp)));

  const B = (FE.build = {});
  const on = (items, entity = 'PortCalls') => [{ on: entity, items }];
  B.selectionFields = () => on([{ term: 'UI.SelectionFields', value: M().selectionFields.map(prop) }]);
  B.lineItem = () => on([{
    term: 'UI.LineItem',
    value: [
      ...Object.entries(M().lineItem.actions).filter(([, v]) => v).map(([k]) => action(k, FE.actionLabels[k])),
      ...M().lineItem.cols.filter((c) => c.on).map(lineRecord),
    ],
    annos: M().lineItem.rowCrit ? { 'UI.Criticality': path('checkCriticality') } : {},
  }]);
  B.column = (id) => {
    const cols = M().lineItem.cols.filter((c) => c.on);
    const i = cols.findIndex((c) => c.id === id);
    if (i < 0) return B.lineItem();
    const list = [lineRecord(cols[i])];
    if (i > 0) list.unshift(note(`${FE.plural(i, 'column')} before this one`));
    if (cols.length - i - 1 > 0) list.push(note(`${FE.plural(cols.length - i - 1, 'column')} after this one`));
    return on([{ term: 'UI.LineItem', value: list }]);
  };
  B.lineActions = () => on([{ term: 'UI.LineItem', value: [...Object.entries(M().lineItem.actions).filter(([, v]) => v).map(([k]) => action(k, FE.actionLabels[k])), note('columns follow')] }]);
  B.valueList = (p) => {
    const def = M().valueList[p];
    const meta = FE.props[p];
    if (!def) return on([{ term: 'Common.Label', value: meta.label }]).map((b) => ({ ...b, element: meta.element || p, path: p }));
    const items = [{ term: 'Common.Label', value: meta.label }];
    const text = M().text[p];
    if (text) items.push({ term: 'Common.Text', value: path(text.path), annos: { 'UI.TextArrangement': en('UI.TextArrangementType', text.arrangement) } });
    if (def.fixed) items.push({ term: 'Common.ValueListWithFixedValues', value: true });
    items.push({ term: 'Common.ValueList', value: rec(null, {
      Label: def.label, CollectionPath: def.path,
      Parameters: [
        rec('Common.ValueListParameterInOut', { LocalDataProperty: prop(def.local), ValueListProperty: def.key }),
        ...def.show.map((s) => rec('Common.ValueListParameterDisplayOnly', { ValueListProperty: s })),
      ],
    }) });
    return [{ on: meta.entity || 'PortCalls', element: meta.element || p, path: p.split('.').pop(), items }];
  };
  B.visualFilter = (p) => {
    const def = M().valueList[p];
    const meta = FE.props[p];
    const q1 = `vf${meta.label.replace(/\s/g, '')}`;
    return [
      { on: meta.entity || 'PortCalls', element: meta.element || p, path: p.split('.').pop(), items: [{ term: 'Common.ValueList', q: q1, value: rec(null, {
        CollectionPath: 'PortCalls', PresentationVariantQualifier: q1,
        Parameters: [rec('Common.ValueListParameterInOut', { LocalDataProperty: prop(def ? def.local : p), ValueListProperty: p.replace('.', '/') })],
      }) }] },
      { on: 'PortCalls', items: [
        { term: 'UI.PresentationVariant', q: q1, value: rec(null, { Visualizations: [anno(`@UI.Chart#${q1}`)] }) },
        { term: 'UI.Chart', q: q1, value: rec(null, {
          ChartType: en('UI.ChartType', p === 'arrival' ? 'Line' : 'Bar'),
          DynamicMeasures: [anno('@Analytics.AggregatedProperty#calls')],
          Dimensions: [prop(p)],
        }) },
      ] },
    ];
  };
  B.presentation = () => {
    const p = M().presentation;
    return on([{ term: 'UI.PresentationVariant', value: rec(null, clean({
      SortOrder: [rec('Common.SortOrderType', { Property: prop(p.sort), Descending: p.desc })],
      GroupBy: p.group ? [prop(p.group)] : undefined,
      Visualizations: [anno('@UI.LineItem'), anno('@UI.Chart')],
    })) }]);
  };
  B.views = () => on([
    { term: 'UI.SelectionVariant', q: 'All', value: rec(null, { Text: 'All calls' }) },
    { term: 'UI.SelectionVariant', q: 'Attention', value: rec(null, { Text: 'Needs attention', SelectOptions: [rec(null, {
      PropertyName: prop('checkCriticality'),
      Ranges: [1, 2].map((n) => rec(null, { Sign: en('UI.SelectionRangeSignType', 'I'), Option: en('UI.SelectionRangeOptionType', 'EQ'), Low: n })),
    })] }) },
  ]);
  FE.measures = {
    hours: { label: 'Hours at berth', agg: 'sum', of: 'stayHours' },
    calls: { label: 'Port calls', agg: 'countdistinct', of: 'ID' },
    longest: { label: 'Longest stay', agg: 'max', of: 'stayHours' },
  };
  B.chart = () => {
    const c = M().chart;
    const m = FE.measures[c.measure];
    return on([
      { term: 'UI.Chart', value: rec(null, {
        Title: c.title, ChartType: en('UI.ChartType', c.type), Dimensions: [prop(c.dim)],
        DynamicMeasures: [anno(`@Analytics.AggregatedProperty#${c.measure}`)],
        MeasureAttributes: [rec(null, { DynamicMeasure: anno(`@Analytics.AggregatedProperty#${c.measure}`), Role: en('UI.ChartMeasureRoleType', 'Axis1') })],
      }) },
      { term: 'Analytics.AggregatedProperty', q: c.measure, value: rec(null, { Name: c.measure, AggregationMethod: m.agg, AggregatableProperty: prop(m.of) }, { 'Common.Label': m.label }) },
    ]);
  };
  B.headerInfo = () => {
    const x = M().headerInfo;
    return on([{ term: 'UI.HeaderInfo', value: rec(null, { TypeName: x.typeName, TypeNamePlural: x.plural, ImageUrl: path('flagImage'), Title: field(x.title), Description: field(x.description) }) }]);
  };
  B.identification = () => on([{ term: 'UI.Identification', value: Object.entries(M().identification).filter(([, v]) => v).map(([k]) => action(k, FE.actionLabels[k])) }]);
  B.headerFacets = () => on([{ term: 'UI.HeaderFacets', value: M().headerFacets.filter((f) => f.on).map((f) => rec('UI.ReferenceFacet', clean({ ID: f.id, Target: anno(f.target), Label: f.target.includes('FieldGroup') ? f.label : undefined }))) }]);
  const point = (value, title, extra = {}) => rec(null, clean({ Value: path(value), Title: title, ...extra }));
  B.headerFacet = (id) => {
    const f = M().headerFacets.find((x) => x.id === id);
    if (id === 'status') return on([{ term: 'UI.DataPoint', q: 'status', value: point('status_code', 'Status', { Criticality: path('statusCriticality') }) }]);
    if (id === 'check') return on([{ term: 'UI.DataPoint', q: 'check', value: point('berthCheck', 'Berth check', { Criticality: path('checkCriticality') }) }]);
    if (id === 'services') return B.servicesPoint();
    if (id === 'plan') return B.group('Plan');
    if (id === 'keel') return [{ on: 'KeelReadings', items: [
      { term: 'UI.Chart', q: 'keel', value: rec(null, {
        Title: f.label, ChartType: en('UI.ChartType', M().keelChart), Dimensions: [prop('time')], Measures: [prop('clearance')],
        MeasureAttributes: [rec(null, { Measure: prop('clearance'), Role: en('UI.ChartMeasureRoleType', 'Axis1'), DataPoint: anno('@UI.DataPoint#keel') })],
      }) },
      { term: 'UI.DataPoint', q: 'keel', value: rec(null, { Value: path('clearance'), TargetValue: path('safeClearance'), CriticalityCalculation: rec(null, {
        ImprovementDirection: en('UI.ImprovementDirectionType', 'Maximize'), ToleranceRangeLowValue: 0.5, DeviationRangeLowValue: 0 }) }) },
    ] }];
    return on([
      { term: 'UI.Chart', q: 'fit', value: rec(null, { Title: f.label, ChartType: en('UI.ChartType', 'Bullet'), Measures: [prop('length')], MeasureAttributes: [rec(null, { Measure: prop('length'), Role: en('UI.ChartMeasureRoleType', 'Axis1'), DataPoint: anno('@UI.DataPoint#fit') })] }) },
      { term: 'UI.DataPoint', q: 'fit', value: rec(null, { Value: path('length'), TargetValue: path('berth.length'), MinimumValue: 0 }) },
    ]);
  };
  B.servicesPoint = () => {
    const s = M().servicesPoint;
    return on([{ term: 'UI.DataPoint', q: 'services', value: point('servicesReady', 'Services', clean({
      TargetValue: path('servicesTotal'), Visualization: s.viz === 'Number' ? undefined : en('UI.VisualizationType', s.viz), Criticality: s.crit ? path('servicesCriticality') : undefined })) }]);
  };
  B.facets = () => on([{ term: 'UI.Facets', value: M().facets.filter((f) => f.on).map(facetRecord) }]);
  const facetRecord = (f) => (f.groups
    ? rec('UI.CollectionFacet', { ID: f.id, Label: f.label, Facets: f.groups.map((g) => rec('UI.ReferenceFacet', { ID: g, Target: anno(`@UI.FieldGroup#${g}`), Label: M().groups[g].label })) })
    : rec('UI.ReferenceFacet', { ID: f.id, Target: anno(f.target), Label: f.label }));
  B.facet = (id) => {
    const list = M().facets.filter((f) => f.on);
    const f = M().facets.find((x) => x.id === id);
    const others = list.length - 1;
    return on([{ term: 'UI.Facets', value: [facetRecord(f), ...(others > 0 ? [note(`${FE.plural(others, 'other section')}`)] : [])] }]);
  };
  B.group = (id) => on([{ term: 'UI.FieldGroup', q: id, value: rec(null, { Data: M().groups[id].fields.map((p) => field(p)) }) }]);
  B.childTable = (id) => (id === 'Cargo'
    ? [{ on: 'CargoItems', items: [{ term: 'UI.LineItem', value: Object.entries(M().cargoCols).filter(([, v]) => v).map(([k]) => (k === 'state' ? field(k, { Criticality: path('stateCriticality') }) : field(k))) }] }]
    : [{ on: 'Services', items: [{ term: 'UI.LineItem', value: [
      ...Object.entries(M().serviceCols).filter(([, v]) => v).map(([k]) => (k === 'state' ? field(k, { Criticality: path('stateCriticality') }) : field(k))),
      rec('UI.DataFieldForAction', { Action: `${NS}.confirmService`, Label: 'Confirm', Inline: true }),
    ] }] }]);
  B.quickView = (what) => (what === 'agent'
    ? [{ on: 'Agents', items: [{ term: 'Communication.Contact', value: rec(null, { fn: path('contact'), org: path('name'), tel: [rec(null, { type: en('Communication.PhoneType', 'work'), uri: path('phone') })], email: [rec(null, { type: en('Communication.ContactInformationType', 'work'), address: path('email') })] }) }] }]
    : [{ on: 'PortCalls', element: 'berth', path: 'berth_ID', items: [{ term: 'Common.SemanticObject', value: 'Berth' }] }, { on: 'Berths', items: [
      { term: 'UI.QuickViewFacets', value: [rec('UI.ReferenceFacet', { Target: anno('@UI.FieldGroup#BerthFacts'), Label: 'Berth' })] },
      { term: 'UI.FieldGroup', q: 'BerthFacts', value: rec(null, { Data: ['terminal', 'kind', 'length', 'depth', 'cranes'].map((p) => field(p)) }) },
    ] }]);
  B.sideEffects = () => on([{ term: 'Common.SideEffects', q: 'berthChange', value: rec(null, {
    SourceProperties: ['berth_ID', 'arrival', 'departure', 'draft'].map(prop),
    TargetProperties: ['berthCheck', 'checkCriticality', 'tideNeeded', 'lowestClearance'],
  }) }]);
})();
