UPDATE agent_fees
SET distribution_mode = 'ratio_split'
WHERE distribution_mode IN ('ratio_final_equal_split', 'ratio_custom_split');

UPDATE agent_fees
SET distribution_mode = 'fixed_income'
WHERE distribution_mode IN (
  'fixed_real_income_single',
  'fixed_account_retained_single',
  'multi_fixed_real_income',
  'multi_fixed_real_income_pass_through',
  'manual_retained_amount',
  'fixed_real_income_pass_through'
);
