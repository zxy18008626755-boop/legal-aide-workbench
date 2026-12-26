CREATE TABLE IF NOT EXISTS daily_maxims (
  id TEXT PRIMARY KEY,
  display_date TEXT NOT NULL UNIQUE,
  text TEXT NOT NULL,
  attribution TEXT NOT NULL,
  source_url TEXT,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('wikisource', 'builtin', 'cache')),
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'builtin', 'cached')),
  verified_at TEXT,
  text_fingerprint TEXT NOT NULL,
  delivery_mode TEXT NOT NULL CHECK (delivery_mode IN ('network', 'fallback', 'cache')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS daily_maxims_fingerprint_idx
ON daily_maxims(text_fingerprint, display_date DESC);

CREATE TRIGGER IF NOT EXISTS daily_maxims_touch_updated_at
AFTER UPDATE ON daily_maxims
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE daily_maxims SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;
