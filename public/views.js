import {
  action, badge, button, date, deviceStatus, empty, field, formError, h, icon, initials, label,
  options, pathTo, preferencesText, rupees, source, stamp, summaryCode, time, tone
} from './ui.js';

const deviceStatuses = ['normal', 'warning', 'critical', 'offline', 'listening', 'pump_sound', 'audio_unclear', 'audio_unavailable'];
const requestStatuses = ['submitted', 'under_review', 'needs_information', 'awaiting_approval', 'approved', 'scheduled', 'in_progress', 'awaiting_extra', 'completed', 'closed', 'quote_declined', 'cancelled'];
const terminal = ['closed', 'completed', 'cancelled'];
export const ownerNav = [['', 'Overview', 'grid'], ['devices', 'Devices', 'device'], ['map', 'Map', 'map'], ['alerts', 'Alerts', 'bell'], ['requests', 'Service Requests', 'tool'], ['settings', 'Settings', 'settings']];
export const adminNav = [['', 'Overview', 'grid'], ['customers', 'Customers', 'users'], ['devices', 'Devices & Map', 'map'], ['alerts', 'Alerts', 'bell'], ['requests', 'Requests', 'tool'], ['quotations', 'Quotations', 'doc'], ['visits', 'Visits', 'calendar'], ['settings', 'Settings', 'settings']];
const score = (value) => value == null ? '—' : Number(value).toFixed(2);
const panelTop = (name, detail, right = '') => '<div class="panel-top"><div><h2>' + h(name) + '</h2>' + (detail ? '<p>' + h(detail) + '</p>' : '') + '</div>' + right + '</div>';
const pageTop = (eyebrow, name, detail, right = '', overview = false) => '<header class="page-head' + (overview ? ' overview-banner' : '') + '"><div>' + (eyebrow ? '<p class="overline">' + h(eyebrow) + '</p>' : '') + '<h1>' + h(name) + '</h1><p>' + h(detail) + '</p></div>' + (right ? '<div class="head-actions">' + right + '</div>' : '') + '</header>';
const navBack = (labelText, href) => '<a class="back-link" href="' + h(href) + '">' + icon('arrow', 16) + h(labelText) + '</a>';
const miniLink = (text, href) => '<a class="mini-link" href="' + h(href) + '">' + h(text) + '</a>';
const caption = (value) => '<span class="tag">' + h(value) + '</span>';
const dropdown = (title, name, pairs, selected) => '<label class="inline-field"><span>' + h(title) + '</span><select name="' + name + '" data-filter="' + name + '">' + options(pairs, selected) + '</select></label>';
const filterSearch = (current, placeholder) => '<label class="search-input filter-search">' + icon('search', 18) + '<input type="search" name="filter" aria-label="Filter list" data-filter="q" value="' + h(current) + '" placeholder="' + h(placeholder) + '"></label>';
const matches = (q, ...inputs) => inputs.join(' ').toLowerCase().includes((q || '').trim().toLowerCase());

function statCard(name, count, subtitle, glyph, color, href) {
  return '<a class="stat-card" href="' + h(href) + '"><span class="stat-line"><span class="glyph ' + color + '">' + icon(glyph, 19) + '</span></span><span class="stat-name">' + h(name) + '</span><strong>' + h(count) + '</strong><small>' + h(subtitle) + '</small></a>';
}
function alertRow(alert, role) {
  return '<a class="activity-row" href="' + pathTo(role, 'alerts/' + alert.id) + '"><span class="glyph ' + tone(alert.severity) + '">' + icon('alert', 18) + '</span><div><strong>' + h(alert.reason) + '</strong><small>' + h(alert.device_name) + ' · ' + h(source(alert.source)) + '</small></div><div class="activity-time"><time>' + h(time(alert.observed)) + '</time>' + (!alert.acknowledged ? '<span class="unread-dot" aria-label="Unread"></span>' : '') + '</div></a>';
}
function chartPanel(device, data, owner = false, historySelect = '') {
  const history = data.histories[device?.id] || [];
  const axis = device?.demo && (!history.length || history.every(event => event.source === 'simulation')) ? 'Simulated anomaly score' : 'Anomaly score';
  return '<section class="panel chart-panel">' + panelTop('Acoustic score history', device ? 'Recent readings · India Standard Time' : 'Select a device to view readings', historySelect) +
    '<div class="chart-label"><span>' + axis + '</span><span><i></i>0.75 reference</span></div><div class="chart-wrap"><canvas data-chart="' + h(device?.id) + '" role="img" aria-label="Anomaly score history"></canvas></div>' +
    (owner && device?.demo && data.demo && data.simulator[device.id] ? '<div class="chart-footer"><span>' + icon('pulse', 17) + ' Simulated readings</span><a href="#simulator" class="mini-link">Open simulator</a></div>' : '') + '</section>';
}

function ownerOverview(ctx) {
  const { data, role, chartDevice } = ctx;
  const groups = Object.fromEntries(deviceStatuses.map(status => [status, data.devices.filter(device => deviceStatus(device) === status).length]));
  const active = data.requests.filter(item => !terminal.includes(item.status)).length;
  const unread = data.alerts.filter(item => !item.acknowledged).length;
  const headline = data.alerts.find(item => item.active && !item.acknowledged && item.severity === 'critical') || data.alerts.find(item => item.active && !item.acknowledged);
  const selected = data.devices.find(device => device.id === chartDevice) || data.devices[0];
  return pageTop('Owner overview', 'Pump overview', 'Monitor your devices, review sound alerts and keep track of service.', action('Add device', 'add-device', 'primary', 'plus'), true)
    + '<div class="stat-grid">'
    + statCard('Total devices', data.devices.length, 'Registered installations', 'device', 'green', pathTo(role, 'devices'))
    + statCard('Normal', groups.normal + groups.pump_sound, 'No unusual sound detected', 'check', 'green', pathTo(role, 'devices?status=normal'))
    + statCard('Warning', groups.warning, 'Sound change to monitor', 'pulse', 'amber', pathTo(role, 'devices?status=warning'))
    + statCard('Critical', groups.critical, 'Inspection recommended', 'alert', 'red', pathTo(role, 'devices?status=critical'))
    + statCard('Offline', groups.offline, 'Connection unavailable', 'wifi', 'gray', pathTo(role, 'devices?status=offline'))
    + '</div>'
    + (headline ? '<section class="alert-spotlight ' + tone(headline.severity) + '"><span class="glyph ' + tone(headline.severity) + '">' + icon('alert', 24) + '</span><div><div class="spotlight-tag">' + h(label(headline.severity)) + ' sound alert <span>·</span> ' + h(source(headline.source)) + '</div><h2>' + h(headline.device_name) + '</h2><p>' + h(headline.reason) + ' · ' + h(stamp(headline.observed)) + '</p></div>' + button('Review alert', pathTo(role, 'alerts/' + headline.id), 'secondary') + '</section>' : '')
    + '<div class="overview-grid">' + chartPanel(selected, data, true, data.devices.length ? '<select aria-label="Chart device" id="chart-device">' + options(data.devices.map(device => [device.id, device.name]), selected?.id) + '</select>' : '')
    + '<section class="panel recent-panel">' + panelTop('Recent alerts', unread + ' unread', miniLink('View all', pathTo(role, 'alerts?read=unread')))
    + (data.alerts.length ? '<div class="activity-list">' + data.alerts.slice(0, 4).map(alert => alertRow(alert, role)).join('') + '</div>' : empty('No alerts yet', 'Sound alerts will appear here.'))
    + '<a class="request-foot" href="' + pathTo(role, 'requests?status=active') + '">' + icon('tool', 18) + '<strong>' + active + ' active service ' + (active === 1 ? 'request' : 'requests') + '</strong>' + icon('right', 16) + '</a></section></div>'
    + (data.demo && Object.keys(data.simulator).length ? simulationPanel(ctx) : '')
    + '<section class="panel">' + panelTop('Your devices', 'Latest state of your installations', miniLink('View all devices', pathTo(role, 'devices'))) + deviceTable(data.devices.slice(0, 5), role) + '</section>';
}
function simulationPanel({ data, simDevice }) {
  const choices = data.devices.filter(device => data.simulator[device.id]);
  const selected = choices.find(device => device.id === simDevice) || choices[0];
  const state = data.simulator[selected.id] || { phase: 'ready', index: 0, total: 6 };
  return '<section class="panel simulator" id="simulator"><div class="sim-copy"><span class="glyph green">' + icon('pulse') + '</span><div><h2>Alert simulator</h2><p>Run one sample per second. Three consecutive scores at 0.75 or above trigger an alert.</p></div></div><div class="sim-controls"><div class="sim-detail"><select id="sim-device" aria-label="Simulation device">' + options(choices.map(device => [device.id, device.name]), selected.id) +
    '</select><span>' + h(state.phase === 'finished' ? 'Complete' : state.phase[0].toUpperCase() + state.phase.slice(1)) + ' · ' + state.index + '/' + state.total + ' samples</span></div><div class="sim-actions">' +
    action(state.phase === 'paused' ? 'Resume' : 'Start', 'simulate', 'primary small', 'play', 'data-mode="start" ' + (['running', 'finished'].includes(state.phase) ? 'disabled' : '')) +
    action('Pause', 'simulate', 'secondary small', 'pause', 'data-mode="pause" ' + (state.phase !== 'running' ? 'disabled' : '')) +
    action('Reset', 'simulate', 'secondary small', 'reset', 'data-mode="reset" ' + (state.index === 0 && state.phase === 'ready' ? 'disabled' : '')) +
    action('Replay alert', 'replay', 'secondary small', '', state.phase !== 'ready' ? 'disabled title="Reset this simulation before replaying an alert"' : '') + '</div></div></section>';
}
function adminOverview({ data, role }) {
  const groups = [
    ['Incoming', 'submitted', 'New owner requests', 'inbox', 'blue'],
    ['Pending review', 'under_review', 'Cases being assessed', 'doc', 'green'],
    ['Awaiting approval', 'awaiting_approval', 'Quotes sent to owners', 'clock', 'amber'],
    ['Assign technician', 'approved', 'Approved and ready', 'users', 'green'],
    ['Visits in progress', 'in_progress', 'Technicians on a job', 'tool', 'blue']
  ];
  return pageTop('Company workspace', 'Service overview', 'Review owner requests, send estimates and coordinate technician visits.', button('Open request queue', pathTo(role, 'requests'), 'primary', 'inbox'), true)
    + '<div class="stat-grid">' + groups.map(([name, key, subtitle, glyph, color]) => statCard(name, data.requests.filter(item => item.status === key).length, subtitle, glyph, color, pathTo(role, 'requests?status=' + key))).join('') + '</div>'
    + '<section class="panel">' + panelTop('Latest requests', 'Inspection and repair requests from device owners', miniLink('View all requests', pathTo(role, 'requests'))) + requestTable(data.requests.slice(0, 6), role) + '</section>'
    + '<div class="overview-grid admin-overview-grid"><section class="panel">' + panelTop('Recent sound alerts', 'Review events reported across installations', miniLink('View all alerts', pathTo(role, 'alerts'))) + (data.alerts.length ? data.alerts.slice(0, 5).map(alert => alertRow(alert, role)).join('') : empty('No equipment alerts', 'Reported alerts appear here.')) + '</section>'
    + '<section class="panel">' + panelTop('Fleet overview', data.devices.length + ' activated devices', miniLink('View fleet map', pathTo(role, 'map'))) + '<dl class="fleet-summary">' +
    ['normal', 'warning', 'critical', 'offline'].map(status => '<div><dt>' + badge(status) + '</dt><dd>' + data.devices.filter(device => deviceStatus(device) === status || (status === 'normal' && deviceStatus(device) === 'pump_sound')).length + '</dd></div>').join('') + '</dl></section></div>';
}

function deviceTable(devices, role) {
  if (!devices.length) return empty('No devices found', 'Add a device or change the filters.', 'device');
  return '<div class="table-scroll"><table><thead><tr><th>Device</th><th>Installation</th><th>Status</th><th>Score</th><th>Last seen</th></tr></thead><tbody>' + devices.map(device =>
    '<tr><td><a class="cell-title" href="' + pathTo(role, 'devices/' + device.id) + '"><span class="glyph">' + icon('device', 17) + '</span><span><strong>' + h(device.name) + '</strong><small>' + h(device.id) + (role === 'admin' ? ' · ' + h(device.owner_name) : '') + '</small></span></a></td><td>' + h(device.site || 'Unassigned') + '</td><td>' + badge(deviceStatus(device)) + '</td><td>' + h(score(device.score)) + (device.demo && device.score != null ? '<small>Demo device</small>' : '') + '</td><td>' + h(stamp(device.last_seen)) + '</td></tr>').join('') + '</tbody></table></div>';
}
function deviceCards(devices, role) {
  if (!devices.length) return empty('No devices match these filters', 'Try another location, status or search.', 'device');
  return '<div class="device-grid">' + devices.map(device => '<article class="panel device-card"><div class="device-card-top"><span class="glyph green">' + icon('device', 22) + '</span>' + badge(deviceStatus(device)) + '</div><p class="code">' + h(device.id) + (device.demo ? ' · Demo device' : '') + '</p><h2><a href="' + pathTo(role, 'devices/' + device.id) + '">' + h(device.name) + '</a></h2><p class="light detail-line">' + icon('pin', 16) + h(device.site || 'Location unavailable') + '</p>'
    + '<dl class="device-card-data"><div><dt>Anomaly score</dt><dd>' + h(score(device.score)) + '</dd></div><div><dt>Last seen</dt><dd>' + h(device.last_seen ? time(device.last_seen) + ' IST' : '—') + '</dd></div></dl><div class="device-card-footer">' + miniLink('View device', pathTo(role, 'devices/' + device.id)) + (device.demo ? caption('Demo data') : '') + '</div></article>').join('') + '</div>';
}
export function filteredDevices({ data, filters }) {
  return data.devices.filter(device => matches(filters.q, device.name, device.id, device.site, device.owner_name, device.serial) &&
    (!filters.status || deviceStatus(device) === filters.status || (filters.status === 'normal' && deviceStatus(device) === 'pump_sound')) &&
    (!filters.site || device.site === filters.site) && (!filters.owner || device.owner_id === filters.owner));
}
function deviceFilters(ctx, isMap = false) {
  const { role, filters, data } = ctx;
  const sites = [...new Set(data.devices.map(device => device.site).filter(Boolean))].sort();
  return '<div class="filters">' + filterSearch(filters.q, isMap ? 'Find a device or place' : 'Search device, ID or location') + dropdown('Status', 'status', [['', 'All statuses'], ...deviceStatuses.map(value => [value, label(value)])], filters.status)
    + dropdown('Location', 'site', [['', 'All locations'], ...sites.map(site => [site, site])], filters.site)
    + (role === 'admin' ? dropdown('Customer', 'owner', [['', 'All customers'], ...data.customers.map(customer => [customer.id, customer.name])], filters.owner) : '') + '</div>';
}
function devices(ctx) {
  const { data, role, filters } = ctx;
  const results = filteredDevices(ctx);
  const mapButton = role === 'admin' ? button('Open fleet map', pathTo(role, 'map'), 'primary', 'map') : action('Add device', 'add-device', 'primary', 'plus');
  return pageTop('', role === 'admin' ? 'Devices & map' : 'Devices', role === 'admin' ? 'Explore installations across all customer accounts.' : 'Manage your Spandan monitors and view pump activity.', mapButton)
    + '<section class="list-tools">' + deviceFilters(ctx) + '<div class="result-row"><span>' + results.length + ' of ' + data.devices.length + ' devices</span><div class="segmented">' +
    '<button type="button" aria-pressed="' + (filters.view !== 'table') + '" data-action="view" data-view="cards" aria-label="Card view">' + icon('grid', 17) + ' Cards</button><button type="button" aria-pressed="' + (filters.view === 'table') + '" data-action="view" data-view="table" aria-label="Table view">' + icon('rows', 17) + ' Table</button></div></div></section>'
    + (filters.view === 'table' ? '<section class="panel">' + deviceTable(results, role) + '</section>' : deviceCards(results, role));
}
function info(pairs) {
  return '<dl class="info-list">' + pairs.map(([key, value]) => '<div><dt>' + h(key) + '</dt><dd>' + h(value) + '</dd></div>').join('') + '</dl>';
}
function deviceDetail(ctx, id) {
  const { data, role } = ctx;
  const device = data.devices.find(item => item.id === id);
  if (!device) return missing('Device unavailable', role, 'devices');
  const alerts = data.alerts.filter(item => item.device_id === id);
  const requests = data.requests.filter(item => item.device_id === id);
  const history = data.histories[id] || [];
  const batteryEvent = history.findLast(event => event.battery != null);
  const batteryLabel = device.battery == null ? 'Unavailable' : device.battery.toFixed(1) + ' V' + (batteryEvent?.source === 'simulation' || device.demo && !batteryEvent ? ' · demo' : '');
  return navBack('All devices', pathTo(role, 'devices')) + pageTop(device.id, device.name, device.site || 'Installation location unavailable',
    role === 'owner' ? action('Edit installation', 'edit-device', 'secondary', 'settings', 'data-id="' + h(id) + '"') + action('Request inspection', 'new-request', 'primary', 'tool', 'data-device="' + h(id) + '"') : '')
    + '<section class="panel telemetry-strip">' + info([['Pump status', label(deviceStatus(device))], ['Connectivity', device.connected ? 'Connected' : 'Offline'], ['Latest score', score(device.score)], ['Battery', batteryLabel], ['Last seen', stamp(device.last_seen)]]) + '</section>'
    + '<div class="overview-grid">' + chartPanel(device, data) + '<section class="panel">' + panelTop('Installation information', device.demo ? 'Demo device' : 'Spandan monitor')
    + info([['Serial number', device.serial], ['Owner', device.owner_name], ['Purchased', date(device.purchased)], ['Activated', date(device.activated)], ['Warranty through', date(device.warranty)], ['Coordinates', device.lat == null ? 'Unassigned' : device.lat.toFixed(4) + ', ' + device.lng.toFixed(4)]]) + '</section></div>'
    + '<div class="overview-grid"><section class="panel">' + panelTop('Sound alerts', 'Recent incidents') + (alerts.length ? alerts.slice(0, 6).map(item => alertRow(item, role)).join('') : empty('No alerts for this pump', 'New incidents will be shown here.')) + '</section>'
    + '<section class="panel">' + panelTop('Service history', 'Inspection and repair requests') + (requests.length ? requests.map(item => '<a class="activity-row" href="' + pathTo(role, 'requests/' + item.id) + '"><span class="glyph">' + icon('tool', 18) + '</span><div><strong>' + h(summaryCode(item)) + '</strong><small>' + h(label(item.status)) + '</small></div>' + icon('right', 16) + '</a>').join('') : empty('No service requests', 'Submitted requests will appear here.')) + '</section></div>'
    + '<section class="panel">' + panelTop('Event history', 'Observed and received times · India Standard Time') + eventHistory(history) + '</section>';
}
function eventHistory(history) {
  if (!history.length) return empty('No readings received', 'The device will appear here once it starts reporting.', 'pulse');
  return '<div class="table-scroll"><table><thead><tr><th>Event</th><th>Observed</th><th>Received</th><th>Source</th><th>Audio quality</th><th>Model</th></tr></thead><tbody>' + [...history].reverse().map(event => '<tr><td>' + h(label(event.type)) + (event.type === 'reading' && event.score != null ? ' · ' + h(score(event.score)) : '') + '</td><td>' + h(stamp(event.observed)) + '</td><td>' + h(stamp(event.received)) + '</td><td>' + h(source(event.source)) + '</td><td>' + h(event.quality) + '</td><td>' + h(event.model) + '</td></tr>').join('') + '</tbody></table></div>';
}
export function mapDetail(device, role) {
  if (!device) return '<p class="light">Select a device from the map or list to see its details.</p>';
  return '<div class="map-selected-title"><div><span class="code">' + h(device.id) + '</span><h2>' + h(device.name) + '</h2></div>' + badge(deviceStatus(device)) + '</div>'
    + info([['Installation', device.site || 'Unassigned'], ['Anomaly score', score(device.score)], ['Last seen', stamp(device.last_seen)], ['Owner', device.owner_name]]) + '<div class="row-actions">' +
    button('View device', pathTo(role, 'devices/' + device.id), 'secondary small') + (role === 'owner' ? action('Request inspection', 'new-request', 'primary small', 'tool', 'data-device="' + h(device.id) + '"') : '') + '</div>';
}
function mapPage(ctx) {
  const { data, role, mapSelection } = ctx;
  const devices = filteredDevices(ctx);
  const selected = devices.find(item => item.id === mapSelection);
  return pageTop('', role === 'admin' ? 'Fleet map' : 'Device map', 'Find your installations by location and health status.', action('Fit to devices', 'fit-map', 'secondary', 'map'))
    + '<div class="list-tools">' + deviceFilters(ctx, true) + '</div><div class="map-layout"><section class="panel map-panel">'
    + '<div class="map-canvas" id="device-map" aria-label="Interactive installation map"></div><p class="map-warning" hidden>Map tiles are unavailable. Device markers and the device list remain available.</p>'
    + '<div class="map-legend">' + ['normal', 'warning', 'critical', 'offline'].map(status => badge(status)).join('') + '</div></section>'
    + '<div class="map-aside"><section class="panel map-detail-panel" id="map-selection">' + mapDetail(selected, role) + '</section><section class="panel map-list">' + panelTop('Installations', devices.length + ' of ' + data.devices.length + ' devices') + '<div class="map-list-rows">' +
    (devices.length ? devices.map(device => '<button type="button" class="activity-row map-row' + (device.id === selected?.id ? ' selected' : '') + '" data-action="map-select" data-id="' + h(device.id) + '" aria-pressed="' + (device.id === selected?.id) + '"><span class="glyph ' + tone(deviceStatus(device)) + '">' + icon('pin', 17) + '</span><span><strong>' + h(device.name) + '</strong><small>' + h(device.site || 'Coordinates unavailable') + '</small></span>' + icon('right', 17) + '</button>').join('') : empty('No installations match', 'Try clearing one or more filters.', 'map'))
    + '</div></section></div></div>';
}

function alertsPage({ data, role, filters }) {
  const alerts = data.alerts.filter(alert => (!filters.read || (filters.read === 'unread' ? !alert.acknowledged : alert.acknowledged)) && (!filters.severity || alert.severity === filters.severity) && (!filters.device || alert.device_id === filters.device));
  return pageTop('', 'Sound alerts', 'Review reported changes in pump sound and the evidence behind each alert.')
    + '<section class="list-tools"><div class="filters">' + dropdown('Acknowledgement', 'read', [['', 'All alerts'], ['unread', 'Unread'], ['acknowledged', 'Acknowledged']], filters.read)
    + dropdown('Severity', 'severity', [['', 'All severities'], ['warning', 'Warning'], ['critical', 'Critical']], filters.severity)
    + dropdown('Device', 'device', [['', 'All devices'], ...data.devices.map(device => [device.id, device.name])], filters.device) + '</div><div class="result-row"><span>' + alerts.length + ' alerts</span></div></section>'
    + (alerts.length ? '<section class="panel"><div class="table-scroll"><table><thead><tr><th>Alert</th><th>Severity</th><th>Observed</th><th>Received</th><th>Duration</th><th>Source</th><th>State</th></tr></thead><tbody>'
      + alerts.map(alert => '<tr><td><a href="' + pathTo(role, 'alerts/' + alert.id) + '" class="cell-title"><span class="glyph ' + tone(alert.severity) + '">' + icon('alert', 17) + '</span><span><strong>' + h(alert.reason) + '</strong><small>' + h(alert.device_name) + '</small></span></a></td><td>' + badge(alert.severity) + '</td><td>' + h(stamp(alert.observed)) + '</td><td>' + h(stamp(alert.received)) + '</td><td>' + h(formatDuration(alert)) + '</td><td>' + h(source(alert.source)) + '</td><td>' + (alert.acknowledged ? 'Acknowledged' : 'Unread') + '</td></tr>').join('') + '</tbody></table></div></section>'
      : '<section class="panel">' + empty('No matching alerts', 'Try changing the filters.', 'bell') + '</section>');
}
const formatDuration = (alert) => alert.samples != null ? alert.samples + ' qualifying samples' : alert.duration != null ? alert.duration + ' seconds' : 'Unavailable';
const whatsappAlertStates = {
  queued: 'Waiting to send', sending: 'Sending', submitted: 'Submitted to WhatsApp',
  unconfirmed: 'Send could not be confirmed', cancelled: 'Cancelled'
};
function alertDetail({ data, role }, id) {
  const alert = data.alerts.find(item => item.id === id);
  if (!alert) return missing('Alert unavailable', role, 'alerts');
  return navBack('All alerts', pathTo(role, 'alerts')) + pageTop('Sound alert', alert.reason, alert.device_name + ' · ' + (alert.site || alert.device_id),
    role === 'owner' ? (alert.request_id ? button('View inspection request', pathTo(role, 'requests/' + alert.request_id), 'primary', 'tool') : action('Request inspection', 'new-request', 'primary', 'tool', 'data-device="' + h(alert.device_id) + '" data-alert="' + h(id) + '"')) : button('View device', pathTo(role, 'devices/' + alert.device_id), 'secondary', 'device'))
    + '<div class="overview-grid"><section class="panel">' + panelTop('Inspect pump sound', 'A technician can record the confirmed diagnosis after inspection.', badge(alert.severity))
    + info([['Observed at', stamp(alert.observed)], ['Received at', stamp(alert.received)], ['Last event update', stamp(alert.updated)], ['Duration', formatDuration(alert)], ['Audio quality', alert.quality], ['Anomaly score', score(alert.score)], ['Source', source(alert.source)], ['Model version', alert.model],
      ...(role === 'admin' && alert.whatsapp_state ? [['Customer WhatsApp', whatsappAlertStates[alert.whatsapp_state]]] : []),
      ...(role === 'admin' && alert.email_state ? [['Customer email', alert.email_state === 'submitted' ? 'Submitted to SMTP' : whatsappAlertStates[alert.email_state]]] : [])])
    + '</section><section class="panel">' + panelTop('Alert activity', alert.active ? 'Active incident' : 'Incident ended')
    + '<div class="alert-actions-body"><p>' + (alert.acknowledged ? 'Acknowledged ' + h(stamp(alert.acknowledged)) : 'Awaiting owner acknowledgement.') + '</p>'
    + (role === 'owner' && !alert.acknowledged ? action('Acknowledge alert', 'ack', 'secondary', 'check', 'data-id="' + h(id) + '"') : '') + '<p class="light">Acknowledging records that the alert was reviewed. Pump recovery follows device readings.</p></div></section></div>';
}

function requestTable(items, role) {
  if (!items.length) return empty('No requests in this view', 'Change the filters or open all requests.', 'tool');
  return '<div class="table-scroll"><table><thead><tr><th>Request</th><th>Installation</th><th>Status</th><th>Quotation</th><th>Next action</th></tr></thead><tbody>'
    + items.map(item => '<tr><td><a class="cell-title" href="' + pathTo(role, 'requests/' + item.id) + '"><span class="glyph">' + icon('tool', 17) + '</span><span><strong>' + h(summaryCode(item)) + '</strong><small>' + h(item.target === 'pump' ? 'Pump' : 'Spandan monitor') + (role === 'admin' ? ' · ' + h(item.owner_name) : '') + '</small></span></a><span class="issue-preview" title="' + h(item.issue) + '">' + h(item.issue) + '</span></td><td><strong>' + h(item.device_name) + '</strong><small>' + h(item.site) + '</small></td><td>' + badge(item.status) + '</td><td>' + h(rupees(item.quote_total)) + (item.quote_version ? '<small>Version ' + item.quote_version + '</small>' : '') + '</td><td>' + h(nextAction(item.status, role)) + '</td></tr>').join('') + '</tbody></table></div>';
}
const nextAction = (status, role) => ({
  submitted: role === 'admin' ? 'Review request' : 'Company review',
  under_review: role === 'admin' ? 'Prepare estimate' : 'Company review',
  needs_information: role === 'admin' ? 'Await owner response' : 'Send more information',
  awaiting_approval: role === 'admin' ? 'Await owner decision' : 'Review estimate',
  approved: role === 'admin' ? 'Assign technician' : 'Await visit details',
  scheduled: role === 'admin' ? 'Start visit' : 'View visit details',
  in_progress: role === 'admin' ? 'Record work' : 'Visit in progress',
  awaiting_extra: role === 'admin' ? 'Await additional approval' : 'Review additional cost',
  completed: role === 'admin' ? 'Close request' : 'View service summary',
  quote_declined: role === 'admin' ? 'Revise or close' : 'Await company response'
})[status] || 'View history';
function requestList({ data, role, filters }, tab) {
  let items = data.requests;
  if (tab === 'quotations') items = items.filter(item => item.quote_version);
  if (tab === 'visits') items = items.filter(item => item.visit_status || item.status === 'approved');
  const filtered = items.filter(item => matches(filters.q, summaryCode(item), item.device_name, item.site, item.issue, item.owner_name, item.technician) &&
    (!filters.status || (filters.status === 'active' ? !terminal.includes(item.status) : item.status === filters.status)));
  const title = tab === 'quotations' ? 'Quotations' : tab === 'visits' ? 'Technician visits' : role === 'admin' ? 'Requests' : 'Service requests';
  return pageTop('', title, tab === 'quotations' ? 'Track sent estimates and owner decisions.' : tab === 'visits' ? 'Assign technicians and review scheduled work.' : 'Follow inspections and repairs from the first report to closure.', role === 'owner' ? action('Request inspection', 'new-request', 'primary', 'plus') : '')
    + '<section class="list-tools"><div class="filters">' + filterSearch(filters.q, 'Search by request, device or issue') + dropdown('Status', 'status', [['', 'All statuses'], ['active', 'Active requests'], ...requestStatuses.map(item => [item, label(item)])], filters.status)
    + '</div><div class="result-row"><span>' + filtered.length + ' requests</span></div></section><section class="panel">' + requestTable(filtered, role) + '</section>';
}
function stateActions(request, quotes, role) {
  const current = quotes.find(quote => quote.state === 'issued');
  const attrs = 'data-revision="' + request.revision + '"';
  const pending = attrs + (current ? ' data-version="' + current.version + '"' : '');
  const operations = {
    owner: {
      needs_information: [['Send information', 'reply', 'primary']],
      awaiting_approval: [['Accept estimate', 'accept', 'primary'], ['Decline estimate', 'revise'], ['Request clarification', 'clarify']],
      awaiting_extra: [['Approve additional cost', 'accept_extra', 'primary'], ['Decline additional cost', 'decline_extra']]
    },
    admin: {
      submitted: [['Accept for review', 'review', 'primary'], ['Request information', 'ask'], ['Decline request', 'cancel']],
      under_review: [['Prepare estimate', 'quote', 'primary'], ['Request information', 'ask'], ['Decline request', 'cancel']],
      needs_information: [['Cancel request', 'cancel']],
      awaiting_approval: [['Send revised estimate', 'quote', 'primary'], ['Cancel request', 'cancel']],
      approved: [['Assign technician', 'schedule', 'primary'], ['Cancel request', 'cancel']],
      scheduled: [['Start visit', 'start', 'primary'], ['Edit visit', 'schedule'], ['Cancel request', 'cancel']],
      in_progress: [['Record completion', 'complete', 'primary'], ['Request extra cost approval', 'extra']],
      awaiting_extra: [['Revise additional estimate', 'extra', 'primary']],
      completed: [['Close request', 'close', 'primary']],
      quote_declined: [['Prepare revised estimate', 'quote', 'primary'], ['Request information', 'ask'], ['Close request', 'close']]
    }
  };
  const actions = operations[role][request.status] || [];
  return actions.length ? '<div class="row-actions workflow-actions">' + actions.map(([name, mode, style]) =>
    action(name, 'request-change', style || 'secondary', '', pending + ' data-mode="' + mode + '"')).join('') + '</div>' : '';
}
function quoteCard(quote, demo) {
  return '<section class="panel quote-card">' + panelTop((quote.kind === 'additional' ? 'Additional cost' : 'Quotation') + ' · Version ' + quote.version, (demo ? 'Demo estimate · ' : '') + 'Valid through ' + date(quote.valid_until), caption(label(quote.state)))
    + '<div class="table-scroll"><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>' + quote.items.map(item =>
      '<tr><td>' + h(item.description) + '</td><td>' + item.quantity + '</td><td>' + h(rupees(item.unit)) + '</td><td>' + h(rupees(item.quantity * item.unit)) + '</td></tr>').join('') + '</tbody></table></div>'
    + info([['Labor', rupees(quote.labor)], ['Travel', rupees(quote.travel)], ['Subtotal', rupees(quote.subtotal)], ['Discount', rupees(quote.discount)], ['Tax (' + quote.tax_basis / 100 + '%)', rupees(quote.tax)], ['Total', rupees(quote.total)], ['Estimated duration', quote.duration]])
    + (quote.notes ? '<p class="quote-notes">' + h(quote.notes) + '</p>' : '') + '</section>';
}
function requestDetails(ctx, id) {
  const { role, detail, detailError } = ctx;
  if (detailError) return missing(detailError, role, 'requests');
  if (!detail || detail.request.id !== id) return '<section class="panel">' + empty('Loading service request…', 'Retrieving the request details.', 'tool') + '</section>';
  const { request, quotes, visit, alert, notes, attachments } = detail;
  return navBack('All requests', pathTo(role, 'requests')) + pageTop(summaryCode(request), request.device_name, (request.target === 'pump' ? 'Pump inspection' : 'Spandan monitor inspection') + ' · ' + (request.site || request.device_id),
    (role === 'admin' && ctx.data?.email?.available && ctx.data.email.configured && ctx.data.email.enabled ? action('Send email update', 'email-service', 'secondary', 'inbox') : '') +
    (role === 'admin' && request.whatsapp_opt_in ? action('Send WhatsApp update', 'whatsapp-service', 'secondary', 'bell') : '') + action('Print summary', 'print', 'secondary', 'doc'))
    + '<section class="panel request-stage">' + panelTop('Request status', nextAction(request.status, role), badge(request.status)) + stateActions(request, quotes, role) + '</section>'
    + '<div class="request-layout"><div class="request-main"><section class="panel">' + panelTop('Reported issue', 'Owner’s inspection request') + '<p class="request-issue">' + h(request.issue) + '</p>'
    + info([['Device code', request.device_id], ['Installation', request.site || 'Unassigned'], ['Submitted', stamp(request.created)], ['Owner', request.owner_name], ...(role === 'admin' ? [['Email', request.email], ['Contact', request.phone || 'Unavailable'], ['Latest email update', detail.emailUpdate ? (detail.emailUpdate.state === 'submitted' ? 'Submitted to SMTP' : whatsappAlertStates[detail.emailUpdate.state]) + ' · ' + detail.emailUpdate.recipient : 'None']] : [])])
    + (alert ? '<div class="link-block">' + (alert.archived ? '<p class="light">' + h(alert.reason) + ' · ' + h(source(alert.source)) + ' · ' + h(stamp(alert.observed)) + '</p>' : button('Open linked alert', pathTo(role, 'alerts/' + alert.id), 'secondary small', 'alert')) + '</div>' : '')
    + (attachments.length ? '<div class="attachments">' + attachments.map(item => '<a href="/api/photos/' + h(item.id) + '" target="_blank" rel="noopener"><img src="/api/photos/' + h(item.id) + '" alt="' + h(item.name) + '" loading="lazy"><span>' + h(item.name) + '</span></a>').join('') + '</div>' : '') + '</section>'
    + quotes.map(quote => quoteCard(quote, request.demo)).join('')
    + (visit ? '<section class="panel">' + panelTop('Technician visit', label(visit.status), caption(visit.technician)) + info([['Contact', visit.contact], ['Window start', stamp(visit.starts)], ['Window end', stamp(visit.ends)], ['Approved estimate', rupees(request.accepted_total)], ['Approved at', stamp(request.accepted_at)], ['Accepted version', request.accepted_version]]) + '</section>' : '')
    + (request.completion_notes ? '<section class="panel">' + panelTop('Service summary', 'Technician’s confirmed diagnosis and work performed') + '<p class="request-issue">' + h(request.completion_notes) + '</p>' + info([['Actual charges', rupees(request.actual)]]) + '</section>' : '')
    + '</div><section class="panel timeline-panel">' + panelTop('Activity timeline', 'All updates · India Standard Time') + '<ol class="timeline">'
    + [...notes].reverse().map(note => '<li><span></span><div><strong>' + h(note.message) + '</strong><small>' + h(note.actor) + ' · ' + h(stamp(note.created)) + '</small></div></li>').join('') + '</ol></section></div>';
}

function customers({ data, filters, role }, id) {
  if (id) {
    const profile = data.customers.find(item => item.id === id);
    if (!profile) return missing('Customer unavailable', role, 'customers');
    return navBack('All customers', pathTo(role, 'customers')) + pageTop('Customer profile', profile.name, profile.email)
      + '<section class="panel">' + panelTop('Customer information', '') + info([['Contact number', profile.phone || 'Unavailable'], ['Activated devices', profile.device_count]]) + '</section><section class="panel">'
      + panelTop('Devices', 'Customer installations') + deviceTable(data.devices.filter(device => device.owner_id === id), role) + '</section><section class="panel">' + panelTop('Service history', '') + requestTable(data.requests.filter(request => request.owner_id === id), role) + '</section>';
  }
  const customers = data.customers.filter(item => matches(filters.q, item.name, item.email, item.phone));
  return pageTop('', 'Customers', 'Find an owner and review their devices and service history.')
    + '<section class="list-tools"><div class="filters">' + filterSearch(filters.q, 'Search by owner name or email') + '</div><div class="result-row"><span>' + customers.length + ' customers</span></div></section><section class="panel">'
    + (customers.length ? customers.map(item => '<a class="activity-row" href="' + pathTo(role, 'customers/' + item.id) + '"><span class="avatar">' + h(initials(item.name)) + '</span><div><strong>' + h(item.name) + '</strong><small>' + h(item.email) + '</small></div><span class="tag">' + item.device_count + ' devices</span>' + icon('right', 17) + '</a>').join('') : empty('No customers match', 'Try another name or email.')) + '</section>';
}
export function whatsappSettings(status) {
  const connection = status?.connection ?? 'disabled';
  const details = {
    disabled: 'Use a private company administrator account with demo mode disabled to link WhatsApp.',
    disconnected: 'Link the company WhatsApp account to send critical device alerts to customers who opt in.',
    connecting: 'Connecting to WhatsApp…',
    pairing: 'On the company phone, open WhatsApp → Linked devices → Link a device, then scan this code.',
    connected: 'Critical alerts are sent automatically to customers who have enabled WhatsApp notifications.',
    disconnecting: 'Disconnecting from WhatsApp…',
    error: 'The WhatsApp connection closed. Check your network connection and try again.'
  };
  const label = connection === 'pairing' ? 'Scan to connect' : connection === 'error' ? 'Connection unavailable' : undefined;
  const connect = ['disconnected', 'error'].includes(connection);
  const disconnect = ['connecting', 'pairing', 'connected'].includes(connection);
  return panelTop('WhatsApp repair alerts', '', '<span class="tag" role="status">' + h(label || (connection === 'disabled' ? 'Unavailable' : connection[0].toUpperCase() + connection.slice(1))) + '</span>')
    + '<div class="whatsapp-settings-body"><p>' + h(details[connection]) + '</p>'
    + (status?.qr && connection === 'pairing' ? '<img class="whatsapp-qr" src="' + h(status.qr) + '" width="248" height="248" alt="QR code for linking the company WhatsApp account">' : '')
    + (connect ? action(connection === 'error' ? 'Retry connection' : 'Connect WhatsApp', 'whatsapp', 'primary', '', 'data-mode="connect"') : '')
    + (disconnect ? action(connection === 'connected' ? 'Disconnect WhatsApp' : 'Cancel connection', 'whatsapp', 'secondary', '', 'data-mode="disconnect"') : '') + '</div>';
}
function settings({ data }) {
  const { user } = data;
  const texts = preferencesText[user.language] || preferencesText.en;
  return pageTop('', 'Settings', 'Manage your profile and in-app notification preferences.')
    + '<section class="panel settings-panel">' + panelTop('Profile and preferences', 'Update how the service desk can reach you.')
    + '<form id="settings-form" class="settings-form">' + field('Display name', '<input name="name" required maxlength="90" value="' + h(user.name) + '">') +
    field('Email address', '<input value="' + h(user.email) + '" readonly>') + field('Contact number', '<input name="phone" type="tel" maxlength="40" autocomplete="tel" value="' + h(user.phone) + '" placeholder="Enter a contact number">')
    + field(texts.language, '<select name="language">' + options([['en', 'English'], ['gu', 'ગુજરાતી (Gujarati)']], user.language) + '</select>', 'The portal interface is currently in English. Your preferred language is saved.')
    + '<label class="check-field"><input type="checkbox" name="inApp"' + (user.in_app ? ' checked' : '') + '><span>' + texts.notifications + '<small>Quotations and visit assignments are always available in the request timeline.</small></span></label>'
    + (user.role === 'owner' ? '<label class="check-field"><input type="checkbox" name="whatsapp"' + (data.whatsappOptIn ? ' checked' : '') + '><span>WhatsApp repair alerts<small>Receive a message on your contact number when a critical device alert recommends inspection. Include the country code, for example +91.</small></span></label>' : '')
    + formError + '<div><button type="submit" class="btn primary">Save settings</button></div></form></section>'
    + (user.role === 'owner' ? '<section class="panel settings-panel">' + panelTop('Email alerts', '') + '<p>Critical device alerts and service updates are sent to the company mailbox.</p></section>' : '')
    + (user.role === 'admin' ? '<section class="panel settings-panel">' + panelTop('SMTP email alerts', '', '<span class="tag" role="status">' + (data.email?.enabled ? 'Sending enabled' : data.email?.configured ? 'Paused' : 'Waiting for SMTP key') + '</span>') + '<p>Critical device alerts and service updates go to ' + h(data.email?.recipient || 'each customer’s registered email') + '. Sender: ' + h(data.email?.from || 'Not set') + '.</p>' + (data.email?.available && data.email?.configured && data.email?.enabled && data.email?.recipient ? action('Send test email', 'email-test', 'secondary', 'inbox') : '') + '</section><section class="panel settings-panel" id="whatsapp-settings">' + whatsappSettings(data.whatsapp) + '</section>' : '');
}
function missing(title, role, route) {
  return '<section class="panel">' + empty(title, 'Open the list to select an available record.') + '<div class="empty-link">' + button('Back to list', pathTo(role, route), 'secondary') + '</div></section>';
}
export function renderPage(ctx) {
  const [route, id] = ctx.route;
  const { role } = ctx;
  if (!route) return role === 'owner' ? ownerOverview(ctx) : adminOverview(ctx);
  if (route === 'devices') return id ? deviceDetail(ctx, id) : devices(ctx);
  if (route === 'map') return mapPage(ctx);
  if (route === 'alerts') return id ? alertDetail(ctx, id) : alertsPage(ctx);
  if (route === 'requests') return id ? requestDetails(ctx, id) : requestList(ctx, route);
  if (role === 'admin' && route === 'customers') return customers(ctx, id);
  if (role === 'admin' && ['quotations', 'visits'].includes(route)) return requestList(ctx, route);
  if (route === 'settings') return settings(ctx);
  return missing('Page unavailable', role, '');
}
