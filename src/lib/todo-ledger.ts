import type { Todo } from "@/shared/types";
import { isTodoActionable, isTodoBlocked, isTodoCompleted, isTodoOverdue } from "@/lib/todo-status";

export type TodoLedgerView = "pending" | "overdue" | "blocked" | "completed" | "all";
export type TodoLedgerSort = "due_asc" | "updated_desc" | "priority_desc";

export interface TodoLedgerFilters {
  view: TodoLedgerView;
  today?: string;
  query?: string;
  status?: string;
  priority?: string;
  matterId?: string;
  responsible?: string;
  sort?: TodoLedgerSort;
}

const PRIORITY_SCORE: Record<string, number> = { 高: 3, 中: 2, 低: 1 };

export function filterAndSortTodos(todos: Todo[], filters: TodoLedgerFilters) {
  const query = filters.query?.trim().toLowerCase() ?? "";
  const rows = todos.filter((todo) => {
    if (filters.view === "blocked" && !isTodoBlocked(todo)) return false;
    if (filters.view === "completed" && !isTodoCompleted(todo)) return false;
    if (filters.view === "pending" && !isTodoActionable(todo)) return false;
    if (filters.view === "overdue" && !isTodoOverdue(todo, filters.today ?? "")) return false;
    if (filters.status && todo.status !== filters.status) return false;
    if (filters.priority && todo.priority !== filters.priority) return false;
    if (filters.matterId && todo.matter_id !== filters.matterId) return false;
    if (filters.responsible && todo.responsible !== filters.responsible) return false;
    if (!query) return true;
    return [todo.title, todo.responsible, todo.collaborator, todo.blocker, todo.next_action]
      .map((value) => value ?? "")
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const sort = filters.sort ?? "due_asc";
  return [...rows].sort((a, b) => {
    if (sort === "priority_desc") {
      const difference = (PRIORITY_SCORE[b.priority] ?? 0) - (PRIORITY_SCORE[a.priority] ?? 0);
      if (difference) return difference;
    }
    if (sort === "updated_desc") {
      const difference = String(b.updated_at).localeCompare(String(a.updated_at));
      if (difference) return difference;
    }
    if (sort === "due_asc") {
      const difference = String(a.due_date ?? "9999-12-31").localeCompare(
        String(b.due_date ?? "9999-12-31"),
      );
      if (difference) return difference;
    }
    return String(b.updated_at).localeCompare(String(a.updated_at));
  });
}
