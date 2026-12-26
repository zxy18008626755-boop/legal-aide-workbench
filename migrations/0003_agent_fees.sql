CREATE TABLE IF NOT EXISTS agent_fees (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  fee_date TEXT NOT NULL DEFAULT (date('now')),
  title TEXT NOT NULL,
  fee REAL NOT NULL DEFAULT 0,
  prepaid_management_fee REAL NOT NULL DEFAULT 0,
  prepaid_by_user INTEGER NOT NULL DEFAULT 0,
  desired_retained_cash REAL,
  desired_real_income REAL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS agent_fees_touch_updated_at
AFTER UPDATE ON agent_fees
FOR EACH ROW
WHEN old.updated_at = new.updated_at
BEGIN
  UPDATE agent_fees SET updated_at = CURRENT_TIMESTAMP WHERE id = old.id;
END;

CREATE INDEX IF NOT EXISTS agent_fees_matter_idx ON agent_fees(matter_id);
CREATE INDEX IF NOT EXISTS agent_fees_date_idx ON agent_fees(fee_date DESC);
