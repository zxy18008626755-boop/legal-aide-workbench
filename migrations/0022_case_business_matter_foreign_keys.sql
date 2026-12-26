DROP TRIGGER IF EXISTS claims_updated_at;
DROP INDEX IF EXISTS idx_claims_matter_id;
DROP INDEX IF EXISTS idx_claims_review_due_date;
DROP INDEX IF EXISTS idx_claims_status;

ALTER TABLE claims RENAME TO claims_legacy_0022;

CREATE TABLE claims (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  creditor_name TEXT NOT NULL,
  claim_type TEXT,
  claimed_amount REAL NOT NULL DEFAULT 0,
  admitted_amount REAL,
  currency TEXT DEFAULT 'CNY',
  submitted_date TEXT,
  review_due_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  evidence_status TEXT,
  risk_level TEXT NOT NULL DEFAULT 'medium',
  reviewer TEXT,
  objection TEXT,
  notes TEXT,
  attachment_link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO claims (
  id,
  matter_id,
  creditor_name,
  claim_type,
  claimed_amount,
  admitted_amount,
  currency,
  submitted_date,
  review_due_date,
  status,
  evidence_status,
  risk_level,
  reviewer,
  objection,
  notes,
  attachment_link,
  created_at,
  updated_at
)
SELECT
  id,
  CASE WHEN matter_id IS NOT NULL AND EXISTS (SELECT 1 FROM matters WHERE matters.id = claims_legacy_0022.matter_id) THEN matter_id ELSE NULL END,
  creditor_name,
  claim_type,
  claimed_amount,
  admitted_amount,
  currency,
  submitted_date,
  review_due_date,
  status,
  evidence_status,
  risk_level,
  reviewer,
  objection,
  notes,
  attachment_link,
  created_at,
  updated_at
FROM claims_legacy_0022;

DROP TABLE claims_legacy_0022;

CREATE TRIGGER claims_updated_at
AFTER UPDATE ON claims
FOR EACH ROW
BEGIN
  UPDATE claims SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX idx_claims_matter_id ON claims(matter_id);
CREATE INDEX idx_claims_review_due_date ON claims(review_due_date);
CREATE INDEX idx_claims_status ON claims(status);

DROP TRIGGER IF EXISTS assets_updated_at;
DROP INDEX IF EXISTS idx_assets_matter_id;
DROP INDEX IF EXISTS idx_assets_status;
DROP INDEX IF EXISTS idx_assets_valuation_date;

ALTER TABLE assets RENAME TO assets_legacy_0022;

CREATE TABLE assets (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  asset_name TEXT NOT NULL,
  asset_type TEXT,
  owner TEXT,
  estimated_value REAL,
  currency TEXT DEFAULT 'CNY',
  status TEXT NOT NULL DEFAULT 'pending',
  location TEXT,
  control_status TEXT,
  valuation_date TEXT,
  disposal_plan TEXT,
  risk_level TEXT NOT NULL DEFAULT 'medium',
  notes TEXT,
  attachment_link TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO assets (
  id,
  matter_id,
  asset_name,
  asset_type,
  owner,
  estimated_value,
  currency,
  status,
  location,
  control_status,
  valuation_date,
  disposal_plan,
  risk_level,
  notes,
  attachment_link,
  created_at,
  updated_at
)
SELECT
  id,
  CASE WHEN matter_id IS NOT NULL AND EXISTS (SELECT 1 FROM matters WHERE matters.id = assets_legacy_0022.matter_id) THEN matter_id ELSE NULL END,
  asset_name,
  asset_type,
  owner,
  estimated_value,
  currency,
  status,
  location,
  control_status,
  valuation_date,
  disposal_plan,
  risk_level,
  notes,
  attachment_link,
  created_at,
  updated_at
FROM assets_legacy_0022;

DROP TABLE assets_legacy_0022;

CREATE TRIGGER assets_updated_at
AFTER UPDATE ON assets
FOR EACH ROW
BEGIN
  UPDATE assets SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX idx_assets_matter_id ON assets(matter_id);
CREATE INDEX idx_assets_status ON assets(status);
CREATE INDEX idx_assets_valuation_date ON assets(valuation_date);

DROP TRIGGER IF EXISTS notices_updated_at;
DROP INDEX IF EXISTS idx_notices_matter_id;
DROP INDEX IF EXISTS idx_notices_notice_date;
DROP INDEX IF EXISTS idx_notices_deadline_date;
DROP INDEX IF EXISTS idx_notices_delivery_status;

ALTER TABLE notices RENAME TO notices_legacy_0022;

CREATE TABLE notices (
  id TEXT PRIMARY KEY,
  matter_id TEXT REFERENCES matters(id) ON DELETE SET NULL,
  notice_date TEXT NOT NULL,
  notice_type TEXT,
  recipient TEXT NOT NULL,
  channel TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'pending',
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

INSERT INTO notices (
  id,
  matter_id,
  notice_date,
  notice_type,
  recipient,
  channel,
  delivery_status,
  deadline_date,
  related_stage_code,
  related_document_id,
  content,
  follow_up,
  attachment_link,
  ai_generated,
  created_at,
  updated_at
)
SELECT
  id,
  CASE WHEN matter_id IS NOT NULL AND EXISTS (SELECT 1 FROM matters WHERE matters.id = notices_legacy_0022.matter_id) THEN matter_id ELSE NULL END,
  notice_date,
  notice_type,
  recipient,
  channel,
  delivery_status,
  deadline_date,
  related_stage_code,
  related_document_id,
  content,
  follow_up,
  attachment_link,
  ai_generated,
  created_at,
  updated_at
FROM notices_legacy_0022;

DROP TABLE notices_legacy_0022;

CREATE TRIGGER notices_updated_at
AFTER UPDATE ON notices
FOR EACH ROW
BEGIN
  UPDATE notices SET updated_at = CURRENT_TIMESTAMP WHERE id = OLD.id;
END;

CREATE INDEX idx_notices_matter_id ON notices(matter_id);
CREATE INDEX idx_notices_notice_date ON notices(notice_date);
CREATE INDEX idx_notices_deadline_date ON notices(deadline_date);
CREATE INDEX idx_notices_delivery_status ON notices(delivery_status);
