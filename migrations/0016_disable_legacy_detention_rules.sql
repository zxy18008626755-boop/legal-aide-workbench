UPDATE deadline_rules
SET enabled = 0
WHERE id IN (
  'criminal_detention_request_arrest_normal',
  'criminal_detention_request_arrest_major'
);

UPDATE deadline_rules
SET linked_stage_code = 'criminal_first_instance'
WHERE id = 'criminal_first_instance_trial';

UPDATE deadline_rules
SET linked_stage_code = 'criminal_second_instance'
WHERE id = 'criminal_second_instance_trial';
