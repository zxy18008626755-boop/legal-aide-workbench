import { isScheduleDate, type ScheduleEntry } from "./work-schedule-service";

type DeadlineAttentionCandidate = Pick<ScheduleEntry, "kind" | "date" | "completed"> &
  Partial<
    Pick<
      ScheduleEntry,
      "suspended" | "category" | "pinnedToHome" | "planId" | "reminderDate" | "reminderForDate"
    >
  >;

/** One eligibility rule for the home count, home preview and complete attention list. */
export function isDeadlineAttention(entry: DeadlineAttentionCandidate, today: string): boolean {
  if (
    !isScheduleDate(today) ||
    entry.kind !== "deadline" ||
    entry.completed ||
    entry.suspended ||
    entry.reminderForDate ||
    entry.category === "阶段预计"
  )
    return false;
  if (entry.date === null) return Boolean(entry.planId);
  const days = getDeadlineDaysFromToday(entry.date, today);
  return (
    days !== null &&
    (entry.pinnedToHome === true ||
      days <= 7 ||
      hasReachedDeadlineReminder(entry.reminderDate, today))
  );
}

export function hasReachedDeadlineReminder(
  date: string | null | undefined,
  today: string,
): boolean {
  return isScheduleDate(date) && isScheduleDate(today) && date <= today;
}

export function getDeadlineDaysFromToday(date: string, today: string): number | null {
  if (!isScheduleDate(date) || !isScheduleDate(today)) return null;
  return Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
}
/** IDs already carry source namespaces, so equal record IDs in different sources remain distinct. */
export function selectDeadlineAttention(
  entries: readonly ScheduleEntry[],
  today: string,
): ScheduleEntry[] {
  const byId = new Map<string, ScheduleEntry>();
  for (const entry of entries) {
    if (!isDeadlineAttention(entry, today)) continue;
    const previous = byId.get(entry.id);
    if (!previous || compareAttention(entry, previous) < 0) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort(compareAttention);
}

function compareAttention(left: ScheduleEntry, right: ScheduleEntry): number {
  return (
    Number(Boolean(right.pinnedToHome)) - Number(Boolean(left.pinnedToHome)) ||
    (left.date ?? "9999-99-99").localeCompare(right.date ?? "9999-99-99") ||
    left.title.localeCompare(right.title, "zh-CN") ||
    left.id.localeCompare(right.id)
  );
}
