import { addDays, addMonths, addYears, differenceInCalendarDays, format } from "date-fns";
import type {
  CaseDeadlineEvent,
  CaseDeadlineExtension,
  CaseDeadlinePosition,
  CaseDeadlineSuspension,
  CriminalMeasureTimeline,
  DeadlineRule,
  DocOutput,
  Matter,
  ProcedureNode,
  StageWorkSuggestion,
} from "@/shared/types";
import { getCaseTypeCode, type CaseTypeCode } from "@/shared/legal-case-type";

import type { CaseSchedulePlan } from "@/shared/case-schedule";

export { getCaseTypeCode } from "@/shared/legal-case-type";
export type { CaseTypeCode } from "@/shared/legal-case-type";

export type DeadlineStatus =
  | "not_started"
  | "running"
  | "near_due"
  | "due_today"
  | "overdue"
  | "completed"
  | "suspended";

export type WarningLevel = "none" | "notice" | "warning" | "critical" | "overdue";
export type LegalDurationUnit = "day" | "month" | "year" | "configurable";

export interface SuspendedPeriodInput {
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface DeadlineCalculationInput {
  startDate: string;
  durationValue: number | null | undefined;
  durationUnit: LegalDurationUnit;
  isExtended?: boolean;
  extensionValue?: number | null;
  extensionUnit?: LegalDurationUnit | null;
  suspendedPeriods?: SuspendedPeriodInput[];
  currentDate?: string;
}

export interface DeadlineCalculationResult {
  startDate: string;
  baseDueDate: string | null;
  finalDueDate: string | null;
  totalDays: number | null;
  elapsedDays: number | null;
  remainingDays: number | null;
  deadlineStatus: DeadlineStatus;
  warningLevel: WarningLevel;
  message: string;
  suspendedDays: number;
}

export interface LegalTimelineNode {
  id: string;
  title: string;
  startDate: string | null;
  dueDate: string | null;
  remainingDays: number | null;
  status: DeadlineStatus;
  warningLevel: WarningLevel;
  linkedFileIds: string[];
  lawyerTasks: StageWorkSuggestion[];
  notes: string | null;
}

export interface LegalDeadlineOverview {
  matter: Matter;
  caseTypeCode: CaseTypeCode;
  rule: DeadlineRule | null;
  position: CaseDeadlinePosition | null;
  currentStageName: string;
  startDate: string | null;
  nextStageNames: string[];
  calculation: DeadlineCalculationResult | null;
  events: LegalTimelineNode[];
  suggestions: StageWorkSuggestion[];
  criminalMeasure: CriminalMeasureTimeline | null;
}

export interface TimelineItem {
  id: string;
  title: string;
  stageCode: string;
  stageGroup: string | null;
  deadlineRuleId: string | null;
  ruleTitle: string | null;
  ruleOptions: DeadlineRule[];
  startDate: string | null;
  dueDate: string | null;
  durationLabel: string;
  legalBasis: string | null;
  status: DeadlineStatus;
  warningLevel: WarningLevel;
  isCurrent: boolean;
  remainingDays: number | null;
  elapsedDays: number | null;
  totalDays: number | null;
  linkedFileCount: number;
  nextStageCodes: string[];
  description: string | null;
  collapsedCount?: number;
}

export function calculateDeadline(input: DeadlineCalculationInput): DeadlineCalculationResult {
  if (
    !input.startDate ||
    !input.durationValue ||
    input.durationValue <= 0 ||
    input.durationUnit === "configurable"
  ) {
    return {
      startDate: input.startDate,
      baseDueDate: null,
      finalDueDate: null,
      totalDays: null,
      elapsedDays: null,
      remainingDays: null,
      deadlineStatus: "not_started",
      warningLevel: "none",
      message: "该期限规则需要律师补充具体期限后计算。",
      suspendedDays: 0,
    };
  }

  const start = parseDate(input.startDate);
  const today = parseDate(input.currentDate ?? format(new Date(), "yyyy-MM-dd"));
  const baseDue = addDuration(start, input.durationValue, input.durationUnit);
  const extendedDue =
    input.isExtended && input.extensionValue && input.extensionValue > 0 && input.extensionUnit
      ? addDuration(baseDue, input.extensionValue, input.extensionUnit)
      : baseDue;
  const suspendedDays = sumSuspendedDays(input.suspendedPeriods ?? []);
  const finalDue = suspendedDays > 0 ? addDays(extendedDue, suspendedDays) : extendedDue;
  const totalDays = differenceInCalendarDays(finalDue, start);
  const elapsedDays = Math.max(0, differenceInCalendarDays(today, start));
  const remainingDays = differenceInCalendarDays(finalDue, today);
  const deadlineStatus = statusFromRemaining(remainingDays);
  const warningLevel = warningFromRemaining(remainingDays);

  return {
    startDate: formatDate(start),
    baseDueDate: formatDate(baseDue),
    finalDueDate: formatDate(finalDue),
    totalDays,
    elapsedDays,
    remainingDays,
    deadlineStatus,
    warningLevel,
    message: messageFromRemaining(remainingDays),
    suspendedDays,
  };
}

/** Keep current-case cards and timeline dates identical to the calendar and persisted adjustments. */
function calculationFromSchedule(
  plan: CaseSchedulePlan,
  currentDate?: string,
): DeadlineCalculationResult {
  const today = parseDate(currentDate ?? format(new Date(), "yyyy-MM-dd"));
  const start = plan.startDate ? parseDate(plan.startDate) : null;
  const due = plan.dueDate ? parseDate(plan.dueDate) : null;
  const remainingDays = due ? differenceInCalendarDays(due, today) : null;
  const deadlineStatus: DeadlineStatus = plan.completed
    ? "completed"
    : plan.suspended
      ? "suspended"
      : remainingDays == null
        ? "not_started"
        : statusFromRemaining(remainingDays);
  return {
    startDate: plan.startDate ?? "",
    baseDueDate: plan.calculatedDueDate,
    finalDueDate: plan.dueDate,
    totalDays: due && start ? differenceInCalendarDays(due, start) : null,
    elapsedDays: start ? Math.max(0, differenceInCalendarDays(today, start)) : null,
    remainingDays,
    deadlineStatus,
    warningLevel:
      plan.completed || plan.suspended || remainingDays == null
        ? "none"
        : warningFromRemaining(remainingDays),
    message: plan.suspended
      ? "当前阶段暂停，期限待核对。"
      : plan.completed
        ? "本项期限已处理。"
        : !due
          ? "补充实际起算日或手动确认期限后排期。"
          : `${plan.dateOrigin === "manual" ? "人工确认" : "规则估算"}：${plan.dueDate}。${plan.issues[0] ?? ""}`,
    suspendedDays: 0,
  };
}

export function buildLegalDeadlineOverview(input: {
  matter: Matter;
  rules: DeadlineRule[];
  procedureNodes?: ProcedureNode[];
  positions: CaseDeadlinePosition[];
  events: CaseDeadlineEvent[];
  suspensions: CaseDeadlineSuspension[];
  extensions: CaseDeadlineExtension[];
  suggestions: StageWorkSuggestion[];
  criminalMeasures: CriminalMeasureTimeline[];
  currentPlan?: CaseSchedulePlan | null;
}): LegalDeadlineOverview {
  const caseTypeCode = getCaseTypeCode(input.matter.type);
  const position = input.positions.find((item) => item.case_id === input.matter.id) ?? null;
  const rule = findRuleForMatter(input.matter, input.rules, position);
  const currentNode = findProcedureNodeForPosition(
    input.matter,
    input.procedureNodes ?? [],
    position,
    rule,
  );
  const startDate = position?.start_date ?? input.matter.start_date;
  const extensions = input.extensions.filter(
    (item) =>
      item.case_id === input.matter.id &&
      (!position || !item.position_id || item.position_id === position.id),
  );
  const suspensions = input.suspensions.filter(
    (item) =>
      item.case_id === input.matter.id &&
      (!position || !item.position_id || item.position_id === position.id),
  );
  const extension = extensions[0] ?? null;
  const calculation = input.currentPlan
    ? calculationFromSchedule(input.currentPlan)
    : rule && startDate
      ? calculateDeadline({
          startDate,
          durationValue: rule.duration_value,
          durationUnit: rule.duration_unit,
          isExtended: !!extension || position?.is_extended,
          extensionValue: extension?.extended_value ?? rule.extension_value,
          extensionUnit: extension?.extended_unit ?? rule.extension_unit,
          suspendedPeriods: suspensions.map((item) => ({
            startDate: item.start_date,
            endDate: item.end_date,
            reason: item.reason ?? undefined,
          })),
        })
      : null;
  const ruleSuggestions = input.suggestions.filter(
    (item) => item.enabled && item.stage_code === rule?.stage_code,
  );

  return {
    matter: input.matter,
    caseTypeCode,
    rule: input.currentPlan ? input.currentPlan.rule : rule,
    position,
    currentStageName:
      input.currentPlan?.stageName ??
      currentNode?.stage_name ??
      rule?.stage_name ??
      input.matter.stage ??
      "待选择当前阶段",
    startDate: input.currentPlan ? input.currentPlan.startDate : startDate,
    nextStageNames: input.currentPlan
      ? [input.currentPlan.nextStageName]
      : currentNode
        ? resolveNextProcedureNodeNames(currentNode, input.procedureNodes ?? [])
        : resolveNextStageNames(rule, input.rules),
    calculation,
    events: buildTimelineNodes(input.matter.id, input.events, input.rules, input.suggestions),
    suggestions: ruleSuggestions,
    criminalMeasure:
      input.criminalMeasures.find((item) => item.case_id === input.matter.id && item.current) ??
      null,
  };
}

export function buildTimelineItems(input: {
  matter: Matter;
  rules: DeadlineRule[];
  procedureNodes?: ProcedureNode[];
  position?: CaseDeadlinePosition | null;
  events?: CaseDeadlineEvent[];
  suspensions?: CaseDeadlineSuspension[];
  extensions?: CaseDeadlineExtension[];
  documents?: DocOutput[];
  currentDate?: string;
  currentPlan?: CaseSchedulePlan | null;
}): TimelineItem[] {
  const caseTypeCode = getCaseTypeCode(input.matter.type);
  if (caseTypeCode === "other") return [];

  const currentRule = findRuleForMatter(input.matter, input.rules, input.position ?? null);
  const procedureNodes = getProcedureNodes(input.procedureNodes ?? [], caseTypeCode);
  const hasProcedureNodes = procedureNodes.length > 0;
  const currentStageCode =
    input.currentPlan?.stageCode ??
    normalizeCurrentStageCode({
      matter: input.matter,
      position: input.position ?? null,
      rules: input.rules,
      currentRule,
      procedureNodes,
    });
  const timelineSource = hasProcedureNodes
    ? procedureNodes
    : getCaseRules(input.rules, caseTypeCode).map(ruleToProcedureNode);
  const currentIndex = timelineSource.findIndex((node) => node.stage_code === currentStageCode);
  const startDateMap = buildStartDateMap({
    matter: input.matter,
    position: input.position ?? null,
    events: input.events ?? [],
    currentStageCode,
    rules: input.rules,
  });

  const items: TimelineItem[] = timelineSource.map((node, index) => {
    const ruleOptions = getDeadlineRulesForNode(input.rules, node.stage_code, caseTypeCode);
    const plan =
      node.stage_code === currentStageCode && input.currentPlan?.matterId === input.matter.id
        ? input.currentPlan
        : null;
    const nodeRule = plan
      ? plan.rule
      : resolveRuleForNode({
          node,
          ruleOptions,
          position: input.position ?? null,
          currentRule,
        });
    const startDate = plan ? plan.startDate : (startDateMap[node.stage_code] ?? null);
    const isCurrent = node.stage_code === currentStageCode;
    const stageSuspensions =
      isCurrent && input.position
        ? (input.suspensions ?? []).filter(
            (item) =>
              item.case_id === input.matter.id &&
              (!item.position_id || item.position_id === input.position?.id),
          )
        : [];
    const stageExtension =
      isCurrent && input.position
        ? (input.extensions ?? []).find(
            (item) =>
              item.case_id === input.matter.id &&
              (!item.position_id || item.position_id === input.position?.id),
          )
        : null;
    const calculation = plan
      ? calculationFromSchedule(plan, input.currentDate)
      : startDate
        ? calculateDeadline({
            startDate,
            durationValue: nodeRule?.duration_value,
            durationUnit: nodeRule?.duration_unit ?? "configurable",
            isExtended: !!stageExtension || !!input.position?.is_extended,
            extensionValue: stageExtension?.extended_value ?? nodeRule?.extension_value,
            extensionUnit: stageExtension?.extended_unit ?? nodeRule?.extension_unit,
            suspendedPeriods: stageSuspensions.map((item) => ({
              startDate: item.start_date,
              endDate: item.end_date,
              reason: item.reason ?? undefined,
            })),
            currentDate: input.currentDate,
          })
        : null;
    const status = resolveTimelineStatus({
      hasStartDate: !!startDate,
      isCurrent,
      index,
      currentIndex,
      calculation,
    });
    const linkedFileCount = (input.documents ?? []).filter(
      (document) =>
        document.matter_id === input.matter.id &&
        (document.linked_stage_code === node.stage_code ||
          ruleOptions.some((rule) => rule.stage_code === document.linked_stage_code)),
    ).length;

    return {
      id: node.id,
      title: node.stage_name,
      stageCode: node.stage_code,
      stageGroup: node.stage_group,
      deadlineRuleId: nodeRule?.id ?? null,
      ruleTitle: nodeRule?.stage_name ?? null,
      ruleOptions,
      startDate,
      dueDate: calculation?.finalDueDate ?? null,
      durationLabel:
        node.stage_code === "criminal_detention"
          ? "一般3日 / 特殊最长7日 / 重大嫌疑最长30日"
          : formatRuleDuration(nodeRule),
      legalBasis: plan?.legalBasis ?? nodeRule?.legal_basis ?? null,
      status,
      warningLevel: isCurrent ? (calculation?.warningLevel ?? "none") : warningFromStatus(status),
      isCurrent,
      remainingDays: calculation?.remainingDays ?? null,
      elapsedDays: calculation?.elapsedDays ?? null,
      totalDays: calculation?.totalDays ?? null,
      linkedFileCount,
      nextStageCodes: plan
        ? plan.nextStageOptions.map((option) => option.code)
        : resolveNodeNextStageCodes(node, timelineSource, nodeRule, input.rules),
      description: node.description || nodeRule?.notes || null,
    };
  });

  // Some specific obligations (for example bail and new bankruptcy tasks) have a
  // deadline rule but no legacy procedure node. Keep their current date visible.
  const plan = input.currentPlan;
  if (plan && plan.matterId === input.matter.id && !items.some((item) => item.isCurrent)) {
    const calculation = calculationFromSchedule(plan, input.currentDate);
    items.unshift({
      id: `schedule-node:${plan.id}`,
      title: plan.stageName,
      stageCode: plan.stageCode,
      stageGroup: plan.sourceKind === "measure" ? "强制措施" : null,
      deadlineRuleId: plan.rule?.id ?? null,
      ruleTitle: plan.rule?.stage_name ?? null,
      ruleOptions: plan.rule ? [plan.rule] : [],
      startDate: plan.startDate,
      dueDate: plan.dueDate,
      durationLabel: plan.rule ? formatRuleDuration(plan.rule) : "按指定日期",
      legalBasis: plan.legalBasis,
      status: calculation.deadlineStatus,
      warningLevel: calculation.warningLevel,
      isCurrent: true,
      remainingDays: calculation.remainingDays,
      elapsedDays: calculation.elapsedDays,
      totalDays: calculation.totalDays,
      linkedFileCount: (input.documents ?? []).filter(
        (document) =>
          document.matter_id === input.matter.id && document.linked_stage_code === plan.stageCode,
      ).length,
      nextStageCodes: plan.nextStageOptions.map((option) => option.code),
      description: plan.calculationNote,
    });
  }

  return caseTypeCode === "criminal" ? getVisibleTimelineItems(items, currentStageCode) : items;
}

export function findRuleForMatter(
  matter: Pick<Matter, "type" | "stage">,
  rules: DeadlineRule[],
  positionOrStageCode?: CaseDeadlinePosition | string | null,
) {
  const caseType = getCaseTypeCode(matter.type);
  if (caseType === "other") return null;
  const explicitStageCode =
    typeof positionOrStageCode === "string"
      ? positionOrStageCode
      : positionOrStageCode?.current_stage_code;
  const explicitRuleId =
    typeof positionOrStageCode === "string" ? null : positionOrStageCode?.deadline_rule_id;
  return (
    rules.find((rule) => rule.enabled && rule.id === explicitRuleId) ??
    rules.find(
      (rule) =>
        rule.enabled && rule.case_type === caseType && rule.linked_stage_code === explicitStageCode,
    ) ??
    rules.find(
      (rule) =>
        rule.enabled && rule.case_type === caseType && rule.stage_code === explicitStageCode,
    ) ??
    rules.find(
      (rule) => rule.enabled && rule.case_type === caseType && rule.stage_name === matter.stage,
    ) ??
    null
  );
}

export function getProcedureNodes(nodes: ProcedureNode[], caseType: CaseTypeCode) {
  return nodes
    .filter((node) => node.enabled && node.case_type === caseType)
    .sort((left, right) => left.order_index - right.order_index);
}

export function getDeadlineRulesForNode(
  rules: DeadlineRule[],
  stageCode: string,
  caseType?: CaseTypeCode,
) {
  return rules
    .filter(
      (rule) =>
        rule.enabled &&
        (!caseType || rule.case_type === caseType) &&
        (rule.linked_stage_code === stageCode ||
          (!rule.linked_stage_code && rule.stage_code === stageCode)),
    )
    .sort((left, right) => {
      const orderDiff = (left.display_order ?? 9999) - (right.display_order ?? 9999);
      if (orderDiff !== 0) return orderDiff;
      return left.stage_name.localeCompare(right.stage_name, "zh-Hans-CN");
    });
}

export function getCaseRules(rules: DeadlineRule[], caseType: CaseTypeCode) {
  return rules
    .filter((rule) => rule.enabled && rule.case_type === caseType)
    .sort((left, right) => {
      const orderDiff = (left.display_order ?? 9999) - (right.display_order ?? 9999);
      if (orderDiff !== 0) return orderDiff;
      return left.stage_name.localeCompare(right.stage_name, "zh-Hans-CN");
    });
}

export function getAvailableNextStageCodes(
  nextStageCodes: string[],
  caseType: CaseTypeCode,
  nodes: ProcedureNode[],
  rules: DeadlineRule[],
) {
  return nextStageCodes.filter(
    (stageCode) =>
      nodes.some(
        (node) => node.enabled && node.case_type === caseType && node.stage_code === stageCode,
      ) ||
      rules.some(
        (rule) =>
          rule.enabled &&
          rule.case_type === caseType &&
          (rule.id === stageCode ||
            rule.stage_code === stageCode ||
            rule.linked_stage_code === stageCode),
      ),
  );
}

export function formatRuleDuration(rule: DeadlineRule | null | undefined) {
  if (!rule?.duration_value || rule.duration_unit === "configurable") return "人工配置";
  const unitMap: Record<LegalDurationUnit, string> = {
    day: "天",
    month: "个月",
    year: "年",
    configurable: "",
  };
  const base = `${rule.duration_value}${unitMap[rule.duration_unit]}`;
  if (!rule.can_extend) return base;
  if (!rule.extension_value || !rule.extension_unit || rule.extension_unit === "configurable") {
    return `${base}，可依法延长`;
  }
  return `${base}，可延长${rule.extension_value}${unitMap[rule.extension_unit]}`;
}

export function parseNextStageCodes(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function resolveNextStageNames(rule: DeadlineRule | null, rules: DeadlineRule[]) {
  if (!rule) return [];
  return parseNextStageCodes(rule.next_stage_codes).map(
    (stageCode) => rules.find((item) => item.stage_code === stageCode)?.stage_name ?? stageCode,
  );
}

function resolveNextProcedureNodeNames(node: ProcedureNode, nodes: ProcedureNode[]) {
  const ordered = getProcedureNodes(nodes, getCaseTypeCode(node.case_type));
  const index = ordered.findIndex((item) => item.stage_code === node.stage_code);
  return index >= 0 && ordered[index + 1] ? [ordered[index + 1].stage_name] : [];
}

function buildTimelineNodes(
  caseId: string,
  events: CaseDeadlineEvent[],
  rules: DeadlineRule[],
  suggestions: StageWorkSuggestion[],
): LegalTimelineNode[] {
  return events
    .filter((event) => event.case_id === caseId)
    .sort((left, right) => left.event_date.localeCompare(right.event_date))
    .map((event) => {
      const rule = rules.find((item) => item.stage_code === event.stage_code) ?? null;
      const calculation =
        rule && event.start_date
          ? calculateDeadline({
              startDate: event.start_date,
              durationValue: rule.duration_value,
              durationUnit: rule.duration_unit,
            })
          : null;

      return {
        id: event.id,
        title: event.event_title,
        startDate: event.start_date ?? event.event_date,
        dueDate: event.due_date ?? calculation?.finalDueDate ?? null,
        remainingDays: calculation?.remainingDays ?? null,
        status: calculation?.deadlineStatus ?? "completed",
        warningLevel: calculation?.warningLevel ?? "none",
        linkedFileIds: parseNextStageCodes(event.linked_file_ids),
        lawyerTasks: suggestions.filter(
          (item) => item.enabled && item.stage_code === event.stage_code,
        ),
        notes: event.notes,
      };
    });
}

function addDuration(date: Date, value: number, unit: LegalDurationUnit) {
  if (unit === "month") return addMonths(date, value);
  if (unit === "year") return addYears(date, value);
  return addDays(date, value);
}

function sumSuspendedDays(periods: SuspendedPeriodInput[]) {
  return periods.reduce((sum, period) => {
    if (!period.startDate || !period.endDate) return sum;
    return (
      sum +
      Math.max(
        0,
        differenceInCalendarDays(parseDate(period.endDate), parseDate(period.startDate)) + 1,
      )
    );
  }, 0);
}

function statusFromRemaining(days: number): DeadlineStatus {
  if (days < 0) return "overdue";
  if (days === 0) return "due_today";
  if (days <= 3) return "near_due";
  return "running";
}

function warningFromRemaining(days: number): WarningLevel {
  if (days < 0) return "overdue";
  if (days <= 1) return "critical";
  if (days <= 3) return "warning";
  if (days <= 7) return "notice";
  return "none";
}

function warningFromStatus(status: DeadlineStatus): WarningLevel {
  if (status === "overdue") return "overdue";
  if (status === "near_due" || status === "due_today") return "warning";
  return "none";
}

function buildStartDateMap(input: {
  matter: Matter;
  position: CaseDeadlinePosition | null;
  events: CaseDeadlineEvent[];
  currentStageCode: string;
  rules: DeadlineRule[];
}) {
  const map: Record<string, string> = {};
  for (const event of input.events.filter((item) => item.case_id === input.matter.id)) {
    const eventRule = input.rules.find((rule) => rule.stage_code === event.stage_code);
    if (eventRule?.linked_stage_code) {
      map[eventRule.linked_stage_code] = event.start_date ?? event.event_date;
    }
    map[event.stage_code] = event.start_date ?? event.event_date;
  }
  if (input.matter.start_date && input.currentStageCode) {
    map[input.currentStageCode] ??= input.matter.start_date;
  }
  if (input.position?.start_date) {
    map[input.position.current_stage_code] = input.position.start_date;
  }
  return map;
}

function normalizeCurrentStageCode(input: {
  matter: Matter;
  position: CaseDeadlinePosition | null;
  rules: DeadlineRule[];
  currentRule: DeadlineRule | null;
  procedureNodes: ProcedureNode[];
}) {
  const rawCode =
    input.position?.current_stage_code ??
    input.currentRule?.linked_stage_code ??
    input.currentRule?.stage_code ??
    input.matter.stage ??
    "";
  if (input.procedureNodes.some((node) => node.stage_code === rawCode)) return rawCode;
  const rule = input.rules.find((item) => item.stage_code === rawCode || item.id === rawCode);
  if (rule?.linked_stage_code) return rule.linked_stage_code;
  const nodeByName = input.procedureNodes.find((node) => node.stage_name === input.matter.stage);
  return nodeByName?.stage_code ?? rawCode;
}

function resolveRuleForNode(input: {
  node: ProcedureNode;
  ruleOptions: DeadlineRule[];
  position: CaseDeadlinePosition | null;
  currentRule: DeadlineRule | null;
}) {
  if (input.position?.current_stage_code === input.node.stage_code) {
    return (
      input.ruleOptions.find((rule) => rule.id === input.position?.deadline_rule_id) ??
      input.currentRule ??
      input.ruleOptions[0] ??
      null
    );
  }
  return input.ruleOptions[0] ?? null;
}

function resolveNodeNextStageCodes(
  node: ProcedureNode,
  nodes: ProcedureNode[],
  rule: DeadlineRule | null,
  rules: DeadlineRule[],
) {
  const ruleNext = parseNextStageCodes(rule?.next_stage_codes);
  const normalizedRuleNext = ruleNext.map((code) => {
    const directNode = nodes.find((nodeItem) => nodeItem.stage_code === code);
    if (directNode) return directNode.stage_code;
    const targetRule = rules.find((item) => item.id === code || item.stage_code === code);
    return targetRule?.linked_stage_code || code;
  });
  if (normalizedRuleNext.length > 0) return normalizedRuleNext;
  const index = nodes.findIndex((item) => item.stage_code === node.stage_code);
  return index >= 0 && nodes[index + 1] ? [nodes[index + 1].stage_code] : [];
}

function getVisibleTimelineItems(items: TimelineItem[], currentStageCode: string) {
  const currentIndex = items.findIndex((item) => item.stageCode === currentStageCode);
  if (currentIndex === -1) return appendCollapsedSummary(items.slice(0, 5), items.length - 5);

  const end = Math.min(items.length, currentIndex + 4);
  const previous =
    currentStageCode === "criminal_detention"
      ? []
      : selectPreviousCriminalMilestones(items.slice(0, currentIndex));
  return appendCollapsedSummary(
    [...previous, ...items.slice(currentIndex, end)],
    items.length - end,
  );
}

const CRIMINAL_VISIBLE_MILESTONES = new Set([
  "criminal_detention",
  "procuratorate_arrest_review",
  "arrest_decision",
  "investigation_after_arrest",
  "transfer_review_prosecution",
  "review_prosecution",
  "public_prosecution_or_non_prosecution",
  "criminal_first_instance",
  "criminal_first_instance_judgment",
  "criminal_appeal_or_protest_period",
  "criminal_second_instance",
  "criminal_second_instance_judgment",
  "criminal_execution",
]);

function selectPreviousCriminalMilestones(previousItems: TimelineItem[]) {
  const occurred = previousItems.filter((item) => item.startDate);
  const source =
    occurred.length > 0
      ? occurred
      : previousItems.filter((item) => CRIMINAL_VISIBLE_MILESTONES.has(item.stageCode));
  return source.slice(-2);
}

function appendCollapsedSummary(items: TimelineItem[], collapsedCount: number) {
  if (collapsedCount <= 0) return items;
  return [
    ...items,
    {
      id: `collapsed-${items.length}`,
      title: `后续阶段（${collapsedCount} 个）`,
      stageCode: "__collapsed_future__",
      stageGroup: null,
      deadlineRuleId: null,
      ruleTitle: null,
      ruleOptions: [],
      startDate: null,
      dueDate: null,
      durationLabel: "已折叠，随案件推进自动展开",
      legalBasis: null,
      status: "not_started" as DeadlineStatus,
      warningLevel: "none" as WarningLevel,
      isCurrent: false,
      remainingDays: null,
      elapsedDays: null,
      totalDays: null,
      linkedFileCount: 0,
      nextStageCodes: [],
      description: "后续未开始阶段暂不展开，避免干扰当前办案节点。",
      collapsedCount,
    },
  ];
}

function ruleToProcedureNode(rule: DeadlineRule): ProcedureNode {
  return {
    id: rule.linked_stage_code || rule.stage_code,
    case_type: rule.case_type,
    stage_group: rule.procedure_category ?? "",
    stage_code: rule.linked_stage_code || rule.stage_code,
    stage_name: rule.stage_name,
    order_index: rule.display_order ?? 9999,
    node_type: "procedure_node",
    description: rule.notes,
    enabled: rule.enabled,
    created_at: rule.created_at,
    updated_at: rule.updated_at,
  };
}

function findProcedureNodeForPosition(
  matter: Matter,
  nodes: ProcedureNode[],
  position: CaseDeadlinePosition | null,
  rule: DeadlineRule | null,
) {
  const caseType = getCaseTypeCode(matter.type);
  const ordered = getProcedureNodes(nodes, caseType);
  const code = position?.current_stage_code ?? rule?.linked_stage_code ?? rule?.stage_code;
  return (
    ordered.find((node) => node.stage_code === code) ??
    ordered.find((node) => node.stage_name === matter.stage) ??
    null
  );
}

function resolveTimelineStatus(input: {
  hasStartDate: boolean;
  isCurrent: boolean;
  index: number;
  currentIndex: number;
  calculation: DeadlineCalculationResult | null;
}): DeadlineStatus {
  if (input.isCurrent) return input.calculation?.deadlineStatus ?? "not_started";
  if (input.currentIndex >= 0 && input.index < input.currentIndex) return "completed";
  if (input.hasStartDate) return "completed";
  return "not_started";
}

function messageFromRemaining(days: number) {
  if (days < 0) return `已超期 ${Math.abs(days)} 天`;
  if (days === 0) return "今日届满";
  if (days === 1) return "明日届满";
  if (days <= 3) return `高度临期，剩余 ${days} 天`;
  if (days <= 7) return `即将届满，剩余 ${days} 天`;
  return `剩余 ${days} 天`;
}

function parseDate(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00`);
}

function formatDate(value: Date) {
  return format(value, "yyyy-MM-dd");
}
