import type { CaseSchedulePlan } from "@/shared/case-schedule";
import type {
  CalendarEvent,
  CaseMajorEvent,
  Claim,
  Deadline,
  Matter,
  Notice,
  Todo,
} from "@/shared/types";
import { supportsCaseMajorEvents } from "@/lib/case-context";
import { isTodoBlocked, isTodoCompleted } from "@/lib/todo-status";

export type ScheduleKind = "event" | "todo" | "follow-up" | "deadline";
export type ScheduleView = "day" | "overdue" | "undated" | "attention";
export const SCHEDULE_KIND_LABELS: Record<ScheduleKind, string> = {
  event: "标记日程",
  deadline: "期限截止",
  todo: "待办截止",
  "follow-up": "阻塞跟进",
};

export interface ScheduleEntry {
  id: string;
  recordId: string;
  title: string;
  kind: ScheduleKind;
  source?: "calendar" | "case-major";
  date: string | null;
  matterId: string | null;
  matterName: string;
  responsible: string | null;
  completed: boolean;
  status: string;
  priority: string | null;
  confirmed: boolean | null;
  detail: string | null;
  time?: string | null;
  category?: string;
  important?: boolean;
  pinnedToHome?: boolean;
  reminderDate?: string;
  reminderForDate?: string;
  estimated?: boolean;
  suspended?: boolean;
  planId?: string;
  to: "/todos" | "/deadlines" | "/schedule" | "/claims" | "/notices" | "/case-major-events";
  search: { view?: "all"; focus?: string; plan?: string; date?: string; matterId?: string };
}

const KIND_ORDER: Record<ScheduleKind, number> = { event: 0, deadline: 1, "follow-up": 2, todo: 3 };

export function buildScheduleEntries(input: {
  todos: readonly Todo[];
  deadlines: readonly Deadline[];
  matters: readonly Matter[];
  events?: readonly CalendarEvent[];
  majorEvents?: readonly CaseMajorEvent[];
  casePlans?: readonly CaseSchedulePlan[];
  claims?: readonly Claim[];
  notices?: readonly Notice[];
}): ScheduleEntry[] {
  const matters = new Map(input.matters.map((matter) => [matter.id, matter.name]));
  const matterName = (id: string | null) =>
    id ? matters.get(id) || "案件信息暂不可用" : "未关联案件";
  const entries: ScheduleEntry[] = [];

  for (const event of input.events ?? []) {
    entries.push({
      id: `event:${event.id}:date`,
      recordId: event.id,
      title: event.title,
      kind: "event",
      source: "calendar",
      date: isScheduleDate(event.event_date) ? event.event_date : null,
      matterId: event.matter_id,
      matterName: matterName(event.matter_id),
      responsible: null,
      completed: event.completed,
      status: event.completed ? "已完成" : "待进行",
      priority: null,
      confirmed: null,
      detail: [event.location, event.notes].filter(Boolean).join(" · ") || null,
      time: event.event_time,
      category: event.category,
      important: event.important,
      to: "/schedule",
      search: { focus: event.id },
    });
  }

  const supportedMatterIds = new Set(
    input.matters
      .filter((matter) => supportsCaseMajorEvents(matter.type))
      .map((matter) => matter.id),
  );
  for (const event of input.majorEvents ?? []) {
    if (
      !event.is_major ||
      !isScheduleDate(event.event_date) ||
      !supportedMatterIds.has(event.matter_id)
    )
      continue;
    entries.push({
      id: `case-major:${event.id}:date`,
      recordId: event.id,
      title: event.title,
      kind: "event",
      source: "case-major",
      date: event.event_date,
      matterId: event.matter_id,
      matterName: matterName(event.matter_id),
      responsible: null,
      completed: false,
      status: "已记录",
      priority: null,
      confirmed: null,
      detail:
        [event.event_type, event.content, event.related_party, event.next_action, event.notes]
          .filter(Boolean)
          .join("；") || null,
      time: null,
      category: "案件事项",
      important: true,
      to: "/case-major-events",
      search: { matterId: event.matter_id, focus: event.id },
    });
  }

  for (const todo of input.todos) {
    const dueDate = isScheduleDate(todo.due_date) ? todo.due_date : null;
    const followUpDate =
      isTodoBlocked(todo) && isScheduleDate(todo.next_follow_up_at) ? todo.next_follow_up_at : null;
    const common = {
      recordId: todo.id,
      title: todo.title,
      matterId: todo.matter_id,
      matterName: matterName(todo.matter_id),
      responsible: todo.responsible,
      completed: isTodoCompleted(todo),
      status: todo.status,
      priority: todo.priority,
      confirmed: null,
      detail: todo.next_action || todo.blocker || todo.source || null,
      to: "/todos" as const,
      search: { view: "all" as const, focus: todo.id },
    };

    // A follow-up supplies a date for an otherwise undated blocked task.
    // Keep both entries when the task also has its own deadline, even on the same day.
    if (dueDate || !followUpDate) {
      entries.push({ ...common, id: `todo:${todo.id}:due`, kind: "todo", date: dueDate });
    }
    if (followUpDate) {
      entries.push({
        ...common,
        id: `todo:${todo.id}:follow-up`,
        kind: "follow-up",
        date: followUpDate,
        detail: [todo.blocker, todo.next_action].filter(Boolean).join("；") || null,
      });
    }
  }

  for (const deadline of input.deadlines) {
    const date = isScheduleDate(deadline.due_date) ? deadline.due_date : null;
    const completed = deadline.status === "已完成";
    const reminderDate =
      date && isScheduleDate(deadline.remind_date) ? deadline.remind_date : undefined;
    const due: ScheduleEntry = {
      id: `deadline:${deadline.id}:due`,
      recordId: deadline.id,
      title: deadline.matter_text,
      kind: "deadline",
      date,
      matterId: deadline.matter_id,
      matterName: matterName(deadline.matter_id),
      responsible: deadline.responsible,
      completed,
      status: deadline.status,
      priority: null,
      confirmed: deadline.confirmed,
      pinnedToHome: deadline.pinned_to_home,
      reminderDate,
      detail: deadline.basis || deadline.ref_doc || null,
      to: "/deadlines",
      search: { focus: deadline.id },
    };
    entries.push(due);
    if (!completed && date && reminderDate && reminderDate !== date) {
      entries.push({
        ...due,
        id: `deadline:${deadline.id}:reminder`,
        date: reminderDate,
        category: "期限提醒",
        pinnedToHome: false,
        reminderForDate: date,
      });
    }
  }

  const caseLabels = { civil: "民事", criminal: "刑事", bankruptcy: "破产", other: "案件" };
  for (const plan of input.casePlans ?? []) {
    const common = {
      recordId: plan.id,
      kind: "deadline" as const,
      matterId: plan.matterId,
      matterName: plan.matterName,
      responsible: null,
      completed: plan.completed,
      status: plan.suspended
        ? "暂停，待核对"
        : plan.dateOrigin === "manual"
          ? "人工调整"
          : "规则估算",
      priority: null,
      confirmed: plan.requiresReview ? false : null,
      detail: [
        plan.startDate ? `起算：${plan.startDate}` : "起算日期待补充",
        plan.legalBasis,
        plan.adjustment?.reason,
        plan.issues[0],
      ]
        .filter(Boolean)
        .join("；"),
      to: "/schedule" as const,
      planId: plan.id,
      suspended: plan.suspended,
      estimated: plan.dateOrigin !== "manual",
    };
    entries.push({
      ...common,
      id: `case:${plan.id}:due`,
      title: `${plan.stageName} · 期限`,
      date: plan.dueDate,
      category: `${caseLabels[plan.caseType]}期限`,
      search: { plan: plan.id, ...(plan.dueDate ? { date: plan.dueDate } : {}) },
    });
    if (plan.nextStageDate)
      entries.push({
        ...common,
        id: `case:${plan.id}:next`,
        title: `预计进入：${plan.nextStageName || "下一阶段"}`,
        date: plan.nextStageDate,
        category: "阶段预计",
        estimated: true,
        confirmed: null,
        detail: "阶段衔接的排期参考；实际起算以移送、受理、送达等进展为准。",
        search: { plan: plan.id, date: plan.nextStageDate },
      });
  }
  for (const claim of input.claims ?? []) {
    if (!claim.review_due_date) continue;
    entries.push({
      id: `claim:${claim.id}:review`,
      recordId: claim.id,
      kind: "deadline",
      title: `${claim.creditor_name} · 债权审查`,
      date: isScheduleDate(claim.review_due_date) ? claim.review_due_date : null,
      matterId: claim.matter_id,
      matterName: matterName(claim.matter_id),
      responsible: claim.reviewer,
      completed: ["已确认", "部分确认", "已驳回"].includes(claim.status),
      status: claim.status,
      priority: null,
      confirmed: null,
      category: "债权审查",
      detail: claim.objection || claim.evidence_status || null,
      to: "/claims",
      search: { focus: claim.id },
    });
  }
  for (const notice of input.notices ?? []) {
    if (!notice.deadline_date) continue;
    entries.push({
      id: `notice:${notice.id}:deadline`,
      recordId: notice.id,
      kind: "deadline",
      title: `${notice.notice_type || "通知"} · ${notice.recipient}`,
      date: isScheduleDate(notice.deadline_date) ? notice.deadline_date : null,
      matterId: notice.matter_id,
      matterName: matterName(notice.matter_id),
      responsible: null,
      completed: false,
      status: notice.delivery_status,
      priority: null,
      confirmed: null,
      category: "通知跟进",
      detail: notice.follow_up || notice.content || null,
      to: "/notices",
      search: { focus: notice.id },
    });
  }
  return entries.sort(compareScheduleEntries);
}

/** Resolve only appointments owned by the calendar, even when another source has the same ID. */
export function getCalendarEventForEntry(
  entry: ScheduleEntry,
  events: readonly CalendarEvent[],
): CalendarEvent | undefined {
  if (entry.kind !== "event" || entry.source === "case-major") return undefined;
  return events.find((event) => event.id === entry.recordId);
}

export function filterScheduleEntries(
  entries: readonly ScheduleEntry[],
  filters: {
    kind?: ScheduleKind | "all";
    matter?: string;
    q?: string;
    /** Include completed dated entries. Completed undated entries remain hidden. */
    completed?: boolean;
  } = {},
): ScheduleEntry[] {
  const query = filters.q?.trim().toLocaleLowerCase() ?? "";
  return entries
    .filter((entry) => {
      if (entry.completed && (!filters.completed || !entry.date)) return false;
      if (filters.kind && filters.kind !== "all" && entry.kind !== filters.kind) return false;
      if (filters.matter && filters.matter !== "all") {
        if (filters.matter === "unassigned") {
          if (entry.matterId !== null) return false;
        } else if (entry.matterId !== filters.matter) {
          return false;
        }
      }
      return (
        !query ||
        [
          entry.title,
          entry.matterName,
          entry.responsible,
          entry.status,
          entry.priority,
          entry.detail,
          entry.category,
          entry.date,
          entry.reminderDate,
          entry.reminderForDate,
          entry.time,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase()
          .includes(query)
      );
    })
    .sort(compareScheduleEntries);
}

/** The next seven calendar days, excluding today, completed items and other task sources. */
export function getUpcomingAppointments(
  entries: readonly ScheduleEntry[],
  today: string,
): ScheduleEntry[] {
  if (!isScheduleDate(today)) return [];
  const [year, month, day] = today.split("-").map(Number);
  const end = calendarDate(year, month, day + 7);
  const endDate =
    end.getUTCFullYear() > 9999
      ? "9999-12-31"
      : formatDateParts(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate());
  return entries
    .filter(
      (entry) =>
        entry.kind === "event" &&
        !entry.completed &&
        isScheduleDate(entry.date) &&
        entry.date > today &&
        entry.date <= endDate,
    )
    .sort(compareScheduleEntries);
}

/** Other unfinished appointments on the same day; sameTime compares starts only. */
export function getCalendarDayContext(
  events: readonly CalendarEvent[],
  draft: { id?: string; event_date: string; event_time?: string | null; completed?: boolean },
): { appointments: CalendarEvent[]; sameTime: CalendarEvent[] } {
  if (!isScheduleDate(draft.event_date)) return { appointments: [], sameTime: [] };
  const appointments = events
    .filter(
      (event) => event.event_date === draft.event_date && event.id !== draft.id && !event.completed,
    )
    .sort(
      (left, right) =>
        (left.event_time ?? "99:99").localeCompare(right.event_time ?? "99:99") ||
        left.title.localeCompare(right.title, "zh-CN") ||
        left.id.localeCompare(right.id),
    );
  const validStart =
    !draft.completed &&
    typeof draft.event_time === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.event_time);
  return {
    appointments,
    sameTime: validStart
      ? appointments.filter((event) => event.event_time === draft.event_time)
      : [],
  };
}

/** Stored schedule dates are calendar days, never timestamps or UTC instants. */
export function isScheduleDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function getScheduleMonthDays(selectedDate: string): string[] {
  const validDate = isScheduleDate(selectedDate) ? selectedDate : scheduleToday();
  const [year, month] = validDate.split("-").map(Number);
  const first = calendarDate(year, month, 1);
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(first.getTime());
    day.setUTCDate(day.getUTCDate() + index);
    return formatDateParts(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate());
  });
}

export function shiftScheduleMonth(date: string, offset: number): string {
  const validDate = isScheduleDate(date) ? date : scheduleToday();
  const [year, month, day] = validDate.split("-").map(Number);
  const shift = Number.isFinite(offset) ? Math.trunc(offset) : 0;
  const monthIndex = Math.min(9999 * 12 + 11, Math.max(12, year * 12 + month - 1 + shift));
  const nextYear = Math.floor(monthIndex / 12);
  const nextMonth = (monthIndex % 12) + 1;
  return formatDateParts(nextYear, nextMonth, Math.min(day, daysInMonth(nextYear, nextMonth)));
}

/** Jump directly to a month without rolling a month-end date into the following month. */
export function selectScheduleMonth(date: string, year: number, month: number): string {
  if (
    !isScheduleDate(date) ||
    !Number.isInteger(year) ||
    year < 1 ||
    year > 9999 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  )
    return date;
  return formatDateParts(year, month, Math.min(Number(date.slice(8)), daysInMonth(year, month)));
}

export function scheduleToday(): string {
  const now = new Date();
  return formatDateParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function compareScheduleEntries(left: ScheduleEntry, right: ScheduleEntry): number {
  return (
    (left.date ?? "9999-99-99").localeCompare(right.date ?? "9999-99-99") ||
    KIND_ORDER[left.kind] - KIND_ORDER[right.kind] ||
    (left.time ?? "99:99").localeCompare(right.time ?? "99:99") ||
    left.title.localeCompare(right.title, "zh-CN") ||
    left.id.localeCompare(right.id)
  );
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function calendarDate(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

function formatDateParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
