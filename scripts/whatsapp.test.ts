import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.DATABASE_PATH = ':memory:';
process.env.DEMO_MODE = 'false';
process.env.WHATSAPP_PORTAL_URL = 'https://portal.spandan.example';
const { all, get, run } = await import('../src/db.ts');
const { ingest, validateDeviceEvent } = await import('../src/telemetry.ts');
const { canManageWhatsApp, deliverWhatsAppAlert, deliverWhatsAppService, queueWhatsAppService, whatsappPhone } = await import('../src/whatsapp.ts');

test('a live critical incident queues one localized repair alert for the opted-in device owner', async () => {
  run("INSERT INTO users (id,name,email,password,role,language) VALUES ('owner','Owner','owner@example.com','','owner','gu')");
  run("INSERT INTO users (id,name,email,password,role) VALUES ('company','Company','company@example.com','','admin')");
  const owner = get<import('../src/db.ts').User>("SELECT * FROM users WHERE id='owner'")!;
  const company = get<import('../src/db.ts').User>("SELECT * FROM users WHERE id='company'")!;
  assert.equal(canManageWhatsApp(owner), false);
  assert.equal(canManageWhatsApp({ ...company, id: 'company-1' }), false);
  assert.equal(canManageWhatsApp(company), true);
  assert.equal(whatsappPhone('12345'), null);
  const number = whatsappPhone('+91 (90000) 00000');
  assert.equal(number, '919000000000');
  for (const [id, demo] of [['FIELD', 0], ['DEMO', 1]] as const) {
    run(`INSERT INTO devices (id,serial,owner_id,name,site,purchased,warranty,demo)
      VALUES (?,?,'owner','North Pump','','','',?)`, id, id, demo);
  }

  let observed = Date.now() - 1000;
  const reading = (eventId: string, source = 'live', type = 'unusual_sound') => validateDeviceEvent({
    eventId, observedAt: new Date(observed += 10).toISOString(), source, type, audioQuality: 'usable', modelVersion: 'test'
  });
  ingest('FIELD', reading('before-opt-in'));
  assert.equal(all('SELECT * FROM whatsapp_outbox').length, 0);
  ingest('FIELD', reading('recovery-1', 'live', 'pump_sound'));
  run("INSERT INTO whatsapp_preferences VALUES ('owner',?)", number);
  ingest('DEMO', reading('demo-live'));
  ingest('FIELD', reading('replay', 'replay'));
  assert.equal(all('SELECT * FROM whatsapp_outbox').length, 0);
  const alertId = ingest('FIELD', reading('first-incident')).alertId;
  assert.match(alertId ?? '', /^[\da-f-]{36}$/);
  assert.equal(ingest('FIELD', reading('next-reading')).alertId, alertId);
  assert.equal(ingest('FIELD', reading('first-incident')).duplicate, true);
  assert.deepEqual(all('SELECT state FROM whatsapp_outbox').map(row => row.state), ['queued']);
  assert.equal(get("SELECT count(*) AS count FROM notifications WHERE user_id='company' AND link=?", '/admin/alerts/' + alertId)?.count, 1);

  let count = 0;
  const send = async (phone: string, message: string, id: string) => {
    assert.equal(phone, number);
    assert.match(message, /North Pump \(FIELD\).*રિપેર/u);
    assert.ok(message.endsWith('https://portal.spandan.example/owner/alerts/' + alertId));
    assert.ok(id);
    count++;
    return true;
  };
  await Promise.all([deliverWhatsAppAlert(send), deliverWhatsAppAlert(send)]);
  assert.equal(count, 1);
  assert.equal(get('SELECT state FROM whatsapp_outbox WHERE alert_id=?', alertId!)?.state, 'submitted');

  ingest('FIELD', reading('recovery-2', 'live', 'pump_sound'));
  const recoveredId = ingest('FIELD', reading('second-incident')).alertId!;
  ingest('FIELD', reading('recovery-3', 'live', 'pump_sound'));
  const changedNumberId = ingest('FIELD', reading('third-incident')).alertId!;
  run("UPDATE whatsapp_preferences SET phone='919000000001' WHERE owner_id='owner'");
  await deliverWhatsAppAlert(send);
  assert.equal(count, 1);
  for (const id of [recoveredId, changedNumberId]) {
    assert.equal(get('SELECT state FROM whatsapp_outbox WHERE alert_id=?', id)?.state, 'cancelled');
  }

  run(`INSERT INTO requests (id,public_id,device_id,owner_id,target,issue,status,created,updated,submission_key)
    VALUES ('service-1',1,'FIELD','owner','pump','Inspection requested','under_review',?,?, 'service-key')`, new Date().toISOString(), new Date().toISOString());
  queueWhatsAppService('service-1', 'owner', 'Spandan AI service update\nPlease arrange a pump inspection.');
  assert.equal(get('SELECT state FROM whatsapp_service_outbox WHERE request_id=?', 'service-1')?.state, 'queued');
  await deliverWhatsAppService(async (phone, message, messageId) => {
    assert.equal(phone, '919000000001');
    assert.match(message, /pump inspection/);
    assert.ok(messageId);
    return true;
  });
  assert.equal(get('SELECT state FROM whatsapp_service_outbox WHERE request_id=?', 'service-1')?.state, 'submitted');
});
