import type { CaseSchedulePlan, CaseScheduleAdjustmentBase } from "@/shared/case-schedule";
import type { CaseScheduleAdjustment } from "@/shared/types";
import { calculateLegalCalendarDate } from "@/shared/legal-calendar-date";

export interface CaseScheduleAdjustmentDraft {
  due_date: string | null;
  next_stage_date: string | null;
  next_stage_name: string | null;
  reason: string | null;
  completed: boolean;
}

export interface CaseScheduleAdjustmentPreview {
  plan: CaseSchedulePlan;
  available: boolean;
  valid: boolean;
  errors: string[];
  dueDateSourceLabel: string;
  nextStageDateSourceLabel: string;
  nextStageNameSourceLabel: string;
  automaticNextStageDate: string | null;
  automaticNextStageName: string | null;
  changes: string[];
}

const UNAVAILABLE =
  "当前计划缺少调整前的原始值，无法准确预览恢复结果，请重新打开案件计划以获取原记录后再试。";

function captureBase(plan: CaseSchedulePlan): CaseScheduleAdjustmentBase {
  return {
    dueDate: plan.dueDate,
    estimatedNextStageDate: plan.estimatedNextStageDate,
    nextStageDate: plan.nextStageDate,
    nextStageName: plan.nextStageName,
    dateOrigin: plan.dateOrigin,
    completed: plan.completed,
    calculationNote: plan.calculationNote,
    issues: [...plan.issues],
    requiresReview: plan.requiresReview,
  };
}

function originalPlan(plan: CaseSchedulePlan): CaseSchedulePlan | null {
  const existing = plan.adjustmentBase;
  if (!existing && plan.adjustment) return null;
  const snapshot = existing ? { ...existing, issues: [...existing.issues] } : captureBase(plan);
  return {
    ...plan,
    ...snapshot,
    issues: [...snapshot.issues],
    adjustment: null,
    adjustmentBase: snapshot,
  };
}

/**
 * One adjustment policy for persisted plans and editor previews.
 * Always start from the unadjusted snapshot: calculatedDueDate is never overridden.
 */
export function applyCaseScheduleAdjustment(
  plan: CaseSchedulePlan,
  adjustment: CaseScheduleAdjustment | null,
): CaseSchedulePlan {
  const base = originalPlan(plan);
  if (!base) throw new Error(UNAVAILABLE);
  if (!adjustment) return base;
  if (adjustment.matter_id !== base.matterId || adjustment.source_key !== base.sourceKey) {
    throw new Error("期限调整与案件或阶段不匹配。");
  }
  const dueDate = validDate(adjustment.due_date);
  const nextStageDate = validDate(adjustment.next_stage_date);
  const issues = [...base.issues];
  if (adjustment.due_date && !dueDate) issues.push("手动截止日期无效，未覆盖原估算。");
  if (adjustment.next_stage_date && !nextStageDate)
    issues.push("手动下阶段日期无效，未覆盖原估算。");
  if (dueDate && base.startDate && dueDate < base.startDate)
    issues.push("手动截止日期早于阶段起算日期，请核对。");
  const notes = [base.calculationNote];
  const hasAutomaticNext = base.estimatedNextStageDate !== null;
  const estimatedNextStageDate =
    dueDate && hasAutomaticNext ? nextDay(dueDate) : base.estimatedNextStageDate;
  if (dueDate && estimatedNextStageDate && !nextStageDate)
    notes.push("下阶段排期参考已随手动截止日期调整为届满次日，实际衔接仍须核对文书。");
  if (dueDate || nextStageDate || adjustment.next_stage_name?.trim())
    notes.push(
      `已应用本阶段的手动调整${adjustment.reason?.trim() ? `：${adjustment.reason.trim()}` : "。"}`,
    );
  return {
    ...base,
    adjustment,
    dueDate: dueDate ?? base.dueDate,
    estimatedNextStageDate,
    nextStageDate:
      nextStageDate ?? (hasAutomaticNext ? estimatedNextStageDate : base.nextStageDate),
    nextStageName: adjustment.next_stage_name?.trim() || base.nextStageName,
    dateOrigin: dueDate ? "manual" : base.dateOrigin,
    completed: base.completed || adjustment.completed,
    calculationNote: unique(notes).join("\n"),
    issues: unique(issues),
    requiresReview: issues.length > 0,
  };
}

/** Preview the complete draft, including empty values restoring the original baseline. */
export function previewCaseScheduleAdjustment(
  plan: CaseSchedulePlan,
  draft: CaseScheduleAdjustmentDraft,
): CaseScheduleAdjustmentPreview {
  const base = originalPlan(plan);
  if (!base) {
    return {
      plan,
      available: false,
      valid: false,
      errors: [UNAVAILABLE],
      dueDateSourceLabel: "无法准确预览",
      nextStageDateSourceLabel: "无法准确预览",
      nextStageNameSourceLabel: "无法准确预览",
      automaticNextStageDate: null,
      automaticNextStageName: null,
      changes: [],
    };
  }
  const errors: string[] = [];
  if (draft.due_date && !validDate(draft.due_date)) errors.push("请填写有效的手工期限日期。");
  if (draft.next_stage_date && !validDate(draft.next_stage_date))
    errors.push("请填写有效的下一阶段日期。");
  if ((draft.next_stage_name?.trim().length ?? 0) > 200)
    errors.push("下一阶段名称不能超过 200 字。");
  if ((draft.reason?.trim().length ?? 0) > 4000) errors.push("调整说明不能超过 4000 字。");
  const adjustment: CaseScheduleAdjustment = {
    id: plan.adjustment?.id ?? "case-schedule-draft-preview",
    matter_id: plan.matterId,
    source_key: plan.sourceKey,
    due_date: draft.due_date || null,
    next_stage_date: draft.next_stage_date || null,
    next_stage_name: draft.next_stage_name?.trim() || null,
    reason: draft.reason?.trim() || null,
    completed: draft.completed,
    created_at: plan.adjustment?.created_at ?? "",
    updated_at: plan.adjustment?.updated_at ?? "",
  };
  const preview = applyCaseScheduleAdjustment(base, adjustment);
  const manualDue = !!validDate(adjustment.due_date);
  const manualNext = !!validDate(adjustment.next_stage_date);
  const manualName = !!adjustment.next_stage_name;
  const dueDateSourceLabel = manualDue ? "手工指定" : baselineDateLabel(base);
  const nextStageDateSourceLabel = manualNext
    ? "手工指定预计日期"
    : !preview.nextStageDate
      ? "待安排"
      : base.estimatedNextStageDate !== null
        ? manualDue
          ? "随期限联动"
          : "自动预计"
        : "已登记日期";
  return {
    plan: preview,
    available: true,
    valid: errors.length === 0,
    errors,
    dueDateSourceLabel,
    nextStageDateSourceLabel,
    nextStageNameSourceLabel: manualName ? "手工填写" : "默认阶段",
    automaticNextStageDate: preview.estimatedNextStageDate,
    automaticNextStageName: base.nextStageName || null,
    changes: describeChanges(plan, preview, base, adjustment, errors.length === 0),
  };
}

function describeChanges(
  saved: CaseSchedulePlan,
  preview: CaseSchedulePlan,
  base: CaseSchedulePlan,
  draft: CaseScheduleAdjustment,
  valid: boolean,
): string[] {
  if (!valid) return ["日期或文字输入尚未通过校验，修正后才能确认保存效果。"];
  const changes: string[] = [];
  if (saved.dueDate !== preview.dueDate)
    changes.push(`期限日期：${display(saved.dueDate)} → ${display(preview.dueDate)}。`);
  if (saved.adjustment?.due_date && !draft.due_date)
    changes.push(`清空手工期限，恢复${baselineDateLabel(base)}。`);
  else if (saved.dateOrigin !== preview.dateOrigin)
    changes.push(`期限来源改为${draft.due_date ? "手工指定" : baselineDateLabel(base)}。`);
  if (saved.nextStageDate !== preview.nextStageDate)
    changes.push(
      `下一阶段日期：${display(saved.nextStageDate)} → ${display(preview.nextStageDate)}。`,
    );
  if (saved.adjustment?.next_stage_date && !draft.next_stage_date)
    changes.push(
      base.estimatedNextStageDate !== null
        ? "清空固定的下一阶段日期，恢复自动预计。"
        : base.nextStageDate
          ? "清空固定的下一阶段日期，恢复原登记日期。"
          : "清空固定的下一阶段日期，恢复待安排。",
    );
  if (saved.nextStageName !== preview.nextStageName)
    changes.push(
      `下一阶段名称：${saved.nextStageName || "待填写"} → ${preview.nextStageName || "待填写"}。`,
    );
  if (saved.adjustment?.next_stage_name && !draft.next_stage_name)
    changes.push("清空手工阶段名称，恢复原默认名称。");
  if (saved.completed !== preview.completed)
    changes.push(preview.completed ? "本项将标为已处理。" : "本项将恢复未处理。");
  else if (saved.adjustment?.completed && !draft.completed && base.completed)
    changes.push("手工已处理标记将清除；案件原状态已完成，本项仍显示已处理。");
  if ((saved.adjustment?.reason?.trim() || "") !== (draft.reason || ""))
    changes.push(draft.reason ? "调整说明已更新。" : "调整说明已清空。");
  return unique(changes);
}

function baselineDateLabel(base: CaseSchedulePlan): string {
  return !base.dueDate ? "待补日期" : base.dateOrigin === "manual" ? "已登记日期" : "规则估算";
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
function display(value: string | null): string {
  return value ?? "待安排";
}
function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}
