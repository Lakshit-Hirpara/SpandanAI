const icons = {
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  device: '<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11s-8-6-8-11a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
  tool: '<path d="M20 4a5 5 0 0 1-6 7L6 20a2 2 0 0 1-3-3l9-8a5 5 0 0 1 7-6l-3 3 2 2z"/>',
  settings: '<path d="M12 8v8m-4-4h8"/><path d="m9 3-1 3-3 1v3l-2 2 2 2v3l3 1 1 3h6l1-3 3-1v-3l2-2-2-2V7l-3-1-1-3z"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  doc: '<path d="M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-14 4h2m3 0h2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  alert: '<path d="M10 4 2.5 18a1.5 1.5 0 0 0 1.3 2h16.4a1.5 1.5 0 0 0 1.3-2L14 4a2.3 2.3 0 0 0-4 0Z"/><path d="M12 9v4m0 3h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0m-9 4a4 4 0 0 1 6 0m-3 4h.01"/>',
  battery: '<rect x="3" y="6" width="17" height="12" rx="2"/><path d="M22 10v4M7 10v4m4-4v4m4-4v4"/>',
  arrow: '<path d="M19 12H5m6-6-6 6 6 6"/>',
  logout: '<path d="M10 4H4v16h6m4-12 4 4-4 4m4-4H9"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  reset: '<path d="M3 12a9 9 0 1 1 2 6m-2-7V5m0 6h6"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8"/>',
  rows: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>',
  shield: '<path d="m12 2 8 4v6c0 5-4 9-8 10-4-1-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
  external: '<path d="M13 4h7v7m0-7-9 9m6 0v7H4V7h7"/>',
  inbox: '<path d="m3 13 3-8h12l3 8v6H3z"/><path d="M3 13h5l2 3h4l2-3h5"/>'
};

export const icon = (name, size = 20) => '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (icons[name] || '') + '</svg>';
const escapeMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const h = (value) => String(value ?? '').replace(/[&<>"']/g, char => escapeMap[char]);
export const el = (selector, root = document) => root.querySelector(selector);
export const els = (selector, root = document) => [...root.querySelectorAll(selector)];
export const pathTo = (role, route = '') => '/' + role + (route ? '/' + route : '');
export const rupees = (paise) => paise == null ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(paise / 100);
const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const date = (value) => value ? dateFormat.format(new Date(value)) : '—';
export const time = (value) => value ? timeFormat.format(new Date(value)) : '—';
export const stamp = (value) => value ? date(value) + ' · ' + time(value) + ' IST' : '—';
export const statusLabels = { normal: 'Normal', warning: 'Warning', critical: 'Critical', offline: 'Offline', listening: 'Listening', pump_sound: 'Pump sound detected', audio_unclear: 'Audio unclear', audio_unavailable: 'Audio unavailable',
  submitted: 'Submitted', under_review: 'Under review', awaiting_approval: 'Awaiting approval', approved: 'Approved', scheduled: 'Visit scheduled', in_progress: 'In progress', needs_information: 'Needs information', quote_declined: 'Quote declined', cancelled: 'Cancelled', completed: 'Completed', closed: 'Closed', awaiting_extra: 'Additional approval' };
export const label = (value) => statusLabels[value] || String(value || 'Unknown').replaceAll('_', ' ');
export const deviceStatus = (device) => device.connected ? device.health : device.last_seen ? 'offline' : 'listening';
export const tone = (value) => ({ normal: 'green', pump_sound: 'green', warning: 'amber', critical: 'red', offline: 'gray', listening: 'gray', audio_unclear: 'amber', audio_unavailable: 'gray', submitted: 'blue', awaiting_approval: 'amber', needs_information: 'amber', approved: 'green', scheduled: 'blue', completed: 'green', cancelled: 'gray', closed: 'gray', quote_declined: 'red', awaiting_extra: 'amber', in_progress: 'blue', under_review: 'blue' })[value] || 'gray';
export const badge = (value) => '<span class="badge ' + tone(value) + '"><i></i>' + h(label(value)) + '</span>';
export const source = (value) => ({ simulation: 'Demo data', replay: 'Replay', live: 'Live device' })[value] || 'Unavailable';
export const brand = () => '<span class="brand"><img src="/brand.svg" alt="" width="36" height="36"><span>spandan<span class="brand-ai"> AI</span></span></span>';
export const button = (labelText, href, style = 'primary', iconName = '') => '<a class="btn ' + style + '" href="' + h(href) + '">' + (iconName ? icon(iconName, 18) : '') + h(labelText) + '</a>';
export const action = (labelText, name, style = 'secondary', iconName = '', attrs = '') => '<button class="btn ' + style + '" type="button" data-action="' + h(name) + '" ' + attrs + '>' + (iconName ? icon(iconName, 18) : '') + h(labelText) + '</button>';
export const empty = (title, detail, glyph = 'inbox') => '<div class="empty"><span class="glyph">' + icon(glyph, 23) + '</span><strong>' + h(title) + '</strong><p>' + h(detail) + '</p></div>';
export const options = (values, current) => values.map(([value, text]) => '<option value="' + h(value) + '"' + (String(value) === String(current) ? ' selected' : '') + '>' + h(text) + '</option>').join('');
export const field = (title, control, note = '') => '<label class="field"><span>' + h(title) + '</span>' + control + (note ? '<small>' + h(note) + '</small>' : '') + '</label>';
export const formError = '<p class="form-error" role="alert" hidden></p>';
export const initials = (name) => name.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase();
export const summaryCode = (record) => 'SR-' + record.public_id;
export const preferencesText = {
  en: { notifications: 'In-app equipment alerts', language: 'Preferred language' },
  gu: { notifications: 'પોર્ટલમાં સાધનના અલર્ટ', language: 'પસંદગીની ભાષા' }
};
export async function api(url, body) {
  let response;
  try {
    response = await fetch('/api' + url, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
  } catch { throw new Error('Connection lost. Check your connection and try again.'); }
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || 'Something went wrong. Try again.');
    error.status = response.status;
    throw error;
  }
  return result;
}
export function toast(message, detail = '', href = '') {
  const item = document.createElement('div');
  item.className = 'toast';
  item.innerHTML = '<span class="glyph">' + icon(href ? 'bell' : 'check', 18) + '</span><div><strong>' + h(message) + '</strong>' + (detail ? '<small>' + h(detail) + '</small>' : '')
    + (href ? '<a href="' + h(href) + '">View update</a>' : '') + '</div><button type="button" class="icon-btn" aria-label="Dismiss notification">' + icon('close', 17) + '</button>';
  el('button', item).onclick = () => item.remove();
  el('#toasts').append(item);
  setTimeout(() => { if (!item.matches(':focus-within')) item.remove(); }, 8500);
}
export function errorIn(form, error) {
  const target = el('.form-error', form);
  if (target) {
    target.textContent = error.message;
    target.hidden = false;
  } else toast(error.message);
}
export function working(form, active) {
  for (const button of els('button[type=submit]', form)) button.disabled = active;
  if (active) {
    const error = el('.form-error', form);
    if (error) error.hidden = true;
  }
}
export function openDialog(title, content, description = '') {
  const dialog = el('#dialog');
  dialog.innerHTML = '<div class="dialog-head"><div><h2 id="dialog-title">' + h(title) + '</h2>' + (description ? '<p>' + h(description) + '</p>' : '') +
    '</div><form method="dialog"><button class="icon-btn" aria-label="Close dialog">' + icon('close') + '</button></form></div>' + content;
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  if (!dialog.open) dialog.showModal();
  return dialog;
}
export const closeDialog = () => el('#dialog').close();

export function drawChart(canvas, history) {
  const container = canvas.parentElement;
  const width = Math.max(250, container.clientWidth);
  const height = 190;
  const devicePixel = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * devicePixel;
  canvas.height = height * devicePixel;
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(devicePixel, devicePixel);
  const xStart = 35, xEnd = width - 12, top = 12, bottom = height - 28;
  const items = history.filter(event => event.score != null);
  ctx.font = '11px Instrument, sans-serif';
  for (const metric of [0, 0.25, 0.5, 0.75, 1]) {
    const y = bottom - metric * (bottom - top);
    ctx.strokeStyle = metric === 0.75 ? '#d0aa72' : '#e6ece7';
    ctx.setLineDash(metric === 0.75 ? [4, 5] : []);
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(xEnd, y);
    ctx.stroke();
    ctx.fillStyle = '#64736a';
    ctx.fillText(metric.toFixed(2), 2, y + 4);
  }
  ctx.setLineDash([]);
  if (!items.length) {
    ctx.fillStyle = '#64736a';
    ctx.textAlign = 'center';
    ctx.fillText('No score readings received', width / 2, height / 2);
    return;
  }
  const points = items.map((item, index) => [items.length === 1 ? width / 2 : xStart + index * (xEnd - xStart) / (items.length - 1), bottom - item.score * (bottom - top)]);
  const fade = ctx.createLinearGradient(0, top, 0, bottom);
  fade.addColorStop(0, 'rgba(63,149,105,.24)');
  fade.addColorStop(1, 'rgba(63,149,105,.025)');
  const plot = () => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
  };
  plot();
  ctx.lineTo(points.at(-1)[0], bottom);
  ctx.lineTo(points[0][0], bottom);
  ctx.closePath();
  ctx.fillStyle = fade;
  ctx.fill();
  plot();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#267652';
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const index of new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])) {
    const [x, y] = points[index];
    ctx.beginPath();
    ctx.arc(x, y, 3.3, 0, Math.PI * 2);
    ctx.fillStyle = '#267652';
    ctx.fill();
    ctx.textAlign = index === 0 ? 'left' : index === points.length - 1 ? 'right' : 'center';
    ctx.fillStyle = '#64736a';
    ctx.fillText(time(items[index].observed), x, height - 7);
  }
  canvas.setAttribute('aria-label', 'Score trend, ' + items.length + ' readings. Latest score ' + items.at(-1).score.toFixed(2));
}
