import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDays, Filter, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { ActionToolbar, EmptyState, PageHeader } from "@/components/page-bits";
import { OptionSelect } from "@/components/resource-form-controls";
import { Field, MatterSelect } from "@/components/resource-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { TaskLedger } from "@/components/task-ledger";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import {
  PRIORITIES,
  TASK_STATUSES,
  todayStr,
  useList,
  useRemove,
  useUpsert,
  type Todo,
} from "@/lib/db";
import {
  TODO_STATUS_BLOCKED,
  TODO_STATUS_COMPLETED,
  TODO_STATUS_PENDING,
  isTodoActionable,
  isTodoBlocked,
  isTodoCompleted,
  isTodoOverdue,
} from "@/lib/todo-status";
import { filterAndSortTodos, type TodoLedgerSort, type TodoLedgerView } from "@/lib/todo-ledger";
import { cn } from "@/lib/utils";
import { completeTodoWithWorkLog, upsertResource } from "@/renderer/services/resource-service";
import { useScheduleToday } from "@/renderer/services/use-schedule-today";

type TodoSearch = {
  view?: TodoLedgerView;
  new?: 1;
  focus?: string;
  q?: string;
  status?: string;
  priority?: string;
  matter?: string;
  responsible?: string;
  sort?: TodoLedgerSort;
};

const TODO_VIEWS: TodoLedgerView[] = ["pending", "overdue", "blocked", "completed", "all"];
const TODO_SORTS: TodoLedgerSort[] = ["due_asc", "updated_desc", "priority_desc"];

export const Route = createFileRoute("/_authenticated/todos")({
  validateSearch: (search): TodoSearch => ({
    view: isTodoView(search.view) ? search.view : undefined,
    new: Number(search.new) === 1 ? 1 : undefined,
    focus: normalizedSearchValue(search.focus),
    q: normalizedSearchValue(search.q),
    status: normalizedSearchValue(search.status),
    priority: normalizedSearchValue(search.priority),
    matter: normalizedSearchValue(search.matter),
    responsible: normalizedSearchValue(search.responsible),
    sort: isTodoSort(search.sort) ? search.sort : undefined,
  }),
  component: TodosPage,
});

type BlockDraft = {
  blocker: string;
  next_follow_up_at: string;
  next_action: string;
};

function TodosPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useScheduleToday();
  const queryClient = useQueryClient();
  const todosQuery = useList("todos");
  const matters = useList("matters").data ?? [];
  const todos = useMemo(() => todosQuery.data ?? [], [todosQuery.data]);
  const upsertTodo = useUpsert("todos");
  const removeTodo = useRemove("todos");
  const view = search.view ?? "pending";
  const query = search.q ?? "";
  const statusFilter = search.status ?? "all";
  const priorityFilter = search.priority ?? "all";
  const matterFilter = search.matter ?? "all";
  const responsibleFilter = search.responsible ?? "all";
  const sort = search.sort ?? "due_asc";
  const responsibleOptions = [
    ...new Set(
      todos.map((todo) => todo.responsible).filter((value): value is string => Boolean(value)),
    ),
  ].sort();
  const [editing, setEditing] = useState<Partial<Todo> | null>(null);
  const [blockingTodo, setBlockingTodo] = useState<Todo | null>(null);
  const [autoOpenedNewTodo, setAutoOpenedNewTodo] = useState(false);
  const [focusHandled, setFocusHandled] = useState("");

  useEffect(() => {
    if (editing || autoOpenedNewTodo || search.new !== 1) return;
    setEditing(createEmptyTodo());
    setAutoOpenedNewTodo(true);
    void navigate({
      replace: true,
      search: (current) => ({ ...current, new: undefined }),
    });
  }, [autoOpenedNewTodo, editing, navigate, search.new]);

  useEffect(() => {
    if (todosQuery.isLoading || !search.focus || focusHandled === search.focus) return;
    const focusedTodo = todos.find((todo) => todo.id === search.focus);
    setFocusHandled(search.focus);
    void navigate({
      replace: true,
      search: (current) => ({ ...current, view: "all", focus: undefined }),
    });
    if (focusedTodo) setEditing(focusedTodo);
    else toast.error("记录已不存在。");
  }, [focusHandled, navigate, search.focus, todos, todosQuery.isLoading]);

  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";
  const completedCount = todos.filter(isTodoCompleted).length;
  const blockedCount = todos.filter(isTodoBlocked).length;
  const pendingCount = todos.filter(isTodoActionable).length;
  const overdueCount = todos.filter((todo) => isTodoOverdue(todo, today)).length;

  const setSearch = (patch: Partial<TodoSearch>) =>
    navigate({
      replace: true,
      search: (current) => ({ ...current, ...patch }),
    });

  const filteredTodos = useMemo(
    () =>
      filterAndSortTodos(todos, {
        view,
        today,
        query,
        status: statusFilter === "all" ? undefined : statusFilter,
        priority: priorityFilter === "all" ? undefined : priorityFilter,
        matterId: matterFilter === "all" ? undefined : matterFilter,
        responsible: responsibleFilter === "all" ? undefined : responsibleFilter,
        sort,
      }),
    [
      matterFilter,
      priorityFilter,
      query,
      responsibleFilter,
      sort,
      statusFilter,
      today,
      todos,
      view,
    ],
  );

  const statusMutation = useMutation({
    mutationFn: (
      payload:
        | { complete: string | Partial<Todo>; message: string }
        | {
            record: Partial<Todo> & { id: string };
            message: string;
            closeBlockingSheet?: boolean;
          },
    ) =>
      "complete" in payload
        ? completeTodoWithWorkLog(payload.complete)
        : upsertResource("todos", payload.record),
    onSuccess: (_id, payload) => {
      queryClient.invalidateQueries({ queryKey: ["todos"] });
      if ("complete" in payload) {
        queryClient.invalidateQueries({ queryKey: ["work_logs"] });
      }
      toast.success(payload.message);
      if ("record" in payload && payload.closeBlockingSheet) {
        setBlockingTodo(null);
      }
    },
    onError: (error: Error) => toast.error(error.message || "任务状态更新失败"),
  });

  const completeTodo = (todo: Todo) => {
    statusMutation.mutate({ complete: todo.id, message: "任务已完成" });
  };

  const reopenTodo = (todo: Todo, message = "任务已恢复待办") => {
    statusMutation.mutate({
      record: {
        ...todo,
        status: TODO_STATUS_PENDING,
        completed_at: null,
      },
      message,
    });
  };

  const saveBlockedTodo = async (todo: Todo, blockDraft: BlockDraft) => {
    const blocker = blockDraft.blocker.trim();
    if (!blocker) {
      toast.error("请填写阻塞原因");
      return;
    }

    await statusMutation.mutateAsync({
      record: {
        ...todo,
        status: TODO_STATUS_BLOCKED,
        completed_at: null,
        blocked_at:
          isTodoBlocked(todo) && todo.blocked_at ? todo.blocked_at : new Date().toISOString(),
        blocker,
        next_follow_up_at: blockDraft.next_follow_up_at || null,
        next_action: blockDraft.next_action.trim() || null,
      },
      message: isTodoBlocked(todo) ? "阻塞信息已更新" : "任务已标记为阻塞中",
      closeBlockingSheet: true,
    });
  };

  const saveTodoDraft = async (draft: Partial<Todo>) => {
    if (!draft.title?.trim()) {
      toast.error("请填写待办事项");
      return;
    }
    if (draft.status === TODO_STATUS_COMPLETED) {
      await statusMutation.mutateAsync({ complete: draft, message: "已保存完成任务和工作日志" });
    } else {
      await upsertTodo.mutateAsync({ ...draft, completed_at: null });
    }
    setEditing(null);
  };

  return (
    <>
      <PageHeader
        title="任务清单"
        description="维护待处理事项、责任分工、截止时间、阻塞原因和下一步动作。"
        actions={
          <>
            <Button asChild variant="outline">
              <Link
                to="/schedule"
                search={{ matter: matterFilter === "all" ? undefined : matterFilter }}
              >
                <CalendarDays />
                工作日程
              </Link>
            </Button>
            <Button onClick={() => setEditing(createEmptyTodo())}>
              <Plus className="h-4 w-4" />
              新增待办
            </Button>
          </>
        }
      />

      <Tabs
        value={view}
        onValueChange={(value) => {
          void navigate({
            replace: true,
            search: (current) => ({ ...current, view: value as TodoLedgerView }),
          });
        }}
        className="mb-4"
      >
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-y-1">
          <TabsTrigger value="pending">待办 {pendingCount}</TabsTrigger>
          <TabsTrigger value="overdue" data-todo-view="overdue">
            逾期 {overdueCount}
          </TabsTrigger>
          <TabsTrigger value="blocked">阻塞中 {blockedCount}</TabsTrigger>
          <TabsTrigger value="completed">已完成 {completedCount}</TabsTrigger>
          <TabsTrigger value="all">全部 {todos.length}</TabsTrigger>
        </TabsList>
      </Tabs>

      <ActionToolbar className="mb-4">
        <div className="flex min-w-0 flex-1 flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索任务、责任人、阻塞原因、下一步"
              value={query}
              onChange={(event) => void setSearch({ q: event.target.value || undefined })}
              className="h-9 bg-card pl-9"
            />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-muted/45 px-3 text-xs font-medium text-muted-foreground">
              <Filter className="h-3.5 w-3.5" />
              筛选
            </div>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                void setSearch({ status: value === "all" ? undefined : value })
              }
            >
              <SelectTrigger className="h-9 w-[8.5rem] bg-card">
                <SelectValue placeholder="状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                {TASK_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={priorityFilter}
              onValueChange={(value) =>
                void setSearch({ priority: value === "all" ? undefined : value })
              }
            >
              <SelectTrigger className="h-9 w-[8.5rem] bg-card">
                <SelectValue placeholder="优先级" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部优先级</SelectItem>
                {PRIORITIES.map((priority) => (
                  <SelectItem key={priority} value={priority}>
                    {priority}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={matterFilter}
              onValueChange={(value) =>
                void setSearch({ matter: value === "all" ? undefined : value })
              }
            >
              <SelectTrigger className="h-9 w-[10rem] bg-card">
                <SelectValue placeholder="案件" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部案件</SelectItem>
                {matters.map((matter) => (
                  <SelectItem key={matter.id} value={matter.id}>
                    {matter.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={responsibleFilter}
              onValueChange={(value) =>
                void setSearch({ responsible: value === "all" ? undefined : value })
              }
            >
              <SelectTrigger className="h-9 w-[8.5rem] bg-card">
                <SelectValue placeholder="负责人" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部负责人</SelectItem>
                {responsibleOptions.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={sort}
              onValueChange={(value) => void setSearch({ sort: value as TodoLedgerSort })}
            >
              <SelectTrigger className="h-9 w-[8.5rem] bg-card">
                <SelectValue placeholder="排序" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="due_asc">期限最早</SelectItem>
                <SelectItem value="priority_desc">优先级最高</SelectItem>
                <SelectItem value="updated_desc">最近更新</SelectItem>
              </SelectContent>
            </Select>
            <div className="inline-flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-xs font-medium text-muted-foreground">
              共 {filteredTodos.length} 条
            </div>
          </div>
        </div>
      </ActionToolbar>

      {todosQuery.isLoading ? (
        <div className="rounded-md border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
          正在加载任务...
        </div>
      ) : filteredTodos.length === 0 ? (
        <EmptyState
          title="暂无任务"
          description="当前视图下没有匹配的任务，可以切换视图或调整筛选条件。"
        />
      ) : (
        <TaskLedger
          todos={filteredTodos}
          today={today}
          matterName={matterName}
          pending={statusMutation.isPending || removeTodo.isPending}
          onComplete={completeTodo}
          onBlock={setBlockingTodo}
          onEditBlock={setBlockingTodo}
          onReopen={reopenTodo}
          onUndoComplete={(todo) => reopenTodo(todo, "已撤回完成")}
          onEdit={setEditing}
          onDelete={(todo) => removeTodo.mutate(todo.id)}
        />
      )}

      {editing && (
        <TodoFormSheet
          key={editing.id ?? "new"}
          initial={editing}
          matters={matters}
          title={editing.id ? "编辑待办事项" : "新增待办事项"}
          onCancel={() => setEditing(null)}
          onSave={saveTodoDraft}
        />
      )}

      {blockingTodo && (
        <BlockedTodoSheet
          key={blockingTodo.id}
          todo={blockingTodo}
          onCancel={() => setBlockingTodo(null)}
          onSave={(draft) => saveBlockedTodo(blockingTodo, draft)}
        />
      )}
    </>
  );
}

function TodoFormSheet({
  initial,
  matters,
  title,
  onCancel,
  onSave,
}: {
  initial: Partial<Todo>;
  matters: { id: string; name: string }[];
  title: string;
  onCancel: () => void;
  onSave: (draft: Partial<Todo>) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Partial<Todo>>(initial);
  const initialDraft = useRef(initial);
  const isDirty = (Object.keys(draft) as (keyof Todo)[]).some(
    (key) => (draft[key] ?? "") !== (initialDraft.current[key] ?? ""),
  );
  const set = (key: keyof Todo, value: unknown) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <TodoDraftSheet
      scope="todo-edit"
      title={title}
      description="填写任务信息，保存后写入本地任务清单。"
      isDirty={isDirty}
      onClose={onCancel}
      onSave={() => onSave(draft)}
    >
      <Field label="所属项目 / 案件">
        <MatterSelect
          value={draft.matter_id ?? null}
          onChange={(value) => set("matter_id", value)}
          matters={matters}
        />
      </Field>
      <Field label="状态">
        <OptionSelect
          value={draft.status}
          options={TASK_STATUSES}
          onChange={(value) => set("status", value)}
        />
      </Field>
      <Field label="待办事项" span={2}>
        <Input value={draft.title ?? ""} onChange={(event) => set("title", event.target.value)} />
      </Field>
      <Field label="优先级">
        <OptionSelect
          value={draft.priority}
          options={PRIORITIES}
          onChange={(value) => set("priority", value)}
        />
      </Field>
      <Field label="责任人">
        <Input
          value={draft.responsible ?? ""}
          onChange={(event) => set("responsible", event.target.value)}
        />
      </Field>
      <Field label="配合人">
        <Input
          value={draft.collaborator ?? ""}
          onChange={(event) => set("collaborator", event.target.value)}
        />
      </Field>
      <Field label="截止时间">
        <Input
          type="date"
          value={draft.due_date ?? ""}
          onChange={(event) => set("due_date", event.target.value || null)}
        />
      </Field>
      <Field label="当前障碍" span={2}>
        <Textarea
          value={draft.blocker ?? ""}
          onChange={(event) => set("blocker", event.target.value)}
        />
      </Field>
      <Field label="下一步动作" span={2}>
        <Textarea
          value={draft.next_action ?? ""}
          onChange={(event) => set("next_action", event.target.value)}
        />
      </Field>
    </TodoDraftSheet>
  );
}

function BlockedTodoSheet({
  todo,
  onCancel,
  onSave,
}: {
  todo: Todo;
  onCancel: () => void;
  onSave: (draft: BlockDraft) => Promise<void>;
}) {
  const initial = {
    blocker: todo.blocker ?? "",
    next_follow_up_at: todo.next_follow_up_at ?? "",
    next_action: todo.next_action ?? "",
  };
  const [draft, setDraft] = useState(initial);
  const isDirty = (Object.keys(initial) as (keyof BlockDraft)[]).some(
    (key) => draft[key] !== initial[key],
  );
  const set = (key: keyof BlockDraft, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <TodoDraftSheet
      scope="todo-block"
      title={isTodoBlocked(todo) ? "编辑阻塞信息" : "标记阻塞"}
      description="记录任务暂时无法推进的原因、等待对象或下次跟进时间。"
      saveLabel="保存阻塞信息"
      isDirty={isDirty}
      onClose={onCancel}
      onSave={() => onSave(draft)}
    >
      <Field label="阻塞原因">
        <Textarea
          value={draft.blocker}
          onChange={(event) => set("blocker", event.target.value)}
          placeholder="例如：等待法院通知、当事人补材料、评估报告或银行反馈。"
        />
      </Field>
      <Field label="下次跟进时间">
        <Input
          type="date"
          value={draft.next_follow_up_at}
          onChange={(event) => set("next_follow_up_at", event.target.value)}
        />
      </Field>
      <Field label="等待对象 / 备注">
        <Textarea
          value={draft.next_action}
          onChange={(event) => set("next_action", event.target.value)}
          placeholder="例如：法院、当事人、评估机构、银行、政府专班、投资人等。"
        />
      </Field>
    </TodoDraftSheet>
  );
}

function TodoDraftSheet({
  scope,
  title,
  description,
  saveLabel = "保存",
  isDirty,
  onClose,
  onSave,
  children,
}: {
  scope: "todo-edit" | "todo-block";
  title: string;
  description: string;
  saveLabel?: string;
  isDirty: boolean;
  onClose: () => void;
  onSave: () => Promise<void>;
  children: ReactNode;
}) {
  const writing = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const sheetAttribute = "data-" + scope + "-sheet";
  const guard = useUnsavedChanges({
    isDirty,
    isPending: () => writing.current,
    onClose,
    focusScopeSelector: "[" + sheetAttribute + "]",
    getFallbackFocus: () => cancelRef.current,
  });

  const save = async () => {
    if (writing.current) return;
    writing.current = true;
    setPending(true);
    try {
      await onSave();
    } catch {
      // The mutation reports the error. Keep the form open with its current values.
    } finally {
      writing.current = false;
      setPending(false);
    }
  };

  return (
    <Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
      <SheetContent
        {...{ [sheetAttribute]: "" }}
        aria-busy={pending}
        closeDisabled={pending}
        className={cn(
          "w-full overflow-y-auto p-0",
          scope === "todo-edit" ? "sm:max-w-3xl" : "sm:max-w-xl",
        )}
        onEscapeKeyDown={(event) => {
          if (writing.current) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (writing.current) event.preventDefault();
        }}
      >
        <SheetHeader className="border-b border-border px-6 py-5 text-left">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <fieldset
          disabled={pending}
          className={cn(
            "grid min-w-0 grid-cols-1 gap-5 px-6 py-5",
            scope === "todo-edit" && "sm:grid-cols-2",
          )}
        >
          {children}
        </fieldset>
        <SheetFooter className="sticky bottom-0 border-t border-border bg-background px-6 py-4">
          <Button ref={cancelRef} variant="outline" disabled={pending} onClick={guard.requestClose}>
            取消
          </Button>
          <Button
            {...{ ["data-" + scope + "-save"]: "" }}
            disabled={pending}
            onClick={() => void save()}
          >
            {pending ? "保存中..." : saveLabel}
          </Button>
        </SheetFooter>
        <UnsavedChangesDialog scope={scope} guard={guard} />
      </SheetContent>
    </Sheet>
  );
}

function createEmptyTodo(): Partial<Todo> {
  return {
    matter_id: null,
    title: "",
    source: "",
    responsible: "",
    collaborator: "",
    priority: "中",
    due_date: todayStr(),
    blocker: "",
    next_action: "",
    status: TODO_STATUS_PENDING,
    completed_at: null,
    blocked_at: null,
    next_follow_up_at: null,
  };
}

function normalizedSearchValue(value: unknown) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim().slice(0, 100);
  return normalized || undefined;
}

function isTodoView(value: unknown): value is TodoLedgerView {
  return typeof value === "string" && TODO_VIEWS.includes(value as TodoLedgerView);
}

function isTodoSort(value: unknown): value is TodoLedgerSort {
  return typeof value === "string" && TODO_SORTS.includes(value as TodoLedgerSort);
}
