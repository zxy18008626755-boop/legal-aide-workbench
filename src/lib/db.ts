export type {
  AgentFee,
  Asset,
  CaseDeadlineEvent,
  CaseDeadlineExtension,
  CaseDeadlinePosition,
  CaseDeadlineSuspension,
  CaseMajorEvent,
  Claim,
  Communication,
  CriminalMeasureTimeline,
  Deadline,
  DeadlineRule,
  DocOutput,
  Expense,
  Matter,
  Notice,
  ProcedureNode,
  Risk,
  StageWorkSuggestion,
  Tables,
  Todo,
  WorkLog,
} from "@/shared/types";
export {
  ASSET_STATUSES,
  CLAIM_STATUSES,
  DEADLINE_STATUSES,
  EXPENSE_STATUSES,
  MATTER_STATUSES,
  MATTER_TYPES,
  NOTICE_STATUSES,
  PRIORITIES,
  RISK_LEVELS,
  RISK_STATUSES,
  TASK_STATUSES,
} from "@/shared/constants";
export { useList, useRemove, useUpsert } from "@/renderer/services/resource-service";
import type { Deadline } from "@/shared/types";

const localDateStr = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const todayStr = () => localDateStr(new Date());

export const addDays = (date: string, days: number) => {
  const next = new Date(`${date.slice(0, 10)}T00:00:00`);
  next.setDate(next.getDate() + days);
  return localDateStr(next);
};

export function daysUntil(date: string | null | undefined): number {
  if (!date) return Infinity;
  const target = new Date(`${date.slice(0, 10)}T00:00:00`).getTime();
  const today = new Date(`${todayStr()}T00:00:00`).getTime();
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function deadlineBucket(
  d: Pick<Deadline, "due_date" | "status"> & Partial<Pick<Deadline, "start_date">>,
) {
  if (d.status === "已完成") {
    return { label: "已完成", bucketLabel: "已完成", tone: "success" as const, days: 0 };
  }
  if (!d.start_date || !d.due_date) {
    return {
      label: "待补全/待确认",
      bucketLabel: "待补全/待确认",
      tone: "muted" as const,
      days: null,
    };
  }

  const days = daysUntil(d.due_date);
  if (!Number.isFinite(days)) {
    return {
      label: "待补全/待确认",
      bucketLabel: "待补全/待确认",
      tone: "muted" as const,
      days: null,
    };
  }
  if (days < 0) {
    return {
      label: `已逾期 ${Math.abs(days)} 天`,
      bucketLabel: "已逾期",
      tone: "destructive" as const,
      days,
    };
  }
  if (days === 0) {
    return { label: "今日到期", bucketLabel: "今日到期", tone: "destructive" as const, days };
  }
  if (days <= 3) {
    return {
      label: `剩余 ${days} 天`,
      bucketLabel: "3日内到期",
      tone: "destructive" as const,
      days,
    };
  }
  if (days <= 7) {
    return { label: `剩余 ${days} 天`, bucketLabel: "7日内到期", tone: "warning" as const, days };
  }
  if (days <= 15) {
    return { label: `剩余 ${days} 天`, bucketLabel: "15日内到期", tone: "info" as const, days };
  }
  return { label: `剩余 ${days} 天`, bucketLabel: "15日后到期", tone: "muted" as const, days };
}
