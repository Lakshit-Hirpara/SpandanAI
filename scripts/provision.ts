import { randomUUID } from 'node:crypto';
import { digest, get, hashPassword, now, run, secret, transaction } from '../src/db.ts';

const [action, code, serial] = process.argv.slice(2);
if (action === 'admin') {
  const email = (process.env.SPANDAN_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.SPANDAN_ADMIN_PASSWORD ?? '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 120) {
    throw new Error('Set SPANDAN_ADMIN_EMAIL and SPANDAN_ADMIN_PASSWORD (12–120 characters).');
  }
  const name = process.env.SPANDAN_ADMIN_NAME ?? 'Spandan Service Desk';
  run("INSERT INTO users (id,name,email,password,role) VALUES (?,?,?,?,'admin')", randomUUID(), name, email, hashPassword(password));
  console.log('Company admin created.');
} else if (action === 'device' && code && serial && /^[A-Za-z0-9-]{3,45}$/.test(code)) {
  const key = secret();
  const activation = 'SP-' + secret().slice(0, 16).toUpperCase();
  const today = now().slice(0, 10);
  const purchased = process.env.SPANDAN_PURCHASE_DATE ?? today;
  const warranty = process.env.SPANDAN_WARRANTY_END ?? '';
  transaction(() => {
    run('INSERT INTO devices (id,serial,name,site,purchased,warranty,key_hash) VALUES (?,?,?,?,?,?,?)', code, serial,
      'New Spandan monitor', '', purchased, warranty, digest(key));
    run('INSERT INTO activation_codes (code,device_id,expires) VALUES (?,?,?)', digest(activation), code, Date.now() + 365 * 86400000);
  });
  console.log('Device activation code: ' + activation);
  console.log('Device ingest key: ' + key);
} else if (action === 'key' && code && get('SELECT 1 FROM devices WHERE id=?', code)) {
  const key = secret();
  run('UPDATE devices SET key_hash=? WHERE id=?', digest(key), code);
  console.log('Device ingest key: ' + key);
} else {
  throw new Error('Use provision -- admin, provision -- device <device-code> <serial>, or provision -- key <device-code>.');
}
