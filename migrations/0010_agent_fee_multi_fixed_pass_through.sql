ALTER TABLE agent_fees ADD COLUMN distribution_mode TEXT;
ALTER TABLE agent_fees ADD COLUMN fee_items_json TEXT;
ALTER TABLE agent_fees ADD COLUMN actual_cash_received_total_override REAL;
