ALTER TABLE agent_fees ADD COLUMN enable_source_share INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_fees ADD COLUMN source_share_rate REAL NOT NULL DEFAULT 0.5;

UPDATE agent_fees
SET
  enable_source_share = CASE WHEN source_fee_rate > 0 THEN 1 ELSE enable_source_share END,
  source_share_rate = CASE WHEN source_fee_rate > 0 THEN source_fee_rate ELSE source_share_rate END;
