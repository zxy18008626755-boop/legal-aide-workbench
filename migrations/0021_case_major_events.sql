CREATE TABLE IF NOT EXISTS case_major_events (
  id TEXT PRIMARY KEY,
  matter_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  event_date TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '其他',
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  is_major INTEGER NOT NULL DEFAULT 1,
  related_party TEXT DEFAULT '',
  next_action TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  attachment_link TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS case_major_events_matter_date_idx
ON case_major_events(matter_id, event_date);

CREATE TRIGGER IF NOT EXISTS case_major_events_touch_updated_at
AFTER UPDATE ON case_major_events
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE case_major_events SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;
