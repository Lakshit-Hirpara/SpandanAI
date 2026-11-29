import { randomUUID } from 'node:crypto';
import { all, get, now, run, transaction } from './db.ts';
import type { Row, User } from './db.ts';
import { queueWhatsAppService } from './whatsapp.ts';
import { queueEmailService } from './email.ts';

export class Problem extends Error {
  constructor(publicStatus: number, message: string) {
    super(message);
    this.status = publicStatus;
  }
  status: number;
}
export function requireValue<T>(value: T | undefined | null, message = 'This record is unavailable.', status = 404): T {
  if (value == null) throw new Problem(status, message);
  return value;
}
export function string(value: unknown, label: string, limit = 200, minimum = 1): string {
  const normalized = typeof value === 'string' ? value.trim() : '';
  if (normalized.length < minimum || normalized.length > limit) {
    throw new Problem(400, `${label} must contain ${minimum}–${limit} characters.`);
  }
  return normalized;
}
export const optional = (value: unknown, label: string, limit = 200) => string(value, label, limit, 0);
export function iso(value: unknown, label: string): string {
  const input = string(value, label, 40);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input) || !Number.isFinite(Date.parse(input))) {
    throw new Problem(400, `${label} must include a time and a timezone.`);
  }
  return new Date(input).toISOString();
}
export function notify(userId: string, title: string, detail: string, link: string, stamp = now(), force = false) {
  run(`INSERT INTO notifications (user_id,title,detail,link,created)
    SELECT id,?,?,?,? FROM users WHERE id=? AND (in_app=1 OR ?=1)`, title, detail, link, stamp, userId, Number(force));
}
export function notifyCompany(title: string, detail: string, link: string, stamp = now()) {
  for (const admin of all('SELECT id FROM users WHERE role=\'admin\'')) notify(admin.id, title, detail, link, stamp);
}

export const deviceProjection = `d.id,d.serial,d.owner_id,d.name,d.site,d.lat,d.lng,d.purchased,d.activated,d.warranty,d.demo,
  d.health,d.score,d.battery,d.last_seen,u.name AS owner_name,
  CASE WHEN d.connected=1 AND (d.demo=1 OR d.last_seen>=?) THEN 1 ELSE 0 END AS connected`;
export const offlineCutoff = () => new Date(Date.now() - 15 * 60 * 1000).toISOString();
export function deviceFor(user: User, id: string) {
  return requireValue(get('SELECT * FROM devices WHERE id=? AND owner_id IS NOT NULL AND (owner_id=? OR ?=\'admin\')', id, user.id, user.role), 'Device unavailable.');
}
export function alertFor(user: User, id: string) {
  return requireValue(get(`SELECT a.* FROM alerts a JOIN devices d ON d.id=a.device_id
    WHERE a.id=? AND (d.owner_id=? OR ?='admin')`, id, user.id, user.role), 'Alert unavailable.');
}
export function requestFor(user: User, id: string) {
  return requireValue(get(`SELECT r.*,d.name AS device_name,d.site,d.demo,u.name AS owner_name,u.email,u.phone,u.language AS owner_language,
    EXISTS(SELECT 1 FROM whatsapp_preferences p WHERE p.owner_id=r.owner_id) AS whatsapp_opt_in
    FROM requests r JOIN devices d ON d.id=r.device_id JOIN users u ON u.id=r.owner_id
    WHERE r.id=? AND (r.owner_id=? OR ?='admin')`, id, user.id, user.role), 'Service request unavailable.');
}
export function requestCode(request: Row) {
  return 'SR-' + request.public_id;
}
export function requestDetail(user: User, id: string) {
  const request = requestFor(user, id);
  return {
    request,
    quotes: all('SELECT * FROM quotes WHERE request_id=? ORDER BY version DESC', id).map(decodeQuote),
    visit: get('SELECT * FROM visits WHERE request_id=?', id) ?? null,
    alert: request.alert_id ? alertFor(user, request.alert_id) : null,
    notes: all('SELECT actor,message,created FROM activity WHERE request_id=? ORDER BY id', id),
    emailUpdate: user.role === 'admin' ? get(`SELECT recipient,state,updated,error FROM email_outbox
      WHERE event_key LIKE ? ORDER BY id DESC LIMIT 1`, 'service:' + id + ':%') ?? null : null,
    attachments: all('SELECT id,name,mime FROM attachments WHERE request_id=?', id)
  };
}
function log(id: string, actor: string, message: string, stamp: string) {
  run('INSERT INTO activity (request_id,actor,message,created) VALUES (?,?,?,?)', id, actor, message, stamp);
}

const imageFormats: Record<string, RegExp> = {
  'image/jpeg': /^ffd8ff/,
  'image/png': /^89504e470d0a1a0a/,
  'image/webp': /^52494646[0-9a-f]{8}57454250/
};

export function submitRequest(user: User, body: Row) {
  if (user.role !== 'owner') throw new Problem(403, 'Only owners can request service.');
  const device = deviceFor(user, string(body.device, 'Device', 60));
  const issue = string(body.issue, 'Issue description', 2400, 8);
  const key = string(body.key, 'Submission reference', 100);
  const target = body.target === 'monitor' ? 'monitor' : 'pump';
  const alert = body.alert ? alertFor(user, string(body.alert, 'Alert', 70)) : null;
  if (alert && alert.device_id !== device.id) throw new Problem(400, 'Select the device associated with this alert.');
  const photos = Array.isArray(body.photos) ? body.photos : [];
  if (photos.length > 2) throw new Problem(400, 'Attach up to two photos.');
  const attachments = photos.map((photo: Row) => {
    if (!photo || typeof photo !== 'object') throw new Problem(400, 'Choose a JPG, PNG or WebP photo.');
    const name = string(photo.name, 'Photo name', 100).replace(/[\x00-\x1f/\\]/g, '_');
    const mime = string(photo.mime, 'Photo format', 20);
    const encoded = string(photo.data, 'Photo data', 1400000);
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length > 1048576 || !Object.hasOwn(imageFormats, mime) || !imageFormats[mime].test(bytes.subarray(0, 12).toString('hex'))) {
      throw new Problem(400, 'Photos must be JPG, PNG or WebP and under 1 MB each.');
    }
    return { name, mime, bytes };
  });
  return transaction(() => {
    const existing = get('SELECT id FROM requests WHERE owner_id=? AND submission_key=?', user.id, key)
      || (alert && get('SELECT id FROM requests WHERE alert_id=?', alert.id));
    if (existing) return { id: existing.id, existing: true };
    const sequence = get('SELECT COALESCE(MAX(public_id),1040)+1 AS next FROM requests')!.next;
    const id = randomUUID();
    const stamp = now();
    run(`INSERT INTO requests (id,public_id,device_id,owner_id,alert_id,target,issue,status,created,updated,submission_key)
      VALUES (?,?,?,?,?,?,?,'submitted',?,?,?)`, id, sequence, device.id, user.id, alert?.id ?? null, target, issue, stamp, stamp, key);
    for (const photo of attachments) run('INSERT INTO attachments VALUES (?,?,?,?,?)', randomUUID(), id, photo.name, photo.mime, photo.bytes);
    log(id, user.name, 'Inspection requested', stamp);
    notifyCompany('New inspection request', `${device.name} · SR-${sequence}`, '/admin/requests/' + id, stamp);
    return { id, existing: false };
  });
}

function money(value: unknown, label: string, maximum = 100000000) {
  if (value === '' || value == null) return 0;
  const amount = String(value);
  if (!/^(?:\d{1,8}(?:\.\d{1,2})?|\.\d{1,2})$/.test(amount)) throw new Problem(400, `${label} must be a positive amount with up to two decimals.`);
  const [whole, decimals = ''] = amount.split('.');
  const minor = Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
  if (minor > maximum) throw new Problem(400, `${label} exceeds the allowed amount.`);
  return minor;
}
export type QuoteItem = { description: string; quantity: number; unit: number };
export function calculateQuote(data: Row) {
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > 20) throw new Problem(400, 'Add between one and twenty quote items.');
  const items: QuoteItem[] = data.items.map((item: Row) => {
    if (!item || typeof item !== 'object') throw new Problem(400, 'Enter a valid quote item.');
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Problem(400, 'Item quantity must be a whole number between 1 and 100.');
    return { description: string(item.description, 'Item description', 140), quantity, unit: money(item.unit, 'Unit price') };
  });
  const labor = money(data.labor, 'Labor');
  const travel = money(data.travel, 'Travel');
  const discount = money(data.discount, 'Discount');
  const taxBasis = money(data.tax, 'Tax percentage', 10000);
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unit, labor + travel);
  if (discount > subtotal) throw new Problem(400, 'Discount cannot exceed the subtotal.');
  const tax = Math.floor(((subtotal - discount) * taxBasis + 5000) / 10000);
  const total = subtotal - discount + tax;
  return { items, labor, travel, discount, taxBasis, subtotal, tax, total };
}
const decodeQuote = (quote: Row) => ({ ...quote, items: JSON.parse(quote.items) as QuoteItem[] });
const localDay = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

const rules: Record<string, { role: User['role']; from: string[]; to: string }> = {
  review: { role: 'admin', from: ['submitted'], to: 'under_review' },
  ask: { role: 'admin', from: ['submitted', 'under_review', 'quote_declined'], to: 'needs_information' },
  reply: { role: 'owner', from: ['needs_information'], to: 'under_review' },
  quote: { role: 'admin', from: ['under_review', 'awaiting_approval', 'quote_declined'], to: 'awaiting_approval' },
  accept: { role: 'owner', from: ['awaiting_approval'], to: 'approved' },
  revise: { role: 'owner', from: ['awaiting_approval'], to: 'quote_declined' },
  clarify: { role: 'owner', from: ['awaiting_approval'], to: 'under_review' },
  cancel: { role: 'admin', from: ['submitted', 'under_review', 'needs_information', 'awaiting_approval', 'quote_declined', 'approved', 'scheduled'], to: 'cancelled' },
  schedule: { role: 'admin', from: ['approved', 'scheduled'], to: 'scheduled' },
  start: { role: 'admin', from: ['scheduled'], to: 'in_progress' },
  extra: { role: 'admin', from: ['in_progress', 'awaiting_extra'], to: 'awaiting_extra' },
  accept_extra: { role: 'owner', from: ['awaiting_extra'], to: 'in_progress' },
  decline_extra: { role: 'owner', from: ['awaiting_extra'], to: 'in_progress' },
  complete: { role: 'admin', from: ['in_progress'], to: 'completed' },
  close: { role: 'admin', from: ['completed', 'quote_declined'], to: 'closed' }
};

export function changeRequest(user: User, id: string, input: Row) {
  const action = string(input.action, 'Action', 30);
  const rule = Object.hasOwn(rules, action) ? rules[action] : null;
  if (!rule || rule.role !== user.role) throw new Problem(403, 'Your role cannot perform this action.');
  return transaction(() => {
    const request = requestFor(user, id);
    if (input.revision !== request.revision) throw new Problem(409, 'This request changed. Reload it before continuing.');
    if (!rule.from.includes(request.status)) throw new Problem(409, 'This action is unavailable at the current stage.');
    const stamp = now();
    let message: string;
    const detailForNotification = `${request.device_name} · ${requestCode(request)}`;
    switch (action) {
      case 'quote':
      case 'extra': {
        const amounts = calculateQuote(input);
        const valid = string(input.valid, 'Validity date', 10);
        const parsed = new Date(valid + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(valid) || !Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== valid || valid < localDay()) {
          throw new Problem(400, 'Choose a valid expiry date today or later.');
        }
        const notes = optional(input.notes, 'Quote notes', 1600);
        const duration = string(input.duration, 'Estimated work duration', 100);
        const kind = action === 'quote' ? 'standard' : 'additional';
        const version = get('SELECT COALESCE(MAX(version),0)+1 AS next FROM quotes WHERE request_id=?', id)!.next;
        run('UPDATE quotes SET state=\'superseded\' WHERE request_id=? AND state=\'issued\'', id);
        run('INSERT INTO quotes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', id, version, kind, JSON.stringify(amounts.items), amounts.labor, amounts.travel, amounts.taxBasis,
          amounts.discount, amounts.subtotal, amounts.tax, amounts.total, valid, notes, duration, 'issued', stamp);
        message = action === 'quote' ? `Quotation v${version} sent` : `Additional cost quotation v${version} sent`;
        break;
      }
      case 'accept':
      case 'revise':
      case 'clarify':
      case 'accept_extra':
      case 'decline_extra': {
        const quote = requireValue(get('SELECT * FROM quotes WHERE request_id=? AND state=\'issued\' ORDER BY version DESC LIMIT 1', id), 'There is no pending quotation.', 409);
        if (input.version !== quote.version) throw new Problem(409, 'A newer quotation is available. Review it before continuing.');
        const accepted = ['accept', 'accept_extra'].includes(action);
        if (accepted && quote.valid_until < localDay()) throw new Problem(409, 'This quotation has expired. Ask the company for an updated estimate.');
        const notes = accepted ? '' : string(input.notes, 'Your message', 1600, 3);
        const state = accepted ? 'accepted' : action === 'clarify' ? 'clarification' : 'declined';
        run('UPDATE quotes SET state=? WHERE request_id=? AND version=?', state, id, quote.version);
        if (action === 'accept') run('UPDATE requests SET accepted_version=?,accepted_total=?,accepted_at=? WHERE id=?', quote.version, quote.total, stamp, id);
        message = `Quotation v${quote.version} ${state === 'clarification' ? 'clarification requested' : state}`;
        if (notes) message += ' · ' + notes;
        break;
      }
      case 'schedule': {
        const technician = string(input.technician, 'Technician name', 100);
        const contact = string(input.contact, 'Technician contact', 100);
        const starts = iso(input.starts, 'Visit start');
        const ends = iso(input.ends, 'Visit end');
        if (ends <= starts || ends <= stamp) throw new Problem(400, 'Choose a visit window with a later end time in the future.');
        if (!get('SELECT 1 FROM quotes WHERE request_id=? AND version=? AND state=\'accepted\'', id, request.accepted_version)) {
          throw new Problem(409, 'An approved quotation is required before assignment.');
        }
        run(`INSERT INTO visits VALUES (?,?,?,?,?,?,'scheduled') ON CONFLICT(request_id) DO UPDATE SET
          technician=excluded.technician,contact=excluded.contact,starts=excluded.starts,ends=excluded.ends,status='scheduled'`,
          randomUUID(), id, technician, contact, starts, ends);
        message = 'Visit scheduled with ' + technician;
        break;
      }
      case 'start':
        run("UPDATE visits SET status='in_progress' WHERE request_id=?", id);
        message = 'Technician visit started';
        break;
      case 'complete': {
        const notes = string(input.notes, 'Completion and diagnosis notes', 2400, 4);
        const actual = money(input.actual, 'Actual charges');
        const additional = get("SELECT COALESCE(SUM(total),0) AS total FROM quotes WHERE request_id=? AND kind='additional' AND state='accepted'", id)!.total;
        if (actual > request.accepted_total + additional) throw new Problem(409, 'Send an additional cost quotation and get owner approval before completing this visit.');
        run("UPDATE visits SET status='completed' WHERE request_id=?", id);
        run('UPDATE requests SET completion_notes=?,actual=? WHERE id=?', notes, actual, id);
        message = 'Work completed and actual charges recorded';
        break;
      }
      case 'cancel':
        message = 'Request cancelled · ' + string(input.notes, 'Reason', 1600, 3);
        run("UPDATE quotes SET state='cancelled' WHERE request_id=? AND state='issued'", id);
        run("UPDATE visits SET status='cancelled' WHERE request_id=?", id);
        break;
      case 'review': message = 'Company accepted the request for review'; break;
      case 'ask': message = 'More information requested · ' + string(input.notes, 'Details needed', 1600, 3); break;
      case 'reply': message = 'Owner provided information · ' + string(input.notes, 'Your reply', 1600, 3); break;
      default: message = 'Request closed';
    }
    run('UPDATE requests SET status=?,revision=revision+1,updated=? WHERE id=?', rule.to, stamp, id);
    log(id, user.name, message, stamp);
    if (user.role === 'admin') {
      notify(request.owner_id, message.split(' · ')[0], detailForNotification, '/owner/requests/' + id, stamp, action === 'quote' || action === 'extra' || action === 'schedule');
      const introduction = request.owner_language === 'gu' ? 'Spandan AI તરફથી service update' : 'Service update from Spandan AI';
      const update = `${introduction}\n${request.device_name} · ${requestCode(request)}\n${message}`;
      queueWhatsAppService(id, request.owner_id, update);
      queueEmailService(id, request.owner_id, update);
    }
    else notifyCompany(message.split(' · ')[0], detailForNotification, '/admin/requests/' + id, stamp);
    return requestDetail(user, id);
  });
}
