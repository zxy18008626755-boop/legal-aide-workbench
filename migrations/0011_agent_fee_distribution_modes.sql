ALTER TABLE agent_fees ADD COLUMN prepaid_management_fee_payer TEXT;
ALTER TABLE agent_fees ADD COLUMN fixed_account_retained REAL;
ALTER TABLE agent_fees ADD COLUMN user_current_account_retained_override REAL;

UPDATE agent_fees
SET prepaid_management_fee_payer = CASE
  WHEN prepaid_management_fee <= 0 THEN 'none'
  WHEN prepaid_by_user = 1 THEN 'user'
  ELSE 'partner'
END
WHERE prepaid_management_fee_payer IS NULL;

UPDATE agent_fees
SET distribution_mode = CASE
  WHEN distribution_mode = 'multi_fixed_real_income_pass_through' THEN 'multi_fixed_real_income'
  WHEN enable_source_share = 1 AND source_share_rate = 0.5 THEN 'ratio_final_equal_split'
  WHEN enable_source_share = 1 THEN 'ratio_custom_split'
  WHEN fixed_real_income IS NOT NULL THEN 'fixed_real_income_single'
  WHEN desired_retained_cash IS NOT NULL THEN 'fixed_account_retained_single'
  ELSE distribution_mode
END
WHERE distribution_mode IS NULL OR distribution_mode = 'multi_fixed_real_income_pass_through';
