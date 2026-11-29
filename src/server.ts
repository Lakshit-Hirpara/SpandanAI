import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, checkPassword, demo, digest, get, hashPassword, now, run, secret, transaction } from './db.ts';
import type { Row, User } from './db.ts';
import {
  alertFor, changeRequest, deviceFor, deviceProjection, offlineCutoff, optional, Problem,
  requestDetail, requestFor, requireValue, string, submitRequest
} from './domain.ts';
import { demoAccounts, seedDemo } from './seed.ts';
import { ingest, simulate, simulations, validateDeviceEvent } from './telemetry.ts';
import { canManageWhatsApp, connectWhatsApp, disconnectWhatsApp, queueWhatsAppService, startWhatsApp, whatsappPhone, whatsappStatus } from './whatsapp.ts';
import { canManageEmail, emailStatus, queueEmailService, sendTestEmail, startEmail } from './email.ts';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const secure = process.env.SECURE_COOKIES === 'true';
const tileUrl = process.env.MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const tileOrigin = new URL(tileUrl).origin;
if (!tileOrigin.startsWith('https://') || !['{z}', '{x}', '{y}'].every(part => tileUrl.includes(part))) {
  throw new Error('MAP_TILE_URL must be an HTTPS raster URL containing {z}, {x} and {y}.');
}
const tiles = {
  url: tileUrl,
  attribution: process.env.MAP_TILE_ATTRIBUTION || 'OpenStreetMap contributors',
  link: process.env.MAP_TILE_ATTRIBUTION_URL || 'https://www.openstreetmap.org/copyright'
};
const ttl = 86400 * 7;
const profile = 'id,name,email,phone,role,language,in_app';
const invalidAccountHash = hashPassword(secret());
if (demo) seedDemo();

function send(response: ServerResponse, data: unknown, status = 200) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}
function cookie(req: IncomingMessage) {
  return req.headers.cookie?.match(/(?:^|;\s*)spandan_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
}
function session(req: IncomingMessage) {
  const token = cookie(req);
  if (!token) return null;
  return get<User>(`SELECT ${profile} FROM users WHERE id=(SELECT user_id FROM sessions WHERE token=? AND expires>?)`,
    digest(token), Date.now()) ?? null;
}
function setCookie(res: ServerResponse, value: string, seconds: number) {
  res.setHeader('Set-Cookie', `spandan_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? '; Secure' : ''}`);
}
function login(res: ServerResponse, id: string, previous?: string) {
  const token = secret();
  transaction(() => {
    if (previous) run('DELETE FROM sessions WHERE token=?', digest(previous));
    run('DELETE FROM sessions WHERE expires<=?', Date.now());
    run('INSERT INTO sessions VALUES (?,?,?)', digest(token), id, Date.now() + ttl * 1000);
  });
  setCookie(res, token, ttl);
  return get<User>(`SELECT ${profile} FROM users WHERE id=?`, id);
}

const attempts = new Map<string, { count: number; expires: number }>();
function throttle(req: IncomingMessage, label: string, limit: number) {
  const time = Date.now();
  if (attempts.size > 1000) for (const [key, entry] of attempts) if (entry.expires < time) attempts.delete(key);
  if (attempts.size > 10000) throw new Problem(429, 'Too many attempts. Wait a few minutes and retry.');
  const key = (req.socket.remoteAddress ?? 'unknown') + label;
  const prior = attempts.get(key);
  const entry = prior && prior.expires > time ? prior : { count: 0, expires: time + 10 * 60 * 1000 };
  if (entry.count >= limit) throw new Problem(429, 'Too many attempts. Wait ten minutes and retry.');
  entry.count++;
  attempts.set(key, entry);
}
async function readJson(req: IncomingMessage): Promise<Row> {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new Problem(415, 'Send JSON with this request.');
  const chunks: Buffer[] = [];
  const limit = 2_900_000;
  if (Number(req.headers['content-length']) > limit) {
    req.resume();
    throw new Problem(413, 'The submission is too large. Use photos under 1 MB each.');
  }
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Problem(413, 'The submission is too large. Use photos under 1 MB each.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch { /* The response below covers malformed JSON. */ }
  throw new Problem(400, 'Send a valid JSON object.');
}
function emailAddress(input: unknown) {
  const email = string(input, 'Email', 254, 5).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Problem(400, 'Enter a valid email address.');
  return email;
}
function passwordValue(input: unknown) {
  if (typeof input !== 'string' || input.length < 10 || input.length > 120) throw new Problem(400, 'Use a password with 10–120 characters.');
  return input;
}
function eligibleCode(input: unknown) {
  const code = string(input, 'Activation code', 90, 6).toUpperCase();
  const entry = requireValue(get('SELECT * FROM activation_codes WHERE code=?', digest(code)), 'Activation code is invalid. Check the code on your device.', 400);
  if (entry.redeemed) throw new Problem(409, 'This activation code has already been redeemed.');
  if (entry.expires < Date.now()) throw new Problem(410, 'This activation code has expired. Contact Spandan support.');
  return entry;
}
function claim(code: Row, userId: string, fields: Row) {
  const stamp = now();
  const name = optional(fields.deviceName, 'Device nickname', 70);
  const site = optional(fields.site, 'Installation location', 120);
  const coordinates = location(fields);
  const result = run(`UPDATE devices SET owner_id=?,activated=?,name=COALESCE(?,name),site=COALESCE(?,site),
    lat=COALESCE(?,lat),lng=COALESCE(?,lng) WHERE id=? AND owner_id IS NULL`, userId, stamp, name || null,
    site || null, coordinates.lat, coordinates.lng, code.device_id);
  if (!result.changes) throw new Problem(409, 'This device has already been claimed.');
  run('UPDATE activation_codes SET redeemed=? WHERE code=?', stamp, code.code);
  return code.device_id;
}
function location(fields: Row) {
  if ((fields.lat == null || fields.lat === '') && (fields.lng == null || fields.lng === '')) return { lat: null, lng: null };
  const lat = Number(fields.lat);
  const lng = Number(fields.lng);
  if (fields.lat == null || fields.lat === '' || fields.lng == null || fields.lng === '' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Problem(400, 'Enter both latitude (−90 to 90) and longitude (−180 to 180).');
  }
  return { lat, lng };
}

function snapshot(user: User, includeWhatsAppQr: boolean) {
  const ownerParam = (user.role === 'owner' ? user.id : null);
  const devices = all(`SELECT ${deviceProjection} FROM devices d JOIN users u ON u.id=d.owner_id
    WHERE (? IS NULL OR d.owner_id=?) ORDER BY d.id`, offlineCutoff(), ownerParam, ownerParam);
  const alerts = all(`SELECT a.*,d.name AS device_name,d.site,r.id AS request_id,w.state AS whatsapp_state,e.state AS email_state
    FROM alerts a JOIN devices d ON d.id=a.device_id LEFT JOIN requests r ON a.id=r.alert_id LEFT JOIN whatsapp_outbox w ON w.alert_id=a.id
    LEFT JOIN email_outbox e ON e.event_key='alert:' || a.id
    WHERE a.archived=0 AND d.owner_id IS NOT NULL AND (? IS NULL OR d.owner_id=?) ORDER BY a.observed DESC`, ownerParam, ownerParam);
  const requests = all(`SELECT r.id,r.public_id,r.device_id,r.target,r.issue,r.status,r.revision,r.created,r.updated,r.owner_id,
    d.name AS device_name,d.site,d.demo,u.name AS owner_name,q.total AS quote_total,q.version AS quote_version,
    v.technician,v.starts AS visit_starts,v.status AS visit_status
    FROM requests r JOIN devices d ON d.id=r.device_id JOIN users u ON u.id=r.owner_id
    LEFT JOIN quotes q ON q.request_id=r.id AND q.version=(SELECT MAX(version) FROM quotes WHERE request_id=r.id)
    LEFT JOIN visits v ON v.request_id=r.id WHERE (? IS NULL OR r.owner_id=?) ORDER BY r.updated DESC`, ownerParam, ownerParam);
  const histories = Object.fromEntries(devices.map(device => [device.id, all(`SELECT id,observed,received,score,source,type,quality,model,duration,battery
    FROM events WHERE device_id=? ORDER BY observed DESC LIMIT 36`, device.id).reverse()]));
  const notifications = all('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30', user.id);
  const notificationCount = get('SELECT COUNT(*) AS count FROM notifications WHERE user_id=? AND seen IS NULL', user.id)?.count ?? 0;
  const customers = user.role === 'admin' ? all(`SELECT u.id,u.name,u.email,u.phone,COUNT(d.id) AS device_count
    FROM users u LEFT JOIN devices d ON d.owner_id=u.id WHERE u.role='owner' GROUP BY u.id ORDER BY u.name`) : [];
  const whatsapp = user.role === 'admin' ? whatsappStatus(user, includeWhatsAppQr) : null;
  const whatsappNumber = user.role === 'owner' ? get('SELECT phone FROM whatsapp_preferences WHERE owner_id=?', user.id)?.phone : null;
  return { user, devices, alerts, requests, histories, notifications, notificationCount, customers, demo, tiles, whatsapp,
    email: user.role === 'admin' ? { ...emailStatus(), available: canManageEmail(user) } : null,
    whatsappOptIn: !!whatsappNumber,
    simulator: demo && user.role === 'owner' ? simulations(user) : {} };
}

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const method = req.method;
  const path = url.pathname;
  if (method !== 'GET' && method !== 'POST') throw new Problem(405, 'This method is unavailable.');
  if (method === 'POST' && req.headers.origin) {
    const origin = URL.canParse(req.headers.origin) ? new URL(req.headers.origin) : null;
    if (!origin || origin.host !== req.headers.host || !['http:', 'https:'].includes(origin.protocol)) throw new Problem(403, 'Open the portal and retry from this website.');
  }

  if (method === 'GET' && path === '/api/session') return send(res, { user: session(req), demo });
  if (method === 'POST' && path === '/api/device-events') {
    const bearer = req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
    const replayUser = !bearer && demo ? session(req) : null;
    if (replayUser?.role === 'owner') {
      const input = await readJson(req);
      if (input.source !== 'replay') throw new Problem(401, 'A device key is required for live readings.');
      const device = deviceFor(replayUser, string(input.deviceId, 'Device ID', 55));
      if (!device.demo) throw new Problem(403, 'Select one of your demo devices.');
      if (get("SELECT 1 FROM events WHERE device_id=? AND source='live' LIMIT 1", device.id)) throw new Problem(409, 'Replay is unavailable on a device with live readings.');
      if (get('SELECT 1 FROM demo_scenarios WHERE device_id=?', device.id)) throw new Problem(409, 'Reset this device’s simulation before replaying an alert.');
      return send(res, ingest(device.id, validateDeviceEvent({
        eventId: input.eventId ?? randomUUID(), observedAt: now(), source: 'replay', type: 'unusual_sound',
        audioQuality: 'usable', modelVersion: 'demo-replay-v1', durationSeconds: 30, score: 0.86
      })));
    }
    if (!bearer) throw new Problem(401, 'A device key is required.');
    const input = await readJson(req);
    const deviceId = string(input.deviceId ?? input.pumpId, 'Device ID', 55);
    const device = get('SELECT key_hash FROM devices WHERE id=?', deviceId);
    if (!device?.key_hash || !timingSafeEqual(Buffer.from(device.key_hash), Buffer.from(digest(bearer)))) {
      throw new Problem(401, 'Device credentials are invalid.');
    }
    return send(res, ingest(deviceId, validateDeviceEvent(input)), 200);
  }
  if (method === 'POST' && path === '/api/login') {
    throttle(req, 'login', 28);
    const input = await readJson(req);
    const requestedDemo: unknown = input.demo;
    if (demo && (requestedDemo === 'owner' || requestedDemo === 'admin')) {
      const account = get('SELECT id FROM users WHERE email=? AND id=?', demoAccounts[requestedDemo].email, requestedDemo === 'owner' ? 'owner-1' : 'company-1');
      if (!account) throw new Problem(409, 'Run the demo seed before signing in.');
      return send(res, { user: login(res, account.id, cookie(req)) });
    }
    const email = emailAddress(input.email);
    const password = passwordValue(input.password);
    const user = get('SELECT id,password FROM users WHERE email=?', email);
    if (!checkPassword(password, user?.password ?? invalidAccountHash) || !user) throw new Problem(401, 'Email or password is incorrect.');
    return send(res, { user: login(res, user.id, cookie(req)) });
  }
  if (method === 'POST' && path === '/api/register') {
    throttle(req, 'activation', 24);
    const input = await readJson(req);
    const name = string(input.name, 'Full name', 90, 2);
    const email = emailAddress(input.email);
    const password = hashPassword(passwordValue(input.password));
    const id = randomUUID();
    transaction(() => {
      const code = eligibleCode(input.code);
      if (get('SELECT 1 FROM users WHERE email=?', email)) throw new Problem(409, 'An account with this email exists. Sign in to add another device.');
      run("INSERT INTO users (id,name,email,password,role) VALUES (?,?,?,?,'owner')", id, name, email, password);
      claim(code, id, input);
    });
    return send(res, { user: login(res, id, cookie(req)) }, 201);
  }
  if (method === 'POST' && path === '/api/forgot') {
    throttle(req, 'reset', 15);
    const input = await readJson(req);
    const email = emailAddress(input.email);
    if (!demo) throw new Problem(503, 'Password reset delivery is unavailable here. Contact the service desk.');
    const user = get('SELECT id FROM users WHERE email=?', email);
    if (!user) return send(res, { message: 'No local demo account uses that email.' });
    const token = secret();
    transaction(() => {
      run('DELETE FROM resets WHERE user_id=? OR expires<?', user.id, Date.now());
      run('INSERT INTO resets VALUES (?,?,?)', digest(token), user.id, Date.now() + 20 * 60 * 1000);
    });
    return send(res, { message: 'Local demo reset link is ready.', link: '/reset-password?token=' + token });
  }
  if (method === 'POST' && path === '/api/reset') {
    throttle(req, 'reset', 15);
    const input = await readJson(req);
    const token = digest(string(input.token, 'Reset token', 75));
    const password = hashPassword(passwordValue(input.password));
    transaction(() => {
      const reset = requireValue(get('SELECT * FROM resets WHERE token=? AND expires>?', token, Date.now()), 'This reset link expired or was used. Request another one.', 410);
      run('UPDATE users SET password=? WHERE id=?', password, reset.user_id);
      run('DELETE FROM sessions WHERE user_id=?', reset.user_id);
      run('DELETE FROM resets WHERE user_id=?', reset.user_id);
    });
    setCookie(res, '', 0);
    return send(res, { message: 'Password updated. Sign in with your new password.' });
  }
  if (method === 'POST' && path === '/api/logout') {
    const token = cookie(req);
    if (token) run('DELETE FROM sessions WHERE token=?', digest(token));
    setCookie(res, '', 0);
    return send(res, {});
  }

  const user = requireValue(session(req), 'Your session ended. Sign in to continue.', 401);
  if (method === 'GET' && path === '/api/dashboard') return send(res, snapshot(user, url.searchParams.get('whatsapp') === '1'));
  if (method === 'POST' && path === '/api/whatsapp') {
    if (!canManageWhatsApp(user)) throw new Problem(403, 'Use a private company administrator account with demo mode disabled.');
    const input = await readJson(req);
    if (input.action === 'connect') connectWhatsApp();
    else if (input.action === 'disconnect') await disconnectWhatsApp();
    else throw new Problem(400, 'Choose Connect or Disconnect.');
    return send(res, whatsappStatus(user, true));
  }
  if (method === 'POST' && path === '/api/email/test') {
    if (!canManageEmail(user)) throw new Problem(403, 'Use a private company administrator account to test email.');
    const status = emailStatus();
    if (!status.configured || !status.enabled || !status.recipient) throw new Problem(409, 'Configure and enable company SMTP email first.');
    throttle(req, 'email-test-' + user.id, 3);
    await readJson(req);
    try {
      const messageId = await sendTestEmail(status.recipient);
      return send(res, { submitted: true, recipient: status.recipient, messageId });
    } catch (error) {
      console.error('Company SMTP test failed:', error instanceof Error ? error.message : error);
      throw new Problem(502, 'SMTP did not accept the test email. Check the server log.');
    }
  }
  const serviceId = path.match(/^\/api\/requests\/([^/]+)$/)?.[1];
  const serviceWhatsAppId = path.match(/^\/api\/requests\/([^/]+)\/whatsapp$/)?.[1];
  const serviceEmailId = path.match(/^\/api\/requests\/([^/]+)\/email$/)?.[1];
  if (method === 'GET' && serviceId) return send(res, requestDetail(user, serviceId));
  if (method === 'POST' && serviceEmailId) {
    if (!canManageEmail(user)) throw new Problem(403, 'Use a private company administrator account to send email updates.');
    const request = requestFor(user, serviceEmailId);
    const input = await readJson(req);
    const update = string(input.message, 'Email service message', 1600, 3);
    const message = `Service update from Spandan AI\n${request.device_name} · SR-${request.public_id}\n${update}`;
    if (!queueEmailService(request.id, request.owner_id, message)) throw new Problem(409, 'This exact email update was already queued.');
    return send(res, { queued: true, recipient: emailStatus().recipient || request.email }, 202);
  }
  if (method === 'POST' && serviceWhatsAppId) {
    if (!canManageWhatsApp(user)) throw new Problem(403, 'Use the linked company administrator account to send WhatsApp updates.');
    const request = requestFor(user, serviceWhatsAppId);
    if (!request.whatsapp_opt_in) throw new Problem(409, 'This customer has not enabled WhatsApp repair alerts.');
    const input = await readJson(req);
    const update = string(input.message, 'WhatsApp service message', 1600, 3);
    const prefix = request.owner_language === 'gu' ? `Spandan AI તરફથી service update\n${request.device_name} · SR-${request.public_id}` :
      `Service update from Spandan AI\n${request.device_name} · SR-${request.public_id}`;
    queueWhatsAppService(request.id, request.owner_id, `${prefix}\n${update}`);
    return send(res, { queued: true });
  }
  const attachment = path.match(/^\/api\/photos\/([^/]+)$/)?.[1];
  if (method === 'GET' && attachment) {
    const photo = requireValue(get('SELECT * FROM attachments WHERE id=?', attachment));
    requestFor(user, photo.request_id);
    res.writeHead(200, { 'Content-Type': photo.mime, 'Cache-Control': 'private, no-store' });
    return res.end(Buffer.from(photo.bytes));
  }
  if (method === 'POST' && path === '/api/notifications/read') {
    run('UPDATE notifications SET seen=? WHERE user_id=? AND seen IS NULL', now(), user.id);
    return send(res, {});
  }
  if (method === 'POST' && path === '/api/profile') {
    const input = await readJson(req);
    const phone = optional(input.phone, 'Contact number', 40);
    const number = whatsappPhone(phone);
    const optedIn = user.role === 'owner' && input.whatsapp === true;
    if (optedIn && !number) throw new Problem(400, 'Enter your WhatsApp number with its country code (for example, +91).');
    transaction(() => {
      run('UPDATE users SET name=?,phone=?,language=?,in_app=? WHERE id=?',
        string(input.name, 'Display name', 90, 2), phone, input.language === 'gu' ? 'gu' : 'en', Number(input.inApp === true), user.id);
      if (user.role !== 'owner') return;
      if (optedIn) run('INSERT OR REPLACE INTO whatsapp_preferences VALUES (?,?)', user.id, number);
      else if (input.whatsapp === false) run('DELETE FROM whatsapp_preferences WHERE owner_id=?', user.id);
      else run('DELETE FROM whatsapp_preferences WHERE owner_id=? AND phone<>?', user.id, number ?? '');
      run(`UPDATE whatsapp_outbox SET state='cancelled',updated=? WHERE owner_id=? AND state='queued' AND NOT EXISTS (
        SELECT 1 FROM whatsapp_preferences p WHERE p.owner_id=whatsapp_outbox.owner_id AND p.phone=whatsapp_outbox.phone)`, now(), user.id);
    });
    return send(res, { user: session(req) });
  }
  if (method === 'POST' && path === '/api/activate') {
    if (user.role !== 'owner') throw new Problem(403, 'Only owners can add a device.');
    throttle(req, 'activation', 24);
    const input = await readJson(req);
    return send(res, { id: transaction(() => claim(eligibleCode(input.code), user.id, input)) }, 201);
  }
  const deviceId = path.match(/^\/api\/devices\/([^/]+)$/)?.[1];
  if (deviceId && method === 'POST') {
    if (user.role !== 'owner') throw new Problem(403, 'Only the owner can edit an installation.');
    const input = await readJson(req);
    deviceFor(user, deviceId);
    const coordinates = location(input);
    run('UPDATE devices SET name=?,site=?,lat=?,lng=? WHERE id=?', string(input.name, 'Device nickname', 70),
      optional(input.site, 'Installation location', 120), coordinates.lat, coordinates.lng, deviceId);
    return send(res, {});
  }
  const alertId = path.match(/^\/api\/alerts\/([^/]+)\/ack$/)?.[1];
  if (alertId && method === 'POST') {
    if (user.role !== 'owner') throw new Problem(403, 'Only the owner can acknowledge this alert.');
    const alert = alertFor(user, alertId);
    transaction(() => {
      run('UPDATE alerts SET acknowledged=COALESCE(acknowledged,?) WHERE id=?', now(), alert.id);
      run('UPDATE notifications SET seen=COALESCE(seen,?) WHERE user_id=? AND link=?', now(), user.id, '/owner/alerts/' + alert.id);
    });
    return send(res, {});
  }
  if (method === 'POST' && path === '/api/requests') return send(res, submitRequest(user, await readJson(req)), 201);
  if (method === 'POST' && serviceId) return send(res, changeRequest(user, serviceId, await readJson(req)));
  if (method === 'POST' && path === '/api/simulate' && demo) {
    const input = await readJson(req);
    return send(res, simulate(user, string(input.device, 'Device', 60), string(input.action, 'Simulation action', 20)));
  }
  throw new Problem(404, 'This action is unavailable.');
}

const project = fileURLToPath(new URL('../', import.meta.url));
const publicDir = resolve(project, 'public');
const vendors: Record<string, string> = {
  '/vendor/leaflet.js': 'node_modules/leaflet/dist/leaflet.js',
  '/vendor/leaflet.css': 'node_modules/leaflet/dist/leaflet.css',
  '/vendor/leaflet.js.map': 'node_modules/leaflet/dist/leaflet.js.map',
  '/fonts/bricolage.woff2': 'node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2',
  '/fonts/instrument.woff2': 'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2',
  '/fonts/inter.woff2': 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  '/fonts/geist-mono.woff2': 'node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2'
};
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.map': 'application/json'
};
function staticFile(req: IncomingMessage, res: ServerResponse, path: string) {
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new Problem(405, 'This method is unavailable.');
  const isAppPage = /^\/(?:(?:login|register|forgot-password|reset-password|owner|admin)(?:\/[^.]*)?|showcase\/?)$/.test(path);
  const isPage = path === '/' || isAppPage;
  const pageFile = path === '/' ? 'editorial.html' : 'index.html';
  const vendor = Object.hasOwn(vendors, path) ? vendors[path] : null;
  const file = vendor ? resolve(project, vendor) : resolve(publicDir, isPage ? pageFile : '.' + path);
  if ((!vendor && !file.startsWith(publicDir + sep)) || !mime[extname(file)]) throw new Problem(404, 'Page unavailable.');
  let size: number;
  try {
    const stat = statSync(file);
    if (!stat.isFile()) throw new Error();
    size = stat.size;
  } catch { throw new Problem(404, 'File unavailable.'); }
  const ranged = extname(file) === '.mp4';
  const requested = ranged ? req.headers.range?.match(/^bytes=(\d*)-(\d*)$/) : null;
  let start = 0, end = size - 1;
  if (requested) {
    if (!requested[1] && requested[2]) start = Math.max(0, size - Number(requested[2]));
    else {
      start = Number(requested[1]);
      end = requested[2] ? Math.min(Number(requested[2]), end) : end;
    }
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size });
      return res.end();
    }
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  }
  if (ranged) res.setHeader('Accept-Ranges', 'bytes');
  res.writeHead(requested ? 206 : 200, {
    'Content-Type': mime[extname(file)], 'Content-Length': end - start + 1,
    'Cache-Control': isPage ? 'no-cache' : /^\/(media|fonts|vendor)\//.test(path) ? 'public, max-age=86400' : 'no-cache'
  });
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file, { start, end });
  res.once('close', () => stream.destroy());
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', `default-src 'self'; img-src 'self' data: ${tileOrigin}; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`);
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith('/api/')) await api(req, res, url);
    else staticFile(req, res, path);
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    if (error instanceof Problem) send(res, { error: error.message }, error.status);
    else if (error instanceof URIError) send(res, { error: 'Invalid URL.' }, 400);
    else {
      console.error(error);
      send(res, { error: 'Something interrupted this action. Please try again.' }, 500);
    }
  }
});
server.listen(port, host, () => {
  startWhatsApp();
  startEmail();
  const address = server.address();
  console.log(`Spandan AI running at http://${host}:${typeof address === 'object' && address ? address.port : port}`);
});
