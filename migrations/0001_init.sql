-- AI Rep, first schema. Every row that belongs to a business carries business_id.
CREATE TABLE IF NOT EXISTS logins (
  token TEXT PRIMARY KEY, email TEXT NOT NULL,
  kind TEXT NOT NULL,          -- link (emailed, 20 minutes, one use) | session (cookie, 30 days) | notify (confirms a business's notify address)
  business_id TEXT, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS logins_email ON logins (email, created_at);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY, owner_email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '',
  tz TEXT NOT NULL DEFAULT 'America/New_York',
  hours TEXT NOT NULL DEFAULT '{"mon":["09:00","17:00"],"tue":["09:00","17:00"],"wed":["09:00","17:00"],"thu":["09:00","17:00"],"fri":["09:00","17:00"]}',
  website TEXT NOT NULL DEFAULT '', site_read_at TEXT,
  calendar_url TEXT NOT NULL DEFAULT '', slot_min INTEGER NOT NULL DEFAULT 30,
  booking TEXT NOT NULL DEFAULT 'request',   -- book (the rep books into free times) | request (the rep takes a request, the office confirms)
  notify_email TEXT NOT NULL DEFAULT '', notify_pending TEXT NOT NULL DEFAULT '', notify_every_call INTEGER NOT NULL DEFAULT 1,
  rep_name TEXT NOT NULL DEFAULT 'Riley', greeting TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
  line_number TEXT NOT NULL DEFAULT '', line_status TEXT NOT NULL DEFAULT 'none',   -- none | requested | live
  step INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS businesses_owner ON businesses (owner_email);

CREATE TABLE IF NOT EXISTS facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, topic TEXT NOT NULL, text TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',   -- manual | website
  created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS facts_business ON facts (business_id);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL,
  channel TEXT NOT NULL,       -- text | web | phone, and site: one row per website read, only to count them per day
  caller TEXT NOT NULL DEFAULT '', dry INTEGER NOT NULL DEFAULT 0, thread TEXT,   -- thread: the last Responses id of a typed chat
  started_at TEXT NOT NULL, ended_at TEXT, outcome TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS calls_business ON calls (business_id, started_at);

CREATE TABLE IF NOT EXISTS turns (
  id INTEGER PRIMARY KEY AUTOINCREMENT, call_id TEXT NOT NULL,
  role TEXT NOT NULL,          -- caller | rep | tool
  text TEXT NOT NULL DEFAULT '', data TEXT, at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS turns_call ON turns (call_id, id);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, business_id TEXT NOT NULL, call_id TEXT,
  kind TEXT NOT NULL DEFAULT 'message',   -- message | appointment_request | appointment_change
  name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', text TEXT NOT NULL,
  urgent INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS messages_business ON messages (business_id, created_at);

CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY, business_id TEXT NOT NULL, call_id TEXT,
  name TEXT NOT NULL, phone TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL, end_at TEXT NOT NULL,   -- UTC ISO
  status TEXT NOT NULL DEFAULT 'booked',          -- booked | canceled
  created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS appointments_business ON appointments (business_id, start_at);
CREATE UNIQUE INDEX IF NOT EXISTS appointments_slot ON appointments (business_id, start_at) WHERE status = 'booked';
