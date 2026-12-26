import {
  isDeadlineAttention,
  getDeadlineDaysFromToday,
  hasReachedDeadlineReminder,
  selectDeadlineAttention,
} from "@/renderer/services/deadline-attention-service";
import type { ScheduleEntry } from "@/renderer/services/work-schedule-service";
import { isUnresolvedHighRisk } from "@/lib/risk-status";
import {
  getActionableTodoDueDays,
  getTodoDateDaysFromToday,
  isTodoBlocked,
  isTodoReadyForAction,
} from "@/lib/todo-status";
export type HomeActionKind = "todo" | "deadline" | "risk";
export type HomeActionTone = "destructive" | "warning" | "info";
export type HomeActionReasonCode =
  | "todo_overdue"
  | "todo_due_today"
  | "todo_follow_up_due"
  | "todo_high_priority"
  | "deadline_overdue"
  | "deadline_due_today"
  | "deadline_due_soon"
  | "deadline_reminder"
  | "deadline_pinned"
  | "deadline_unconfirmed"
  | "risk_high_unresolved";

export const HOME_ACTION_LIMITS = { todos: 4, deadlines: 2, risks: 2 } as const;

export interface HomeActionItem {
  id: string;
  kind: HomeActionKind;
  title: string;
  matterId: string | null;
  matterName: string;
  date: string | null;
  reasonCode: HomeActionReasonCode;
  reason: string;
  tone: HomeActionTone;
  href: string;
  pinned?: boolean;
  sourceLabel?: string;
  estimated?: boolean;
  dateOriginLabel?: string;
}

export interface HomeActionDeskModel {
  todos: HomeActionItem[];
  deadlines: HomeActionItem[];
  risks: HomeActionItem[];
  summary: {
    overdueTodos: number;
    deadlineAttention: number;
    unresolvedHighRisks: number;
  };
  hasActions: boolean;
}

type HomeActionMatter = {
  id: string;
  name: string;
};

type HomeActionTodo = {
  id: string;
  matter_id: string | null;
  title: string;
  priority: string;
  due_date: string | null;
  status: string;
  updated_at: string;
  next_follow_up_at?: string | null;
};

type HomeActionDeadline = {
  id: string;
  matter_id: string | null;
  matter_text: string;
  due_date: string;
  remind_date?: string | null;
  status: string;
  confirmed: boolean;
  pinned_to_home: boolean;
  updated_at: string;
};

type HomeActionRisk = {
  id: string;
  matter_id: string | null;
  title: string;
  level: string;
  status: string;
  updated_at: string;
};

const COMPLETED_DEADLINE_STATUS = "已完成";
const UNLINKED_MATTER_NAME = "未关联案件";

type RankedAction = HomeActionItem & {
  rank: number;
  sortDate: string;
  updatedAtMs: number;
};

type RankedDeadlineAction = RankedAction & {
  pinned: boolean;
  automaticEligible: boolean;
};

function compareRanked(left: RankedAction, right: RankedAction) {
  return (
    left.rank - right.rank ||
    left.sortDate.localeCompare(right.sortDate) ||
    right.updatedAtMs - left.updatedAtMs ||
    left.title.localeCompare(right.title, "zh-CN") ||
    left.id.localeCompare(right.id)
  );
}

export function buildHomeActionDesk(input: {
  matters: HomeActionMatter[];
  todos: HomeActionTodo[];
  deadlines: HomeActionDeadline[];
  risks: HomeActionRisk[];
  scheduleEntries?: readonly ScheduleEntry[];
  today: string;
}): HomeActionDeskModel {
  const matterNames = new Map(input.matters.map((matter) => [matter.id, matter.name]));
  const resolveMatterName = (matterId: string | null) =>
    matterId === null ? UNLINKED_MATTER_NAME : (matterNames.get(matterId) ?? UNLINKED_MATTER_NAME);

  const todoCandidates = deduplicateById(
    input.todos
      .map((todo) => classifyTodo(todo, input.today, resolveMatterName(todo.matter_id)))
      .filter((candidate): candidate is RankedAction => candidate !== null),
  ).sort(compareRanked);
  const classifiedDeadlines = [
    ...deduplicateById(
      input.deadlines
        .map((deadline) =>
          classifyDeadline(deadline, input.today, resolveMatterName(deadline.matter_id)),
        )
        .filter((candidate): candidate is RankedDeadlineAction => candidate !== null),
    ),
    ...selectDeadlineAttention(input.scheduleEntries ?? [], input.today)
      // Manual records retain their existing identifiers, pin priority and confirmation order.
      .filter((entry) => entry.to !== "/deadlines")
      .map((entry) => classifyScheduleDeadline(entry, input.today)),
  ];
  const pinnedDeadlines = classifiedDeadlines
    .filter((item) => item.pinned)
    .sort(comparePinnedDeadlines);
  const pinnedItems = new Set(pinnedDeadlines);
  const automaticDeadlines = classifiedDeadlines
    .filter((item) => item.automaticEligible && !pinnedItems.has(item))
    .sort(compareRanked);
  const deadlineCandidates = [...pinnedDeadlines, ...automaticDeadlines];
  const riskCandidates = input.risks
    .map((risk) => classifyRisk(risk, resolveMatterName(risk.matter_id)))
    .filter((candidate): candidate is RankedAction => candidate !== null)
    .sort(compareRanked);

  const todos = todoCandidates.slice(0, HOME_ACTION_LIMITS.todos).map(toHomeActionItem);
  const deadlines = deadlineCandidates.slice(0, HOME_ACTION_LIMITS.deadlines).map(toHomeActionItem);
  const risks = riskCandidates.slice(0, HOME_ACTION_LIMITS.risks).map(toHomeActionItem);

  return {
    todos,
    deadlines,
    risks,
    summary: {
      overdueTodos: todoCandidates.filter((item) => item.reasonCode === "todo_overdue").length,
      deadlineAttention: deadlineCandidates.length,
      unresolvedHighRisks: riskCandidates.length,
    },
    hasActions: todos.length + deadlines.length + risks.length > 0,
  };
}

function classifyTodo(
  todo: HomeActionTodo,
  today: string,
  matterName: string,
): RankedAction | null {
  const dueDays = getActionableTodoDueDays(todo, today);
  const followUpAt = todo.next_follow_up_at ?? null;
  const followUpDays = getTodoDateDaysFromToday(followUpAt, today);

  if (dueDays !== null && dueDays < 0) {
    return createRankedAction({
      id: todo.id,
      kind: "todo",
      title: todo.title,
      matterId: todo.matter_id,
      matterName,
      date: todo.due_date,
      reasonCode: "todo_overdue",
      reason: `已逾期 ${Math.abs(dueDays)} 天`,
      tone: "destructive",
      href: buildFocusedHref("/todos", todo.id, { view: "all" }),
      rank: 0,
      sortDate: todo.due_date ?? "",
      updatedAt: todo.updated_at,
    });
  }

  if (dueDays === 0) {
    return createRankedAction({
      id: todo.id,
      kind: "todo",
      title: todo.title,
      matterId: todo.matter_id,
      matterName,
      date: todo.due_date,
      reasonCode: "todo_due_today",
      reason: "今日到期",
      tone: "warning",
      href: buildFocusedHref("/todos", todo.id, { view: "all" }),
      rank: 1,
      sortDate: todo.due_date ?? "",
      updatedAt: todo.updated_at,
    });
  }

  if (isTodoBlocked(todo) && followUpDays !== null && followUpDays <= 0) {
    return createRankedAction({
      id: todo.id,
      kind: "todo",
      title: todo.title,
      matterId: todo.matter_id,
      matterName,
      date: followUpAt,
      reasonCode: "todo_follow_up_due",
      reason: followUpDays < 0 ? `跟进已逾期 ${Math.abs(followUpDays)} 天` : "今日应跟进",
      tone: "warning",
      href: buildFocusedHref("/todos", todo.id, { view: "all" }),
      rank: 2,
      sortDate: followUpAt ?? "",
      updatedAt: todo.updated_at,
    });
  }

  if (isTodoReadyForAction(todo) && todo.priority === "高") {
    return createRankedAction({
      id: todo.id,
      kind: "todo",
      title: todo.title,
      matterId: todo.matter_id,
      matterName,
      date: todo.due_date,
      reasonCode: "todo_high_priority",
      reason: "高优先级",
      tone: "info",
      href: buildFocusedHref("/todos", todo.id, { view: "all" }),
      rank: 3,
      sortDate: dueDays === null ? "9999-12-31" : (todo.due_date ?? "9999-12-31"),
      updatedAt: todo.updated_at,
    });
  }

  return null;
}

function classifyDeadline(
  deadline: HomeActionDeadline,
  today: string,
  matterName: string,
): RankedDeadlineAction | null {
  if (
    !isDeadlineAttention(
      {
        kind: "deadline",
        date: deadline.due_date,
        completed: deadline.status === COMPLETED_DEADLINE_STATUS,
        pinnedToHome: deadline.pinned_to_home,
        reminderDate: deadline.remind_date ?? undefined,
      },
      today,
    )
  )
    return null;

  const daysFromToday = getDeadlineDaysFromToday(deadline.due_date, today);
  if (daysFromToday === null) return null;
  const reminderReached = hasReachedDeadlineReminder(deadline.remind_date, today);
  const automaticEligible = daysFromToday <= 7 || reminderReached;

  const isOverdue = daysFromToday < 0;
  const isPinnedOnly = deadline.pinned_to_home && !automaticEligible;
  const reasonCode: HomeActionReasonCode = isPinnedOnly
    ? "deadline_pinned"
    : isOverdue
      ? "deadline_overdue"
      : daysFromToday === 0
        ? "deadline_due_today"
        : reminderReached
          ? "deadline_reminder"
          : "deadline_due_soon";

  return {
    ...createRankedAction({
      id: deadline.id,
      kind: "deadline",
      title: deadline.matter_text,
      matterId: deadline.matter_id,
      matterName,
      date: deadline.due_date,
      reasonCode,
      reason: isPinnedOnly
        ? "手动置顶"
        : isOverdue
          ? `已逾期 ${Math.abs(daysFromToday)} 天`
          : daysFromToday === 0
            ? "今日到期"
            : reminderReached
              ? "提醒日期已到"
              : "7 日内到期",
      tone: isPinnedOnly
        ? "info"
        : isOverdue
          ? "destructive"
          : daysFromToday === 0 || reminderReached
            ? "warning"
            : "info",
      href: buildFocusedHref("/deadlines", deadline.id),
      rank: isOverdue ? 0 : 1,
      sortDate: `${deadline.due_date}|${deadline.confirmed ? "1" : "0"}`,
      updatedAt: deadline.updated_at,
      pinned: deadline.pinned_to_home,
      sourceLabel: "手动期限",
    }),
    pinned: deadline.pinned_to_home,
    automaticEligible,
  };
}

function classifyScheduleDeadline(entry: ScheduleEntry, today: string): RankedDeadlineAction {
  const daysFromToday = entry.date === null ? null : getDeadlineDaysFromToday(entry.date, today);
  const automaticEligible = daysFromToday === null || daysFromToday <= 7;
  const pinned = entry.pinnedToHome === true;
  const isPinnedOnly = pinned && !automaticEligible;
  const isOverdue = daysFromToday !== null && daysFromToday < 0;
  const unconfirmed = entry.date === null;
  const reasonCode: HomeActionReasonCode = unconfirmed
    ? "deadline_unconfirmed"
    : isPinnedOnly
      ? "deadline_pinned"
      : isOverdue
        ? "deadline_overdue"
        : daysFromToday === 0
          ? "deadline_due_today"
          : "deadline_due_soon";
  return {
    ...createRankedAction({
      id: entry.id,
      kind: "deadline",
      title: entry.title,
      matterId: entry.matterId,
      matterName: entry.matterName,
      date: entry.date,
      reasonCode,
      reason: unconfirmed
        ? "期限待确认"
        : isPinnedOnly
          ? "手动置顶"
          : isOverdue
            ? `${entry.estimated ? "已过估算期限" : "已逾期"} ${Math.abs(daysFromToday!)} 天`
            : daysFromToday === 0
              ? "今日到期"
              : "7 日内到期",
      tone: unconfirmed
        ? "warning"
        : isOverdue
          ? "destructive"
          : daysFromToday === 0
            ? "warning"
            : "info",
      href: buildScheduleHref(entry),
      rank: unconfirmed ? 2 : isOverdue ? 0 : 1,
      sortDate: `${entry.date ?? "9999-99-99"}|${entry.confirmed ? "1" : "0"}`,
      updatedAt: "",
      pinned,
      sourceLabel: entry.planId
        ? "案件期限"
        : entry.to === "/claims"
          ? "债权审查"
          : entry.to === "/notices"
            ? "通知期限"
            : "期限",
      estimated: entry.estimated === true,
      dateOriginLabel: entry.planId
        ? unconfirmed
          ? "期限待确认"
          : entry.estimated
            ? "规则估算"
            : "人工调整"
        : undefined,
    }),
    pinned,
    automaticEligible,
  };
}

function buildScheduleHref(entry: ScheduleEntry): string {
  const parameters = Object.entries(entry.search)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  return parameters ? `${entry.to}?${parameters}` : entry.to;
}
function comparePinnedDeadlines(left: RankedDeadlineAction, right: RankedDeadlineAction) {
  return (
    String(left.date ?? "9999-12-31").localeCompare(String(right.date ?? "9999-12-31")) ||
    right.updatedAtMs - left.updatedAtMs ||
    left.id.localeCompare(right.id)
  );
}

function classifyRisk(risk: HomeActionRisk, matterName: string): RankedAction | null {
  if (!isUnresolvedHighRisk(risk)) return null;

  return createRankedAction({
    id: risk.id,
    kind: "risk",
    title: risk.title,
    matterId: risk.matter_id,
    matterName,
    date: risk.updated_at,
    reasonCode: "risk_high_unresolved",
    reason: "高风险未化解",
    tone: "destructive",
    href: buildFocusedHref("/risks", risk.id),
    rank: 0,
    sortDate: "",
    updatedAt: risk.updated_at,
  });
}

function createRankedAction(
  action: HomeActionItem & { rank: number; sortDate: string; updatedAt: string },
): RankedAction {
  const updatedAtMs = Date.parse(action.updatedAt);
  return {
    ...action,
    updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
  };
}

function deduplicateById<T extends RankedAction>(candidates: T[]): T[] {
  const byId = new Map<string, T>();
  for (const candidate of candidates) {
    const existing = byId.get(candidate.id);
    if (!existing || compareRanked(candidate, existing) < 0) byId.set(candidate.id, candidate);
  }
  return [...byId.values()];
}

function toHomeActionItem({
  rank: _rank,
  sortDate: _sortDate,
  updatedAtMs: _updatedAtMs,
  automaticEligible: _automaticEligible,
  ...item
}: RankedAction & { automaticEligible?: boolean }) {
  return item;
}

function buildFocusedHref(path: string, focusId: string, extra: Record<string, string> = {}) {
  const parameters = [...Object.entries(extra), ["focus", focusId] as const]
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return `${path}?${parameters}`;
}
