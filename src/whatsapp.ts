import makeWASocket, { Browsers, BufferJSON, DEFAULT_CONNECTION_CONFIG, DisconnectReason, generateMessageIDV2, initAuthCreds, jidNormalizedUser, proto } from 'baileys';
import type { AuthenticationCreds, AuthenticationState, WASocket } from 'baileys';
import qrcode from 'qrcode';
import { demo, get, now, run, transaction } from './db.ts';
import type { User } from './db.ts';

const portal = process.env.WHATSAPP_PORTAL_URL;
const portalUrl = portal ? new URL(portal) : null;
if (portalUrl && (portalUrl.protocol !== 'https:' || portalUrl.username || portalUrl.password)) {
  throw new Error('WHATSAPP_PORTAL_URL must be a public HTTPS portal URL.');
}

export function whatsappPhone(value: string) {
  const compact = value.replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact.slice(1) : null;
}

export function queueWhatsApp(alertId: string, ownerId: string) {
  if (demo) return;
  run(`INSERT INTO whatsapp_outbox (alert_id,owner_id,phone,state,updated)
    SELECT ?,owner_id,phone,'queued',? FROM whatsapp_preferences WHERE owner_id=?`, alertId, now(), ownerId);
}

export function queueWhatsAppService(requestId: string, ownerId: string, update: string) {
  if (demo) return;
  run(`INSERT OR IGNORE INTO whatsapp_service_outbox (request_id,owner_id,phone,message,state,updated)
    SELECT ?,p.owner_id,p.phone,?,'queued',? FROM whatsapp_preferences p WHERE p.owner_id=?`,
    requestId, update, now(), ownerId);
}

function readAuth(category: string, id: string) {
  const entry = get<{ value: string }>('SELECT value FROM whatsapp_auth WHERE category=? AND id=?', category, id);
  return entry ? JSON.parse(entry.value, BufferJSON.reviver) : undefined;
}

function writeAuth(category: string, id: string, value: unknown) {
  if (value == null) run('DELETE FROM whatsapp_auth WHERE category=? AND id=?', category, id);
  else run('INSERT OR REPLACE INTO whatsapp_auth VALUES (?,?,?)', category, id, JSON.stringify(value, BufferJSON.replacer));
}

type Connection = 'disabled' | 'disconnected' | 'connecting' | 'pairing' | 'connected' | 'disconnecting' | 'error';
let connection: Connection = 'disconnected';
let qr: string | undefined;
let socket: WASocket | undefined;
let attempt = 0;
let reconnect: ReturnType<typeof setTimeout> | undefined;
let sending = false;
const logger = DEFAULT_CONNECTION_CONFIG.logger.child({ integration: 'spandan' });
logger.level = 'silent';
const linked = (creds?: AuthenticationCreds) => !!(creds?.me?.id && creds.account);

export function canManageWhatsApp(user: User) {
  return !demo && user.role === 'admin' && user.id !== 'company-1';
}

export function whatsappStatus(user: User, includeQr = false) {
  if (!canManageWhatsApp(user)) return { connection: 'disabled' as const };
  return { connection, qr: includeQr ? qr : undefined };
}

export function connectWhatsApp() {
  if (demo || socket || connection === 'disconnecting') return;
  clearTimeout(reconnect);
  reconnect = undefined;
  connection = 'connecting';
  qr = undefined;
  const turn = ++attempt;
  const auth: AuthenticationState = {
    creds: readAuth('credentials', '') ?? initAuthCreds(),
    keys: {
      get: (category, ids) => Object.fromEntries(ids.flatMap(id => {
        const value = readAuth(category, id);
        if (value === undefined) return [];
        return [[id, category === 'app-state-sync-key' ? proto.Message.AppStateSyncKeyData.fromObject(value) : value]];
      })),
      set: data => {
        if (turn !== attempt) return;
        transaction(() => {
          for (const [category, entries] of Object.entries(data)) {
            for (const [id, value] of Object.entries(entries)) writeAuth(category, id, value);
          }
        });
      }
    }
  };
  try {
    const current = makeWASocket({
      auth, logger, browser: Browsers.macOS('Desktop'), markOnlineOnConnect: false, syncFullHistory: false,
      shouldSyncHistoryMessage: () => false, emitOwnEvents: false,
      getMessage: async key => {
        if (!key.fromMe || !key.id) return;
        const entry = get<{ phone: string; message: string }>(`SELECT phone,message FROM whatsapp_outbox WHERE message_id=?
          UNION ALL SELECT phone,message FROM whatsapp_service_outbox WHERE message_id=? LIMIT 1`, key.id, key.id);
        if (!entry) return;
        const recipient = entry.phone + '@s.whatsapp.net';
        if (jidNormalizedUser(key.remoteJid ?? undefined) === recipient || jidNormalizedUser(key.remoteJidAlt) === recipient) {
          return { extendedTextMessage: { text: entry.message } };
        }
      }
    });
    socket = current;
    let qrVersion = 0;
    current.ev.on('creds.update', () => {
      if (turn === attempt) writeAuth('credentials', '', auth.creds);
    });
    current.ev.on('connection.update', update => {
      if (socket !== current) return;
      if (update.isNewLogin) {
        qr = undefined;
        connection = 'connecting';
      }
      if (update.qr) {
        connection = 'pairing';
        const version = ++qrVersion;
        // QR generation runs asynchronously. Ignore a code from an old socket or a completed pairing.
        void qrcode.toDataURL(update.qr, { width: 248, margin: 4 }).then(image => {
          if (socket === current && connection === 'pairing' && qrVersion === version) qr = image;
        }).catch(() => console.error('WhatsApp pairing QR could not be rendered.'));
      }
      if (update.connection === 'open') {
        qr = undefined;
        connection = 'connected';
      }
      if (update.connection !== 'close') return;
      socket = undefined;
      qr = undefined;
      const code = (update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      if (code === DisconnectReason.loggedOut || code === DisconnectReason.badSession || code === DisconnectReason.multideviceMismatch) {
        attempt++;
        run('DELETE FROM whatsapp_auth');
      }
      const reconnectable = code === DisconnectReason.restartRequired || (linked(auth.creds) &&
        (code === DisconnectReason.connectionClosed || code === DisconnectReason.connectionLost || code === DisconnectReason.unavailableService));
      connection = reconnectable ? 'connecting' : code === DisconnectReason.loggedOut ? 'disconnected' : 'error';
      if (reconnectable) reconnect = setTimeout(connectWhatsApp, code === DisconnectReason.restartRequired ? 250 : 5000).unref();
    });
  } catch {
    connection = 'error';
    console.error('WhatsApp connection could not be started.');
  }
}

export async function disconnectWhatsApp() {
  if (connection === 'disconnecting') return;
  clearTimeout(reconnect);
  reconnect = undefined;
  const previous = socket;
  const wasConnected = connection === 'connected';
  connection = 'disconnecting';
  socket = undefined;
  qr = undefined;
  attempt++;
  try {
    if (wasConnected) await previous?.logout();
  } catch {
    console.error('WhatsApp did not confirm unlinking the companion device.');
  } finally {
    void previous?.end(undefined);
    run('DELETE FROM whatsapp_auth');
    connection = 'disconnected';
  }
}

type SendAlert = (phone: string, message: string, messageId: string) => Promise<boolean>;

export async function deliverWhatsAppAlert(send: SendAlert) {
  const job = transaction(() => {
    run(`UPDATE whatsapp_outbox SET state='cancelled',updated=? WHERE state='queued' AND NOT EXISTS (
      SELECT 1 FROM alerts a JOIN devices d ON d.id=a.device_id JOIN whatsapp_preferences p ON p.owner_id=d.owner_id
      WHERE a.id=whatsapp_outbox.alert_id AND a.active=1 AND a.archived=0 AND p.owner_id=whatsapp_outbox.owner_id
      AND p.phone=whatsapp_outbox.phone AND NOT EXISTS (SELECT 1 FROM requests r WHERE r.alert_id=a.id))`, now());
    const pending = get<{ alert_id: string; phone: string; language: string; name: string; device_id: string }>(`
      SELECT w.alert_id,w.phone,u.language,d.name,d.id AS device_id FROM whatsapp_outbox w
      JOIN alerts a ON a.id=w.alert_id JOIN devices d ON d.id=a.device_id JOIN users u ON u.id=w.owner_id
      WHERE w.state='queued' ORDER BY w.updated,w.alert_id LIMIT 1`);
    if (!pending) return;
    const device = `${pending.name} (${pending.device_id})`;
    const message = pending.language === 'gu'
      ? `Spandan AI: તમારા ${device} પંપ માટે ગંભીર અવાજનું અલર્ટ મળ્યું છે. તપાસ કે રિપેર બુક કરવા માટે આ મેસેજનો જવાબ આપો.`
      : `Spandan AI: We detected a critical sound alert on your pump ${device}. Reply to this message to arrange an inspection or repair.`;
    const link = portalUrl ? new URL('/owner/alerts/' + pending.alert_id, portalUrl).href : '';
    const body = link ? `${message}\n\n${link}` : message;
    const messageId = generateMessageIDV2();
    run("UPDATE whatsapp_outbox SET state='sending',updated=?,message_id=?,message=? WHERE alert_id=?", now(), messageId, body, pending.alert_id);
    return { ...pending, body, messageId };
  });
  if (!job) return;
  let submitted = false;
  try {
    submitted = await send(job.phone, job.body, job.messageId);
  } catch {
    console.error('WhatsApp submission could not be confirmed for alert', job.alert_id);
  }
  run('UPDATE whatsapp_outbox SET state=?,updated=? WHERE alert_id=?', submitted ? 'submitted' : 'unconfirmed', now(), job.alert_id);
}

export async function deliverWhatsAppService(send: SendAlert) {
  const job = transaction(() => {
    run(`UPDATE whatsapp_service_outbox SET state='cancelled',updated=? WHERE state='queued' AND NOT EXISTS (
      SELECT 1 FROM whatsapp_preferences p WHERE p.owner_id=whatsapp_service_outbox.owner_id AND p.phone=whatsapp_service_outbox.phone)`, now());
    const pending = get<{ id: number; phone: string; message: string }>(`
      SELECT id,phone,message FROM whatsapp_service_outbox WHERE state='queued' ORDER BY updated,id LIMIT 1`);
    if (!pending) return;
    const messageId = generateMessageIDV2();
    run("UPDATE whatsapp_service_outbox SET state='sending',updated=?,message_id=? WHERE id=?", now(), messageId, pending.id);
    return { ...pending, messageId };
  });
  if (!job) return;
  let submitted = false;
  try {
    submitted = await send(job.phone, job.message, job.messageId);
  } catch {
    console.error('WhatsApp service update could not be confirmed for outbox item', job.id);
  }
  run('UPDATE whatsapp_service_outbox SET state=?,updated=? WHERE id=?', submitted ? 'submitted' : 'unconfirmed', now(), job.id);
}

export function startWhatsApp() {
  if (demo) return;
  run("UPDATE whatsapp_outbox SET state='unconfirmed',updated=? WHERE state='sending'", now());
  run("UPDATE whatsapp_service_outbox SET state='unconfirmed',updated=? WHERE state='sending'", now());
  if (linked(readAuth('credentials', ''))) connectWhatsApp();
  setInterval(async () => {
    const current = socket;
    if (!current || connection !== 'connected' || sending) return;
    sending = true;
    try {
      await deliverWhatsAppAlert(async (phone, message, messageId) => {
        const sent = await current.sendMessage(phone + '@s.whatsapp.net', { text: message, linkPreview: null }, { messageId });
        return !!sent?.key.id;
      });
      await deliverWhatsAppService(async (phone, message, messageId) => {
        const sent = await current.sendMessage(phone + '@s.whatsapp.net', { text: message, linkPreview: null }, { messageId });
        return !!sent?.key.id;
      });
    } catch {
      console.error('WhatsApp outbox could not be processed.');
    } finally {
      sending = false;
    }
  }, 1000).unref();
}
