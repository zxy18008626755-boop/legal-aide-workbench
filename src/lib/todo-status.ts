import type { Todo } from "@/shared/types";

export const TODO_STATUS_PENDING = "待处理";
export const TODO_STATUS_BLOCKED = "阻塞中";
export const TODO_STATUS_COMPLETED = "已完成";

export function isTodoCompleted(todo: Pick<Todo, "status"> | null | undefined) {
  return todo?.status === TODO_STATUS_COMPLETED;
}

export function isTodoBlocked(todo: Pick<Todo, "status"> | null | undefined) {
  return todo?.status === TODO_STATUS_BLOCKED;
}

export function isTodoActionable(todo: Pick<Todo, "status"> | null | undefined) {
  return !!todo && !isTodoCompleted(todo) && !isTodoBlocked(todo);
}

export function isTodoOpen(todo: Pick<Todo, "status"> | null | undefined) {
  return !!todo && !isTodoCompleted(todo);
}

export function isTodoReadyForAction(todo: Pick<Todo, "status">) {
  return isTodoActionable(todo) && todo.status !== "已搁置";
}

export function getActionableTodoDueDays(todo: Pick<Todo, "status" | "due_date">, today: string) {
  return isTodoReadyForAction(todo) ? getTodoDateDaysFromToday(todo.due_date, today) : null;
}

export function isTodoOverdue(todo: Pick<Todo, "status" | "due_date">, today: string) {
  const dueDays = getActionableTodoDueDays(todo, today);
  return dueDays !== null && dueDays < 0;
}

export function getTodoDateDaysFromToday(date: string | null, today: string) {
  if (date === null) return null;
  const target = parseIsoDay(date);
  const origin = parseIsoDay(today);
  return target === null || origin === null ? null : Math.round((target - origin) / 86_400_000);
}

function parseIsoDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.slice(0, 10));
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const result = Date.UTC(year, month - 1, day);
  const check = new Date(result);
  return check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
    ? result
    : null;
}
