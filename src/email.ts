import nodemailer from 'nodemailer';
import { demo, get, now, run, transaction } from './db.ts';
import type { User } from './db.ts';

const host = process.env.SMTP_HOST || 'smtp-relay.brevo.com';
const port = Number(process.env.SMTP_PORT || 587);
const user = process.env.SMTP_USER;
const key = process.env.SMTP_KEY;
const from = process.env.SMTP_FROM;
const fixedRecipient = process.env.SMTP_TO;
const portal = process.env.WHATSAPP_PORTAL_URL;

export function canManageEmail(account: User) {
  return !demo && account.role === 'admin' && account.id !== 'company-1';
}

export function emailStatus() {
  return { configured: !!(user && key && from), enabled: process.env.SMTP_ENABLED === 'true', from: from || null,
    recipient: fixedRecipient || null };
}

function transporter() {
  if (!user || !key || !from) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT must be a valid port.');
  return nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user, pass: key }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000 });
}

function queue(eventKey: string, ownerId: string, subject: string, body: string) {
  if (demo) return false;
  if (fixedRecipient && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fixedRecipient)) throw new Error('SMTP_TO must be an email address.');
  const result = run(`INSERT OR IGNORE INTO email_outbox(event_key,owner_id,recipient,subject,body,state,updated)
    SELECT ?,id,COALESCE(?,email),?,?,'queued',? FROM users WHERE id=? AND role='owner'`,
    eventKey, fixedRecipient || null, subject, body, now(), ownerId);
  return result.changes > 0;
}

export function queueEmailAlert(alertId: string, ownerId: string, deviceName: string, deviceId: string) {
  const owner = get<{ language: string }>('SELECT language FROM users WHERE id=?', ownerId);
  const subject = `Spandan AI: Critical pump alert - ${deviceName}`;
  const body = owner?.language === 'gu'
    ? `Spandan AI: તમારા ${deviceName} (${deviceId}) પંપ માટે ગંભીર અવાજનું અલર્ટ મળ્યું છે. કૃપા કરીને પંપની તપાસ કરો અને તપાસ અથવા રિપેર માટે કંપનીનો સંપર્ક કરો.`
    : `Spandan AI: A critical sound alert was detected on your pump ${deviceName} (${deviceId}). Please check the pump and contact the company to arrange an inspection or repair.`;
  const link = portal ? new URL('/owner/alerts/' + alertId, portal).href : '';
  queue('alert:' + alertId, ownerId, subject, link ? `${body}\n\n${link}` : body);
}

export function queueEmailService(requestId: string, ownerId: string, message: string) {
  return queue(`service:${requestId}:${message}`, ownerId, 'Spandan AI: Service update', message);
}

type Job = { id: number; recipient: string; subject: string; body: string };
export async function deliverEmail(send: (job: Job) => Promise<string>) {
  const job = transaction(() => {
    run(`UPDATE email_outbox SET state='cancelled',updated=? WHERE state='queued' AND event_key LIKE 'alert:%'
      AND NOT EXISTS (SELECT 1 FROM alerts a WHERE 'alert:' || a.id=email_outbox.event_key AND a.active=1 AND a.archived=0)`, now());
    const pending = get<Job>("SELECT id,recipient,subject,body FROM email_outbox WHERE state='queued' ORDER BY id LIMIT 1");
    if (pending) run("UPDATE email_outbox SET state='sending',updated=? WHERE id=?", now(), pending.id);
    return pending;
  });
  if (!job) return;
  try {
    const messageId = await send(job);
    run("UPDATE email_outbox SET state='submitted',updated=?,message_id=?,error=NULL WHERE id=?", now(), messageId, job.id);
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : 'SMTP submission failed';
    run("UPDATE email_outbox SET state='unconfirmed',updated=?,error=? WHERE id=?", now(), detail, job.id);
    console.error('Email submission could not be confirmed for outbox item', job.id, detail);
  }
}

export function startEmail() {
  if (demo) return;
  run("UPDATE email_outbox SET state='unconfirmed',updated=?,error='Interrupted while sending' WHERE state='sending'", now());
  if (process.env.SMTP_ENABLED !== 'true') {
    console.log('SMTP email delivery is paused pending sender verification.');
    return;
  }
  const transport = transporter();
  if (!transport) {
    console.log('SMTP email delivery is waiting for SMTP_USER, SMTP_KEY and SMTP_FROM.');
    return;
  }
  let sending = false;
  setInterval(async () => {
    if (sending) return;
    sending = true;
    try {
      await deliverEmail(async job => {
        const result = await transport.sendMail({ from, to: job.recipient, subject: job.subject, text: job.body });
        if (!result.accepted.includes(job.recipient)) throw new Error('Recipient was not accepted by SMTP relay');
        return result.messageId;
      });
    } finally {
      sending = false;
    }
  }, 1000).unref();
}

export async function sendTestEmail(recipient: string) {
  const transport = transporter();
  if (!transport || !from) throw new Error('Set SMTP_USER, SMTP_KEY and SMTP_FROM in .env first.');
  const result = await transport.sendMail({ from, to: recipient, subject: 'Spandan AI SMTP test',
    text: 'This is a test email from Spandan AI via Brevo SMTP.' });
  if (!result.accepted.includes(recipient)) throw new Error('Recipient was not accepted by SMTP relay.');
  return result.messageId;
}
