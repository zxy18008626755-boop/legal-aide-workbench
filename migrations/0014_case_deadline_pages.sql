ALTER TABLE deadline_rules ADD COLUMN display_order INTEGER DEFAULT 0;
ALTER TABLE deadline_rules ADD COLUMN restart_deadline_after_completed INTEGER DEFAULT 0;

ALTER TABLE documents ADD COLUMN category TEXT DEFAULT 'other';
ALTER TABLE documents ADD COLUMN linked_stage_code TEXT DEFAULT '';
ALTER TABLE documents ADD COLUMN linked_timeline_node_id TEXT DEFAULT '';
ALTER TABLE documents ADD COLUMN received_date TEXT DEFAULT '';
ALTER TABLE documents ADD COLUMN issued_by TEXT DEFAULT '';
ALTER TABLE documents ADD COLUMN document_number TEXT DEFAULT '';
ALTER TABLE documents ADD COLUMN tags TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS documents_matter_stage_idx
ON documents(matter_id, linked_stage_code);

UPDATE deadline_rules
SET display_order = CASE stage_code
  WHEN 'criminal_detention_request_arrest_normal' THEN 10
  WHEN 'criminal_detention_request_arrest_major' THEN 12
  WHEN 'procuratorate_arrest_review' THEN 20
  WHEN 'investigation_after_arrest' THEN 30
  WHEN 'arrested_investigation_detention_normal' THEN 30
  WHEN 'arrested_investigation_detention_major_complex' THEN 32
  WHEN 'investigation_recalculate_new_crime' THEN 34
  WHEN 'review_prosecution' THEN 40
  WHEN 'review_prosecution_normal' THEN 40
  WHEN 'review_prosecution_speedy' THEN 42
  WHEN 'first_supplementary_investigation' THEN 50
  WHEN 'first_resubmission_after_supplementary_investigation' THEN 60
  WHEN 'second_supplementary_investigation' THEN 70
  WHEN 'second_resubmission_after_supplementary_investigation' THEN 80
  WHEN 'criminal_first_instance_trial' THEN 90
  WHEN 'criminal_first_instance_public_prosecution' THEN 90
  WHEN 'criminal_summary_procedure' THEN 92
  WHEN 'criminal_speedy_trial_procedure' THEN 94
  WHEN 'criminal_judgment_appeal_period' THEN 100
  WHEN 'criminal_ruling_appeal_period' THEN 102
  WHEN 'criminal_second_instance_trial' THEN 110
  WHEN 'civil_case_filing_review' THEN 10
  WHEN 'civil_complaint_service' THEN 20
  WHEN 'civil_defense_period' THEN 30
  WHEN 'civil_jurisdiction_objection' THEN 32
  WHEN 'civil_first_instance_ordinary' THEN 40
  WHEN 'civil_first_instance_summary' THEN 42
  WHEN 'civil_small_claim' THEN 44
  WHEN 'civil_appeal_period_judgment' THEN 50
  WHEN 'civil_appeal_period_ruling' THEN 52
  WHEN 'civil_second_instance_judgment_appeal' THEN 60
  WHEN 'civil_second_instance_ruling_appeal' THEN 62
  ELSE display_order
END;

INSERT OR IGNORE INTO deadline_rules (
  id, case_type, stage_code, stage_name, procedure_category, start_trigger,
  duration_value, duration_unit, can_extend, extension_value, extension_unit,
  extension_approval_required, can_suspend, can_deduct, max_repeat_count,
  next_stage_codes, legal_basis, notes, enabled, display_order,
  restart_deadline_after_completed
) VALUES
('criminal_detention_request_arrest_normal','criminal','criminal_detention_request_arrest_normal','刑事拘留后提请批准逮捕：一般情形','强制措施与侦查阶段','拘留之日',3,'day',1,4,'day','特殊情况下可延长一日至四日',1,1,NULL,'["procuratorate_arrest_review"]','《刑事诉讼法》第九十一条','一般应在拘留后三日内提请审查批准逮捕。',1,10,0),
('criminal_detention_request_arrest_major','criminal','criminal_detention_request_arrest_major','刑事拘留后提请批准逮捕：重大嫌疑','强制措施与侦查阶段','拘留之日',30,'day',0,NULL,NULL,NULL,1,1,NULL,'["procuratorate_arrest_review"]','《刑事诉讼法》第九十一条','流窜作案、多次作案、结伙作案的重大嫌疑分子，提请审查批准时间可延长至三十日。',1,12,0),
('procuratorate_arrest_review','criminal','procuratorate_arrest_review','检察院审查批准逮捕','强制措施与侦查阶段','检察院收到公安机关提请批准逮捕书之日',7,'day',0,NULL,NULL,NULL,1,1,NULL,'["arrested_investigation_detention_normal","release_or_bail_or_residential_surveillance"]','《刑事诉讼法》第九十一条','检察院应在七日以内作出批准逮捕或不批准逮捕决定。',1,20,0),
('bail_pending_trial','criminal','bail_pending_trial','取保候审期限','强制措施','取保候审决定执行之日',12,'month',0,NULL,NULL,NULL,1,1,NULL,'["case_continues","measure_removed_or_changed"]','《刑事诉讼法》第七十九条','取保候审最长不得超过十二个月。',1,24,0),
('residential_surveillance','criminal','residential_surveillance','监视居住期限','强制措施','监视居住决定执行之日',6,'month',0,NULL,NULL,NULL,1,1,NULL,'["case_continues","measure_removed_or_changed"]','《刑事诉讼法》第七十九条','监视居住最长不得超过六个月。',1,26,0),
('change_coercive_measure_application','criminal','change_coercive_measure_application','申请变更强制措施决定期限','强制措施','办案机关收到变更强制措施申请之日',3,'day',0,NULL,NULL,NULL,1,1,NULL,'["decision_made"]','《刑事诉讼法》第九十七条','申请变更强制措施的，办案机关收到申请后三日以内作出决定。',1,28,0),
('arrested_investigation_detention_normal','criminal','arrested_investigation_detention_normal','逮捕后侦查羁押期限：一般','侦查程序','逮捕之日',2,'month',1,1,'month','案情复杂、期限届满不能终结的，经上一级人民检察院批准延长一个月',1,1,NULL,'["transfer_review_prosecution","arrested_investigation_detention_major_complex"]','《刑事诉讼法》第一百五十六条','逮捕后的侦查羁押期限不得超过二个月。',1,30,0),
('arrested_investigation_detention_major_complex','criminal','arrested_investigation_detention_major_complex','侦查羁押期限：重大复杂案件再延长','侦查程序','前一侦查羁押期限届满之日',2,'month',1,2,'month','重大复杂案件可依法批准延长',1,1,NULL,'["transfer_review_prosecution"]','《刑事诉讼法》第一百五十八条、第一百五十九条','重大复杂案件可依法延长；可能判处十年以上且仍不能终结的，可再延长。',1,32,0),
('investigation_recalculate_new_crime','criminal','investigation_recalculate_new_crime','发现另有重要罪行重新计算侦查羁押期限','侦查程序','发现另有重要罪行之日',2,'month',1,1,'month','重新计算后仍按侦查羁押规则办理',1,1,NULL,'["transfer_review_prosecution"]','《刑事诉讼法》第一百六十条','侦查期间发现另有重要罪行的，自发现之日起重新计算侦查羁押期限。',1,34,1),
('review_prosecution_normal','criminal','review_prosecution_normal','审查起诉：普通案件','刑事公诉程序','人民检察院收到监察机关、公安机关移送起诉案件材料之日',1,'month',1,15,'day','重大、复杂案件可以延长十五日',1,1,NULL,'["public_prosecution","first_supplementary_investigation","non_prosecution"]','《刑事诉讼法》第一百七十二条','检察院对于移送起诉案件应在一个月以内作出决定。',1,40,0),
('review_prosecution_speedy','criminal','review_prosecution_speedy','审查起诉：认罪认罚速裁条件案件','刑事公诉程序','人民检察院收到移送起诉案件材料之日',10,'day',1,5,'day','可能判处有期徒刑超过一年的，可延长至十五日',1,1,NULL,'["public_prosecution"]','《刑事诉讼法》第一百七十二条','认罪认罚且符合速裁程序适用条件的，应在十日以内作出决定。',1,42,0),
('criminal_first_instance_public_prosecution','criminal','criminal_first_instance_public_prosecution','刑事一审公诉案件','刑事审判程序','人民法院受理案件之日',2,'month',1,1,'month','至迟不得超过三个月；重大复杂等情形另行审批',1,1,NULL,'["first_instance_judgment"]','《刑事诉讼法》第二百零八条','人民法院审理公诉案件，应在受理后二个月以内宣判。',1,90,0),
('criminal_summary_procedure','criminal','criminal_summary_procedure','刑事简易程序','刑事审判程序','人民法院受理案件之日',20,'day',1,NULL,NULL,'可能判处有期徒刑超过三年的，可以延长至一个半月，需人工确认',1,1,NULL,'["summary_judgment"]','《刑事诉讼法》第二百二十条','适用简易程序审理案件，应在受理后二十日以内审结。',1,92,0),
('criminal_speedy_trial_procedure','criminal','criminal_speedy_trial_procedure','刑事速裁程序','刑事审判程序','人民法院受理案件之日',10,'day',1,5,'day','可能判处有期徒刑超过一年的，可以延长至十五日',1,1,NULL,'["speedy_trial_judgment"]','《刑事诉讼法》第二百二十五条','适用速裁程序审理案件，应在受理后十日以内审结。',1,94,0),
('criminal_judgment_appeal_period','criminal','criminal_judgment_appeal_period','刑事判决上诉抗诉期','刑事审判程序','接到判决书第二日起',10,'day',0,NULL,NULL,NULL,1,1,NULL,'["criminal_second_instance_trial"]','《刑事诉讼法》第二百三十条','不服判决的上诉和抗诉期限为十日。',1,100,0),
('criminal_ruling_appeal_period','criminal','criminal_ruling_appeal_period','刑事裁定上诉抗诉期','刑事审判程序','接到裁定书第二日起',5,'day',0,NULL,NULL,NULL,1,1,NULL,'["criminal_second_instance_trial"]','《刑事诉讼法》第二百三十条','不服裁定的上诉和抗诉期限为五日。',1,102,0),
('civil_case_filing_review','civil','civil_case_filing_review','起诉立案审查','民事起诉与立案','起诉材料提交人民法院之日',7,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_complaint_service"]','《民事诉讼法》第一百二十六条','符合起诉条件的，应当在七日内立案。',1,10,0),
('civil_complaint_service','civil','civil_complaint_service','立案后发送起诉状副本','民事起诉与立案','人民法院立案之日',5,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_defense_period"]','《民事诉讼法》第一百二十八条','人民法院应在立案之日起五日内将起诉状副本发送被告。',1,20,0),
('civil_defense_period','civil','civil_defense_period','被告答辩期','民事起诉与立案','被告收到起诉状副本之日',15,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_jurisdiction_objection","civil_first_instance_ordinary","civil_first_instance_summary"]','《民事诉讼法》第一百二十八条','被告应当在收到之日起十五日内提出答辩状。',1,30,0),
('civil_jurisdiction_objection','civil','civil_jurisdiction_objection','管辖权异议期间','民事起诉与立案','被告收到起诉状副本之日',15,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_first_instance_ordinary","civil_first_instance_summary"]','《民事诉讼法》第一百三十条','管辖权异议应在提交答辩状期间提出。',1,32,0),
('civil_appeal_period_judgment','civil','civil_appeal_period_judgment','民事判决上诉期','民事上诉程序','判决书送达之日',15,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_second_instance_judgment_appeal"]','《民事诉讼法》第一百七十一条','当事人不服一审判决的，可在判决书送达之日起十五日内上诉。',1,50,0),
('civil_appeal_period_ruling','civil','civil_appeal_period_ruling','民事裁定上诉期','民事上诉程序','裁定书送达之日',10,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_second_instance_ruling_appeal"]','《民事诉讼法》第一百七十一条','当事人不服一审裁定的，可在裁定书送达之日起十日内上诉。',1,52,0);
