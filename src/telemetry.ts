import { randomUUID } from 'node:crypto';
import { all, get, now, run, transaction } from './db.ts';
import type { Row, User } from './db.ts';
import { deviceFor, iso, notify, notifyCompany, Problem, string } from './domain.ts';
import { queueWhatsApp } from './whatsapp.ts';
import { queueEmailAlert } from './email.ts';

type Event = {
  id: string; observed: string; source: 'live' | 'replay' | 'simulation';
  type: string; quality: string; model: string; score: number | null;
  duration: number | null; battery: number | null;
};
const fieldTypes = ['reading', 'health', 'listening', 'pump_sound', 'unusual_sound', 'audio_unclear', 'audio_unavailable'];
const qualityValues = ['usable', 'unclear', 'unavailable', 'unknown'];

function metric(value: unknown, label: string, max: number, integer = false): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max || (integer && !Number.isInteger(value))) {
    throw new Problem(400, label + ' is out of range.');
  }
  return value;
}

export function validateDeviceEvent(body: Row): Event {
  const source = body.source;
  if (source !== 'live' && source !== 'replay') throw new Problem(400, 'Source must be live or replay.');
  const type = string(body.type, 'Event type', 28);
  if (!fieldTypes.includes(type)) throw new Problem(400, 'Unknown event type.');
  const quality = body.audioQuality ?? body.quality ?? 'unknown';
  if (!qualityValues.includes(quality)) throw new Problem(400, 'Unknown audio quality.');
  const observed = iso(body.observedAt, 'Observed time');
  if (Date.parse(observed) > Date.now() + 60_000) throw new Problem(400, 'Observed time is in the future. Synchronize the device clock and retry.');
  return {
    id: string(body.eventId, 'Event ID', 100), observed, source, type, quality,
    model: string(body.modelVersion, 'Model version', 60),
    score: metric(body.score, 'Anomaly score', 1),
    duration: metric(body.durationSeconds, 'Duration', 86400, true),
    battery: metric(body.batteryVolts, 'Battery voltage', 100)
  };
}

export function ingest(deviceId: string, event: Event) {
  return transaction(() => {
    const device = get('SELECT * FROM devices WHERE id=?', deviceId);
    if (!device?.owner_id) throw new Problem(409, 'The device must be activated before it sends readings.');
    if (get('SELECT 1 FROM events WHERE device_id=? AND id=?', deviceId, event.id)) return { duplicate: true };
    const stamp = now();
    run('INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?)', deviceId, event.id, event.observed, stamp, event.source, event.type,
      event.quality, event.model, event.score, event.duration, event.battery);

    let high = device.high;
    let low = device.low;
    let health = device.health;
    let critical = false;
    const current = !device.latest || event.observed >= device.latest;
    if (event.source === 'simulation' && event.score != null) {
      high = event.score >= 0.75 ? high + 1 : 0;
      low = event.score < 0.60 ? low + 1 : 0;
      critical = high >= 3;
      if (critical) health = 'critical';
      else if (event.score >= 0.6 && health !== 'critical') health = 'warning';
      else if (low === 3 || (event.score < 0.6 && health === 'listening')) health = 'normal';
    } else if (event.type !== 'health') {
      if (event.quality === 'unavailable' || event.type === 'audio_unavailable') health = 'audio_unavailable';
      else if (event.quality === 'unclear' || event.type === 'audio_unclear' || (event.type === 'unusual_sound' && event.quality !== 'usable')) health = 'audio_unclear';
      else if (event.type === 'unusual_sound') {
        health = 'critical';
        critical = true;
      } else if (event.type === 'listening') health = 'listening';
      else if (event.type === 'pump_sound') health = 'pump_sound';
    }

    if (current) {
      const score = event.type === 'health' ? device.score : event.score;
      run(`UPDATE devices SET health=?,score=?,battery=COALESCE(?,battery),high=?,low=?,connected=1,latest=?,last_seen=? WHERE id=?`,
        health, score, event.battery, high, low, event.observed, stamp, deviceId);
      if ((event.source === 'simulation' && low === 3) || ['pump_sound', 'listening'].includes(event.type)) {
        run('UPDATE alerts SET active=0,updated=? WHERE device_id=? AND active=1', stamp, deviceId);
      }
    } else {
      run('UPDATE devices SET connected=1,last_seen=? WHERE id=?', stamp, deviceId);
    }
    if (!critical) return { duplicate: false };
    const existing = get('SELECT id,severity,observed,source FROM alerts WHERE device_id=? AND active=1', deviceId);
    const reason = 'Sustained change in pump sound';
    const samples = event.source === 'simulation' ? high : null;
    if (existing?.severity === 'critical' && existing.source === event.source) {
      if (event.observed >= existing.observed) run('UPDATE alerts SET updated=?,score=?,duration=COALESCE(?,duration),samples=COALESCE(?,samples) WHERE id=?',
        stamp, event.score, event.duration, samples, existing.id);
      return { duplicate: false, alertId: existing.id };
    }
    const preserveActive = existing && (!current || (event.source === 'replay' && existing.source !== 'replay'));
    if (existing && !preserveActive) run('UPDATE alerts SET active=0,updated=? WHERE id=?', stamp, existing.id);
    const id = randomUUID();
    run(`INSERT INTO alerts (id,device_id,severity,reason,observed,received,updated,source,quality,model,score,duration,samples,active)
      VALUES (?,?,'critical',?,?,?,?,?,?,?,?,?,?,?)`,
      id, deviceId, reason, event.observed, stamp, stamp, event.source, event.quality, event.model, event.score, event.duration, samples, Number(current && !preserveActive));
    const detail = `${device.name} · ${event.source === 'simulation' ? 'Demo data' : event.source === 'replay' ? 'Replay' : device.site || device.id}`;
    notify(device.owner_id, reason, detail, '/owner/alerts/' + id, stamp);
    notifyCompany(reason, detail, '/admin/alerts/' + id, stamp);
    if (event.source === 'live' && current && !preserveActive && !device.demo) {
      queueWhatsApp(id, device.owner_id);
      queueEmailAlert(id, device.owner_id, device.name, device.id);
    }
    return { duplicate: false, alertId: id };
  });
}

export const scenarioScores = [0.22, 0.31, 0.28, 0.79, 0.84, 0.88];
type Scenario = Row & {
  device_id: string; id: string; step: number; phase: 'running' | 'paused' | 'finished';
  started: string; baseline: string; prior_alerts: string;
};
const timers = new Map<string, ReturnType<typeof setInterval>>();
const selectScenario = 'SELECT * FROM demo_scenarios WHERE device_id=?';
function scenarioState(scenario?: Scenario) {
  const phase = scenario?.phase === 'running' && !timers.has(scenario.device_id) ? 'paused' : scenario?.phase;
  return { index: scenario?.step ?? 0, phase: phase ?? 'ready', total: scenarioScores.length };
}
export function simulations(user: User) {
  return Object.fromEntries(all(`SELECT d.id AS device, s.* FROM devices d LEFT JOIN demo_scenarios s ON d.id=s.device_id
    WHERE d.owner_id=? AND d.demo=1 AND NOT EXISTS(SELECT 1 FROM events e WHERE e.device_id=d.id AND e.source='live')`, user.id)
    .map(entry => [entry.device, scenarioState(entry.device_id ? entry as Scenario : undefined)]));
}
function stop(deviceId: string) {
  const timer = timers.get(deviceId);
  if (timer) clearInterval(timer);
  timers.delete(deviceId);
}
function restore(deviceId: string, scenario: Scenario) {
  transaction(() => {
    const baseline = JSON.parse(scenario.baseline) as Row;
    run('DELETE FROM events WHERE device_id=? AND id LIKE ?', deviceId, scenario.id + '-%');
    const prior = JSON.parse(scenario.prior_alerts) as Row[];
    const generated = all(`SELECT id FROM alerts WHERE device_id=? AND source='simulation'
      AND received>=? AND archived=0`, deviceId, scenario.started).filter(alert => !prior.some(item => item.id === alert.id));
    for (const alert of generated) {
      run('DELETE FROM notifications WHERE link IN (?,?)', '/owner/alerts/' + alert.id, '/admin/alerts/' + alert.id);
      run('UPDATE alerts SET archived=1,active=0 WHERE id=?', alert.id);
    }
    for (const alert of prior) run('UPDATE alerts SET active=1,updated=?,score=?,duration=?,samples=? WHERE id=?',
      alert.updated, alert.score, alert.duration, alert.samples, alert.id);
    run(`UPDATE devices SET health=?,score=?,battery=?,high=?,low=?,connected=?,latest=?,last_seen=? WHERE id=?`,
      baseline.health, baseline.score, baseline.battery, baseline.high, baseline.low, baseline.connected, baseline.latest, baseline.last_seen, deviceId);
    run('DELETE FROM demo_scenarios WHERE device_id=?', deviceId);
  });
}
export function simulate(user: User, deviceId: string, action: string) {
  const device = deviceFor(user, deviceId);
  if (user.role !== 'owner' || !device.demo) throw new Problem(403, 'Select an activated demo device from your owner account.');
  if (get('SELECT 1 FROM events WHERE device_id=? AND source=\'live\' LIMIT 1', deviceId)) throw new Problem(409, 'Simulation is unavailable on a device with live readings.');
  const scenario = get<Scenario>(selectScenario, deviceId);
  if (action === 'pause') {
    stop(deviceId);
    run("UPDATE demo_scenarios SET phase='paused' WHERE device_id=? AND phase='running'", deviceId);
  } else if (action === 'reset') {
    stop(deviceId);
    if (scenario) restore(deviceId, scenario);
  } else if (action === 'start') {
    if (scenario?.phase === 'finished') throw new Problem(409, 'Reset this device’s scenario before running it again.');
    if (timers.has(deviceId)) return scenarioState(scenario);
    if (scenario) run("UPDATE demo_scenarios SET phase='running' WHERE device_id=?", deviceId);
    else {
      const baseline = { health: device.health, score: device.score, battery: device.battery, high: device.high, low: device.low,
        connected: device.connected, latest: device.latest, last_seen: device.last_seen };
      const alerts = all('SELECT id,updated,score,duration,samples FROM alerts WHERE device_id=? AND active=1', deviceId);
      run("INSERT INTO demo_scenarios VALUES (?,?,'running',0,?,?,?)", deviceId, randomUUID(), now(), JSON.stringify(baseline), JSON.stringify(alerts));
    }
    const timer = setInterval(() => {
      try {
        const current = get<Scenario>(selectScenario, deviceId);
        if (!current || current.phase !== 'running' || get("SELECT 1 FROM events WHERE device_id=? AND source='live' LIMIT 1", deviceId)) {
          stop(deviceId);
          if (current?.phase === 'running') run("UPDATE demo_scenarios SET phase='paused' WHERE device_id=?", deviceId);
          return;
        }
        ingest(deviceId, {
          id: current.id + '-' + current.step, observed: now(), source: 'simulation',
          type: 'reading', quality: 'usable', model: 'demo-v1', score: scenarioScores[current.step],
          duration: null, battery: null
        });
        const step = current.step + 1;
        const finished = step === scenarioScores.length;
        run('UPDATE demo_scenarios SET step=?,phase=? WHERE device_id=? AND id=? AND step=?', step, finished ? 'finished' : 'running', deviceId, current.id, current.step);
        if (finished) stop(deviceId);
      } catch (error) {
        stop(deviceId);
        run("UPDATE demo_scenarios SET phase='paused' WHERE device_id=?", deviceId);
        console.error('Simulation interrupted:', error instanceof Error ? error.message : error);
      }
    }, 1000);
    timers.set(deviceId, timer.unref());
  } else {
    throw new Problem(400, 'Select Start, Pause or Reset.');
  }
  return scenarioState(get<Scenario>(selectScenario, deviceId));
}
