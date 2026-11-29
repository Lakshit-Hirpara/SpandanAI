import { digest, get, hashPassword, now, run, transaction } from './db.ts';

export const demoAccounts = {
  owner: { email: 'owner@spandan.example', password: 'SpandanOwner!26' },
  second: { email: 'second@spandan.example', password: 'SpandanOwner!26' },
  admin: { email: 'company@spandan.example', password: 'SpandanCompany!26' }
};

const installations = [
  ['SP-1001', 'owner-1', 'North Field Pump', 'Savli, Vadodara', 22.5576, 73.2192, 'normal', 0.23],
  ['SP-1002', 'owner-1', 'Orchard Borewell', 'Waghodia, Vadodara', 22.3016, 73.3901, 'warning', 0.66],
  ['SP-1003', 'owner-1', 'Canal Lift Pump', 'Padra, Vadodara', 22.2394, 73.0833, 'critical', 0.87],
  ['SP-1004', 'owner-1', 'East Plot Pump', 'Anklav, Anand', 22.3938, 72.996, 'normal', 0.32],
  ['SP-1005', 'owner-1', 'Riverbank Pump', 'Borsad, Anand', 22.4178, 72.897, 'normal', 0.18],
  ['SP-1006', 'owner-2', 'Meadow Pump', 'Karjan, Vadodara', 22.0539, 73.1218, 'normal', 0.28],
  ['SP-1007', 'owner-2', 'West Farm Pump', 'Petlad, Anand', 22.4794, 72.7998, 'normal', 0.31]
] as const;

export function seedDemo() {
  return transaction(() => {
    if (get('SELECT 1 FROM users WHERE id=?', 'owner-1')) return false;
    const profiles = [
      ['owner-1', 'Riya Patel', demoAccounts.owner, 'owner'],
      ['owner-2', 'Milan Desai', demoAccounts.second, 'owner'],
      ['company-1', 'Spandan Service Desk', demoAccounts.admin, 'admin']
    ] as const;
    for (const [id, name, credentials, role] of profiles) {
      run('INSERT INTO users (id,name,email,password,role) VALUES (?,?,?,?,?)', id, name, credentials.email, hashPassword(credentials.password), role);
    }
    const base = Date.now();
    const at = (minutes: number) => new Date(base - minutes * 60000).toISOString();
    for (const [id, owner, name, site, lat, lng, health, score] of installations) {
      const offline = id === 'SP-1005';
      const seen = at(offline ? 180 : 2);
      run(`INSERT INTO devices (id,serial,owner_id,name,site,lat,lng,purchased,activated,warranty,demo,health,connected,score,battery,latest,last_seen)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, `SN-26-${id.slice(3)}`, owner, name, site, lat, lng,
        '2026-10-16', at(7200), '2027-10-16', 1, health, Number(!offline), score, 12.2, seen, seen);
      for (const [index, delta] of [-0.09, -0.03, -0.06, 0.04, -0.02, -0.07, 0.02, 0].entries()) {
        const time = at((offline ? 180 : 2) + (7 - index) * 5);
        run(`INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?)`, id, `seed-${index}`, time, time, 'simulation',
          'reading', 'usable', 'demo-v1', Math.min(1, Math.max(0, score + delta)), null, 12.2);
      }
    }
    for (const [id, device, severity, reason, score, minutes] of [
      ['demo-alert-critical', 'SP-1003', 'critical', 'Sustained change in pump sound', 0.87, 8],
      ['demo-alert-warning', 'SP-1002', 'warning', 'Pump sound changed from its baseline', 0.66, 52]
    ] as const) {
      run(`INSERT INTO alerts (id,device_id,severity,reason,observed,received,updated,source,quality,model,score,samples)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, id, device, severity, reason, at(minutes), at(minutes), at(minutes), 'simulation', 'usable', 'demo-v1', score, severity === 'critical' ? 3 : 1);
      run('INSERT INTO notifications (user_id,title,detail,link,created) VALUES (?,?,?,?,?)',
        'owner-1', reason, device + ' · Demo data', '/owner/alerts/' + id, at(minutes));
    }
    run(`INSERT INTO requests (id,public_id,device_id,owner_id,alert_id,target,issue,status,created,updated,submission_key)
      VALUES ('demo-case-1',1042,'SP-1002','owner-1','demo-alert-warning','pump',?,'awaiting_approval',?,?,'seed-1')`,
      'The borewell pump has a new rattling sound on start-up. Please inspect the motor and mounting.', at(51), at(24));
    run(`INSERT INTO quotes VALUES ('demo-case-1',1,'standard',?,65000,25000,0,0,155000,0,155000,?,'Demo estimate for inspection and labor. Parts subject to diagnosis.','60–90 minutes','issued',?)`,
      JSON.stringify([{ description: 'Pump inspection', quantity: 1, unit: 65000 }]),
      new Date(base + 7 * 86400000).toISOString().slice(0, 10), at(24));
    run(`INSERT INTO requests (id,public_id,device_id,owner_id,target,issue,status,created,updated,submission_key)
      VALUES ('demo-case-2',1043,'SP-1006','owner-2','monitor',?,'submitted',?,?,'seed-2')`,
      'The status light on the monitoring box is intermittent. Please check the installation.', at(35), at(35));
    for (const [id, actor, message, time] of [
      ['demo-case-1', 'Riya Patel', 'Inspection requested', at(51)],
      ['demo-case-1', 'Spandan Service Desk', 'Quotation v1 sent', at(24)],
      ['demo-case-2', 'Milan Desai', 'Inspection requested', at(35)]
    ]) run('INSERT INTO activity (request_id,actor,message,created) VALUES (?,?,?,?)', id, actor, message, time);
    run('INSERT INTO notifications (user_id,title,detail,link,created) VALUES (?,?,?,?,?)',
      'owner-1', 'Quotation ready for review', 'Orchard Borewell · SR-1042', '/owner/requests/demo-case-1', at(24));
    for (const [id, code, expired] of [
      ['SP-1011', 'SPANDAN-GROW-26', false], ['SP-1012', 'SPANDAN-FIELD-26', false],
      ['SP-1013', 'SPANDAN-WATER-26', false], ['SP-1014', 'SPANDAN-EXPIRED-26', true]
    ] as const) {
      run('INSERT INTO devices (id,serial,name,site,purchased,warranty,demo) VALUES (?,?,?,?,?,?,1)',
        id, `SN-26-${id.slice(3)}`, 'New Spandan monitor', '', now().slice(0, 10), '2027-12-31');
      run('INSERT INTO activation_codes (code,device_id,expires) VALUES (?,?,?)', digest(code), id, expired ? base - 1000 : base + 365 * 86400000);
    }
    return true;
  });
}
