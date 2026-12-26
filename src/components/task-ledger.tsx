import { CheckCircle2, MoreHorizontal, PauseCircle, Pencil, RotateCcw } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getActionableTodoDueDays, isTodoBlocked, isTodoCompleted } from "@/lib/todo-status";
import type { Todo } from "@/shared/types";

interface TaskLedgerProps {
  todos: Todo[];
  today: string;
  matterName: (matterId: string | null) => string;
  pending: boolean;
  onComplete: (todo: Todo) => void;
  onBlock: (todo: Todo) => void;
  onEditBlock: (todo: Todo) => void;
  onReopen: (todo: Todo) => void;
  onUndoComplete: (todo: Todo) => void;
  onEdit: (todo: Todo) => void;
  onDelete: (todo: Todo) => void;
}

export function TaskLedger(props: TaskLedgerProps) {
  return (
    <div data-task-ledger className="overflow-hidden rounded-md border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="office-table min-w-[42rem] table-fixed lg:min-w-0">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-24">状态</th>
              <th>任务事项</th>
              <th className="hidden w-44 lg:table-cell">案件</th>
              <th className="hidden w-32 sm:table-cell">负责人</th>
              <th className="w-24">期限</th>
              <th className="w-28 text-right">操作</th>
            </tr>
          </thead>
          <tbody>
            {props.todos.map((todo) => (
              <tr key={todo.id} data-task-ledger-row>
                <td>
                  <StatusPill tone={todoTone(todo)}>{todo.status}</StatusPill>
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => props.onEdit(todo)}
                    className="w-full min-w-0 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="block truncate font-medium text-foreground">{todo.title}</span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground lg:hidden">
                      {props.matterName(todo.matter_id)} · {todo.responsible || "未分配"}
                    </span>
                    {(todo.blocker || todo.next_action) && (
                      <span className="mt-1 block truncate text-xs text-muted-foreground">
                        {todo.blocker || todo.next_action}
                      </span>
                    )}
                  </button>
                </td>
                <td className="hidden truncate lg:table-cell">
                  {props.matterName(todo.matter_id)}
                </td>
                <td className="hidden truncate sm:table-cell">{todo.responsible || "-"}</td>
                <td className={dueDateStyle(todo, props.today)}>{todo.due_date || "-"}</td>
                <td className="text-right">
                  <TaskRowActions {...props} todo={todo} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TaskRowActions(props: TaskLedgerProps & { todo: Todo }) {
  const todo = props.todo;
  return (
    <div className="flex justify-end gap-1">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label="编辑任务"
        onClick={() => props.onEdit(todo)}
        disabled={props.pending}
      >
        <Pencil className="h-4 w-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="任务操作"
            disabled={props.pending}
          >
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isTodoCompleted(todo) ? (
            <DropdownMenuItem onSelect={() => props.onUndoComplete(todo)}>
              <RotateCcw className="h-4 w-4" />
              撤回完成
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => props.onComplete(todo)}>
              <CheckCircle2 className="h-4 w-4" />
              完成
            </DropdownMenuItem>
          )}
          {isTodoBlocked(todo) ? (
            <>
              <DropdownMenuItem onSelect={() => props.onReopen(todo)}>
                <RotateCcw className="h-4 w-4" />
                恢复待办
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => props.onEditBlock(todo)}>
                <PauseCircle className="h-4 w-4" />
                编辑阻塞
              </DropdownMenuItem>
            </>
          ) : !isTodoCompleted(todo) ? (
            <DropdownMenuItem onSelect={() => props.onBlock(todo)}>
              <PauseCircle className="h-4 w-4" />
              标记阻塞
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <span className={props.pending ? "pointer-events-none opacity-50" : ""}>
        <ConfirmDeleteButton onConfirm={() => props.onDelete(todo)} />
      </span>
    </div>
  );
}

function todoTone(todo: Todo) {
  if (isTodoCompleted(todo)) return "success" as const;
  if (isTodoBlocked(todo)) return "warning" as const;
  return todo.priority === "高" ? ("destructive" as const) : ("default" as const);
}

function dueDateStyle(todo: Todo, today: string) {
  const days = getActionableTodoDueDays(todo, today);
  if (days !== null && days < 0) return "font-semibold text-destructive";
  if (days === 0) return "font-semibold text-amber-800 dark:text-amber-300";
  return undefined;
}
