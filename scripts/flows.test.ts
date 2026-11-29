import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { deviceStatus } from '../public/ui.js';
import { renderPage } from '../public/views.js';

let folder: string;
let origin: string;
let server: ChildProcessWithoutNullStreams;
let dbPath: string;
const password = 'WorkshopOwner!26';

async function start() {
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.ts'], {
    env: { ...process.env, DEMO_MODE: 'true', DATABASE_PATH: dbPath, HOST: '127.0.0.1', PORT: '0', SECURE_COOKIES: 'false' }
  });
  origin = await new Promise<string>((resolve, reject) => {
    let output = '';
    server.stderr.on('data', chunk => { output += String(chunk); });
    server.stdout.on('data', chunk => {
      const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (url) resolve(url);
    });
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error('Server exited ' + code + '\n' + output)));
  });
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const ended = once(server, 'exit');
  server.kill();
  await ended;
}

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'spandan-test-'));
  dbPath = join(folder, 'spandan.sqlite');
  await start();
});
after(async () => {
  await stop();
  if (folder) await rm(folder, { recursive: true, force: true });
});
class Client {
  cookie = '';
  async request(path: string, payload?: unknown, expected = 200, headers: Record<string, string> = {}) {
    const response = await fetch(origin + '/api' + path, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { ...headers, Cookie: this.cookie, ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: payload === undefined ? undefined : JSON.stringify(payload)
    });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    if (response.headers.has('set-cookie')) this.cookie = response.headers.get('set-cookie')!.split(';')[0];
    return result;
  }
  async change(id: string, action: string, revision: number, fields: Record<string, unknown> = {}, status = 200) {
    return this.request('/requests/' + id, { action, revision, ...fields }, status);
  }
}

test('owner WhatsApp preferences persist and public demo accounts cannot link WhatsApp', async () => {
  const owner = new Client(), company = new Client();
  await new Client().request('/dashboard?whatsapp=1', undefined, 401);
  const { user } = await owner.request('/login', { demo: 'owner' });
  await owner.request('/whatsapp', { action: 'connect' }, 403);
  await company.request('/login', { demo: 'admin' });
  await company.request('/whatsapp', { action: 'connect' }, 403);
  const adminData = await company.request('/dashboard?whatsapp=1');
  assert.deepEqual(adminData.whatsapp, { connection: 'disabled' });
  assert.match(renderPage({ route: ['settings'], role: 'admin', data: adminData }), /WhatsApp repair alerts/);

  const original = { name: user.name, phone: user.phone, language: user.language, inApp: !!user.in_app };
  await owner.request('/profile', { ...original, phone: '1234', whatsapp: true }, 400);
  await owner.request('/profile', { ...original, phone: '+91 90000 00000', whatsapp: true });
  const ownerData = await owner.request('/dashboard?whatsapp=1');
  assert.equal(ownerData.whatsappOptIn, true);
  assert.equal(ownerData.whatsapp, null);
  assert.match(renderPage({ route: ['settings'], role: 'owner', data: ownerData }), /name="whatsapp" checked/);
  await owner.request('/profile', { ...original, whatsapp: false });
  assert.equal((await owner.request('/dashboard')).whatsappOptIn, false);
});

test('pages, local fonts, range delivery and Leaflet assets are served', async () => {
  for (const path of ['/', '/owner/map', '/admin/requests', '/login', '/register', '/forgot-password']) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Spandan AI/);
  }
  for (const path of ['/brand.svg', '/style.css', '/app.js', '/vendor/leaflet.js', '/vendor/leaflet.css', '/fonts/instrument.woff2', '/fonts/bricolage.woff2', '/media/motor-guard-hero-night.png', '/media/story/frame-000.jpg', '/media/story/frame-143.jpg']) {
    const response = await fetch(origin + path, { method: 'HEAD' });
    assert.equal(response.status, 200, path);
  }
  const video = await fetch(origin + '/media/motor-failure-detection-web.mp4', { headers: { Range: 'bytes=0-99' } });
  assert.equal(video.status, 206);
  assert.match(video.headers.get('content-range') ?? '', /^bytes 0-99\/\d+$/);
  assert.equal((await video.arrayBuffer()).byteLength, 100);
});

test('activation is atomic, scoped to the owner and race-safe', async () => {
  const buyer = new Client(), other = new Client(), company = new Client();
  const base = { name: 'Demo Tester', email: 'tester@spandan.example', password, code: 'SPANDAN-GROW-26' };
  await buyer.request('/register', { ...base, lat: '22' }, 400);
  await buyer.request('/register', { ...base, code: 'SPANDAN-EXPIRED-26' }, 410);
  await buyer.request('/register', { ...base, code: 'FAKE-DEVICE-26' }, 400);
  const replies = await Promise.all([buyer, other].map(async (client, index) => fetch(origin + '/api/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...base, email: index ? 'other@spandan.example' : base.email })
  }).then(async response => {
    client.cookie = response.headers.get('set-cookie')?.split(';')[0] || '';
    return response.status;
  })));
  assert.deepEqual([...replies].sort(), [201, 409]);
  const primary = replies[0] === 201 ? buyer : other;
  let data = await primary.request('/dashboard');
  assert.deepEqual(data.devices.map((device: any) => device.id), ['SP-1011']);
  await primary.request('/activate', { code: 'SPANDAN-FIELD-26', deviceName: 'New site pump', site: 'Test village', lat: '22.4', lng: '73.1' }, 201);
  await primary.request('/activate', { code: 'SPANDAN-FIELD-26' }, 409);
  data = await primary.request('/dashboard');
  assert.deepEqual(data.devices.map((device: any) => device.id), ['SP-1011', 'SP-1012']);
  await primary.request('/devices/SP-1001', { name: 'Out of scope' }, 404);
  await primary.request('/requests/demo-case-1', undefined, 404);
  await primary.request('/alerts/demo-alert-critical/ack', {}, 404);
  await primary.request('/profile', { name: 'Demo Tester', language: 'gu', phone: '0000', inApp: true });
  assert.equal((await primary.request('/dashboard')).user.language, 'gu');
  await company.request('/login', { demo: 'admin' });
  await company.request('/activate', { code: 'SPANDAN-WATER-26' }, 403);
  await primary.request('/logout', {});
  await primary.request('/dashboard', undefined, 401);
});

test('simulation pauses, creates one critical incident and resets without deleting a request', async () => {
  const owner = new Client(), company = new Client();
  await owner.request('/login', { demo: 'owner' });
  await company.request('/login', { demo: 'admin' });
  const device = 'SP-1001';
  const find = (data: any) => data.devices.find((item: any) => item.id === device);
  const count = (data: any) => data.alerts.filter((item: any) => item.device_id === device).length;
  const state = async () => owner.request('/dashboard');
  const initial = await state();
  await owner.request('/simulate', { device, action: 'start' });
  await delay(1200);
  const paused = await owner.request('/simulate', { device, action: 'pause' });
  assert.equal(paused.index, 1);
  await delay(1100);
  assert.equal((await state()).simulator[device].index, 1);
  await owner.request('/simulate', { device, action: 'start' });
  await delay(3175);
  const warning = await state();
  assert.equal(deviceStatus(find(warning)), 'warning');
  assert.equal(count(warning), 0);
  await delay(2250);
  const critical = await state();
  assert.equal(critical.simulator[device].index, 6);
  assert.equal(deviceStatus(find(critical)), 'critical');
  assert.deepEqual(critical.histories[device].slice(-6).map((event: any) => event.score), [0.22, 0.31, 0.28, 0.79, 0.84, 0.88]);
  const [incident] = critical.alerts.filter((item: any) => item.device_id === device);
  assert.equal(count(critical), 1);
  assert.equal(incident.samples, 3);
  assert.equal(incident.source, 'simulation');
  assert.equal(critical.notifications.filter((item: any) => item.link === '/owner/alerts/' + incident.id).length, 1);
  assert.ok((await company.request('/dashboard')).notifications.some((item: any) => item.link === '/admin/alerts/' + incident.id));
  const context = { role: 'owner', data: critical, filters: {}, chartDevice: device, simDevice: device, mapSelection: device, detail: null, detailError: '' };
  assert.match(renderPage({ ...context, route: [] }), /Critical sound alert[\s\S]*North Field Pump/);
  assert.match(renderPage({ ...context, route: ['devices'], filters: { status: 'critical' } }), /North Field Pump/);
  assert.match(renderPage({ ...context, route: ['map'] }), /map-selected-title[\s\S]*North Field Pump[\s\S]*Critical/);
  assert.match(renderPage({ ...context, route: ['alerts', incident.id] }), /3 qualifying samples/);
  await owner.request('/alerts/' + incident.id + '/ack', {});
  assert.equal(deviceStatus(find(await state())), 'critical');
  const request = await owner.request('/requests', { device, alert: incident.id, issue: 'Please investigate this sustained sound change.', target: 'pump', key: 'sim-request' }, 201);
  const repeated = await owner.request('/requests', { device, alert: incident.id, issue: 'Please investigate this sustained sound change.', target: 'pump', key: 'another-key' }, 201);
  assert.equal(repeated.id, request.id);
  await stop();
  await start();
  assert.equal((await state()).simulator[device].phase, 'finished');
  await owner.request('/simulate', { device, action: 'reset' });
  const reset = await state();
  assert.equal(find(reset).score, find(initial).score);
  assert.equal(count(reset), 0);
  assert.ok(reset.requests.some((item: any) => item.id === request.id));
  const replay = await owner.request('/device-events', { deviceId: device, source: 'replay', eventId: 'replay-test' });
  assert.ok(replay.alertId);
  assert.equal((await state()).alerts.find((item: any) => item.id === replay.alertId).source, 'replay');
  assert.equal((await owner.request('/device-events', { deviceId: device, source: 'replay', eventId: 'replay-test' })).duplicate, true);
});

test('company estimate, revision approval, assignment, additional cost and completion persist', async () => {
  const owner = new Client(), second = new Client(), company = new Client();
  await owner.request('/login', { email: 'owner@spandan.example', password: 'SpandanOwner!26' });
  await second.request('/login', { email: 'second@spandan.example', password: 'SpandanOwner!26' });
  await company.request('/login', { demo: 'admin' });
  const { id } = await owner.request('/requests', {
    device: 'SP-1004', target: 'pump', issue: 'Please inspect the mounting bolts and vibration.', key: 'cost-test',
    photos: [{ name: 'example.png', mime: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jTh0AAAAASUVORK5CYII=' }]
  }, 201);
  await second.request('/requests/' + id, undefined, 404);
  let state = await company.request('/requests/' + id);
  const imagePath = origin + '/api/photos/' + state.attachments[0].id;
  assert.equal((await fetch(imagePath, { headers: { Cookie: second.cookie } })).status, 404);
  assert.equal((await fetch(imagePath, { headers: { Cookie: company.cookie } })).headers.get('content-type'), 'image/png');
  const starts = new Date(Date.now() + 86400000).toISOString();
  const ends = new Date(Date.now() + 90000000).toISOString();
  const appointment = { technician: 'Asha Demo', contact: 'Demo service desk', starts, ends };
  await company.change(id, 'schedule', state.request.revision, appointment, 409);
  const renderRequest = (role: string, detail: any) => renderPage({ role, detail, detailError: '', route: ['requests', id], filters: {} });
  assert.doesNotMatch(renderRequest('admin', state), /Assign technician/);
  state = await company.change(id, 'review', state.request.revision);
  state = await company.change(id, 'ask', state.request.revision, { notes: 'Is the sound present at startup?' });
  state = await owner.change(id, 'reply', state.request.revision, { notes: 'It continues during operation.' });
  const fields = {
    items: [{ description: 'Bracket', quantity: '2', unit: '180.25' }], labor: '480.25',
    travel: '160.10', discount: '20.05', tax: '18', notes: 'Estimate for inspection and adjustments.',
    valid: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), duration: '60 minutes'
  };
  state = await company.change(id, 'quote', state.request.revision, fields);
  const outdated = state.request.revision;
  assert.equal(state.quotes[0].total, 115734);
  await company.change(id, 'schedule', state.request.revision, appointment, 409);
  state = await company.change(id, 'quote', state.request.revision, { ...fields, labor: '480.75' });
  assert.equal(state.quotes[0].version, 2);
  assert.equal(state.quotes[1].state, 'superseded');
  assert.equal(state.quotes[0].total, 115793);
  await owner.change(id, 'accept', outdated, { version: 1 }, 409);
  await owner.change(id, 'accept', state.request.revision, { version: 1 }, 409);
  assert.ok((await owner.request('/dashboard')).notifications.some((item: any) => item.link === '/owner/requests/' + id && item.title === 'Quotation v2 sent'));
  state = await owner.change(id, 'accept', state.request.revision, { version: 2 });
  assert.equal(state.request.accepted_total, 115793);
  assert.equal(state.request.accepted_version, 2);
  assert.match(renderRequest('admin', state), /Assign technician/);
  state = await company.change(id, 'schedule', state.request.revision, appointment);
  assert.equal((await owner.request('/requests/' + id)).visit.technician, 'Asha Demo');
  state = await company.change(id, 'start', state.request.revision);
  const completion = { notes: 'Replaced a loose bracket and verified the pump mounting.', actual: '1200.00' };
  await company.change(id, 'complete', state.request.revision, completion, 409);
  state = await company.change(id, 'extra', state.request.revision, { ...fields, items: [{ description: 'Extra fasteners', quantity: 1, unit: '60' }], labor: '', travel: '', tax: '', discount: '' });
  state = await owner.change(id, 'accept_extra', state.request.revision, { version: 3 });
  state = await company.change(id, 'complete', state.request.revision, completion);
  state = await company.change(id, 'close', state.request.revision);
  assert.equal(state.request.status, 'closed');
  assert.equal(state.request.actual, 120000);
  assert.ok(state.notes.some((item: any) => item.message === 'Quotation v2 accepted'));
  await stop();
  await start();
  const refreshed = await owner.request('/requests/' + id);
  assert.equal(refreshed.visit.status, 'completed');
  assert.equal(refreshed.request.status, 'closed');
  assert.equal(refreshed.request.accepted_total, 115793);
});

test('real event boundary authenticates, deduplicates and honours audio quality and delayed timestamps', async () => {
  const owner = new Client(), device = new Client();
  await owner.request('/login', { demo: 'owner' });
  const result = execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/provision.ts', 'key', 'SP-1005'], {
    env: { ...process.env, DATABASE_PATH: dbPath }, encoding: 'utf8'
  });
  const key = result.trim().split(' ').at(-1);
  const auth = { Authorization: 'Bearer ' + key };
  const event = {
    deviceId: 'SP-1005', eventId: 'bench-01', observedAt: new Date().toISOString(), type: 'unusual_sound',
    source: 'live', audioQuality: 'unclear', durationSeconds: 30, modelVersion: 'audio-v1', score: .93
  };
  await device.request('/device-events', event, 401);
  assert.equal((await device.request('/device-events', event, 200, auth)).alertId, undefined);
  let data = await owner.request('/dashboard');
  assert.equal(data.devices.find((item: any) => item.id === 'SP-1005').health, 'audio_unclear');
  const usable = { ...event, eventId: 'bench-02', audioQuality: 'usable' };
  const accepted = await device.request('/device-events', usable, 200, auth);
  assert.ok(accepted.alertId);
  assert.equal((await device.request('/device-events', usable, 200, auth)).duplicate, true);
  await device.request('/device-events', {
    ...event, type: 'pump_sound', eventId: 'late-01', observedAt: new Date(Date.now() - 86400000).toISOString(), audioQuality: 'usable'
  }, 200, auth);
  data = await owner.request('/dashboard');
  assert.equal(data.devices.find((item: any) => item.id === 'SP-1005').health, 'critical');
  assert.equal(data.alerts.filter((item: any) => item.device_id === 'SP-1005').length, 1);
  assert.equal(data.alerts.find((item: any) => item.id === accepted.alertId).source, 'live');
  assert.equal(data.simulator['SP-1005'], undefined);
});

test('local password reset expires prior sessions and consumes its token', async () => {
  const user = new Client();
  await user.request('/login', { email: 'second@spandan.example', password: 'SpandanOwner!26' });
  const result = await user.request('/forgot', { email: 'second@spandan.example' });
  const token = new URL(result.link, origin).searchParams.get('token');
  await new Client().request('/reset', { token, password });
  await user.request('/dashboard', undefined, 401);
  await user.request('/reset', { token, password }, 410);
  assert.equal((await user.request('/login', { email: 'second@spandan.example', password })).user.role, 'owner');
});
