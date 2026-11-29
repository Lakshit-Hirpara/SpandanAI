import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { renderPage } from '../public/views.js';

const folder = await mkdtemp(join(tmpdir(), 'spandan-email-'));
process.env.DATABASE_PATH = join(folder, 'email.sqlite');
process.env.DEMO_MODE = 'false';
const { get, hashPassword, now, run } = await import('../src/db.ts');
const password = 'EmailPortalTest!26';
run("INSERT INTO users(id,name,email,password,role) VALUES ('admin','Company','company@example.com',?,'admin')", hashPassword(password));
run("INSERT INTO users(id,name,email,password,role) VALUES ('owner','Owner','owner@example.com',?,'owner')", hashPassword(password));
run("INSERT INTO devices(id,serial,owner_id,name,site,purchased,warranty) VALUES ('P1','P1','owner','Pump 1','','','')");
run(`INSERT INTO requests(id,public_id,device_id,owner_id,target,issue,status,created,updated,submission_key)
  VALUES ('request-1',1041,'P1','owner','pump','Please inspect this pump.','submitted',?,?, 'email-test')`, now(), now());

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.ts'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: '0', SMTP_ENABLED: 'false', SMTP_TO: '25cs019@charusat.edu.in' }
});
const origin = await new Promise<string>((resolve, reject) => {
  let errors = '';
  server.stderr.on('data', chunk => { errors += String(chunk); });
  server.stdout.on('data', chunk => {
    const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    if (url) resolve(url);
  });
  server.once('error', reject);
  server.once('exit', code => reject(new Error('Server exited ' + code + '\n' + errors)));
});
after(async () => {
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit');
    server.kill();
    await stopped;
  }
  await rm(folder, { recursive: true, force: true });
});

async function client(email: string) {
  const response = await fetch(origin + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }) });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie')!.split(';')[0];
}
async function post(path: string, cookie: string, body: object) {
  return fetch(origin + '/api' + path, { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
}

test('company can queue an email update to the configured mailbox; owner access is denied', async () => {
  const admin = await client('company@example.com');
  const owner = await client('owner@example.com');
  assert.equal((await post('/requests/request-1/email', owner, { message: 'Please book a repair.' })).status, 403);
  const queued = await post('/requests/request-1/email', admin, { message: 'Please book a repair.' });
  assert.equal(queued.status, 202);
  assert.deepEqual(await queued.json(), { queued: true, recipient: '25cs019@charusat.edu.in' });
  assert.equal((await post('/requests/request-1/email', admin, { message: 'Please book a repair.' })).status, 409);
  const job = get('SELECT recipient,body,state FROM email_outbox')!;
  assert.equal(job.recipient, '25cs019@charusat.edu.in');
  assert.match(job.body, /SR-1041\nPlease book a repair/);
  assert.equal(job.state, 'queued');
  const detailResponse = await fetch(origin + '/api/requests/request-1', { headers: { Cookie: admin } });
  const detail = await detailResponse.json();
  assert.equal(detail.emailUpdate.state, 'queued');
  assert.match(renderPage({ role: 'admin', route: ['requests', 'request-1'], detail, data: {
    email: { available: true, configured: true, enabled: true }
  } }), /Send email update/);
  assert.equal((await post('/email/test', admin, {})).status, 409);
});
