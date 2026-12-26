CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  event_date TEXT NOT NULL CHECK (event_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(event_date, 1, 4) >= '0001' AND date(event_date, '+0 days') IS NOT NULL AND date(event_date, '+0 days') = event_date),
  event_time TEXT CHECK (event_time IS NULL OR (event_time GLOB '[0-2][0-9]:[0-5][0-9]' AND event_time < '24:00')),
  category TEXT NOT NULL DEFAULT '其他' CHECK (category IN ('开庭', '会议', '其他')),
  location TEXT,
  notes TEXT,
  important INTEGER NOT NULL DEFAULT 1 CHECK (important IN (0, 1)),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS calendar_events_date_time_idx
ON calendar_events(event_date, event_time);

CREATE INDEX IF NOT EXISTS calendar_events_matter_date_idx
ON calendar_events(matter_id, event_date);

CREATE TRIGGER IF NOT EXISTS calendar_events_touch_updated_at
AFTER UPDATE ON calendar_events
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE calendar_events SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;
