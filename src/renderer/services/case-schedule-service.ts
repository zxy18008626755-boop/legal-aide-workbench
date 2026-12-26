import type {
  Matter,
  DeadlineRule,
  ProcedureNode,
  CaseDeadlinePosition,
  CaseDeadlineEvent,
  CaseDeadlineSuspension,
  CaseDeadlineExtension,
  CriminalMeasureTimeline,
  CaseScheduleAdjustment,
} from "@/shared/types";
import type { CaseSchedulePlan } from "@/shared/case-schedule";
import type { HolidayYear } from "@/shared/holiday-calendar";
import { getCaseTypeCode, type CaseTypeCode } from "@/shared/legal-case-type";
import { VERIFIED_DEADLINE_RULES } from "@/shared/legal-deadline-catalog";
import { calculateLegalCalendarDate } from "@/shared/legal-calendar-date";
import { applyCaseScheduleAdjustment } from "./case-schedule-preview";
import { getDeadlineRulesForNode, parseNextStageCodes } from "./legal-deadline-service";

export interface CaseScheduleInput {
  matters: readonly Matter[];
  rules: readonly DeadlineRule[];
  procedureNodes: readonly ProcedureNode[];
  positions: readonly CaseDeadlinePosition[];
  events: readonly CaseDeadlineEvent[];
  suspensions: readonly CaseDeadlineSuspension[];
  extensions: readonly CaseDeadlineExtension[];
  criminalMeasures: readonly CriminalMeasureTimeline[];
  adjustments: readonly CaseScheduleAdjustment[];
  currentDate?: string;
  holidayCalendars?: readonly HolidayYear[];
}

const COMPLETED = new Set([
  "已结案",
  "结案",
  "已归档",
  "归档",
  "已完成",
  "完成",
  "closed",
  "completed",
  "archived",
]);
const SUSPENDED = new Set(["暂停", "已暂停", "中止", "已中止", "suspended", "paused"]);
const APPROVED = new Set([
  "已批准",
  "批准",
  "已同意",
  "同意",
  "已审批通过",
  "审批通过",
  "approved",
  "granted",
]);
const MEASURE_NAMES: Record<CriminalMeasureTimeline["measure_type"], string> = {
  bail_pending_trial: "取保候审期限",
  residential_surveillance: "监视居住期限",
  criminal_detention: "刑事拘留登记期限",
  arrest: "逮捕羁押登记期限",
  none: "未采取强制措施",
};
const NEXT_NAMES: Record<string, string> = {
  case_continues: "案件继续办理",
  measure_removed_or_changed: "解除或变更强制措施",
  release_or_bail_or_residential_surveillance: "释放或变更强制措施",
  public_prosecution: "提起公诉",
  non_prosecution: "不起诉",
  decision_made: "作出决定",
  first_instance_judgment: "一审裁判",
  summary_judgment: "简易程序裁判",
  speedy_trial_judgment: "速裁程序裁判",
  civil_first_instance_judgment: "民事一审裁判",
  civil_mediation: "调解",
  civil_withdrawal: "撤诉",
  civil_suspension: "中止诉讼",
  civil_small_claim_judgment: "小额诉讼裁判",
  convert_to_ordinary_procedure: "转普通程序",
  civil_second_instance_judgment: "民事二审判决",
  civil_second_instance_ruling: "民事二审裁定",
  effective_judgment: "裁判生效后的办理",
  speedy_judgment: "速裁程序裁判",
  public_prosecution_or_non_prosecution: "起诉或不起诉决定",
};

// Existing project forms store these labels; aliases select legal rule candidates, not a new event.
const CASE_STAGE_ALIASES: Record<string, Record<string, string[]>> = {
  civil: {
    诉前准备: [],
    "立案/受理": ["civil_case_filing_review", "civil_complaint_service"],
    一审普通程序: ["civil_first_instance_ordinary"],
    一审简易程序: ["civil_first_instance_summary"],
    小额诉讼程序: ["civil_small_claim"],
    开庭审理: [
      "civil_first_instance_ordinary",
      "civil_first_instance_summary",
      "civil_small_claim",
    ],
    "判决/裁定送达": ["civil_appeal_period_judgment", "civil_appeal_period_ruling"],
    二审判决上诉: ["civil_second_instance_judgment_appeal"],
    二审裁定上诉: ["civil_second_instance_ruling_appeal"],
    再审审查: ["civil_retrial_review"],
    执行立案后执行: ["civil_execution_escalation_milestone"],
    结案归档: [],
  },
  criminal: {
    侦查阶段: [],
    审查起诉: ["review_prosecution_normal", "review_prosecution_speedy"],
    一审公诉案件: ["criminal_first_instance_public_prosecution"],
    一审简易程序: ["criminal_summary_procedure"],
    一审速裁程序: ["criminal_speedy_trial_procedure"],
    "二审上诉/抗诉": ["criminal_second_instance_trial"],
    发回重审: ["criminal_remanded_trial"],
    审判监督程序再审: ["criminal_retrial"],
    死刑复核: ["criminal_death_penalty_review"],
    刑事裁判涉财产执行: [],
    结案归档: [],
  },
  bankruptcy: {
    破产申请审查: [
      "bankruptcy_creditor_acceptance_decision",
      "bankruptcy_other_acceptance_decision",
    ],
    "裁定受理/指定管理人": ["bankruptcy_acceptance_service", "bankruptcy_debtor_materials"],
    通知公告: ["bankruptcy_acceptance_publication"],
    债权申报: ["bankruptcy_claim_filing"],
    第一次债权人会议: ["bankruptcy_first_creditors_meeting"],
    债权核查: ["bankruptcy_claim_objection_action"],
    重整计划草案: ["bankruptcy_reorganization_draft"],
    和解程序: ["bankruptcy_settlement"],
    破产宣告: ["bankruptcy_declaration_service", "bankruptcy_declaration_notice"],
    变价分配: ["bankruptcy_realization_distribution"],
    终结程序: ["bankruptcy_termination_decision", "bankruptcy_insufficient_cost_termination"],
    结案归档: [],
  },
};

/** Only derives plans. It never advances a stage or changes recorded procedural events. */
export function buildCaseSchedulePlans(input: CaseScheduleInput): CaseSchedulePlan[] {
  const plans: CaseSchedulePlan[] = [];
  const today = validDate(input.currentDate) ?? localToday();
  for (const matter of input.matters) {
    const caseType = getCaseTypeCode(matter.type);
    if (caseType === "other") continue;
    const position = latest(input.positions.filter((item) => item.case_id === matter.id));
    const rules = input.rules.filter((rule) => rule.enabled && rule.case_type === caseType);
    const nodes = input.procedureNodes.filter(
      (node) => node.enabled && node.case_type === caseType,
    );
    const measures =
      caseType === "criminal"
        ? input.criminalMeasures.filter(
            (item) =>
              item.case_id === matter.id &&
              item.current &&
              item.measure_type !== "none" &&
              !!item.start_date,
          )
        : [];
    const stage = buildStagePlan(input, matter, caseType, position, rules, nodes, today);
    const measurePlans = measures.flatMap((measure) => {
      const plan = buildMeasurePlan(input, matter, measure, rules);
      return plan ? [plan] : [];
    });
    const duplicateMeasure =
      stage &&
      measurePlans.find(
        (plan) =>
          ["bail_pending_trial", "residential_surveillance"].includes(plan.stageCode) &&
          (stage.stageCode === plan.stageCode || stage.rule?.stage_code === plan.stageCode),
      );
    if (duplicateMeasure && stage) {
      if (stage.startDate && duplicateMeasure.startDate !== stage.startDate) {
        duplicateMeasure.issues.push(
          "当前阶段与强制措施记录的起算日不一致，已按措施记录列示，请核对决定书。",
        );
        duplicateMeasure.requiresReview = true;
      }
    } else if (stage) plans.push(stage);
    plans.push(...measurePlans);
  }
  return plans;
}

function buildStagePlan(
  input: CaseScheduleInput,
  matter: Matter,
  caseType: CaseTypeCode,
  position: CaseDeadlinePosition | null,
  rules: DeadlineRule[],
  nodes: ProcedureNode[],
  today: string,
): CaseSchedulePlan | null {
  const issues: string[] = [];
  const notes: string[] = [];
  const rawStage = position?.current_stage_code || matter.stage || "";
  if (!rawStage) return null;
  const node =
    nodes.find((item) => item.stage_code === rawStage || item.stage_name === rawStage) ?? null;
  const alias = CASE_STAGE_ALIASES[caseType]?.[rawStage];
  const stageRules = alias
    ? rules.filter((item) => alias.includes(item.id))
    : rules.filter(
        (item) =>
          item.stage_code === rawStage || item.id === rawStage || item.stage_name === rawStage,
      );
  let stageCode =
    node?.stage_code ?? stageRules[0]?.linked_stage_code ?? stageRules[0]?.stage_code ?? rawStage;
  let candidates = alias ? stageRules : getDeadlineRulesForNode(rules, stageCode, caseType);
  if (stageRules.length === 1 && !node) candidates = stageRules;
  const explicitRule = position?.deadline_rule_id
    ? rules.find((item) => item.id === position.deadline_rule_id)
    : null;
  const explicitMatches =
    explicitRule &&
    (explicitRule.stage_code === rawStage ||
      explicitRule.stage_name === rawStage ||
      explicitRule.linked_stage_code === stageCode ||
      explicitRule.id === rawStage);
  let rule: DeadlineRule | null = explicitMatches
    ? explicitRule
    : candidates.length === 1
      ? candidates[0]
      : null;
  if (position?.deadline_rule_id && !explicitMatches)
    issues.push("原选期限规则与当前案件类型或阶段不匹配，未沿用该规则，请重新确认。");
  if (position && getCaseTypeCode(position.case_type) !== caseType) {
    issues.push("阶段定位记录的案件类型与案件档案不一致，请核对当前阶段。");
    rule = null;
  }

  if (rule) stageCode = node?.stage_code ?? rule.linked_stage_code ?? rule.stage_code;
  if (!rule)
    issues.push(
      candidates.length > 1
        ? "当前阶段有多个期限规则，须选定适用程序和情形后才能估算日期。"
        : "当前阶段尚无匹配的期限规则，可按法律文书手动登记日期。",
    );
  const stageName =
    node?.stage_name ??
    rule?.stage_name ??
    readableName(rawStage) ??
    readableName(matter.stage) ??
    "当前阶段（待核对）";
  const sourceKey = position ? `position:${position.id}:${stageCode}` : `stage:${stageCode}`;
  const referenceMetadata = rule ? VERIFIED_DEADLINE_RULES[rule.id] : undefined;
  const customRule =
    !!rule &&
    !!referenceMetadata?.seedSignature &&
    Object.entries(referenceMetadata.seedSignature).some(
      ([key, value]) => rule[key as keyof DeadlineRule] !== value,
    );
  const metadata = customRule ? undefined : referenceMetadata;
  const stageEvents = input.events.filter(
    (event) =>
      event.case_id === matter.id &&
      !!event.start_date &&
      (event.stage_code === stageCode ||
        event.stage_code === rule?.stage_code ||
        event.stage_code === rule?.id),
  );
  // A historical set_as_current flag is not a statement about the present stage.
  const event = latest(
    stageEvents.filter(
      (item) => !position || !position.created_at || item.created_at >= position.created_at,
    ),
  );
  let startDate = validDate(position?.start_date) ?? validDate(event?.start_date);
  if (position?.start_date && !validDate(position.start_date))
    issues.push("已登记的阶段起算日期无效，请核对后更正。");
  if (!startDate && !position && validDate(matter.start_date)) {
    startDate = validDate(matter.start_date);
    issues.push("尚未登记当前阶段实际起算日，暂以案件开始日期估算，须按起算文书核对。");
  }
  if (event && !validDate(position?.start_date) && startDate)
    notes.push("起算日采用本阶段事件中明确登记的开始日期，未使用事件标题或历史当前标记推断阶段。");
  if (!startDate) issues.push("尚未登记本阶段的实际起算日，补充起算日或手动确认截止日期后可排期。");
  if (metadata) notes.push(`起算依据：${metadata.startTrigger}`, metadata.calculationNote);
  else if (rule) {
    notes.push(
      `起算依据：${rule.start_trigger}${rule.start_trigger_description ? `；${rule.start_trigger_description}` : ""}`,
    );
    issues.push(
      customRule
        ? "当前规则与已核验的默认规则不同，已按自定义起算、期间和依据估算，休假日及适用条件须人工核对。"
        : "该期限规则尚未纳入本次法条核验目录，请核对适用依据和期间。",
    );
    if (customRule)
      notes.push(
        "所附法条链接仅为原始规则核验参考，不代表当前自定义规则已经核验；当前依据采用规则中自行登记的内容。",
      );
  }
  if (metadata?.requiresConfirmedCondition)
    issues.push("该规则须具备特定事实或批准条件，估算按所选情形列示，请结合文书核对适用条件。");
  if (
    rule &&
    metadata?.basicDuration &&
    (rule.duration_value !== metadata.basicDuration.value ||
      rule.duration_unit !== metadata.basicDuration.unit)
  )
    issues.push("当前规则时长与已核验的通常期间不同，已按当前规则配置估算，请核对自定义依据。");
  const configurable =
    !rule ||
    rule.duration_unit === "configurable" ||
    rule.duration_value == null ||
    !!metadata?.requiresManualDate;
  if (rule && configurable)
    issues.push("该事项须以法院指定期限、具体法律文书或已确认情形确定日期，请手动登记。");
  let calculatedDueDate: string | null = null;
  const relevantExtensions = input.extensions.filter(
    (item) => item.case_id === matter.id && position && item.position_id === position.id,
  );
  const unlinkedExtensions = input.extensions.filter(
    (item) => item.case_id === matter.id && !item.position_id,
  );
  if (unlinkedExtensions.length)
    issues.push("存在未关联当前阶段的延期记录，尚未计入，请核对所属阶段。");
  const approvedExtensions = relevantExtensions.filter((item) =>
    APPROVED.has((item.approval_status ?? "").trim().toLowerCase()),
  );
  if (relevantExtensions.length !== approvedExtensions.length)
    issues.push("存在尚未明确批准或同意的延期记录，未计入估算期限。");
  if (position?.is_extended && !approvedExtensions.length)
    issues.push("已标记延期但尚无关联当前阶段的明确批准记录，未自动增加默认延长期限。");
  const periods = input.suspensions.filter(
    (item) => item.case_id === matter.id && position && item.position_id === position.id,
  );
  const unlinkedSuspensions = input.suspensions.some(
    (item) => item.case_id === matter.id && !item.position_id,
  );
  const suspended =
    SUSPENDED.has(matter.status.trim().toLowerCase()) ||
    !!position?.is_suspended ||
    SUSPENDED.has((position?.deadline_status ?? "").trim().toLowerCase()) ||
    periods.some(
      (item) =>
        !!validDate(item.start_date) &&
        item.start_date <= today &&
        (!validDate(item.end_date) || item.end_date >= today),
    );
  if (suspended)
    issues.push("案件或当前阶段处于暂停状态，原期限仅供核对，恢复办理前不预测下一阶段日期。");
  if (periods.length || unlinkedSuspensions)
    issues.push(
      "存在暂停期间记录；是否依法扣除及其天数须结合原因、文书和所属阶段核定，未自动顺延。",
    );
  let extensionNeedsManual = false;
  if (rule && startDate && !configurable && rule.duration_unit !== "configurable") {
    const primary = metadata?.latestOrdinaryDuration ?? {
      value: rule.duration_value!,
      unit: rule.duration_unit,
    };
    type Extra = { extended_value: number; extended_unit: "day" | "month" | "year" };
    const calculateNatural = (extras: readonly Extra[]) => {
      let totalPrimary = primary.value;
      const otherUnits = new Map<"day" | "month" | "year", number>();
      for (const extra of extras) {
        if (extra.extended_unit === primary.unit) totalPrimary += extra.extended_value;
        else
          otherUnits.set(
            extra.extended_unit,
            (otherUnits.get(extra.extended_unit) ?? 0) + extra.extended_value,
          );
      }
      let result = calculateLegalCalendarDate(startDate!, totalPrimary, primary.unit, {
        monthEndPolicy: metadata?.monthEndPolicy,
        holidayPolicy: "no-extension",
      });
      for (const [unit, value] of otherUnits) {
        if (!result.naturalDate) break;
        result = calculateLegalCalendarDate(result.naturalDate, value, unit, {
          holidayPolicy: "no-extension",
        });
      }
      return result;
    };
    let applicable = approvedExtensions.filter((extension) => {
      if (!rule.can_extend) {
        issues.push("当前规则不允许自动延长，已批准记录仍须核对特别法律依据，未计入。");
        extensionNeedsManual = true;
        return false;
      }
      if (
        !Number.isSafeInteger(extension.extended_value) ||
        extension.extended_value <= 0 ||
        !["day", "month"].includes(extension.extended_unit)
      ) {
        issues.push("已批准延期记录的期间无效，请核对具体延长期限。");
        extensionNeedsManual = true;
        return false;
      }
      return true;
    });
    let natural = calculateNatural(applicable);
    if (metadata && applicable.length) {
      let maximum: string | null = null;
      const totalLimit = metadata.extendedTotalDuration;
      if (totalLimit && "months" in totalLimit) {
        const months = calculateLegalCalendarDate(startDate, totalLimit.months, "month", {
          monthEndPolicy: metadata.monthEndPolicy,
          holidayPolicy: "no-extension",
        });
        maximum = months.naturalDate
          ? calculateLegalCalendarDate(months.naturalDate, totalLimit.days, "day", {
              holidayPolicy: "no-extension",
            }).naturalDate
          : null;
      } else if (totalLimit) {
        maximum = calculateLegalCalendarDate(startDate, totalLimit.value, totalLimit.unit, {
          monthEndPolicy: metadata.monthEndPolicy,
          holidayPolicy: "no-extension",
        }).naturalDate;
      } else {
        const seed = metadata.seedSignature;
        const limit =
          metadata.extensionDuration ??
          (seed?.extension_value && seed.extension_unit && seed.extension_unit !== "configurable"
            ? { value: seed.extension_value, unit: seed.extension_unit }
            : null);
        if (limit)
          maximum = calculateNatural([
            { extended_value: limit.value, extended_unit: limit.unit },
          ]).naturalDate;
      }
      if (!maximum || !natural.naturalDate || natural.naturalDate > maximum) {
        issues.push(
          maximum
            ? `已批准记录超出本规则通常可自动计算的延长范围（自然期满参考上限 ${maximum}），未计入超额延期，请依据批准文书手动核定终期。`
            : "该规则未提供可直接累加的固定延长范围，已批准记录需依据具体文书手动核定终期，未自动叠加。",
        );
        extensionNeedsManual = true;
        applicable = [];
        natural = calculateNatural([]);
      }
    }
    if (metadata?.latestOrdinaryDuration) {
      const ordinary = calculateLegalCalendarDate(
        startDate,
        rule.duration_value!,
        rule.duration_unit,
        {
          monthEndPolicy: metadata.monthEndPolicy,
          holidayPolicy: metadata.holidayPolicy,
          holidayCalendars: input.holidayCalendars,
        },
      );
      notes.push(
        `通常办理目标参考日期为 ${ordinary.date ?? "待核对"}；日历以法定最迟普通期间 ${primary.value}${primary.unit === "month" ? "个月" : primary.unit === "year" ? "年" : "日"} 计算，通常目标届满不直接标为超期。`,
      );
    }
    notes.push(...natural.notes.filter((note) => !note.includes("不因休假日顺延")));
    for (const extension of applicable)
      notes.push(
        `已计入明确批准的延长期间：${extension.extended_value}${extension.extended_unit === "month" ? "个月" : "日"}。`,
      );
    if (natural.naturalDate) {
      const final = calculateLegalCalendarDate(natural.naturalDate, 0, "day", {
        holidayPolicy: metadata?.holidayPolicy ?? "review",
        holidayCalendars: input.holidayCalendars,
      });
      calculatedDueDate = final.date;
      notes.push(...final.notes.filter((note) => !note.startsWith("以实际起算")));
      issues.push(...final.notes.filter((note) => /待核对|尚未核验|须核对/.test(note)));
    } else issues.push(...natural.notes);
  }
  let nextStageOptions =
    metadata?.calendarRole === "eligibility_milestone" ? [] : resolveNextStages(rule, rules, nodes);
  // Bankruptcy Law arts. 14 and 45: the publication limit is not the actual notice date,
  // and the court must specify the separate claim-filing deadline.
  const claimFilingNeedsActualDates =
    rule?.id === "bankruptcy_acceptance_publication" &&
    nextStageOptions.length === 1 &&
    nextStageOptions[0].code === "bankruptcy_claim_filing";
  if (claimFilingNeedsActualDates) {
    nextStageOptions = [{ ...nextStageOptions[0], name: "债权申报阶段" }];
    notes.push(
      "通知公告期限是办理上限，不等于实际公告日。债权申报阶段须核对实际公告日期，申报截止以法院指定期限为准；未自动推算下阶段日期，可按文书手动登记。",
    );
  }
  const estimatedNextStageDate =
    calculatedDueDate &&
    !claimFilingNeedsActualDates &&
    !extensionNeedsManual &&
    !suspended &&
    !periods.length &&
    !unlinkedSuspensions &&
    nextStageOptions.length
      ? nextDay(calculatedDueDate)
      : null;
  const nextStageName =
    nextStageOptions.length === 1
      ? `${nextStageOptions[0].name}（待确认）`
      : nextStageOptions.length
        ? "后续程序（待确认）"
        : "后续安排待确认";
  if (estimatedNextStageDate)
    notes.push(
      "预计下阶段日期仅按当前期限届满次日作为排期参考；实际移送、受理、送达、裁判或分支选择仍以文书为准，不自动推进阶段。",
    );
  if (metadata?.nextStageNote) notes.push(metadata.nextStageNote);
  return applyAdjustment(input, {
    id: `${matter.id}:${sourceKey}`,
    sourceKey,
    sourceKind: "stage",
    matterId: matter.id,
    matterName: matter.name,
    caseType,
    stageCode,
    stageName,
    rule,
    startDate,
    calculatedDueDate,
    dueDate: calculatedDueDate,
    estimatedNextStageDate,
    nextStageDate: estimatedNextStageDate,
    nextStageName,
    nextStageOptions,
    legalBasis: metadata?.legalBasis ?? rule?.legal_basis ?? null,
    sourceUrls: referenceMetadata?.sourceUrls ?? [],
    calculationNote: unique(notes).join("\n"),
    issues: unique(issues),
    dateOrigin: calculatedDueDate ? "law" : "missing",
    requiresReview: issues.length > 0,
    completed:
      ["结案归档", "closed"].includes(rawStage) ||
      COMPLETED.has(matter.status.trim().toLowerCase()) ||
      COMPLETED.has((position?.deadline_status ?? "").trim().toLowerCase()),
    suspended,
    adjustment: null,
  });
}

function buildMeasurePlan(
  input: CaseScheduleInput,
  matter: Matter,
  measure: CriminalMeasureTimeline,
  rules: DeadlineRule[],
): CaseSchedulePlan | null {
  const isCap =
    measure.measure_type === "bail_pending_trial" ||
    measure.measure_type === "residential_surveillance";
  if (!isCap && !measure.end_date) return null;
  const rule =
    rules.find(
      (item) => item.id === measure.measure_type || item.stage_code === measure.measure_type,
    ) ?? null;
  const metadata = VERIFIED_DEADLINE_RULES[measure.measure_type];
  const startDate = validDate(measure.start_date);
  const notes: string[] = [];
  const issues: string[] = [];
  if (metadata) notes.push(`起算依据：${metadata.startTrigger}`, metadata.calculationNote);
  let calculatedDueDate: string | null = null;
  if (startDate && isCap) {
    const result = calculateLegalCalendarDate(
      startDate,
      measure.measure_type === "bail_pending_trial" ? 12 : 6,
      "month",
      {
        holidayPolicy: metadata?.holidayPolicy ?? "review",
        holidayCalendars: input.holidayCalendars,
      },
    );
    calculatedDueDate = result.date;
    notes.push(...result.notes);
    issues.push(...result.notes.filter((note) => /待核对|尚未核验|须核对/.test(note)));
  }
  if (!startDate) issues.push("强制措施的实际开始日期无效，请核对法律文书。");
  const registeredEnd = validDate(measure.end_date);
  if (measure.end_date && !registeredEnd) issues.push("强制措施登记的结束日期无效，请核对后更正。");
  if (registeredEnd)
    notes.push("截止日期优先采用该强制措施明确登记的结束日期；法定上限估算单独保留供核对。");
  if (registeredEnd && startDate && registeredEnd < startDate)
    issues.push("登记结束日期早于开始日期，请核对。");
  if (registeredEnd && calculatedDueDate && registeredEnd > calculatedDueDate)
    issues.push("登记结束日期晚于该次措施上限估算，请核对决定书及具体适用规则。");
  notes.push("强制措施期限与侦查、审查起诉、审判期限分别计算；措施到期不表示案件阶段已完成。");
  const sourceKey = `measure:${measure.id}:${measure.measure_type}`;
  const suspended = SUSPENDED.has(matter.status.trim().toLowerCase());
  if (suspended) issues.push("案件处于暂停状态，强制措施仍须单独核查，不因案件暂停自动延长。");
  return applyAdjustment(input, {
    id: `${matter.id}:${sourceKey}`,
    sourceKey,
    sourceKind: "measure",
    matterId: matter.id,
    matterName: matter.name,
    caseType: "criminal",
    stageCode: measure.measure_type,
    stageName: MEASURE_NAMES[measure.measure_type],
    rule,
    startDate,
    calculatedDueDate,
    dueDate: registeredEnd ?? calculatedDueDate,
    estimatedNextStageDate: null,
    nextStageDate: null,
    nextStageName: "核查解除或变更强制措施",
    nextStageOptions: [],
    legalBasis: isCap ? "《中华人民共和国刑事诉讼法》第七十九条" : (rule?.legal_basis ?? null),
    sourceUrls: metadata?.sourceUrls ?? [],
    calculationNote: unique(notes).join("\n"),
    issues: unique(issues),
    dateOrigin: registeredEnd ? "manual" : calculatedDueDate ? "law" : "missing",
    requiresReview: issues.length > 0,
    completed: COMPLETED.has(matter.status.trim().toLowerCase()),
    suspended,
    adjustment: null,
  });
}

function applyAdjustment(input: CaseScheduleInput, plan: CaseSchedulePlan): CaseSchedulePlan {
  const adjustment = latest(
    input.adjustments.filter(
      (item) => item.matter_id === plan.matterId && item.source_key === plan.sourceKey,
    ),
  );
  return applyCaseScheduleAdjustment(plan, adjustment);
}
function resolveNextStages(
  rule: DeadlineRule | null,
  rules: DeadlineRule[],
  nodes: ProcedureNode[],
): CaseSchedulePlan["nextStageOptions"] {
  const resolved = parseNextStageCodes(rule?.next_stage_codes).flatMap((code) => {
    const target = rules.find((item) => item.id === code || item.stage_code === code);
    const node = nodes.find(
      (item) => item.stage_code === code || item.stage_code === target?.linked_stage_code,
    );
    const name = node?.stage_name ?? target?.stage_name ?? NEXT_NAMES[code];
    return name
      ? [
          {
            code: node?.stage_code ?? target?.linked_stage_code ?? target?.stage_code ?? code,
            name,
          },
        ]
      : [];
  });
  return resolved.filter(
    (item, index) => resolved.findIndex((other) => other.code === item.code) === index,
  );
}

function latest<T extends { updated_at: string; created_at: string }>(
  rows: readonly T[],
): T | null {
  // Repository order supplies rowid DESC as the final tie-breaker; preserve that order.
  return rows.reduce<T | null>(
    (best, row) =>
      !best ||
      row.updated_at > best.updated_at ||
      (row.updated_at === best.updated_at && row.created_at > best.created_at)
        ? row
        : best,
    null,
  );
}
function validDate(value: string | null | undefined): string | null {
  return value &&
    calculateLegalCalendarDate(value, 0, "day", { holidayPolicy: "no-extension" }).date === value
    ? value
    : null;
}
function nextDay(value: string): string | null {
  return calculateLegalCalendarDate(value, 1, "day", { holidayPolicy: "no-extension" }).date;
}
function readableName(value: string | null): string | null {
  return value && !/^[a-z0-9_-]+$/i.test(value) ? value : null;
}
function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
function localToday(): string {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
