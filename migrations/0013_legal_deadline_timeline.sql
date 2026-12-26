CREATE TABLE IF NOT EXISTS deadline_rules (
  id TEXT PRIMARY KEY,
  case_type TEXT NOT NULL,
  stage_code TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  procedure_category TEXT DEFAULT '',
  start_trigger TEXT NOT NULL,
  start_trigger_description TEXT DEFAULT '',
  duration_value INTEGER,
  duration_unit TEXT NOT NULL DEFAULT 'day',
  can_extend INTEGER NOT NULL DEFAULT 0,
  extension_value INTEGER,
  extension_unit TEXT,
  extension_approval_required TEXT,
  can_suspend INTEGER NOT NULL DEFAULT 0,
  can_deduct INTEGER NOT NULL DEFAULT 0,
  max_repeat_count INTEGER,
  next_stage_codes TEXT NOT NULL DEFAULT '[]',
  legal_basis TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS deadline_rules_case_stage_idx
ON deadline_rules(case_type, stage_code);

CREATE TABLE IF NOT EXISTS case_deadline_positions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  case_type TEXT NOT NULL,
  current_stage_code TEXT NOT NULL,
  deadline_rule_id TEXT REFERENCES deadline_rules(id) ON DELETE SET NULL,
  start_date TEXT NOT NULL,
  base_due_date TEXT,
  final_due_date TEXT,
  remaining_days INTEGER,
  elapsed_days INTEGER,
  total_days INTEGER,
  deadline_status TEXT NOT NULL DEFAULT 'running',
  warning_level TEXT NOT NULL DEFAULT 'none',
  is_extended INTEGER NOT NULL DEFAULT 0,
  is_suspended INTEGER NOT NULL DEFAULT 0,
  next_stage_code TEXT,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS case_deadline_positions_case_idx
ON case_deadline_positions(case_id);

CREATE TABLE IF NOT EXISTS case_deadline_events (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  stage_code TEXT NOT NULL,
  event_title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  start_date TEXT,
  due_date TEXT,
  linked_file_ids TEXT NOT NULL DEFAULT '[]',
  set_as_current INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS case_deadline_events_case_date_idx
ON case_deadline_events(case_id, event_date);

CREATE TABLE IF NOT EXISTS case_deadline_suspensions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  position_id TEXT REFERENCES case_deadline_positions(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_deadline_extensions (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  position_id TEXT REFERENCES case_deadline_positions(id) ON DELETE CASCADE,
  extended_value INTEGER NOT NULL DEFAULT 0,
  extended_unit TEXT NOT NULL DEFAULT 'day',
  approval_required TEXT DEFAULT '',
  approval_status TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS stage_work_suggestions (
  id TEXT PRIMARY KEY,
  stage_code TEXT NOT NULL,
  task_title TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium',
  description TEXT DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS stage_work_suggestions_stage_idx
ON stage_work_suggestions(stage_code);

CREATE TABLE IF NOT EXISTS criminal_measure_timeline (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES matters(id) ON DELETE CASCADE,
  measure_type TEXT NOT NULL DEFAULT 'none',
  start_date TEXT,
  end_date TEXT,
  current INTEGER NOT NULL DEFAULT 1,
  linked_file_ids TEXT NOT NULL DEFAULT '[]',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS criminal_measure_timeline_case_idx
ON criminal_measure_timeline(case_id);

INSERT OR IGNORE INTO deadline_rules (
  id, case_type, stage_code, stage_name, procedure_category, start_trigger,
  duration_value, duration_unit, can_extend, extension_value, extension_unit,
  extension_approval_required, can_suspend, can_deduct, max_repeat_count,
  next_stage_codes, legal_basis, notes, enabled
) VALUES
('criminal_review_prosecution','criminal','review_prosecution','审查起诉','刑事公诉程序','人民检察院收到移送起诉案件材料之日',1,'month',1,15,'day','重大、复杂案件可以延长十五日',1,1,1,'["public_prosecution","first_supplementary_investigation","non_prosecution"]','《刑事诉讼法》第一百七十二条','退回补充侦查、改变管辖等情形需重新确认起算。',1),
('criminal_first_supplementary_investigation','criminal','first_supplementary_investigation','第一次退回补充侦查','刑事公诉程序','检察院退回补充侦查之日',1,'month',0,NULL,NULL,NULL,1,1,1,'["first_resubmission_after_supplementary_investigation"]','《刑事诉讼法》第一百七十五条','补充侦查以一次一个月为限。',1),
('criminal_first_resubmission_after_supplementary_investigation','criminal','first_resubmission_after_supplementary_investigation','第一次补充侦查后重报审查起诉','刑事公诉程序','补充侦查完毕重新移送检察院之日',1,'month',1,15,'day','重大、复杂案件可以延长十五日',1,1,1,'["public_prosecution","second_supplementary_investigation","non_prosecution"]','《刑事诉讼法》第一百七十二条、第一百七十五条','重报后审查起诉期限重新计算。',1),
('criminal_second_supplementary_investigation','criminal','second_supplementary_investigation','第二次退回补充侦查','刑事公诉程序','检察院第二次退回补充侦查之日',1,'month',0,NULL,NULL,NULL,1,1,1,'["second_resubmission_after_supplementary_investigation"]','《刑事诉讼法》第一百七十五条','第二次退回补充侦查后仍证据不足的，应重点提示不起诉可能性。',1),
('criminal_second_resubmission_after_supplementary_investigation','criminal','second_resubmission_after_supplementary_investigation','第二次补充侦查后重报审查起诉','刑事公诉程序','第二次补充侦查完毕重新移送检察院之日',1,'month',1,15,'day','重大、复杂案件可以延长十五日',1,1,1,'["public_prosecution","non_prosecution"]','《刑事诉讼法》第一百七十二条、第一百七十五条','第二次补充侦查后仍证据不足的，应重点提示不起诉和辩护工作机会。',1),
('criminal_investigation_after_arrest','criminal','investigation_after_arrest','逮捕后侦查羁押期限','侦查程序','逮捕之日',2,'month',1,NULL,NULL,'重大复杂案件存在延长、重新计算等情况，需人工确认批准情况',1,1,NULL,'["review_prosecution"]','《刑事诉讼法》第一百五十六条等','重大复杂案件存在延长、重新计算等情况，作为高级规则配置。',1),
('criminal_first_instance_trial','criminal','first_instance_criminal_trial','刑事一审','刑事审判程序','人民法院受理案件之日',2,'month',1,NULL,NULL,'特殊案件经批准可延长',1,1,NULL,'["second_instance_criminal_trial","effective_judgment"]','《刑事诉讼法》第二百零八条','刑事一审审限存在普通程序、简易程序、速裁程序等不同情形。',1),
('criminal_second_instance_trial','criminal','second_instance_criminal_trial','刑事二审','刑事审判程序','二审法院受理案件之日',2,'month',1,NULL,NULL,'特殊案件经批准可延长',1,1,NULL,'["effective_judgment"]','《刑事诉讼法》第二百四十三条','刑事二审期限应根据案件具体类型配置。',1),
('civil_first_instance_ordinary','civil','civil_first_instance_ordinary','民事一审普通程序','民事审判程序','人民法院立案之日',6,'month',1,6,'month','本院院长批准；还需延长的，报请上级人民法院批准',1,1,NULL,'["civil_first_instance_judgment","civil_mediation","civil_withdrawal","civil_suspension"]','《民事诉讼法》第一百五十二条','普通程序审限通常六个月。',1),
('civil_first_instance_summary','civil','civil_first_instance_summary','民事一审简易程序','民事审判程序','人民法院立案之日',3,'month',1,1,'month','本院院长批准',1,1,NULL,'["civil_first_instance_judgment","convert_to_ordinary_procedure"]','《民事诉讼法》第一百六十四条','简易程序可依法延长一个月。',1),
('civil_small_claim','civil','civil_small_claim','小额诉讼程序','民事审判程序','人民法院立案之日',2,'month',1,1,'month','本院院长批准',1,1,NULL,'["civil_small_claim_judgment"]','《民事诉讼法》第一百六十八条','小额诉讼一审终审，需提示程序风险。',1),
('civil_second_instance_judgment_appeal','civil','civil_second_instance_judgment_appeal','民事二审：判决上诉','民事二审程序','第二审人民法院立案之日',3,'month',1,NULL,NULL,'本院院长批准',1,1,NULL,'["civil_second_instance_judgment"]','《民事诉讼法》第一百八十三条','判决上诉二审审限通常三个月。',1),
('civil_second_instance_ruling_appeal','civil','civil_second_instance_ruling_appeal','民事二审：裁定上诉','民事二审程序','第二审人民法院立案之日',30,'day',0,NULL,NULL,NULL,1,1,NULL,'["civil_second_instance_ruling"]','《民事诉讼法》第一百八十三条','裁定上诉二审审限通常三十日。',1);

INSERT OR IGNORE INTO stage_work_suggestions (id, stage_code, task_title, priority, description, enabled) VALUES
('suggest_review_prosecution_1','review_prosecution','申请阅卷','high','及时申请阅卷并复制案卷材料。',1),
('suggest_review_prosecution_2','review_prosecution','会见犯罪嫌疑人并核对证据','high','核对证据、供述与辩解，形成阅卷笔录。',1),
('suggest_review_prosecution_3','review_prosecution','提交不起诉/羁押必要性审查/变更强制措施意见','medium','结合案件证据和羁押必要性提出书面意见。',1),
('suggest_first_supplementary_1','first_supplementary_investigation','跟进补充侦查进度','high','关注是否按期补侦重报。',1),
('suggest_first_supplementary_2','first_supplementary_investigation','准备补充辩护意见','medium','围绕退侦提纲和证据短板准备意见。',1),
('suggest_civil_ordinary_1','civil_first_instance_ordinary','确认举证期限','high','核对法院送达材料和举证期限。',1),
('suggest_civil_ordinary_2','civil_first_instance_ordinary','整理证据目录','high','形成证据目录、质证意见和庭审提纲。',1),
('suggest_civil_ordinary_3','civil_first_instance_ordinary','跟进开庭通知','medium','关注排期开庭、鉴定评估、中止延期等事项。',1),
('suggest_civil_summary_1','civil_first_instance_summary','确认是否仍适用简易程序','high','临近三个月时核查是否转普通程序。',1),
('suggest_civil_second_1','civil_second_instance_judgment_appeal','准备二审代理意见','high','梳理上诉请求、争议焦点和新证据。',1);
