-- One row per accepted event. install_hash is sha256(installId + UTC day),
-- computed on the client, so an install cannot be linked across days.
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  install_hash TEXT NOT NULL,
  app_version TEXT NOT NULL,
  os_version TEXT NOT NULL
);
CREATE INDEX events_day_event ON events (day, event);

-- Per-IP daily request counter. ip_hash is sha256(daily salt + IP).
-- Every request deletes rows and salts from earlier days.
CREATE TABLE ip_daily (
  day TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (day, ip_hash)
) WITHOUT ROWID;

CREATE TABLE daily_salt (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
) WITHOUT ROWID;
