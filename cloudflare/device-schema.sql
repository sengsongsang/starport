CREATE TABLE IF NOT EXISTS device_sessions (
  session_hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
