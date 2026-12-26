ALTER TABLE agent_fees ADD COLUMN tax_reserve_target_rate REAL;
ALTER TABLE agent_fees ADD COLUMN firm_tax_withheld_rate REAL;
ALTER TABLE agent_fees ADD COLUMN firm_tax_withheld_amount REAL;
ALTER TABLE agent_fees ADD COLUMN current_year_agent_fee_total REAL;
