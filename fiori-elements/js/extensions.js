// Every extension in the app: what it is, where it lives, its code and its documentation.
// The screens ask FE.ext.on(id) before they draw one, so switching it off really removes it.
(() => {
  'use strict';
  const FE = window.FE;
  const DOCS = 'https://github.com/SAP-docs/sapui5/blob/main/docs/06_SAP_Fiori_Elements/';
  const EXPLORER = 'https://ui5.sap.com/test-resources/sap/fe/core/fpmExplorer/index.html#/';
  const API = 'https://ui5.sap.com/#/api/';
  FE.DOCS = DOCS; FE.EXPLORER = EXPLORER;

  // JSON with short objects kept on one line.
  const json = (v, d = 0) => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    const list = Array.isArray(v);
    const flat = list ? `[${v.map((x) => json(x)).join(', ')}]` : `{ ${Object.entries(v).map(([k, x]) => `"${k}": ${json(x)}`).join(', ')} }`;
    if (flat.length < 46 && !flat.includes('\n')) return flat;
    const pad = '  '.repeat(d + 1);
    const body = list ? v.map((x) => pad + json(x, d + 1)) : Object.entries(v).map(([k, x]) => `${pad}"${k}": ${json(x, d + 1)}`);
    return `${list ? '[' : '{'}\n${body.join(',\n')}\n${'  '.repeat(d)}${list ? ']' : '}'}`;
  };
  const LIST = 'sap.ui5 / routing / targets / PortCallsList / options / settings';
  const OBJECT = 'sap.ui5 / routing / targets / PortCallObjectPage / options / settings';
  const lr = (settings) => ({ name: 'manifest.json', lang: 'json', path: LIST, code: json(settings) });
  const op = (settings) => ({ name: 'manifest.json', lang: 'json', path: OBJECT, code: json(settings) });
  const hookup = (which) => ({ name: 'manifest.json', lang: 'json', path: 'sap.ui5 / extends / extensions', code: json({ 'sap.ui.controllerExtensions': { [`sap.fe.templates.${which}.${which}Controller`]: { controllerName: `velmere.portcalls.ext.controller.${which}` } } }) });
  const T = 'velmere.portcalls.ext.fragment.';
  const LINE = '@com.sap.vocabularies.UI.v1.LineItem';
  const FIELDS = '@com.sap.vocabularies.UI.v1.SelectionFields';

  const indent = (text, n) => text.trim().split('\n').map((l) => (l ? '    '.repeat(n) + l : l)).join('\n');
  const frag = (name, body, ns = '') => ({ name: `${name}.fragment.xml`, lang: 'xml', own: true, code: `<core:FragmentDefinition
    xmlns="sap.m"
    xmlns:core="sap.ui.core"${ns ? `\n    ${ns.split(' ').join('\n    ')}` : ''}>
${indent(body, 1)}
</core:FragmentDefinition>` });
  const MACROS = 'xmlns:macros="sap.fe.macros"';
  const ctl = (which, body, deps = []) => ({ name: `${which}.controller.js`, lang: 'js', own: true, code: `sap.ui.define([
    ${['sap/ui/core/mvc/ControllerExtension', ...deps].map((x) => `"${x}"`).join(',\n    ')}
], function (${['ControllerExtension', ...deps.map((x) => x.split('/').pop())].join(', ')}) {
    "use strict";
    return ControllerExtension.extend("velmere.portcalls.ext.controller.${which}", {
${indent(body, 2)}
    });
});` });
  const mod = (name, body, deps = []) => ({ name: `${name}.js`, lang: 'js', own: true, code: `sap.ui.define([${deps.map((x) => `"${x}"`).join(', ')}], function (${deps.map((x) => x.split('/').pop()).join(', ')}) {
    "use strict";
    return {
${indent(body, 2)}
    };
});` });
  const doc = (label, slug) => ({ label, url: `${DOCS}${slug}.md` });
  const live = (path) => ({ label: 'Live sample in the FPM explorer', url: EXPLORER + path });
  const api = (name) => ({ label: `API reference: ${name.split('.').pop()}`, url: API + name });

  const list = [];
  const add = (group, id, name, point, text, files, docs, more = {}) => list.push({ group, id, name, point, text, files, docs, on: true, ...more });

  // List report ---------------------------------------------------------------
  add('list', 'kpi', 'Key figures in the page title', 'keyPerformanceIndicators',
    'Three counts next to the title. Press one to filter the list by it.',
    [lr({ keyPerformanceIndicators: { conflicts: { template: `${T}KpiConflicts` }, waiting: { template: `${T}KpiWaiting` }, quay: { template: `${T}KpiQuay` } } }),
      frag('KpiConflicts', `
<macros:KPITag
    id="kpiConflicts"
    text="Berth conflicts"
    number="{kpi>/conflicts}"
    status="Error"
    showIcon="true"
    press=".extension.velmere.portcalls.ext.controller.ListReport.onConflictsPress" />`, MACROS),
      ctl('ListReport', `
onConflictsPress: function () {
    const api = this.base.getExtensionAPI();
    api.setFilterValues("berthCheck", "EQ", "Overlap");
    api.setSelectedTab("All");
}`)],
    [doc('Creating key performance indicators', 'creating-key-performance-indicators-8874399'), doc('The KPITag building block', 'the-kpitag-building-block-a256bff'), live('topic/floorplanListReport/customKPI')], { blocks: ['KPITag'] });
  add('list', 'lrHeader', 'Tide strip above the filter bar', 'content.header.customHeader',
    "The next 24 hours of tide, with a flag at each arrival. When the header is collapsed, one line of text takes its place.",
    [lr({ content: { header: { customHeader: { expandedHeaderFragment: `${T}TideStrip`, collapsedHeaderFragment: `${T}TideLine` } } } }),
      frag('TideStrip', `
<VBox width="100%">
    <Title text="Tide and arrivals, next 24 hours" level="H3" />
    <chart:TideStrip
        id="tideStrip"
        hours="24"
        arrivals="{/PortCalls}"
        arrivalPress="velmere.portcalls.ext.TideStrip.open" />
</VBox>`, 'xmlns:chart="velmere.portcalls.control"'),
      frag('TideLine', '<ObjectStatus title="Tide" text="{tide>/now}" icon="sap-icon://trend-up" />')],
    [doc('Extension point for the list report header', 'extension-point-for-list-report-page-header-1ab83e6'), live('topic/floorplanListReport/customHeaderListReport')]);
  add('list', 'filterTide', 'Filter with a slider', 'SelectionFields.filterFields',
    'Annotations can only filter with values, ranges and dates. This slider keeps calls with no more than the chosen water under the keel.',
    [lr({ controlConfiguration: { [FIELDS]: { filterFields: { lowestClearance: { label: 'Water under keel, at most', template: `${T}ClearanceFilter`, availability: 'Default', position: { placement: 'After', anchor: 'arrival' } } } } } }),
      frag('ClearanceFilter', `
<Slider
    id="clearanceFilter"
    core:require="{ Value: 'sap/fe/macros/filter/type/Value' }"
    min="0" max="6" step="0.5"
    showAdvancedTooltip="true"
    value="{
        path: 'filterValues>',
        type: 'Value',
        formatOptions: { operator: 'LE' }
    }" />`)],
    [doc('Adding custom fields to the filter bar', 'adding-custom-fields-to-the-filter-bar-5fb9f57'), live('buildingBlocks/filterBar/filterBarCustom')]);
  add('list', 'colFlags', 'Column with signal flags', 'LineItem.columns',
    'Draws the code each vessel flies. No annotation can draw a flag.',
    [lr({ controlConfiguration: { [LINE]: { columns: { signalFlags: { header: 'Flags', width: '6rem', importance: 'High', template: `${T}SignalFlags`, properties: ['signalCode'], position: { placement: 'Before', anchor: 'DataFieldForAnnotation::FieldGroup::VesselName' } } } } } }),
      frag('SignalFlags', `
<HBox class="hoist">
    <core:Icon
        src="{= 'velmere-flags://' + \${signalCode}.charAt(0) }"
        alt="Signal code {signalCode}" />
    <core:Icon src="{= 'velmere-flags://' + \${signalCode}.charAt(1) }" decorative="true" />
    <core:Icon src="{= 'velmere-flags://' + \${signalCode}.charAt(2) }" decorative="true" />
</HBox>`)],
    [doc('Adding custom columns to tables', 'adding-custom-columns-to-tables-b0e65da'), live('buildingBlocks/table/customColumn')]);
  add('list', 'colTide', 'Column with the stay over the tide', 'LineItem.columns',
    'One bar per call on a 72-hour strip, over the curve of the tide. Red marks the hours when two vessels share a berth.',
    [lr({ controlConfiguration: { [LINE]: { columns: { stayStrip: { header: 'Stay and tide', width: '11rem', importance: 'Medium', template: `${T}StayStrip`, properties: ['arrival', 'departure', 'draft'], position: { placement: 'After', anchor: 'DataField::berthCheck' } } } } } }),
      frag('StayStrip', `
<chart:StayStrip
    from="{arrival}"
    to="{departure}"
    tideNeeded="{tideNeeded}"
    state="{checkCriticality}" />`, 'xmlns:chart="velmere.portcalls.control"')],
    [doc('Adding custom columns to tables', 'adding-custom-columns-to-tables-b0e65da'), live('buildingBlocks/table/customColumn')]);
  add('list', 'actTide', 'Table action with its own dialog', 'LineItem.actions',
    'Check tide window compares the selected calls in one dialog. It needs at least one selected row.',
    [lr({ controlConfiguration: { [LINE]: { actions: { checkTide: { text: 'Check tide window', press: 'velmere.portcalls.ext.TideCheck.open', enabled: 'velmere.portcalls.ext.TideCheck.isEnabled', position: { placement: 'After', anchor: 'DataFieldForAction::PortService.reassignBerth' } } } } } }),
      mod('TideCheck', `
isEnabled: function (context, selected) {
    return selected.length > 0;
},
open: async function (context, selected) {
    const dialog = await this.loadFragment({
        id: "tideCheck",
        name: "velmere.portcalls.ext.fragment.TideCheck",
        initialBindingContext: selected[0],
        controller: this
    });
    this.addDependent(dialog);
    dialog.open();
}`)],
    [doc('Adding custom actions', 'adding-custom-actions-using-extension-points-7619517'), doc('Enabling custom actions', 'enabling-actions-added-using-extension-points-dd78aca'), live('buildingBlocks/table/customTableAction')]);
  add('list', 'actMenu', 'Berth actions in one menu', 'LineItem.actions with menu',
    'Groups the generated and the custom berth actions under one button, so the toolbar stays short.',
    [lr({ controlConfiguration: { [LINE]: { actions: { berthMenu: { text: 'Berth', menu: ['DataFieldForAction::PortService.confirmBerth', 'DataFieldForAction::PortService.reassignBerth', 'checkTide'] } } } } })],
    [doc('Actions', 'actions-cbf16c5'), live('buildingBlocks/table/customTableAction')]);
  add('list', 'toolbarTime', 'Switch in the table toolbar', 'LineItem.actions with template',
    'A control instead of a button. It shows arrivals as clock time or as time from now.',
    [lr({ controlConfiguration: { [LINE]: { actions: { timeStyle: { template: `${T}TimeStyle`, priority: 'Low' } } } } }),
      frag('TimeStyle', `
<SegmentedButton
    id="timeStyle"
    selectedKey="{view>/timeStyle}"
    selectionChange=".extension.velmere.portcalls.ext.controller.ListReport.onTimeStyle">
    <items>
        <SegmentedButtonItem key="clock" text="Clock time" />
        <SegmentedButtonItem key="rel" text="From now" />
    </items>
</SegmentedButton>`)],
    [doc('Adding custom content to the table toolbar', 'adding-custom-content-to-the-table-toolbar-c452fa6')]);
  add('list', 'viewWorkload', 'Chart and table on one tab', 'views.paths with template',
    'A generated chart tab shows only the chart. This view puts two building blocks on the tab and lets the chart filter the table.',
    [lr({ views: { showCounts: true, paths: [{ key: 'All', annotationPath: 'com.sap.vocabularies.UI.v1.SelectionVariant#All' }, { key: 'Attention', annotationPath: 'com.sap.vocabularies.UI.v1.SelectionVariant#Attention' }, { key: 'Workload', label: 'Workload', template: `${T}Workload` }] } }),
      frag('Workload', `
<VBox>
    <macros:Chart
        id="workloadChart"
        contextPath="/PortCalls"
        metaPath="@com.sap.vocabularies.UI.v1.Chart"
        selectionMode="Multiple"
        selectionChange="velmere.portcalls.ext.Workload.onSelect" />
    <macros:Table
        id="workloadTable"
        contextPath="/PortCalls"
        metaPath="@com.sap.vocabularies.UI.v1.LineItem"
        readOnly="true" />
</VBox>`, MACROS)],
    [doc('Extension points for views on the list report', 'extension-points-for-views-on-the-list-report-page-eb37203'), doc('Multiple table mode with charts', 'defining-multiple-views-in-a-list-report-page-table-multiple-table-mode-37aeed7'), live('buildingBlocks/chart/chartDefault')], { blocks: ['Chart', 'Table'] });
  add('list', 'viewTimeline', 'Berth timeline tab', 'views.paths with template',
    'All eight berths over three days. The overlap on E2 is plain to see here. A row in a table can only say that it exists.',
    [lr({ views: { paths: [{ key: 'Timeline', label: 'Timeline', template: `${T}Timeline` }] } }),
      frag('Timeline', `
<gantt:GanttChartWithTable
    id="berthTimeline"
    adhocLineLayer="Top"
    shapePress="velmere.portcalls.ext.Timeline.openCall">
    <gantt:table>
        <table:TreeTable rows="{path: '/Berths', parameters: {expand: 'calls'}}" />
    </gantt:table>
</gantt:GanttChartWithTable>`, 'xmlns:gantt="sap.gantt.simple" xmlns:table="sap.ui.table"')],
    [doc('Extension points for views on the list report', 'extension-points-for-views-on-the-list-report-page-eb37203'), live('topic/floorplanListReport/customViewListReport')]);
  add('list', 'viewMap', 'Harbour map tab', 'views.paths with template',
    'The harbour at any hour in the next two days. Drag the time to move the vessels, press one to open its call.',
    [lr({ views: { paths: [{ key: 'Map', label: 'Map', template: `${T}HarbourMap` }] } }),
      frag('HarbourMap', `
<VBox>
    <Slider min="0" max="48" value="{view>/mapHour}" />
    <chart:HarbourMap
        id="harbourMap"
        hour="{view>/mapHour}"
        calls="{/PortCalls}"
        vesselPress="velmere.portcalls.ext.HarbourMap.open" />
</VBox>`, 'xmlns:chart="velmere.portcalls.control"')],
    [doc('Extension points for views on the list report', 'extension-points-for-views-on-the-list-report-page-eb37203'), live('topic/floorplanListReport/customViewListReport')]);
  add('list', 'globalDuty', 'Button that opens an own page', 'content.header.actions',
    'A global action needs no selected row. This one goes to the duty desk, a page that is not generated.',
    [lr({ content: { header: { actions: { dutyDesk: { text: 'Duty desk', press: '.extension.velmere.portcalls.ext.controller.ListReport.openDutyDesk' } } } } }),
      ctl('ListReport', `
openDutyDesk: function () {
    this.base.routing.navigateToRoute("DutyDesk");
}`)],
    [doc('Adding custom actions', 'adding-custom-actions-using-extension-points-7619517'), api('sap.fe.core.controllerextensions.Routing')]);

  // Object page ---------------------------------------------------------------
  add('object', 'hfHoist', 'Signal flags in the header', 'content.header.facets',
    "The vessel's three flags with the words used on the radio.",
    [op({ content: { header: { facets: { flags: { title: 'Signal code', template: `${T}FlagFacet`, position: { placement: 'Before', anchor: 'status' }, flexSettings: { designtime: 'velmere/portcalls/ext/FlagFacet.designtime' } } } } } }),
      frag('FlagFacet', `
<VBox class="hoistFacet">
    <Label text="Signal code" />
    <flags:Hoist code="{signalCode}" showWords="true" />
</VBox>`, 'xmlns:flags="velmere.portcalls.control"')],
    [doc('Extension points for header facets', 'extension-points-for-object-page-header-facets-61cf0ee'), live('topic/floorplanObjectPage/customHeaderFacet')]);
  add('object', 'opAction', 'Header action with a dialog', 'content.header.actions',
    'Message agent opens a dialog with a text that is already filled in from the call.',
    [op({ content: { header: { actions: { messageAgent: { text: 'Message agent', press: '.extension.velmere.portcalls.ext.controller.ObjectPage.messageAgent', visible: "{= ${ui>/isEditable} === false }", position: { placement: 'After', anchor: 'DataFieldForAction::PortService.reassignBerth' } } } } } }),
      ctl('ObjectPage', `
messageAgent: async function () {
    const api = this.base.getExtensionAPI();
    this.dialog = this.dialog || await api.loadFragment({
        id: "messageAgent",
        name: "velmere.portcalls.ext.fragment.MessageAgent",
        controller: this
    });
    this.dialog.open();
}`)],
    [doc('Adding custom actions', 'adding-custom-actions-using-extension-points-7619517'), live('topic/floorplanObjectPage/customAction')]);
  add('object', 'opToolbar', 'Live tide in the header toolbar', 'content.header.actions with template',
    'Any control can sit between the header actions. This one shows the tide now and whether it is rising.',
    [op({ content: { header: { actions: { tideNow: { template: `${T}TideNow`, position: { placement: 'Before', anchor: 'fe::StandardAction::Edit' } } } } } }),
      frag('TideNow', `
<HBox alignItems="Center" class="sapUiTinyMarginEnd">
    <layoutData>
        <OverflowToolbarLayoutData priority="Low" />
    </layoutData>
    <ObjectStatus
        title="Tide"
        text="{tide>/now}"
        icon="{= \${tide>/rising} ? 'sap-icon://trend-up' : 'sap-icon://trend-down' }" />
</HBox>`)],
    [doc('Adding custom content to the header toolbar', 'adding-custom-content-to-the-header-toolbar-of-the-object-page-3bde79d')]);
  add('object', 'secStowage', 'Stowage plan section', 'content.body.sections',
    'The vessel from the side with its cargo in place. Pick a part of the ship to find it in the list, or the other way round.',
    [op({ content: { body: { sections: { stowage: { title: 'Stowage plan', template: `${T}Stowage`, position: { placement: 'Before', anchor: 'Cargo' } } } } } }),
      frag('Stowage', `
<cargo:StowagePlan
    id="stowagePlan"
    vesselKind="{kind}"
    draught="{draft}"
    items="{path: 'cargoItems', templateShareable: false}"
    itemSelect="velmere.portcalls.ext.Stowage.onItemSelect">
    <cargo:StowageItem
        location="{location}"
        quantity="{quantity}"
        done="{handledShare}" />
</cargo:StowagePlan>`, 'xmlns:cargo="velmere.portcalls.control"')],
    [doc('Extension points for sections', 'extension-points-for-sections-on-the-object-page-92ad996'), live('topic/floorplanObjectPage/customSection')]);
  add('object', 'subPlan', 'Berth plan inside a generated section', 'sections.Stay.subSections',
    'A subsection in the generated section Berth and tide. It shows who else is on this berth around the stay.',
    [op({ content: { body: { sections: { Stay: { subSections: { berthPlan: { title: 'Berth plan', template: `${T}BerthPlan`, position: { placement: 'After', anchor: 'StayFacts' } } } } } } } }),
      frag('BerthPlan', `
<chart:BerthStrip
    berth="{berth_ID}"
    focus="{ID}"
    from="{arrival}"
    to="{departure}"
    neighbours="{path: 'berth/calls', parameters: {\$orderby: 'arrival'}}" />`, 'xmlns:chart="velmere.portcalls.control"')],
    [doc('Extension points for subsections', 'extension-points-for-subsections-on-the-object-page-ce8d468'), live('topic/floorplanObjectPage/customSubSection')]);
  add('object', 'subTide', 'Tide chart inside a generated section', 'sections.Stay.subSections',
    'Height of tide over the stay, with the hours when the vessel can float. Move over it to read any moment.',
    [op({ content: { body: { sections: { Stay: { subSections: { tide: { title: 'Tide', template: `${T}TideChart`, position: { placement: 'After', anchor: 'berthPlan' } } } } } } } }),
      frag('TideChart', `
<viz:VizFrame id="tideChart" vizType="timeseries_line" height="16rem">
    <viz:dataset>
        <vizd:FlattenedDataset data="{tideReadings}">
            <vizd:DimensionDefinition name="Time" value="{time}" dataType="date" />
            <vizd:MeasureDefinition name="Tide" value="{height}" />
        </vizd:FlattenedDataset>
    </viz:dataset>
</viz:VizFrame>`, 'xmlns:viz="sap.viz.ui5.controls" xmlns:vizd="sap.viz.ui5.data"')],
    [doc('Extension points for subsections', 'extension-points-for-subsections-on-the-object-page-ce8d468'), live('topic/floorplanObjectPage/customSubSection')]);
  add('object', 'secTimeline', 'History section', 'content.body.sections',
    'What happened to this call so far. Actions you take in the app are added to it.',
    [op({ content: { body: { sections: { history: { title: 'History', template: `${T}History`, position: { placement: 'After', anchor: 'Services' } } } } } }),
      frag('History', `
<suite:Timeline
    id="history"
    content="{path: 'history', sorter: {path: 'at', descending: true}}"
    showFilterBar="false">
    <suite:TimelineItem
        dateTime="{at}"
        title="{title}"
        text="{text}"
        userName="{by}" />
</suite:Timeline>`, 'xmlns:suite="sap.suite.ui.commons"')],
    [doc('Extension points for sections', 'extension-points-for-sections-on-the-object-page-92ad996'), live('topic/floorplanObjectPage/customSection')]);
  add('object', 'fldKeel', 'Gauge in a generated form', 'FieldGroup#Stay.fields',
    'A form field with its own drawing: the lowest water under the keel on a scale. It follows the draft and the berth while you edit.',
    [op({ controlConfiguration: { '@com.sap.vocabularies.UI.v1.FieldGroup#Stay': { fields: { keelGauge: { label: 'Water under keel', template: `${T}KeelGauge`, position: { placement: 'After', anchor: 'DataField::tideNeeded' } } } } } }),
      frag('KeelGauge', `
<ProgressIndicator
    id="keelGauge"
    percentValue="{= Math.min(100, \${lowestClearance} / 3 * 100) }"
    displayValue="{lowestClearance} m"
    state="{= \${lowestClearance} >= 0.5 ? 'Success' : 'Warning' }" />`)],
    [doc('Extension points for forms', 'extension-points-for-forms-on-the-object-page-4e49753'), live('buildingBlocks/form/formCustom')]);
  add('object', 'sideRules', 'Side content next to the services', 'sections.Services.sideContent',
    'Dynamic side content is hidden until someone asks for it. The button Port rules in the table toolbar shows it.',
    [op({ controlConfiguration: { [`services/${LINE}`]: { actions: { portRules: { text: 'Port rules', press: 'velmere.portcalls.ext.PortRules.toggle' } } } }, content: { body: { sections: { Services: { sideContent: { template: `${T}PortRules`, equalSplit: false } } } } } }),
      mod('PortRules', `
toggle: function () {
    this.showSideContent("Services");
}`),
      frag('PortRules', `
<VBox class="sapUiSmallMargin">
    <Title text="Port rules for {kind} vessels" level="H3" />
    <List items="{rules>/}">
        <StandardListItem title="{rules>text}" wrapping="true" />
    </List>
</VBox>`)],
    [doc('Adding dynamic side content to sections', 'adding-dynamic-side-content-to-object-page-sections-8e01a46')]);
  add('object', 'colCargo', 'Drawing in the cargo table', 'cargoItems/LineItem.columns',
    'A small hull in each row shows where that cargo sits.',
    [op({ controlConfiguration: { [`cargoItems/${LINE}`]: { columns: { position: { header: 'In the hull', width: '8rem', template: `${T}HullPosition`, properties: ['slot'], position: { placement: 'After', anchor: 'DataField::location' } } } } } }),
      frag('HullPosition', '<cargo:HullPosition slot="{slot}" share="{share}" />', 'xmlns:cargo="velmere.portcalls.control"')],
    [doc('Adding custom columns to tables', 'adding-custom-columns-to-tables-b0e65da'), live('buildingBlocks/table/customColumn')]);
  add('object', 'footerCheck', 'Action in the footer while editing', 'content.footer.actions',
    'Check plan tests the draft against the other calls and the tide, without saving it.',
    [op({ content: { footer: { actions: { checkPlan: { text: 'Check plan', press: '.extension.velmere.portcalls.ext.controller.ObjectPage.checkPlan', visible: '{= ${ui>/isEditable} === true }' } } } } }),
      ctl('ObjectPage', `
checkPlan: function () {
    const api = this.base.getExtensionAPI();
    return api.getEditFlow().invokeAction("PortService.checkPlan", {
        contexts: api.getBindingContext()
    });
}`)],
    [doc('Adding custom actions', 'adding-custom-actions-using-extension-points-7619517'), api('sap.fe.core.controllerextensions.EditFlow')]);

  // Behaviour -----------------------------------------------------------------
  add('logic', 'onBeforeSave', 'Ask before saving a plan with a problem', 'editFlow.onBeforeSave',
    'If the plan still has an overlap or needs tide, the app asks first. Rejecting the promise keeps the user in edit mode.',
    [hookup('ObjectPage'), ctl('ObjectPage', `
override: {
    editFlow: {
        onBeforeSave: function (parameters) {
            const call = parameters.context.getObject();
            if (call.checkCriticality > 2) {
                return Promise.resolve();
            }
            return new Promise(function (resolve, reject) {
                MessageBox.warning(call.berthCheckText, {
                    title: "Save this plan?",
                    actions: ["Save anyway", MessageBox.Action.CANCEL],
                    onClose: (a) => a === "Save anyway" ? resolve() : reject()
                });
            });
        }
    }
}`, ['sap/m/MessageBox'])],
    [doc('Using custom code before standard operations', 'using-custom-code-before-standard-operations-877e5ff'), api('sap.fe.core.controllerextensions.EditFlow'), live('controllerExtensions/guidanceControllerExtensions')]);
  add('logic', 'rowNav', 'Offer the next call of a departed ferry', 'routing.onBeforeNavigation',
    'Opening a departed call asks whether you want the next call of the same vessel. Returning true stops the normal navigation.',
    [hookup('ListReport'), ctl('ListReport', `
override: {
    routing: {
        onBeforeNavigation: async function (info) {
            const call = info.bindingContext.getObject();
            if (call.status_code !== "Departed" || !call.nextCall_ID) {
                return false; // carry on as usual
            }
            const next = await this.askForNextCall(call);
            if (next) {
                this.base.routing.navigateToRoute("PortCallObjectPage", {
                    key: call.nextCall_ID
                });
            }
            return next;
        }
    }
}`)],
    [api('sap.fe.core.controllerextensions.Routing'), live('controllerExtensions/routing')]);
  add('logic', 'msgStrip', 'Message above the table', 'extensionAPI.setCustomMessage',
    'Names the two vessels planned on the same berth, with a link that filters the list to them.',
    [ctl('ListReport', `
override: {
    onAfterRendering: function () {
        const api = this.base.getExtensionAPI();
        api.setCustomMessage({
            message: "Kestrel Point and Orla Jayne are both planned on E2.",
            type: "Error"
        }, "All", () => { this.closed = true; });
    }
}`)],
    [doc('Adding a custom message strip', 'adding-a-custom-message-strip-to-list-report-page-analytical-list-page-and-object-page-0fdbefb'), api('sap.fe.templates.ListReport.ExtensionAPI')]);
  add('logic', 'viewState', 'Remember the time switch in the address', 'viewState.retrieveAdditionalStates',
    'The switch Clock time or From now is an own control, so its state has to be saved by own code. It then survives a reload and a shared link.',
    [hookup('ListReport'), ctl('ListReport', `
onTimeStyle: function () {
    this.base.getExtensionAPI().updateAppState();
},
override: {
    viewState: {
        retrieveAdditionalStates: function (states) {
            states.timeStyle = this.getView().getModel("view").getProperty("/timeStyle");
        },
        applyAdditionalStates: function (states) {
            if (states && states.timeStyle) {
                this.getView().getModel("view").setProperty("/timeStyle", states.timeStyle);
            }
        }
    }
}`)],
    [doc('Custom state handling', 'custom-state-handling-for-extended-apps-89fa878'), api('sap.fe.core.controllerextensions.ViewState')]);
  add('logic', 'opMessage', 'Message on the object page', 'extensionAPI.showMessages',
    'After the page has its data, own code checks the plan and shows the problem between title and header.',
    [hookup('ObjectPage'), ctl('ObjectPage', `
override: {
    routing: {
        onAfterBinding: async function (context) {
            const call = await context.requestObject();
            const api = this.base.getExtensionAPI();
            if (call.checkCriticality === 1 || call.checkCriticality === 2) {
                api.showMessages([new Message({
                    message: call.berthCheckText,
                    type: call.checkCriticality === 1 ? "Error" : "Warning"
                })]);
            } else {
                api.hideMessage();
            }
        }
    }
}`, ['sap/ui/core/message/Message'])],
    [api('sap.fe.templates.ObjectPage.ExtensionAPI'), doc('Adding a custom message strip', 'adding-a-custom-message-strip-to-list-report-page-analytical-list-page-and-object-page-0fdbefb')]);
  add('logic', 'share', 'A useful subject line when sharing', 'share.adaptShareMetadata',
    'Send email then starts with the vessel, the berth and the arrival instead of the page title.',
    [hookup('ObjectPage'), ctl('ObjectPage', `
override: {
    share: {
        adaptShareMetadata: function (metadata) {
            const call = this.getView().getBindingContext().getObject();
            metadata.email.title =
                call.vesselName + " at " + call.berth_ID + ", " + call.arrivalText;
            return metadata;
        }
    }
}`)],
    [api('sap.fe.core.controllerextensions.Share'), live('controllerExtensions/share')]);
  add('logic', 'navTargets', 'Extra link in the berth popover', 'intentBasedNavigation.adaptNavigationTargets',
    'Press a berth: its popover gets a link to the same call in Harbour Live. New in SAPUI5 1.152.',
    [hookup('ListReport'), ctl('ListReport', `
override: {
    intentBasedNavigation: {
        adaptNavigationTargets: function (targets, info) {
            if (info.semanticObjects.includes("Berth")) {
                targets.push({
                    semanticObject: "HarbourLive",
                    action: "display",
                    text: "Show in Harbour Live"
                });
            }
        }
    }
}`)],
    [doc('Modifying navigation targets in link popovers', 'creating-an-extension-to-modify-navigation-targets-in-semantic-link-popovers-449d3b0'), api('sap.fe.core.controllerextensions.IntentBasedNavigation'), live('controllerExtensions/intentBasedNavigation')]);

  // Own page --------------------------------------------------------------------
  add('page', 'dutyDesk', 'Duty desk, an own page of building blocks', 'sap.fe.core.fpm',
    'The layout is written by hand. The filter bar, table, charts and fields on it still come from the annotations.',
    [{ name: 'manifest.json', lang: 'json', path: 'sap.ui5 / routing / targets', code: json({ DutyDesk: { type: 'Component', id: 'DutyDesk', name: 'sap.fe.core.fpm', options: { settings: { viewName: 'velmere.portcalls.ext.view.DutyDesk', contextPath: '/PortCalls', navigation: { PortCalls: { detail: { route: 'PortCallObjectPage' } } } } } } }) },
      { name: 'DutyDesk.view.xml', lang: 'xml', own: true, code: `<mvc:View
    xmlns="sap.m"
    xmlns:mvc="sap.ui.core.mvc"
    xmlns:macros="sap.fe.macros"
    controllerName="velmere.portcalls.ext.view.DutyDesk">
    <macros:Page title="Duty desk" description="Handover for the next shift">
        <macros:FilterBar
            id="dutyFilter"
            metaPath="@com.sap.vocabularies.UI.v1.SelectionFields#Duty"
            liveMode="true" />
        <macros:Table
            id="dutyTable"
            metaPath="@com.sap.vocabularies.UI.v1.LineItem#Duty"
            filterBar="dutyFilter"
            selectionMode="Single"
            selectionChange=".onCallSelected" />
        <VBox binding="{duty>/selected}">
            <macros:Status metaPath="@com.sap.vocabularies.UI.v1.DataPoint#check" />
            <macros:MicroChart
                contextPath="/PortCalls/keelReadings"
                metaPath="@com.sap.vocabularies.UI.v1.Chart#keel" />
            <macros:Form metaPath="@com.sap.vocabularies.UI.v1.FieldGroup#Stay">
                <macros:fields>
                    <macros:FormElement metaPath="draft" label="Draft" />
                </macros:fields>
            </macros:Form>
        </VBox>
        <macros:RichTextEditor id="handover" value="{duty>/note}" />
    </macros:Page>
</mvc:View>` },
      { name: 'DutyDesk.controller.js', lang: 'js', own: true, code: `sap.ui.define([
    "sap/fe/core/PageController"
], function (PageController) {
    "use strict";
    return PageController.extend("velmere.portcalls.ext.view.DutyDesk", {
        onCallSelected: function (event) {
            const [context] = event.getSource().getSelectedContexts();
            this.getView().getModel("duty").setProperty("/selected", context.getPath());
        }
    });
});` }],
    [doc('Custom page', 'custom-page-0210497'), doc('Building blocks', 'building-blocks-24c1304'), live('topic/customPage')], { blocks: ['Page', 'FilterBar', 'Table', 'Status', 'MicroChart', 'Form', 'RichTextEditor'] });

  // Key user --------------------------------------------------------------------
  add('user', 'adaptUi', 'Adapt UI without code', 'flexEnabled',
    'Key users can rename, move and hide sections and header facets while the app runs. The changes are stored apart from the app.',
    [{ name: 'manifest.json', lang: 'json', path: 'sap.ui5', code: json({ flexEnabled: true }) },
      { name: 'Stored change', lang: 'json', path: 'What the flexibility service keeps for one renamed section', code: json({ fileType: 'change', changeType: 'rename', reference: 'velmere.portcalls', layer: 'CUSTOMER', selector: { id: 'fe::FacetSection::Cargo', idIsLocal: false }, texts: { newText: { value: 'Freight', type: 'XGRP' } } }) }],
    [doc('Enabling an app for key user adaptation', 'enabling-an-app-for-key-user-adaptation-ccd45ba'), doc('Key user adaptation', 'extending-delivered-apps-with-key-user-adaptation-59bfd31')]);

  // Building blocks, for the inspector.
  FE.blocks = {
    KPITag: { slug: 'the-kpitag-building-block-a256bff', live: 'buildingBlocks/kpiTag/kpiTagDefault', text: 'A number with a label and a state, as used in page titles.' },
    Chart: { slug: 'building-blocks-24c1304', live: 'buildingBlocks/chart/chartDefault', text: 'Draws a UI.Chart annotation, with its toolbar and drill-down.' },
    Table: { slug: 'the-table-building-block-3801656', live: 'buildingBlocks/table/tableDefault', text: 'Draws a UI.LineItem annotation, with sorting, export and personalisation.' },
    FilterBar: { slug: 'building-blocks-24c1304', live: 'buildingBlocks/filterBar/filterBarDefault', text: 'Draws a UI.SelectionFields annotation. The visual filter bar is not available here.' },
    Form: { slug: 'building-blocks-24c1304', live: 'buildingBlocks/form/formDefault', text: 'Draws a UI.FieldGroup annotation as a form.' },
    MicroChart: { slug: 'the-microchart-building-block-74554b4', live: 'buildingBlocks/microchart/microChartDefault', text: 'Draws a small UI.Chart anywhere on the page.' },
    Status: { slug: 'the-status-building-block-8d8d810', live: 'buildingBlocks/features/statusDefault', text: 'Shows a value with its criticality.' },
    RichTextEditor: { slug: 'the-richtexteditor-building-block-7bd2767', live: 'buildingBlocks/rte/rteDefault', text: 'A text editor with formatting.' },
    Page: { slug: 'the-page-building-block-0258650', live: 'buildingBlocks/page/pageDefault', text: 'A dynamic page with the right margins, and nothing on it.' },
  };

  const groups = [
    ['list', 'List report'], ['object', 'Object page'], ['logic', 'Behaviour, in controller extensions'], ['page', 'Own page'], ['user', 'Key users'],
  ];
  const ownLines = (e) => e.files.filter((f) => f.own).reduce((n, f) => n + f.code.split('\n').filter((l) => l.trim()).length, 0);
  const ext = (FE.ext = {
    list, groups,
    get: (id) => list.find((e) => e.id === id),
    on: (id) => { const e = ext.get(id); return !!e && e.on; },
    set: (id, value) => { ext.get(id).on = value; FE.emit('ext', id); },
    all: (value) => { list.forEach((e) => { e.on = value; }); FE.emit('ext', null); },
    count: () => list.filter((e) => e.on).length,
    lines: () => list.filter((e) => e.on).reduce((n, e) => n + ownLines(e), 0),
    ownLines,
    blockCode: (id, name) => {
      const file = ext.get(id).files.find((f) => f.lang === 'xml' && f.code.includes(`<macros:${name}`));
      if (!file) return null;
      const lines = file.code.split('\n');
      const a = lines.findIndex((l) => l.includes(`<macros:${name}`));
      const pad = lines[a].match(/^ */)[0].length;
      let b = a;
      while (!lines[b].trim().endsWith('>')) b += 1; // end of the opening tag
      if (!lines[b].trim().endsWith('/>') && name !== 'Page') while (!lines[b].includes(`</macros:${name}>`)) b += 1;
      return { name: file.name, lang: 'xml', code: lines.slice(a, b + 1).map((l) => l.slice(pad)).join('\n') };
    },
  });
})();
