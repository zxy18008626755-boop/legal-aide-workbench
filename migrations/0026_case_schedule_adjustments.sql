CREATE TABLE IF NOT EXISTS case_schedule_adjustments (
  id TEXT PRIMARY KEY,
  matter_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  source_key TEXT NOT NULL CHECK (length(trim(source_key)) > 0),
  due_date TEXT CHECK (due_date IS NULL OR (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(due_date, 1, 4) >= '0001' AND date(due_date, '+0 days') IS NOT NULL AND date(due_date, '+0 days') = due_date)),
  next_stage_date TEXT CHECK (next_stage_date IS NULL OR (next_stage_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(next_stage_date, 1, 4) >= '0001' AND date(next_stage_date, '+0 days') IS NOT NULL AND date(next_stage_date, '+0 days') = next_stage_date)),
  next_stage_name TEXT,
  reason TEXT,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(matter_id, source_key)
);
CREATE TRIGGER IF NOT EXISTS case_schedule_adjustments_touch_updated_at
AFTER UPDATE ON case_schedule_adjustments
FOR EACH ROW WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE case_schedule_adjustments SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;
