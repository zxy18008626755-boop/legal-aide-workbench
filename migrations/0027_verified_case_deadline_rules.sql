-- Verified against current MCP law text on 2026-09-11. Metadata and sources: src/shared/legal-deadline-catalog.ts.
-- Only known untouched seed rows are corrected; custom rules and edited seeded rules survive.

UPDATE deadline_rules SET start_trigger = '实际刑事拘留日期；开始之日不计入，输入记录保留拘留日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '公安机关认为需逮捕的，应于拘留后三日以内提请检察院审查批准。 只有法定特殊情形或特定重大嫌疑情形才使用下列7日/30日规则。 不能把所有刑拘默认成30日或37日。 不能以案件名称含“重大”自动选择30日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'detention_request_arrest_normal_3_days'
  AND case_type = 'criminal'
  AND stage_code = 'detention_request_arrest_normal_3_days'
  AND stage_name = '一般情形：3日内提请批准逮捕'
  AND procedure_category = '强制措施与侦查阶段'
  AND start_trigger = '刑事拘留之日'
  AND start_trigger_description = ''
  AND duration_value = 3
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["request_arrest_by_public_security"]'
  AND legal_basis = '《刑事诉讼法》第九十一条'
  AND notes = '普通刑事拘留案件，一般三日内提请批准逮捕。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_detention';

UPDATE deadline_rules SET start_trigger = '实际刑事拘留日，并核实已适用特殊情形延长。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '特殊情况下，提请批捕时间可在一般三日期限上延长一日至四日，总计最长七日。 实际延长可为1、2、3或4日，需按记录确认；7日只是上限。 不得对未记录特殊情形的案件自动采用7日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'detention_request_arrest_special_7_days'
  AND case_type = 'criminal'
  AND stage_code = 'detention_request_arrest_special_7_days'
  AND stage_name = '特殊情形：最长7日提请批准逮捕'
  AND procedure_category = '强制措施与侦查阶段'
  AND start_trigger = '刑事拘留之日'
  AND start_trigger_description = ''
  AND duration_value = 7
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["request_arrest_by_public_security"]'
  AND legal_basis = '《刑事诉讼法》第九十一条'
  AND notes = '特殊情况下提请审查批准逮捕时间可延长一日至四日，最长七日。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_detention';

UPDATE deadline_rules SET start_trigger = '实际刑事拘留日，并核实流窜、多次或结伙作案重大嫌疑情形。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '对流窜作案、多次作案、结伙作案的重大嫌疑分子，提请批捕时间可延长至三十日。 必须有适用条件，不能只凭“重大复杂案件”标签。 不得将30日提请期与检察7日审查期合并成单一起算的默认37日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'detention_request_arrest_major_30_days'
  AND case_type = 'criminal'
  AND stage_code = 'detention_request_arrest_major_30_days'
  AND stage_name = '流窜、多次、结伙重大嫌疑：最长30日'
  AND procedure_category = '强制措施与侦查阶段'
  AND start_trigger = '刑事拘留之日'
  AND start_trigger_description = ''
  AND duration_value = 30
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["request_arrest_by_public_security"]'
  AND legal_basis = '《刑事诉讼法》第九十一条'
  AND notes = '流窜作案、多次作案、结伙作案的重大嫌疑分子，提请批准逮捕期限最长三十日。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_detention';

UPDATE deadline_rules SET start_trigger = '人民检察院实际接到公安机关提请批准逮捕书之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '检察院在接到提请书后七日内作批准或不批准决定；不批准时公安接通知后须立即释放，符合条件的依法改取保或监居。 本条未规定普遍自动延长审查批捕期。 不能把公安提请日或刑拘到期日直接写成检察院实际收件日。 不批准逮捕不意味着案件自动终结。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'procuratorate_arrest_review'
  AND case_type = 'criminal'
  AND stage_code = 'procuratorate_arrest_review'
  AND stage_name = '检察院审查批准逮捕'
  AND procedure_category = '强制措施与侦查阶段'
  AND start_trigger = '检察院收到公安机关提请批准逮捕书之日'
  AND start_trigger_description = ''
  AND duration_value = 7
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["arrested_investigation_detention_normal","release_or_bail_or_residential_surveillance"]'
  AND legal_basis = '《刑事诉讼法》第九十一条'
  AND notes = '检察院应在七日以内作出批准逮捕或不批准逮捕决定。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'procuratorate_arrest_review';

UPDATE deadline_rules SET start_trigger = '实际逮捕执行日期；不得用批准决定日期替代未经核实的执行日期。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '逮捕后侦查羁押基本上限为二个月；复杂且届满不能终结，经上一级检察院批准可延一个月。 156条延1月须案情复杂、届满不能终结及上一级检察院批准。 158条四类重大复杂案件，在156条期限届满仍不能终结，经省级检察院批准或决定可延2月。 159条可能判处10年有期徒刑以上、158条延长期届满仍不能终结，经省级检察院批准或决定可再延2月。 157条特殊特别重大复杂案件另需最高检报全国人大常委会批准，不设通用自动时长。 不能将2+1+2+2月全部默认叠加。 不能把羁押届满直接认定为移送审查起诉日。 批准延长时间和当前期限必须按具体文书核对。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_investigation_after_arrest'
  AND case_type = 'criminal'
  AND stage_code = 'investigation_after_arrest'
  AND stage_name = '逮捕后侦查羁押期限'
  AND procedure_category = '侦查程序'
  AND start_trigger = '逮捕之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required = '重大复杂案件存在延长、重新计算等情况，需人工确认批准情况'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["review_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百五十六条等'
  AND notes = '重大复杂案件存在延长、重新计算等情况，作为高级规则配置。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'investigation_after_arrest';

UPDATE deadline_rules SET start_trigger = '实际逮捕执行日期；不得用批准决定日期替代未经核实的执行日期。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '逮捕后侦查羁押基本上限为二个月；复杂且届满不能终结，经上一级检察院批准可延一个月。 156条延1月须案情复杂、届满不能终结及上一级检察院批准。 158条四类重大复杂案件，在156条期限届满仍不能终结，经省级检察院批准或决定可延2月。 159条可能判处10年有期徒刑以上、158条延长期届满仍不能终结，经省级检察院批准或决定可再延2月。 157条特殊特别重大复杂案件另需最高检报全国人大常委会批准，不设通用自动时长。 不能将2+1+2+2月全部默认叠加。 不能把羁押届满直接认定为移送审查起诉日。 批准延长时间和当前期限必须按具体文书核对。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'arrested_investigation_detention_normal'
  AND case_type = 'criminal'
  AND stage_code = 'arrested_investigation_detention_normal'
  AND stage_name = '逮捕后侦查羁押期限：一般'
  AND procedure_category = '侦查程序'
  AND start_trigger = '逮捕之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 1
  AND extension_unit = 'month'
  AND extension_approval_required = '案情复杂、期限届满不能终结的，经上一级人民检察院批准延长一个月'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["transfer_review_prosecution","arrested_investigation_detention_major_complex"]'
  AND legal_basis = '《刑事诉讼法》第一百五十六条'
  AND notes = '逮捕后的侦查羁押期限不得超过二个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'investigation_after_arrest';

UPDATE deadline_rules SET start_trigger = '依法批准的前一侦查羁押期限届满节点，按批准文书记载确定衔接。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '158条四类重大复杂案件可经省级检察院批准或决定延二个月；159条符合另附条件可再延二个月。 158条的四类条件与159条的刑罚预期、已延长仍不能终结条件分别核实。 不得把该种子当作新的独立2个月基本侦查期限。 不得因seed extension_value=2就无条件再延2个月。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'arrested_investigation_detention_major_complex'
  AND case_type = 'criminal'
  AND stage_code = 'arrested_investigation_detention_major_complex'
  AND stage_name = '侦查羁押期限：重大复杂案件再延长'
  AND procedure_category = '侦查程序'
  AND start_trigger = '前一侦查羁押期限届满之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 2
  AND extension_unit = 'month'
  AND extension_approval_required = '重大复杂案件可依法批准延长'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["transfer_review_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百五十八条、第一百五十九条'
  AND notes = '重大复杂案件可依法延长；可能判处十年以上且仍不能终结的，可再延长。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'investigation_after_arrest';

UPDATE deadline_rules SET start_trigger = '实际发现另有重要罪行之日；身份不明情形另按查清身份之日起算。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '侦查期间发现另有重要罪行，自发现日起依156条重算侦查羁押期限；身份不明的自查清身份日起算。 重算后仍按156条规则，延期条件和批准不得跳过。 不能仅因新增材料或罪名文字变化自动重算。 不能自动生成“发现重要罪行”事实。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'investigation_recalculate_new_crime'
  AND case_type = 'criminal'
  AND stage_code = 'investigation_recalculate_new_crime'
  AND stage_name = '发现另有重要罪行重新计算侦查羁押期限'
  AND procedure_category = '侦查程序'
  AND start_trigger = '发现另有重要罪行之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 1
  AND extension_unit = 'month'
  AND extension_approval_required = '重新计算后仍按侦查羁押规则办理'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["transfer_review_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百六十条'
  AND notes = '侦查期间发现另有重要罪行的，自发现之日起重新计算侦查羁押期限。'
  AND enabled = 1
  AND restart_deadline_after_completed = 1
  AND linked_stage_code = 'investigation_after_arrest';

UPDATE deadline_rules SET start_trigger = '检察院实际收到移送起诉案件之日；退补重报或改变管辖以重新收到案件为触发。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '检察院对移送起诉案件一般一个月内决定；重大复杂案件可延长十五日。退补后重新移送及改变管辖依法重新起算。 延15日需重大、复杂条件，并核实实际适用。 不得将所有案件都默认延15日。 不得把前一侦查上限等同于检察实际收案日。 起诉、不起诉与退补是分支，不得自动认定具体分支已发生。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_review_prosecution'
  AND case_type = 'criminal'
  AND stage_code = 'review_prosecution'
  AND stage_name = '审查起诉'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '人民检察院收到移送起诉案件材料之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 15
  AND extension_unit = 'day'
  AND extension_approval_required = '重大、复杂案件可以延长十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count = 1
  AND next_stage_codes = '["public_prosecution","first_supplementary_investigation","non_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百七十二条'
  AND notes = '退回补充侦查、改变管辖等情形需重新确认起算。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'review_prosecution';

UPDATE deadline_rules SET start_trigger = '检察院实际收到移送起诉案件之日；退补重报或改变管辖以重新收到案件为触发。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '检察院对移送起诉案件一般一个月内决定；重大复杂案件可延长十五日。退补后重新移送及改变管辖依法重新起算。 延15日需重大、复杂条件，并核实实际适用。 不得将所有案件都默认延15日。 不得把前一侦查上限等同于检察实际收案日。 起诉、不起诉与退补是分支，不得自动认定具体分支已发生。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'review_prosecution_normal'
  AND case_type = 'criminal'
  AND stage_code = 'review_prosecution_normal'
  AND stage_name = '审查起诉：普通案件'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '人民检察院收到监察机关、公安机关移送起诉案件材料之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 15
  AND extension_unit = 'day'
  AND extension_approval_required = '重大、复杂案件可以延长十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["public_prosecution","first_supplementary_investigation","non_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百七十二条'
  AND notes = '检察院对于移送起诉案件应在一个月以内作出决定。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'review_prosecution';

UPDATE deadline_rules SET start_trigger = '检察院实际收到移送起诉案件之日；退补重报或改变管辖以重新收到案件为触发。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '检察院对移送起诉案件一般一个月内决定；重大复杂案件可延长十五日。退补后重新移送及改变管辖依法重新起算。 延15日需重大、复杂条件，并核实实际适用。 不得将所有案件都默认延15日。 不得把前一侦查上限等同于检察实际收案日。 起诉、不起诉与退补是分支，不得自动认定具体分支已发生。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_first_resubmission_after_supplementary_investigation'
  AND case_type = 'criminal'
  AND stage_code = 'first_resubmission_after_supplementary_investigation'
  AND stage_name = '第一次补充侦查后重报审查起诉'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '补充侦查完毕重新移送检察院之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 15
  AND extension_unit = 'day'
  AND extension_approval_required = '重大、复杂案件可以延长十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count = 1
  AND next_stage_codes = '["public_prosecution","second_supplementary_investigation","non_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百七十二条、第一百七十五条'
  AND notes = '重报后审查起诉期限重新计算。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'first_resubmission_after_supplementary_investigation';

UPDATE deadline_rules SET start_trigger = '检察院实际收到移送起诉案件之日；退补重报或改变管辖以重新收到案件为触发。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '检察院对移送起诉案件一般一个月内决定；重大复杂案件可延长十五日。退补后重新移送及改变管辖依法重新起算。 延15日需重大、复杂条件，并核实实际适用。 不得将所有案件都默认延15日。 不得把前一侦查上限等同于检察实际收案日。 起诉、不起诉与退补是分支，不得自动认定具体分支已发生。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_second_resubmission_after_supplementary_investigation'
  AND case_type = 'criminal'
  AND stage_code = 'second_resubmission_after_supplementary_investigation'
  AND stage_name = '第二次补充侦查后重报审查起诉'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '第二次补充侦查完毕重新移送检察院之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 15
  AND extension_unit = 'day'
  AND extension_approval_required = '重大、复杂案件可以延长十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count = 1
  AND next_stage_codes = '["public_prosecution","non_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百七十二条、第一百七十五条'
  AND notes = '第二次补充侦查后仍证据不足的，应重点提示不起诉和辩护工作机会。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'second_resubmission_after_supplementary_investigation';

UPDATE deadline_rules SET start_trigger = '检察院实际收到移送案件之日，并已确认认罪认罚且符合速裁适用条件。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '认罪认罚且符合速裁条件应在十日以内决定；可能判处有期徒刑超过一年的可延长至十五日。 十五日是总时长上限，相对基本10日最多增加5日。 认罪认罚不自动等于符合速裁条件。 不能将延至15日计算为10+15日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'review_prosecution_speedy'
  AND case_type = 'criminal'
  AND stage_code = 'review_prosecution_speedy'
  AND stage_name = '审查起诉：认罪认罚速裁条件案件'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '人民检察院收到移送起诉案件材料之日'
  AND start_trigger_description = ''
  AND duration_value = 10
  AND duration_unit = 'day'
  AND can_extend = 1
  AND extension_value = 5
  AND extension_unit = 'day'
  AND extension_approval_required = '可能判处有期徒刑超过一年的，可延长至十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["public_prosecution"]'
  AND legal_basis = '《刑事诉讼法》第一百七十二条'
  AND notes = '认罪认罚且符合速裁程序适用条件的，应在十日以内作出决定。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'review_prosecution';

UPDATE deadline_rules SET start_trigger = '公安机关接到检察院退回补充侦查的法律文书之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '每次补充侦查应在一个月内完毕，以二次为限；补侦完毕移送检察院后重新计算审查起诉期限。 审查起诉阶段退补最多2次。 二次补侦后仍证据不足、不符合起诉条件，依法应作不起诉决定。 既有种子写“检察院退回之日”应细化为公安实际接到法律文书之日。 不得自动安排两次退补并当作必经程序。 不得将退补决定日或估算上限直接记成重报收案日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_first_supplementary_investigation'
  AND case_type = 'criminal'
  AND stage_code = 'first_supplementary_investigation'
  AND stage_name = '第一次退回补充侦查'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '检察院退回补充侦查之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count = 1
  AND next_stage_codes = '["first_resubmission_after_supplementary_investigation"]'
  AND legal_basis = '《刑事诉讼法》第一百七十五条'
  AND notes = '补充侦查以一次一个月为限。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'first_supplementary_investigation';

UPDATE deadline_rules SET start_trigger = '公安机关接到检察院退回补充侦查的法律文书之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '每次补充侦查应在一个月内完毕，以二次为限；补侦完毕移送检察院后重新计算审查起诉期限。 审查起诉阶段退补最多2次。 二次补侦后仍证据不足、不符合起诉条件，依法应作不起诉决定。 既有种子写“检察院退回之日”应细化为公安实际接到法律文书之日。 不得自动安排两次退补并当作必经程序。 不得将退补决定日或估算上限直接记成重报收案日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_second_supplementary_investigation'
  AND case_type = 'criminal'
  AND stage_code = 'second_supplementary_investigation'
  AND stage_name = '第二次退回补充侦查'
  AND procedure_category = '刑事公诉程序'
  AND start_trigger = '检察院第二次退回补充侦查之日'
  AND start_trigger_description = ''
  AND duration_value = 1
  AND duration_unit = 'month'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count = 1
  AND next_stage_codes = '["second_resubmission_after_supplementary_investigation"]'
  AND legal_basis = '《刑事诉讼法》第一百七十五条'
  AND notes = '第二次退回补充侦查后仍证据不足的，应重点提示不起诉可能性。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'second_supplementary_investigation';

UPDATE deadline_rules SET start_trigger = '人民法院实际受理公诉案件之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '受理后二个月内宣判，至迟不超过三个月；法定特殊类别经上一级法院批准可延三个月；再延须报最高法批准。 2个月的一般期限与3个月的法定最迟基础界限应分开展示，不能把达到第3个月一概写成需审批的特殊延长。 死刑可能、附带民事或158条列举情形，经上一级法院批准可延3月。 特殊情况仍需延长的，报最高法批准；不能自动给固定追加天数。 改变管辖，从改变后法院收到案件起算；补侦完毕移送法院后重新计算审限。 不得默认套简易或速裁。 二个月期限届满不等于法院实际宣判、送达或进入二审。 无中止决定和起止日期，不能自行扣除一段时间。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_first_instance_trial'
  AND case_type = 'criminal'
  AND stage_code = 'first_instance_criminal_trial'
  AND stage_name = '刑事一审'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '人民法院受理案件之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required = '特殊案件经批准可延长'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["second_instance_criminal_trial","effective_judgment"]'
  AND legal_basis = '《刑事诉讼法》第二百零八条'
  AND notes = '刑事一审审限存在普通程序、简易程序、速裁程序等不同情形。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_first_instance';

UPDATE deadline_rules SET start_trigger = '人民法院实际受理公诉案件之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '受理后二个月内宣判，至迟不超过三个月；法定特殊类别经上一级法院批准可延三个月；再延须报最高法批准。 2个月的一般期限与3个月的法定最迟基础界限应分开展示，不能把达到第3个月一概写成需审批的特殊延长。 死刑可能、附带民事或158条列举情形，经上一级法院批准可延3月。 特殊情况仍需延长的，报最高法批准；不能自动给固定追加天数。 改变管辖，从改变后法院收到案件起算；补侦完毕移送法院后重新计算审限。 不得默认套简易或速裁。 二个月期限届满不等于法院实际宣判、送达或进入二审。 无中止决定和起止日期，不能自行扣除一段时间。',
  extension_value = NULL,
  extension_unit = NULL,
  extension_approval_required = '一般二个月，至迟三个月；法定特殊类别经上一级法院批准可再延三个月，进一步延长报最高人民法院批准。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_first_instance_public_prosecution'
  AND case_type = 'criminal'
  AND stage_code = 'criminal_first_instance_public_prosecution'
  AND stage_name = '刑事一审公诉案件'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '人民法院受理案件之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 1
  AND extension_unit = 'month'
  AND extension_approval_required = '至迟不得超过三个月；重大复杂等情形另行审批'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["first_instance_judgment"]'
  AND legal_basis = '《刑事诉讼法》第二百零八条'
  AND notes = '人民法院审理公诉案件，应在受理后二个月以内宣判。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_first_instance';

UPDATE deadline_rules SET start_trigger = '人民法院实际受理案件之日，已确认适用简易程序。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '简易程序基本为受理后二十日内审结；可能判处有期徒刑超过三年的，可延长至一个半月。 一个半月是总期限，表示1个历月加15日，不能统一当45日，也不能在20日后再加1.5月。 必须核实可能刑期超过3年这一条件。 不能仅因案件简单自动选择简易程序。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_summary_procedure'
  AND case_type = 'criminal'
  AND stage_code = 'criminal_summary_procedure'
  AND stage_name = '刑事简易程序'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '人民法院受理案件之日'
  AND start_trigger_description = ''
  AND duration_value = 20
  AND duration_unit = 'day'
  AND can_extend = 1
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required = '可能判处有期徒刑超过三年的，可以延长至一个半月，需人工确认'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["summary_judgment"]'
  AND legal_basis = '《刑事诉讼法》第二百二十条'
  AND notes = '适用简易程序审理案件，应在受理后二十日以内审结。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_first_instance';

UPDATE deadline_rules SET start_trigger = '人民法院实际受理案件之日，已确认适用速裁程序。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '速裁程序受理后十日内审结；可能判处有期徒刑超过一年的可延至十五日。 十五日为总期限，不是增加15日。 认罪认罚不当然适用速裁。 程序转换后须核对重新起算规则，不能沿用未确认的速裁估算。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_speedy_trial_procedure'
  AND case_type = 'criminal'
  AND stage_code = 'criminal_speedy_trial_procedure'
  AND stage_name = '刑事速裁程序'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '人民法院受理案件之日'
  AND start_trigger_description = ''
  AND duration_value = 10
  AND duration_unit = 'day'
  AND can_extend = 1
  AND extension_value = 5
  AND extension_unit = 'day'
  AND extension_approval_required = '可能判处有期徒刑超过一年的，可以延长至十五日'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["speedy_trial_judgment"]'
  AND legal_basis = '《刑事诉讼法》第二百二十五条'
  AND notes = '适用速裁程序审理案件，应在受理后十日以内审结。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_first_instance';

UPDATE deadline_rules SET start_trigger = '第二审法院实际受理上诉、抗诉案件之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '二审受理上诉、抗诉后二个月内审结；法定特殊类别经省级高级法院批准或决定可延二个月，再延须报最高法批准。 死刑可能、附带民事或158条情形之一并有法定批准才能延2月。 最高法自身受理的上诉抗诉案件，其期限由最高法决定。 上诉期届满不等于二审已受理。 不能默认一定发生上诉或抗诉。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_second_instance_trial'
  AND case_type = 'criminal'
  AND stage_code = 'second_instance_criminal_trial'
  AND stage_name = '刑事二审'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '二审法院受理案件之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required = '特殊案件经批准可延长'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["effective_judgment"]'
  AND legal_basis = '《刑事诉讼法》第二百四十三条'
  AND notes = '刑事二审期限应根据案件具体类型配置。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_second_instance';

UPDATE deadline_rules SET start_trigger = '该上诉/抗诉主体实际接到判决书之日；从次日起算。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '不服判决的上诉、抗诉期为十日，自接到判决书的第二日起算。 节假日末日处理按105条具体期间规则核对。 耽误期限后的继续诉讼申请依106条另行处理，障碍消除后5日内申请并由法院裁定。 不能用判决作出日或预计宣判日直接启动实际上诉期。 输入若为收到日，基础计算为收到日+10日；不能先移到次日再加10日。 各主体送达日可能不同，不能假定统一送达日期。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_judgment_appeal_period'
  AND case_type = 'criminal'
  AND stage_code = 'criminal_judgment_appeal_period'
  AND stage_name = '刑事判决上诉抗诉期'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '接到判决书第二日起'
  AND start_trigger_description = ''
  AND duration_value = 10
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["criminal_second_instance_trial"]'
  AND legal_basis = '《刑事诉讼法》第二百三十条'
  AND notes = '不服判决的上诉和抗诉期限为十日。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_appeal_or_protest_period';

UPDATE deadline_rules SET start_trigger = '该上诉/抗诉主体实际接到裁定书之日；从次日起算。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '不服裁定的上诉、抗诉期为五日，自接到裁定书的第二日起算。 需核实该裁定是否可上诉/抗诉及收件主体。 节假日末日处理按105条具体规则核对。 不能把裁定统一套成判决10日。 输入若为收到日，基础计算为收到日+5日，不能重复排除开始日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'criminal_ruling_appeal_period'
  AND case_type = 'criminal'
  AND stage_code = 'criminal_ruling_appeal_period'
  AND stage_name = '刑事裁定上诉抗诉期'
  AND procedure_category = '刑事审判程序'
  AND start_trigger = '接到裁定书第二日起'
  AND start_trigger_description = ''
  AND duration_value = 5
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["criminal_second_instance_trial"]'
  AND legal_basis = '《刑事诉讼法》第二百三十条'
  AND notes = '不服裁定的上诉和抗诉期限为五日。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'criminal_appeal_or_protest_period';

UPDATE deadline_rules SET start_trigger = '按取保候审法律文书及实际执行记录核定开始日期；79条本身规定上限，不单独规定开始日期的详细程序。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '取保候审最长不超过十二个月；期间不得中断案件侦查、起诉、审理，届满应及时解除。 不得因未办结自动续加12个月。 进入新诉讼阶段是否另作取保决定及重算，须核对具体决定及适用规定，不能仅由案件阶段变化触发。 措施上限不是案件审查起诉或审理上限。 不能把刑拘届满日自动认定为已取保开始日。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'bail_pending_trial'
  AND case_type = 'criminal'
  AND stage_code = 'bail_pending_trial'
  AND stage_name = '取保候审期限'
  AND procedure_category = '强制措施'
  AND start_trigger = '取保候审决定执行之日'
  AND start_trigger_description = ''
  AND duration_value = 12
  AND duration_unit = 'month'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["case_continues","measure_removed_or_changed"]'
  AND legal_basis = '《刑事诉讼法》第七十九条'
  AND notes = '取保候审最长不得超过十二个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'bail_pending_trial';

UPDATE deadline_rules SET start_trigger = '按监视居住法律文书及实际执行记录核定开始日期；79条本身规定上限，不单独规定开始日期的详细程序。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '监视居住最长不超过六个月；期间不得中断侦查、起诉和审理，届满应及时解除。 不得因办案未结束自动续加6个月。 不能把监居期限作为刑拘、逮捕羁押或一审期限的替代。 具体执行方式、日期与跨阶段决定需由文书确认。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'residential_surveillance'
  AND case_type = 'criminal'
  AND stage_code = 'residential_surveillance'
  AND stage_name = '监视居住期限'
  AND procedure_category = '强制措施'
  AND start_trigger = '监视居住决定执行之日'
  AND start_trigger_description = ''
  AND duration_value = 6
  AND duration_unit = 'month'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["case_continues","measure_removed_or_changed"]'
  AND legal_basis = '《刑事诉讼法》第七十九条'
  AND notes = '监视居住最长不得超过六个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'residential_surveillance';

UPDATE deadline_rules SET start_trigger = '法院、检察院或公安机关实际收到变更强制措施申请之日。',
  start_trigger_description = '输入实际事件发生日，开始日不计入；不得先改为次日再重复累加期限。',
  notes = '办案机关收到变更强制措施申请后三日内作决定；不同意须告知并说明理由。 无一般自动延期条款。 申请提交日不当然等于机关收到日。 期限届满不当然视为同意变更。', updated_at = CURRENT_TIMESTAMP
WHERE id = 'change_coercive_measure_application'
  AND case_type = 'criminal'
  AND stage_code = 'change_coercive_measure_application'
  AND stage_name = '申请变更强制措施决定期限'
  AND procedure_category = '强制措施'
  AND start_trigger = '办案机关收到变更强制措施申请之日'
  AND start_trigger_description = ''
  AND duration_value = 3
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["decision_made"]'
  AND legal_basis = '《刑事诉讼法》第九十七条'
  AND notes = '申请变更强制措施的，办案机关收到申请后三日以内作出决定。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'change_coercive_measure_application';

UPDATE deadline_rules SET start_trigger = '法院收到符合要求的起诉材料；有补正的，法院收到在指定期限内补正材料之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '符合起诉条件的，七日内立案并通知；不符合的七日内裁定不予受理。补正影响决定是否立案期间的起算。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 不得把任意首次提交材料日期视为已满足起算条件。 预计七日届满不等于已实际立案，不能据此自动确认立案日。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百二十六条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_case_filing_review'
  AND case_type = 'civil'
  AND stage_code = 'civil_case_filing_review'
  AND stage_name = '起诉立案审查'
  AND procedure_category = '民事起诉与立案'
  AND start_trigger = '起诉材料提交人民法院之日'
  AND start_trigger_description = ''
  AND duration_value = 7
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_complaint_service"]'
  AND legal_basis = '《民事诉讼法》第一百二十六条'
  AND notes = '符合起诉条件的，应当在七日内立案。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_case_filing_review';

UPDATE deadline_rules SET start_trigger = '人民法院实际立案之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '法院应在立案日起五日内发送起诉状副本给被告。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 发送起诉状副本的办理期限，不等同于被告实际收到副本的日期。 不得从此预计期限自动启动被告答辩期。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百二十八条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_complaint_service'
  AND case_type = 'civil'
  AND stage_code = 'civil_complaint_service'
  AND stage_name = '立案后发送起诉状副本'
  AND procedure_category = '民事起诉与立案'
  AND start_trigger = '人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 5
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_defense_period"]'
  AND legal_basis = '《民事诉讼法》第一百二十八条'
  AND notes = '人民法院应在立案之日起五日内将起诉状副本发送被告。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_complaint_service';

UPDATE deadline_rules SET start_trigger = '对应被告实际收到起诉状副本之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '通常在收到起诉状副本日起十五日内提出答辩状；境内无住所被告另适用三十日期限。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 多被告分别起算，不能用其中一人的收件日覆盖全部人。 境内无住所被告适用三十日规则并可申请法院决定延期，不能套用十五日。 未答辩并不等于程序停止。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百二十八条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_defense_period'
  AND case_type = 'civil'
  AND stage_code = 'civil_defense_period'
  AND stage_name = '被告答辩期'
  AND procedure_category = '民事起诉与立案'
  AND start_trigger = '被告收到起诉状副本之日'
  AND start_trigger_description = ''
  AND duration_value = 15
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_jurisdiction_objection","civil_first_instance_ordinary","civil_first_instance_summary"]'
  AND legal_basis = '《民事诉讼法》第一百二十八条'
  AND notes = '被告应当在收到之日起十五日内提出答辩状。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_defense_period';

UPDATE deadline_rules SET start_trigger = '对应当事人实际收到起诉状副本之日（并核对适用的答辩期间）',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '管辖权异议应在提交答辩状期间提出。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 十五日是一般答辩期间的派生值，不是脱离答辩期间的独立固定期限。 答辩期间因特殊主体或法院决定变化时，本项应随其同步。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百三十条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_jurisdiction_objection'
  AND case_type = 'civil'
  AND stage_code = 'civil_jurisdiction_objection'
  AND stage_name = '管辖权异议期间'
  AND procedure_category = '民事起诉与立案'
  AND start_trigger = '被告收到起诉状副本之日'
  AND start_trigger_description = ''
  AND duration_value = 15
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_first_instance_ordinary","civil_first_instance_summary"]'
  AND legal_basis = '《民事诉讼法》第一百三十条'
  AND notes = '管辖权异议应在提交答辩状期间提出。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_jurisdiction_objection';

UPDATE deadline_rules SET start_trigger = '实际一审立案之日；从简易程序转普通程序仍从原立案日计算。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '普通程序原则上立案日起六个月内审结；法定扣除期间及批准延长须另行核实。 特殊情况，经本院院长批准可以延长六个月；仍需延长，报请上级人民法院批准。 不得从转普通程序日重新起算六个月。 不得默认已经获得延长批准。 审限届满不代表裁判已宣告、送达或生效。 涉外民事审理不受本项审限限制。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百五十二条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_first_instance_ordinary'
  AND case_type = 'civil'
  AND stage_code = 'civil_first_instance_ordinary'
  AND stage_name = '民事一审普通程序'
  AND procedure_category = '民事审判程序'
  AND start_trigger = '人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 6
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 6
  AND extension_unit = 'month'
  AND extension_approval_required = '本院院长批准；还需延长的，报请上级人民法院批准'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_first_instance_judgment","civil_mediation","civil_withdrawal","civil_suspension"]'
  AND legal_basis = '《民事诉讼法》第一百五十二条'
  AND notes = '普通程序审限通常六个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_first_instance_ordinary';

UPDATE deadline_rules SET start_trigger = '人民法院实际立案之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '简易程序立案日起三个月内审结，特殊批准最多再延一个月。 特殊情况，经本院院长批准可延长一个月；简易程序总审限累计不超过四个月。 不能默认四个月；必须有批准事实。 转为普通程序不重置原立案日期。 不得将审限上限当作开庭日期。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百六十四条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_first_instance_summary'
  AND case_type = 'civil'
  AND stage_code = 'civil_first_instance_summary'
  AND stage_name = '民事一审简易程序'
  AND procedure_category = '民事审判程序'
  AND start_trigger = '人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 3
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 1
  AND extension_unit = 'month'
  AND extension_approval_required = '本院院长批准'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_first_instance_judgment","convert_to_ordinary_procedure"]'
  AND legal_basis = '《民事诉讼法》第一百六十四条'
  AND notes = '简易程序可依法延长一个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_first_instance_summary';

UPDATE deadline_rules SET start_trigger = '已确认适用小额诉讼程序的实际立案之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '小额诉讼立案日起两个月内审结，特殊批准可再延一个月；一审终审。 特殊情况，经本院院长批准可以延长一个月。 不得仅凭案件金额自行认定适用小额程序。 小额程序一审终审，不得默认串联普通判决十五日上诉期。 程序转换须依据实际决定，不能自动推定。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百六十八条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_small_claim'
  AND case_type = 'civil'
  AND stage_code = 'civil_small_claim'
  AND stage_name = '小额诉讼程序'
  AND procedure_category = '民事审判程序'
  AND start_trigger = '人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 2
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value = 1
  AND extension_unit = 'month'
  AND extension_approval_required = '本院院长批准'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_small_claim_judgment"]'
  AND legal_basis = '《民事诉讼法》第一百六十八条'
  AND notes = '小额诉讼一审终审，需提示程序风险。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_small_claim';

UPDATE deadline_rules SET start_trigger = '对应有上诉权当事人实际收到一审判决书之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '通常一审判决自送达日起十五日内可上诉；以法定可上诉及主体条件为前提。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 不得从判决制作日、宣判日或预计审限日直接起算。 境内无住所当事人为三十日；多当事人逐人核对。 一审终审或依法不能上诉的裁判不得生成普通上诉期。 自己的上诉期满不等于整案裁判已生效。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百七十一条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_appeal_period_judgment'
  AND case_type = 'civil'
  AND stage_code = 'civil_appeal_period_judgment'
  AND stage_name = '民事判决上诉期'
  AND procedure_category = '民事上诉程序'
  AND start_trigger = '判决书送达之日'
  AND start_trigger_description = ''
  AND duration_value = 15
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_second_instance_judgment_appeal"]'
  AND legal_basis = '《民事诉讼法》第一百七十一条'
  AND notes = '当事人不服一审判决的，可在判决书送达之日起十五日内上诉。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_appeal_period_judgment';

UPDATE deadline_rules SET start_trigger = '对应有上诉权当事人实际收到依法可以上诉的一审裁定书之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '依法可上诉的一审裁定通常自送达日起十日内上诉。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 并非所有裁定可上诉；第一百五十七条列明的不予受理、管辖异议、驳回起诉裁定可以上诉，其他须有依据。 境内无住所当事人三十日。 不得从裁定制作日或审限日代替送达日。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百七十一条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_appeal_period_ruling'
  AND case_type = 'civil'
  AND stage_code = 'civil_appeal_period_ruling'
  AND stage_name = '民事裁定上诉期'
  AND procedure_category = '民事上诉程序'
  AND start_trigger = '裁定书送达之日'
  AND start_trigger_description = ''
  AND duration_value = 10
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_second_instance_ruling_appeal"]'
  AND legal_basis = '《民事诉讼法》第一百七十一条'
  AND notes = '当事人不服一审裁定的，可在裁定书送达之日起十日内上诉。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_appeal_period_ruling';

UPDATE deadline_rules SET start_trigger = '第二审人民法院实际立案之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '判决上诉自第二审立案日起三个月内审结；延长须有批准且数额另行录入。 特殊情况需要延长，由本院院长批准；该条未给固定延长月数。 上诉期截止、提交上诉状、原审法院移送卷宗都不能自动等同二审立案。 不得默认延长三月或六月。 涉外案件不受本条审限限制。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百八十三条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_second_instance_judgment_appeal'
  AND case_type = 'civil'
  AND stage_code = 'civil_second_instance_judgment_appeal'
  AND stage_name = '民事二审：判决上诉'
  AND procedure_category = '民事二审程序'
  AND start_trigger = '第二审人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 3
  AND duration_unit = 'month'
  AND can_extend = 1
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required = '本院院长批准'
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_second_instance_judgment"]'
  AND legal_basis = '《民事诉讼法》第一百八十三条'
  AND notes = '判决上诉二审审限通常三个月。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_second_instance_judgment_appeal';

UPDATE deadline_rules SET start_trigger = '第二审人民法院实际立案之日。',
  start_trigger_description = '以能够确认的实际发生、收到或送达日期起算；具体主体、程序及法定例外须核对。',
  notes = '裁定上诉自第二审立案日起三十日内作出终审裁定。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 不得混用判决上诉的三个月。 不得自动赋予第一百八十三条第一款判决上诉的延长设置。 涉外案件不受本条审限限制。',
  legal_basis = '《中华人民共和国民事诉讼法(2023修正)》第一百八十三条', updated_at = CURRENT_TIMESTAMP
WHERE id = 'civil_second_instance_ruling_appeal'
  AND case_type = 'civil'
  AND stage_code = 'civil_second_instance_ruling_appeal'
  AND stage_name = '民事二审：裁定上诉'
  AND procedure_category = '民事二审程序'
  AND start_trigger = '第二审人民法院立案之日'
  AND start_trigger_description = ''
  AND duration_value = 30
  AND duration_unit = 'day'
  AND can_extend = 0
  AND extension_value IS NULL
  AND extension_unit IS NULL
  AND extension_approval_required IS NULL
  AND can_suspend = 1
  AND can_deduct = 1
  AND max_repeat_count IS NULL
  AND next_stage_codes = '["civil_second_instance_ruling"]'
  AND legal_basis = '《民事诉讼法》第一百八十三条'
  AND notes = '裁定上诉二审审限通常三十日。'
  AND enabled = 1
  AND restart_deadline_after_completed = 0
  AND linked_stage_code = 'civil_second_instance_ruling_appeal';

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_creditor_application_notify', 'bankruptcy', 'bankruptcy_creditor_application_notify', 'bankruptcy_creditor_application_notify', '债权人申请：通知债务人', '企业破产程序', '人民法院收到债权人破产申请之日', '录入文书或记录能够确认的实际起算日。', 5, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_creditor_objection"]', '《中华人民共和国企业破产法》第十条第一款', '法院在收到债权人申请后五日内通知债务人。 必须确认申请人是债权人；通知发出日不能替代债务人实际收到通知之日。', 1, 200, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_creditor_objection', 'bankruptcy', 'bankruptcy_creditor_objection', 'bankruptcy_creditor_objection', '债权人申请：债务人提出异议', '企业破产程序', '债务人收到人民法院通知之日', '录入文书或记录能够确认的实际起算日。', 7, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_creditor_acceptance_decision"]', '《中华人民共和国企业破产法》第十条第一款', '债务人异议期为收到法院通知后七日。 需要通知送达凭证；不能从法院收到申请之日直接起算。', 1, 202, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_creditor_acceptance_decision', 'bankruptcy', 'bankruptcy_creditor_acceptance_decision', 'bankruptcy_creditor_acceptance_decision', '债权人申请：异议期满后裁定是否受理', '企业破产程序', '债务人异议期届满之日', '录入文书或记录能够确认的实际起算日。', 10, 'day', 1, 15, 'day', '上一级人民法院', 0, 1, NULL, '["bankruptcy_acceptance_service","bankruptcy_rejection_appeal"]', '《中华人民共和国企业破产法》第十条第一款、第三款', '法院自异议期满后十日内裁定是否受理；特殊情况经上一级法院批准可延长十五日。 实际异议期届满日必须已确认。 延长十五日必须有上一级法院批准，不得默认启用。 补充、补正材料的期间依司法解释（一）第七条排除，需记录真实区间。 5日通知、7日异议、10日裁定的起算点不同，不能把收到申请日加22日当作无条件确定的受理日期。', 1, 204, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_other_acceptance_decision', 'bankruptcy', 'bankruptcy_other_acceptance_decision', 'bankruptcy_other_acceptance_decision', '非债权人申请：裁定是否受理', '企业破产程序', '人民法院收到破产申请之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 1, 15, 'day', '上一级人民法院', 0, 1, NULL, '["bankruptcy_acceptance_service","bankruptcy_rejection_appeal"]', '《中华人民共和国企业破产法》第十条第二款、第三款', '第十条第一款情形以外的申请，法院十五日内裁定是否受理；经上一级法院批准可延长十五日。 与债权人申请的异议期满后10日路径互斥，须先确认申请类型。 补充补正材料的期间不计入；批准延长必须手工确认。', 1, 206, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_request_supplement_notice', 'bankruptcy', 'bankruptcy_request_supplement_notice', 'bankruptcy_request_supplement_notice', '告知补充、补正申请材料', '企业破产程序', '人民法院收到破产申请之日', '录入文书或记录能够确认的实际起算日。', 5, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《最高人民法院关于适用〈中华人民共和国企业破产法〉若干问题的规定（一）》第七条', '法院认为需补充补正材料的，五日内告知；当事人实际补充补正期间不计入第十条期限。 仅有补正要求时启用；记录补正起止，不能无限期自动暂停。', 1, 208, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_acceptance_service', 'bankruptcy', 'bankruptcy_acceptance_service', 'bankruptcy_acceptance_service', '受理裁定送达', '企业破产程序', '受理破产申请裁定作出之日', '录入文书或记录能够确认的实际起算日。', 5, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_acceptance_publication"]', '《中华人民共和国企业破产法》第十一条第一款、第二款', '五日内送达申请人；债权人申请的还应在五日内送达债务人。 送达对象按申请类型确认；法条规定受理时同时指定管理人（第十三条），不能另编指定管理人的独立15日阶段。', 1, 210, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_debtor_materials', 'bankruptcy', 'bankruptcy_debtor_materials', 'bankruptcy_debtor_materials', '债权人申请受理后债务人提交资料', '企业破产程序', '受理裁定送达债务人之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第十一条第二款', '债务人自收到受理裁定后十五日内向法院提交财产、债权债务及财务等材料。 仅适用于债权人申请受理情形；起算点是裁定送达而非裁定作出。', 1, 212, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_rejection_appeal', 'bankruptcy', 'bankruptcy_rejection_appeal', 'bankruptcy_rejection_appeal', '不受理或驳回破产申请裁定的上诉', '企业破产程序', '不受理或驳回申请裁定送达之日', '录入文书或记录能够确认的实际起算日。', 10, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第十二条', '申请人对相关裁定不服的，自送达日起十日内上诉。 需要确认裁定种类、申请人身份、送达日期；不是所有破产裁定都适用此上诉期间。', 1, 214, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_acceptance_publication', 'bankruptcy', 'bankruptcy_acceptance_publication', 'bankruptcy_acceptance_publication', '通知已知债权人并公告受理', '企业破产程序', '裁定受理破产申请之日', '录入文书或记录能够确认的实际起算日。', 25, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_claim_filing"]', '《中华人民共和国企业破产法》第十四条', '法院应在受理裁定后二十五日内通知已知债权人并公告。 25日是通知公告办理上限，不是公告必须等待25日；申报期以实际公告日另行起算。', 1, 216, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_claim_filing', 'bankruptcy', 'bankruptcy_claim_filing', 'bankruptcy_claim_filing', '债权申报截止', '企业破产程序', '人民法院发布受理破产申请公告之日', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_first_creditors_meeting"]', '《中华人民共和国企业破产法》第四十五条', '法院确定申报期限，自公告日计算，最短三十日、最长三个月。 法院指定截止日优先；未录入公告所定截止日时只能展示法定区间，不能默认以30日或90日作为确定截止。 三个月必须按日历月处理，不能换成90天。 补充申报依第五十六条可在最后分配前提出，不等于原截止日自动延长。', 1, 218, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_first_creditors_meeting', 'bankruptcy', 'bankruptcy_first_creditors_meeting', 'bankruptcy_first_creditors_meeting', '第一次债权人会议最迟召开', '企业破产程序', '人民法院确定的债权申报期限届满之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_claim_objection_action"]', '《中华人民共和国企业破产法》第六十二条第一款', '第一次债权人会议由法院召集，申报期届满后十五日内召开。 需要法院确认的申报届满日；实际会议通知日期应覆盖估算。 不是受理日起15日，也不是从债权审查结束日起算。', 1, 220, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_meeting_notice', 'bankruptcy', 'bankruptcy_meeting_notice', 'bankruptcy_meeting_notice', '债权人会议通知发送', '企业破产程序', '已确定的债权人会议召开日', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第六十三条', '管理人应提前十五日通知已知债权人。 这是对已排定会议日的倒推提醒；未有会议日不能自动生成截止。 首次会议与第六十二条同时满足；不能把提前15日误作会后期限。', 1, 222, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_claim_objection_action', 'bankruptcy', 'bankruptcy_claim_objection_action', 'bankruptcy_claim_objection_action', '债权核查异议后的债权确认诉讼', '企业破产程序', '债权人会议核查结束之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《最高人民法院关于适用〈中华人民共和国企业破产法〉若干问题的规定（三）》（2020修正）第八条', '说明异议理由和依据后，经管理人解释或调整仍不服、或管理人不予解释调整的，应在核查结束后十五日内起诉；受理前存在仲裁协议的向约定仲裁机构申请。 必须确认具体债权核查结束日及异议处理状态。 存在有效仲裁安排时不得机械生成法院起诉任务。 这是异议诉讼期间，不是法院须15日裁定确认债权。', 1, 224, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_creditors_resolution_revoke', 'bankruptcy', 'bankruptcy_creditors_resolution_revoke', 'bankruptcy_creditors_resolution_revoke', '请求撤销债权人会议决议', '企业破产程序', '债权人会议作出决议之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第六十四条第二款', '债权人认为决议违法且损害其利益的，可以十五日内请求法院撤销。 仅在相关权利人提出异议且适用条件成立时启用。', 1, 226, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reconsideration', 'bankruptcy', 'bankruptcy_reconsideration', 'bankruptcy_reconsideration', '对第六十五条裁定申请复议', '企业破产程序', '裁定宣布之日或者收到通知之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第六十六条', '符合第六十六条资格的债权人可十五日内向作出裁定的法院申请复议，复议不停止执行。 须区分第六十五条第一款与第二款裁定以及对应债权额资格；已在会场宣布与另行送达不得重复起算。', 1, 228, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_draft', 'bankruptcy', 'bankruptcy_reorganization_draft', 'bankruptcy_reorganization_draft', '重整计划草案提交', '企业破产程序', '人民法院裁定债务人重整之日', '录入文书或记录能够确认的实际起算日。', 6, 'month', 1, 3, 'month', '受理重整的人民法院；债务人或管理人请求且有正当理由', 0, 0, NULL, '["bankruptcy_reorganization_vote"]', '《中华人民共和国企业破产法》第七十九条', '债务人或管理人应六个月内同时向法院和债权人会议提交草案；届满有正当理由并经法院裁定可延期三个月。 起算点是裁定重整日，不能一律使用首次破产受理日。 延期需请求、正当理由和法院裁定，默认只用6个月。 6个月或批准后的9个月只对应草案提交，不是重整全部程序期限。', 1, 230, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_vote', 'bankruptcy', 'bankruptcy_reorganization_vote', 'bankruptcy_reorganization_vote', '召开重整计划草案表决会议', '企业破产程序', '人民法院收到重整计划草案之日', '录入文书或记录能够确认的实际起算日。', 30, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_reorganization_approval_request","bankruptcy_reorganization_compulsory_approval"]', '《中华人民共和国企业破产法》第八十四条第一款', '法院收到草案后三十日内召开债权人会议表决。 以法院实际收件日确认；不是草案起草日、草案提交截止日或裁定重整日。 实际会议日期优先，另核对会议提前通知要求。', 1, 232, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_approval_request', 'bankruptcy', 'bankruptcy_reorganization_approval_request', 'bankruptcy_reorganization_approval_request', '申请批准已经表决通过的重整计划', '企业破产程序', '重整计划通过之日', '录入文书或记录能够确认的实际起算日。', 10, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_reorganization_approval_decision"]', '《中华人民共和国企业破产法》第八十六条第二款', '计划通过后十日内由债务人或管理人申请法院批准。 必须确认各表决组通过的结果与日期；不能从任一表决组单独通过日起算。', 1, 234, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_approval_decision', 'bankruptcy', 'bankruptcy_reorganization_approval_decision', 'bankruptcy_reorganization_approval_decision', '法院审查批准已通过的重整计划', '企业破产程序', '法院收到批准重整计划申请之日', '录入文书或记录能够确认的实际起算日。', 30, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_reorganization_supervision"]', '《中华人民共和国企业破产法》第八十六条第二款', '法院审查符合法定条件的，自收到申请后三十日内裁定批准、终止重整程序并公告。 30日是审查办理期间，不代表届满必然批准；未满足法定条件仍需跟踪实际裁定。', 1, 236, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_compulsory_approval', 'bankruptcy', 'bankruptcy_reorganization_compulsory_approval', 'bankruptcy_reorganization_compulsory_approval', '法院审查未获全部表决组通过的重整计划草案', '企业破产程序', '法院收到第八十七条批准申请之日', '录入文书或记录能够确认的实际起算日。', 30, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第八十七条第三款', '存在第八十七条条件且法院审查认为符合的，收到申请后三十日内裁定批准。 是否具备申请资格与六项实体条件由人工核验。 第八十七条协商、再表决及提出强制批准申请本身没有在该条规定统一的10日或30日，不能移植第八十六条的申请10日期限。', 1, 238, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_reorganization_supervision', 'bankruptcy', 'bankruptcy_reorganization_supervision', 'bankruptcy_reorganization_supervision', '重整计划执行及监督截止', '企业破产程序', '裁定批准计划之日及经批准计划所定起算点', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第八十一条第五、六项，第九十条、第九十一条', '执行期限和监督期限由重整计划规定；管理人自批准裁定日起在计划监督期内履职，监督期届满提交监督报告，法院可以依申请延长监督期限。 执行期与监督期分别读取经批准计划，不得套用6个月、9个月。 延期以法院裁定为依据；核对报告提交义务和实际日期。', 1, 240, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_settlement', 'bankruptcy', 'bankruptcy_settlement', 'bankruptcy_settlement', '和解审查、会议、认可和履行', '企业破产程序', '实际和解申请、会议、认可裁定及协议约定日期', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第九十五条、第九十六条、第九十八条、第一百零二条', '债务人可在破产宣告前申请和解，申请时提出草案；符合条件由法院裁定和解、召集会议，会议通过后由法院认可；按协议约定履行。 主法这些条款未为和解召开会议、裁定认可设置统一30日，也未为和解全部过程规定统一期限。 不能移植重整第八十四、八十六条的30日；会议仍需核对一般通知规则。 和解履行日期读取获认可协议。', 1, 242, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_declaration_service', 'bankruptcy', 'bankruptcy_declaration_service', 'bankruptcy_declaration_service', '破产宣告裁定送达债务人与管理人', '企业破产程序', '宣告债务人破产裁定作出之日', '录入文书或记录能够确认的实际起算日。', 5, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第一百零七条第一款', '宣告破产裁定作出后五日内送达债务人和管理人。 这是宣告后的送达任务，不是从受理到宣告的审理期限。', 1, 244, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_declaration_notice', 'bankruptcy', 'bankruptcy_declaration_notice', 'bankruptcy_declaration_notice', '破产宣告通知债权人并公告', '企业破产程序', '宣告债务人破产裁定作出之日', '录入文书或记录能够确认的实际起算日。', 10, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_realization_distribution"]', '《中华人民共和国企业破产法》第一百零七条第一款', '宣告破产裁定作出后十日内通知已知债权人并公告。 不要与债务人和管理人的五日送达混成一个10日规则。', 1, 246, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_realization_distribution', 'bankruptcy', 'bankruptcy_realization_distribution', 'bankruptcy_realization_distribution', '财产变价、分配方案及分配实施', '企业破产程序', '生效变价方案、分配方案或具体拍卖安排所定日期', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_termination_decision"]', '《中华人民共和国企业破产法》第一百一十一条、第一百一十五条、第一百一十六条', '管理人应及时拟订变价、分配方案，依通过或裁定的方案适时变价并执行分配。 主法没有为所有案件统一设置变价30日、分配60日或清算6个月等数值。 拍卖公告、税费办理、诉讼未结等具体期限需另核法律和案件文书，不能自动把计划草案日期当完成日。', 1, 248, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_termination_decision', 'bankruptcy', 'bankruptcy_termination_decision', 'bankruptcy_termination_decision', '法院裁定终结破产程序', '企业破产程序', '法院收到管理人终结破产程序请求之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_deregistration"]', '《中华人民共和国企业破产法》第一百二十条第三款', '法院收到管理人请求后十五日内作出是否终结的裁定；裁定终结的公告。 无财产可供分配或最后分配完结等提出请求条件先人工确认。 不是最后分配日直接加15日，也不是法院必定终结。', 1, 250, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_insufficient_cost_termination', 'bankruptcy', 'bankruptcy_insufficient_cost_termination', 'bankruptcy_insufficient_cost_termination', '费用不足时法院裁定终结程序', '企业破产程序', '法院收到因财产不足支付破产费用而提出的终结请求之日', '录入文书或记录能够确认的实际起算日。', 15, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第四十三条第四款', '财产不足清偿破产费用时，管理人提请终结，法院收到请求后十五日内裁定终结并公告。 与第120条终结路径区分，核对费用不足事实与请求收件日。', 1, 252, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_deregistration', 'bankruptcy', 'bankruptcy_deregistration', 'bankruptcy_deregistration', '管理人办理破产人注销登记', '企业破产程序', '破产程序终结之日', '录入文书或记录能够确认的实际起算日。', 10, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '["bankruptcy_administrator_end"]', '《中华人民共和国企业破产法》第一百二十一条', '管理人应在程序终结后十日内持终结裁定向原登记机关办理注销。 终结日期以裁定及生效事实确认，不得以收到纸质裁定日当然替代。', 1, 254, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('bankruptcy_administrator_end', 'bankruptcy', 'bankruptcy_administrator_end', 'bankruptcy_administrator_end', '管理人终止执行职务', '企业破产程序', '注销登记办理完毕之日', '录入文书或记录能够确认的实际起算日。', 1, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国企业破产法》第一百二十二条', '管理人一般于注销办理完毕次日终止职务，但有诉讼或仲裁未决的除外。 次日属于法条规定的特定时间点，不宜套用一般''一日内''截止逻辑。 必须确认注销实际完毕且无诉讼仲裁未决。', 1, 256, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('criminal_retrial', 'criminal', 'criminal_retrial', 'criminal_retrial', '刑事审判监督程序再审', '刑事程序', '人民法院作出提审、再审决定之日', '录入文书或记录能够确认的实际起算日。', 3, 'month', 1, 3, 'month', '核实需要延长期限及实际决定，总期限不得超过六个月', 0, 0, NULL, '[]', '《中华人民共和国刑事诉讼法》第二百五十八条', '应在三个月内审结；需要延长期限的，总期限不得超过六个月。仅在已实际作出提审、再审决定时起算。', 1, 150, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('criminal_retrial_direction', 'criminal', 'criminal_retrial_direction', 'criminal_retrial_direction', '抗诉后决定指令下级法院再审', '刑事程序', '人民法院实际接受审判监督程序抗诉之日', '录入文书或记录能够确认的实际起算日。', 1, 'month', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国刑事诉讼法》第二百五十八条第二款', '仅在需要指令下级人民法院再审时适用一个月决定期间；不等于已经作出再审决定。', 1, 152, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('criminal_remanded_trial', 'criminal', 'criminal_remanded_trial', 'criminal_remanded_trial', '刑事发回重审公诉案件', '刑事程序', '原审人民法院实际收到发回重新审判案件之日', '录入文书或记录能够确认的实际起算日。', 2, 'month', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国刑事诉讼法》第二百零八条、第二百三十九条、第二百四十一条', '按已确认的公诉一审程序从实际收案日重算；一般二个月内宣判，至迟三个月。不能以二审预计审结日代替收案。特殊延期另核法定条件及审批。', 1, 154, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('criminal_restore_period_application', 'criminal', 'criminal_restore_period_application', 'criminal_restore_period_application', '刑事耽误期限后申请继续诉讼', '刑事程序', '不能抗拒的原因或其他正当理由所致障碍实际消除之日', '录入文书或记录能够确认的实际起算日。', 5, 'day', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国刑事诉讼法》第一百零六条', '障碍消除后五日内提出申请，是否准许由法院裁定；不自动恢复已届满期间。', 1, 156, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('criminal_death_penalty_review', 'criminal', 'criminal_death_penalty_review', 'criminal_death_penalty_review', '死刑复核', '刑事程序', '死刑复核程序实际启动及法院文书所定日期', '录入文书或记录能够确认的实际起算日。', NULL, 'configurable', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国刑事诉讼法》第二百四十六条', '已核验条文规定死刑由最高人民法院核准，未据此取得全国统一固定复核期限；按实际文书、进展和人工计划登记。', 1, 158, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('civil_retrial_application', 'civil', 'civil_retrial_application', 'civil_retrial_application', '当事人申请再审期间', '民事程序', '原判决、裁定实际发生法律效力之日。', '录入文书或记录能够确认的实际起算日。', 6, 'month', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国民事诉讼法(2023修正)》第二百一十六条', '当事人通常在裁判生效后六个月内申请再审；特殊事由另行起算。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 不得从判决制作日直接起算。 不得自动推定所有当事人上诉期均已届满、未上诉及裁判生效。 申请再审本身不停止原裁判执行。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。', 1, 121, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('civil_retrial_application_exception', 'civil', 'civil_retrial_application_exception', 'civil_retrial_application_exception', '特定事由申请再审期间', '民事程序', '仅第二百一十一条第一、三、十二、十三项法定事由，自知道或者应当知道之日。', '录入文书或记录能够确认的实际起算日。', 6, 'month', 0, NULL, NULL, NULL, 0, 0, NULL, '[]', '《中华人民共和国民事诉讼法(2023修正)》第二百一十六条', '新证据、主要证据伪造、裁判依据文书被撤销或变更、审判人员违法裁判等法定特定事由，从知道或应当知道起六个月。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 不得把所有再审理由都改为发现日起算。 知道或应当知道日期须由具体材料核定，不得用录入日代替。 此记录与通常生效后六个月规则按适用事实择一或明确并列，不能无说明重复。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。', 1, 122, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('civil_retrial_review', 'civil', 'civil_retrial_review', 'civil_retrial_review', '法院审查再审申请期间', '民事程序', '人民法院实际收到再审申请书之日。', '录入文书或记录能够确认的实际起算日。', 3, 'month', 1, NULL, NULL, '特殊情况需要延长，由本院院长批准；该条未给固定延长数额。', 0, 0, NULL, '[]', '《中华人民共和国民事诉讼法(2023修正)》第二百一十五条', '法院收到再审申请书日起三个月内审查，裁定再审或驳回申请。 特殊情况需要延长，由本院院长批准；该条未给固定延长数额。 法院审查申请的三个月，不等于再审案件实体审理的审限。 预计审查截止日不代表已经裁定再审。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。', 1, 123, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('civil_execution_application', 'civil', 'civil_execution_application', 'civil_execution_application', '申请执行期间', '民事程序', '有履行期间：其最后一日；分期履行：最后一期履行期限届满之日；未定履行期间：法律文书生效日。', '录入文书或记录能够确认的实际起算日。', 2, 'year', 0, NULL, NULL, NULL, 1, 0, NULL, '[]', '《中华人民共和国民事诉讼法(2023修正)》第二百五十条', '申请执行通常为两年，触发规则取决于履行条款；可依法中止、中断。 时效中止、中断适用有关诉讼时效规定，不按普通审限延长处理；应记录具体事实及依据。 不得统一从裁判制作日、生效日或各分期逐笔日期起算。 不得将两年期满写成实体权利自动消灭或法院不再受理。 无法确认履行条款或中止、中断事实时仅展示待核对估算。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。', 1, 124, 0);

INSERT OR IGNORE INTO deadline_rules (id, case_type, stage_code, linked_stage_code, stage_name, procedure_category, start_trigger, start_trigger_description, duration_value, duration_unit, can_extend, extension_value, extension_unit, extension_approval_required, can_suspend, can_deduct, max_repeat_count, next_stage_codes, legal_basis, notes, enabled, display_order, restart_deadline_after_completed)
VALUES ('civil_execution_escalation_milestone', 'civil', 'civil_execution_escalation_milestone', 'civil_execution_escalation_milestone', '执行超过六个月的救济提示', '民事程序', '人民法院收到执行申请之日；依法不计入的执行期间应核实扣除。', '录入文书或记录能够确认的实际起算日。', 6, 'month', 0, NULL, NULL, NULL, 1, 1, NULL, '[]', '《中华人民共和国民事诉讼法(2023修正)》第二百三十七条', '法院收到执行申请超过六个月未执行，申请执行人可以向上一级法院申请执行。 所引规则未规定常规自动延长；存在依法准许的特殊调整时，须记录法院决定及具体期限。 该节点为可以申请上一级人民法院执行的救济条件，不能表述为六个月必然执行完毕。 执行中的公告、鉴定评估、管辖争议、执行争议协调、暂缓及中止期间须按事实核对。 月、年按日历计算；所引民诉条文未统一细化全部月末情形，对应日截断结果仍须结合法院口径核对。 本日仅提醒核查已满六个月；法条救济条件是超过六个月且未执行，并核实法定扣除期间。', 1, 125, 0);
