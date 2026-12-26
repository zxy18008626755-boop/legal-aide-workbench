CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  matter_id TEXT,
  creditor_name TEXT NOT NULL,
  claim_type TEXT,
  claimed_amount REAL NOT NULL DEFAULT 0,
  admitted_amount REAL,
  currency TEXT DEFAULT 'CNY',
  submitted_date TEXT,
  review_due_date TEXT,
  status TEXT NOT NULL DEFAULT '待审查',
  evidence_status TEXT,
  risk_level TEXT NOT NULL DEFAULT '中',
  reviewer TEXT,
  objection TEXT,
  notes TEXT,
  attachment_link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS claims_updated_at
AFTER UPDATE ON claims
FOR EACH ROW
BEGIN
  UPDATE claims SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX IF NOT EXISTS idx_claims_matter_id ON claims(matter_id);
CREATE INDEX IF NOT EXISTS idx_claims_review_due_date ON claims(review_due_date);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  matter_id TEXT,
  asset_name TEXT NOT NULL,
  asset_type TEXT,
  owner TEXT,
  estimated_value REAL,
  currency TEXT DEFAULT 'CNY',
  status TEXT NOT NULL DEFAULT '待核查',
  location TEXT,
  control_status TEXT,
  valuation_date TEXT,
  disposal_plan TEXT,
  risk_level TEXT NOT NULL DEFAULT '中',
  notes TEXT,
  attachment_link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS assets_updated_at
AFTER UPDATE ON assets
FOR EACH ROW
BEGIN
  UPDATE assets SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX IF NOT EXISTS idx_assets_matter_id ON assets(matter_id);
CREATE INDEX IF NOT EXISTS idx_assets_status ON assets(status);
CREATE INDEX IF NOT EXISTS idx_assets_valuation_date ON assets(valuation_date);

CREATE TABLE IF NOT EXISTS notices (
  id TEXT PRIMARY KEY,
  matter_id TEXT,
  notice_date TEXT NOT NULL,
  notice_type TEXT,
  recipient TEXT NOT NULL,
  channel TEXT,
  delivery_status TEXT NOT NULL DEFAULT '待发送',
  deadline_date TEXT,
  related_stage_code TEXT,
  related_document_id TEXT,
  content TEXT,
  follow_up TEXT,
  attachment_link TEXT,
  ai_generated INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER IF NOT EXISTS notices_updated_at
AFTER UPDATE ON notices
FOR EACH ROW
BEGIN
  UPDATE notices SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX IF NOT EXISTS idx_notices_matter_id ON notices(matter_id);
CREATE INDEX IF NOT EXISTS idx_notices_notice_date ON notices(notice_date);
CREATE INDEX IF NOT EXISTS idx_notices_deadline_date ON notices(deadline_date);
CREATE INDEX IF NOT EXISTS idx_notices_delivery_status ON notices(delivery_status);
