CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('owner','admin')),
  phone TEXT NOT NULL DEFAULT '', language TEXT NOT NULL DEFAULT 'en',
  in_app INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS resets (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY, serial TEXT NOT NULL UNIQUE, owner_id TEXT REFERENCES users(id),
  name TEXT NOT NULL, site TEXT NOT NULL, lat REAL, lng REAL, purchased TEXT NOT NULL, activated TEXT,
  warranty TEXT NOT NULL, key_hash TEXT, demo INTEGER NOT NULL DEFAULT 0,
  health TEXT NOT NULL DEFAULT 'listening', connected INTEGER NOT NULL DEFAULT 0,
  score REAL, battery REAL, latest TEXT, last_seen TEXT, high INTEGER NOT NULL DEFAULT 0,
  low INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS activation_codes (
  code TEXT PRIMARY KEY, device_id TEXT NOT NULL UNIQUE REFERENCES devices(id),
  expires INTEGER NOT NULL, redeemed TEXT
);
CREATE TABLE IF NOT EXISTS demo_scenarios (
  device_id TEXT PRIMARY KEY REFERENCES devices(id), id TEXT NOT NULL,
  phase TEXT NOT NULL, step INTEGER NOT NULL, started TEXT,
  baseline TEXT NOT NULL, prior_alerts TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  device_id TEXT NOT NULL REFERENCES devices(id), id TEXT NOT NULL,
  observed TEXT NOT NULL, received TEXT NOT NULL, source TEXT NOT NULL,
  type TEXT NOT NULL, quality TEXT NOT NULL, model TEXT NOT NULL,
  score REAL, duration INTEGER, battery REAL,
  PRIMARY KEY (device_id, id)
);
CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id),
  severity TEXT NOT NULL, reason TEXT NOT NULL, observed TEXT NOT NULL, received TEXT NOT NULL,
  updated TEXT NOT NULL, source TEXT NOT NULL, quality TEXT NOT NULL, model TEXT NOT NULL,
  score REAL, duration INTEGER, samples INTEGER, active INTEGER NOT NULL DEFAULT 1,
  acknowledged TEXT, archived INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS active_alert ON alerts(device_id) WHERE active = 1;
CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY, public_id INTEGER NOT NULL UNIQUE, device_id TEXT NOT NULL REFERENCES devices(id),
  owner_id TEXT NOT NULL REFERENCES users(id), alert_id TEXT UNIQUE REFERENCES alerts(id),
  target TEXT NOT NULL, issue TEXT NOT NULL, status TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL, updated TEXT NOT NULL, accepted_version INTEGER,
  accepted_total INTEGER, accepted_at TEXT, completion_notes TEXT, actual INTEGER,
  submission_key TEXT NOT NULL, UNIQUE(owner_id, submission_key)
);
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  name TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS quotes (
  request_id TEXT NOT NULL REFERENCES requests(id), version INTEGER NOT NULL,
  kind TEXT NOT NULL, items TEXT NOT NULL, labor INTEGER NOT NULL, travel INTEGER NOT NULL,
  tax_basis INTEGER NOT NULL, discount INTEGER NOT NULL, subtotal INTEGER NOT NULL,
  tax INTEGER NOT NULL, total INTEGER NOT NULL, valid_until TEXT NOT NULL, notes TEXT NOT NULL,
  duration TEXT NOT NULL, state TEXT NOT NULL, created TEXT NOT NULL,
  PRIMARY KEY(request_id,version)
);
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE REFERENCES requests(id), technician TEXT NOT NULL,
  contact TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  actor TEXT NOT NULL, message TEXT NOT NULL, created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL,
  detail TEXT NOT NULL, link TEXT NOT NULL, created TEXT NOT NULL, seen TEXT
);
CREATE INDEX IF NOT EXISTS device_owner ON devices(owner_id);
CREATE INDEX IF NOT EXISTS event_history ON events(device_id, observed DESC);
CREATE INDEX IF NOT EXISTS alert_devices ON alerts(device_id, observed DESC);
CREATE INDEX IF NOT EXISTS request_owner ON requests(owner_id, updated DESC);
CREATE INDEX IF NOT EXISTS notification_user ON notifications(user_id, id DESC);
CREATE TABLE IF NOT EXISTS whatsapp_preferences (
  owner_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS whatsapp_auth (
  category TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY(category, id)
);
CREATE TABLE IF NOT EXISTS whatsapp_outbox (
  alert_id TEXT PRIMARY KEY REFERENCES alerts(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id), phone TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','submitted','unconfirmed','cancelled')),
  updated TEXT NOT NULL, message_id TEXT, message TEXT
);
CREATE INDEX IF NOT EXISTS whatsapp_pending ON whatsapp_outbox(state, updated);
CREATE TABLE IF NOT EXISTS whatsapp_service_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','submitted','unconfirmed','cancelled')),
  updated TEXT NOT NULL,
  message_id TEXT,
  UNIQUE(request_id, message)
);
CREATE INDEX IF NOT EXISTS whatsapp_service_pending ON whatsapp_service_outbox(state, updated);
CREATE TABLE IF NOT EXISTS email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_key TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id),
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','submitted','unconfirmed','cancelled')),
  updated TEXT NOT NULL,
  message_id TEXT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS email_pending ON email_outbox(state, updated);
