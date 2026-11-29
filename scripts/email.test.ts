import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.DATABASE_PATH = ':memory:';
process.env.DEMO_MODE = 'false';
process.env.SMTP_TO = '25cs019@charusat.edu.in';
const { all, get, run } = await import('../src/db.ts');
const { ingest, validateDeviceEvent } = await import('../src/telemetry.ts');
const { deliverEmail, queueEmailService } = await import('../src/email.ts');

test('live critical incidents and service updates queue to the registered owner only once', async () => {
  run("INSERT INTO users(id,name,email,password,role) VALUES ('owner','Owner','owner@example.com','','owner')");
  run("INSERT INTO devices(id,serial,owner_id,name,site,purchased,warranty) VALUES ('P1','P1','owner','Pump 1','','','')");
  let tick = Date.now() - 1000;
  const reading = (eventId: string, type: string, source = 'live') => validateDeviceEvent({
    eventId, observedAt: new Date(tick += 10).toISOString(), source, type,
    audioQuality: 'usable', modelVersion: 'test'
  });
  const alertId = ingest('P1', reading('one', 'unusual_sound')).alertId;
  assert.ok(alertId);
  ingest('P1', reading('two', 'unusual_sound'));
  assert.equal(all('SELECT * FROM email_outbox').length, 1);
  const first = get('SELECT * FROM email_outbox')!;
  assert.equal(first.recipient, '25cs019@charusat.edu.in');
  assert.match(first.body, /repair/);
  let sends = 0;
  await Promise.all([deliverEmail(async job => { sends++; assert.equal(job.recipient, '25cs019@charusat.edu.in'); return 'test-id'; }),
    deliverEmail(async () => { sends++; return 'unexpected'; })]);
  assert.equal(sends, 1);
  assert.equal(get('SELECT state FROM email_outbox WHERE id=?', first.id)?.state, 'submitted');

  ingest('P1', reading('clear', 'pump_sound'));
  const resolvedId = ingest('P1', reading('three', 'unusual_sound')).alertId;
  ingest('P1', reading('clear-again', 'pump_sound'));
  await deliverEmail(async () => { sends++; return 'unexpected'; });
  assert.equal(get('SELECT state FROM email_outbox WHERE event_key=?', 'alert:' + resolvedId)?.state, 'cancelled');
  assert.equal(sends, 1);

  queueEmailService('request-1', 'owner', 'Please book a repair.');
  queueEmailService('request-1', 'owner', 'Please book a repair.');
  assert.equal(all("SELECT * FROM email_outbox WHERE event_key LIKE 'service:%'").length, 1);
  await deliverEmail(async job => { sends++; assert.match(job.body, /book a repair/); return 'service-id'; });
  assert.equal(sends, 2);
});
