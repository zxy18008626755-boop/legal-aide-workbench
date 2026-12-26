CREATE TABLE IF NOT EXISTS procedure_nodes (
  id TEXT PRIMARY KEY,
  case_type TEXT NOT NULL,
  stage_group TEXT NOT NULL,
  stage_code TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  node_type TEXT NOT NULL DEFAULT 'procedure_node',
  description TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS procedure_nodes_case_stage_idx
ON procedure_nodes(case_type, stage_code);

ALTER TABLE deadline_rules ADD COLUMN linked_stage_code TEXT DEFAULT '';

INSERT OR IGNORE INTO procedure_nodes (
  id, case_type, stage_group, stage_code, stage_name, order_index, node_type, description, enabled
) VALUES
('criminal_filing_or_acceptance','criminal','investigation','criminal_filing_or_acceptance','刑事立案 / 受案',10,'procedure_node','案件进入刑事程序的起点。',1),
('summons_or_compulsory_summons','criminal','investigation','summons_or_compulsory_summons','传唤 / 拘传',20,'procedure_node','侦查机关对犯罪嫌疑人进行传唤或拘传。',1),
('criminal_detention','criminal','investigation','criminal_detention','刑事拘留',30,'procedure_node','犯罪嫌疑人被公安机关刑事拘留后，重点计算提请批准逮捕期限。',1),
('request_arrest_by_public_security','criminal','investigation','request_arrest_by_public_security','公安机关提请批准逮捕',40,'procedure_node','公安机关向检察院提请审查批准逮捕。',1),
('procuratorate_arrest_review','criminal','investigation','procuratorate_arrest_review','检察院审查批准逮捕',50,'procedure_node','检察院对提请批准逮捕作出批准或不批准决定。',1),
('arrest_decision','criminal','investigation','arrest_decision','批准逮捕 / 不批准逮捕',60,'procedure_node','逮捕审查后的分流节点。',1),
('investigation_after_arrest','criminal','investigation','investigation_after_arrest','逮捕后侦查羁押',70,'procedure_node','批准逮捕后的侦查羁押期限。',1),
('transfer_review_prosecution','criminal','review_prosecution','transfer_review_prosecution','移送审查起诉',80,'procedure_node','侦查终结后移送检察院审查起诉。',1),
('review_prosecution','criminal','review_prosecution','review_prosecution','审查起诉',90,'procedure_node','检察院对移送起诉案件进行审查。',1),
('first_supplementary_investigation','criminal','review_prosecution','first_supplementary_investigation','第一次退回补充侦查',100,'procedure_node','第一次退回公安机关补充侦查。',1),
('first_resubmission_after_supplementary_investigation','criminal','review_prosecution','first_resubmission_after_supplementary_investigation','第一次补充侦查后重报',110,'procedure_node','第一次补充侦查完毕后重新移送审查起诉。',1),
('second_supplementary_investigation','criminal','review_prosecution','second_supplementary_investigation','第二次退回补充侦查',120,'procedure_node','第二次退回补充侦查。',1),
('second_resubmission_after_supplementary_investigation','criminal','review_prosecution','second_resubmission_after_supplementary_investigation','第二次补充侦查后重报',130,'procedure_node','第二次补充侦查完毕后重新移送审查起诉。',1),
('public_prosecution_or_non_prosecution','criminal','review_prosecution','public_prosecution_or_non_prosecution','提起公诉 / 不起诉',140,'procedure_node','审查起诉后的起诉、不起诉分流节点。',1),
('criminal_first_instance','criminal','trial','criminal_first_instance','刑事一审',150,'procedure_node','刑事一审审理阶段。',1),
('criminal_first_instance_judgment','criminal','trial','criminal_first_instance_judgment','刑事一审判决',160,'procedure_node','一审裁判作出节点。',1),
('criminal_appeal_or_protest_period','criminal','second_instance','criminal_appeal_or_protest_period','上诉 / 抗诉期限',170,'procedure_node','刑事判决或裁定的上诉抗诉期限。',1),
('criminal_second_instance','criminal','second_instance','criminal_second_instance','刑事二审',180,'procedure_node','刑事二审审理阶段。',1),
('criminal_second_instance_judgment','criminal','second_instance','criminal_second_instance_judgment','刑事二审裁判',190,'procedure_node','二审裁判作出节点。',1),
('criminal_execution','criminal','execution','criminal_execution','执行',200,'procedure_node','裁判生效后的执行阶段。',1),
('closed','criminal','execution','closed','结案',210,'procedure_node','案件办结归档。',1);

UPDATE deadline_rules SET linked_stage_code = stage_code WHERE linked_stage_code = '';

UPDATE deadline_rules SET linked_stage_code = 'criminal_detention'
WHERE stage_code IN (
  'criminal_detention_request_arrest_normal',
  'criminal_detention_request_arrest_major'
);

UPDATE deadline_rules SET linked_stage_code = 'investigation_after_arrest'
WHERE stage_code IN (
  'investigation_after_arrest',
  'arrested_investigation_detention_normal',
  'arrested_investigation_detention_major_complex',
  'investigation_recalculate_new_crime'
);

UPDATE deadline_rules SET linked_stage_code = 'review_prosecution'
WHERE stage_code IN ('review_prosecution', 'review_prosecution_normal', 'review_prosecution_speedy');

UPDATE deadline_rules SET linked_stage_code = 'criminal_first_instance'
WHERE stage_code IN (
  'criminal_first_instance_trial',
  'criminal_first_instance_public_prosecution',
  'criminal_summary_procedure',
  'criminal_speedy_trial_procedure'
);

UPDATE deadline_rules SET linked_stage_code = 'criminal_appeal_or_protest_period'
WHERE stage_code IN ('criminal_judgment_appeal_period', 'criminal_ruling_appeal_period');

UPDATE deadline_rules SET linked_stage_code = 'criminal_second_instance'
WHERE stage_code = 'criminal_second_instance_trial';

INSERT OR IGNORE INTO deadline_rules (
  id, case_type, linked_stage_code, stage_code, stage_name, procedure_category, start_trigger,
  duration_value, duration_unit, can_extend, extension_value, extension_unit,
  extension_approval_required, can_suspend, can_deduct, max_repeat_count,
  next_stage_codes, legal_basis, notes, enabled, display_order,
  restart_deadline_after_completed
) VALUES
('detention_request_arrest_normal_3_days','criminal','criminal_detention','detention_request_arrest_normal_3_days','一般情形：3日内提请批准逮捕','强制措施与侦查阶段','刑事拘留之日',3,'day',0,NULL,NULL,NULL,1,1,NULL,'["request_arrest_by_public_security"]','《刑事诉讼法》第九十一条','普通刑事拘留案件，一般三日内提请批准逮捕。',1,31,0),
('detention_request_arrest_special_7_days','criminal','criminal_detention','detention_request_arrest_special_7_days','特殊情形：最长7日提请批准逮捕','强制措施与侦查阶段','刑事拘留之日',7,'day',0,NULL,NULL,NULL,1,1,NULL,'["request_arrest_by_public_security"]','《刑事诉讼法》第九十一条','特殊情况下提请审查批准逮捕时间可延长一日至四日，最长七日。',1,32,0),
('detention_request_arrest_major_30_days','criminal','criminal_detention','detention_request_arrest_major_30_days','流窜、多次、结伙重大嫌疑：最长30日','强制措施与侦查阶段','刑事拘留之日',30,'day',0,NULL,NULL,NULL,1,1,NULL,'["request_arrest_by_public_security"]','《刑事诉讼法》第九十一条','流窜作案、多次作案、结伙作案的重大嫌疑分子，提请批准逮捕期限最长三十日。',1,33,0);
