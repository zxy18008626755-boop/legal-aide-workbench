import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  CheckSquare,
  Clock3,
  FileText,
  Pencil,
  ShieldAlert,
  Star,
  UserRound,
} from "lucide-react";
import { ResourceCard, ResourceMeta } from "@/components/common/resource-card";
import { ConfirmDeleteButton } from "@/components/page-bits";
import {
  BooleanSwitch,
  MutedDash,
  OptionSelect,
  YesNoPill,
} from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  addDays,
  DEADLINE_STATUSES,
  deadlineBucket,
  RISK_LEVELS,
  todayStr,
  useList,
  useUpsert,
  type Deadline,
  type Todo,
} from "@/lib/db";
import { isTodoActionable, isTodoBlocked } from "@/lib/todo-status";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/deadlines")({
  component: DeadlinesPage,
});

type DeadlineHomePinButtonProps = {
  deadline: Deadline;
  pending: boolean;
  onToggle: (deadline: Deadline) => void;
};

function DeadlineHomePinButton({ deadline, pending, onToggle }: DeadlineHomePinButtonProps) {
  const completed = deadline.status === "已完成";
  const pinned = deadline.pinned_to_home;
  const label = completed ? "已完成期限不能置顶" : pinned ? "取消首页置顶" : "置顶到首页";

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      disabled={completed || pending}
      onClick={() => onToggle(deadline)}
      aria-label={label}
      title={completed ? "已完成期限不能置顶" : label}
      data-deadline-home-pin={deadline.id}
      data-deadline-home-pin-state={pinned ? "pinned" : "unpinned"}
      className={cn(
        "min-h-[45px] min-w-[45px] shrink-0",
        pinned ? "text-amber-600 hover:text-amber-700" : "text-muted-foreground",
      )}
    >
      <Star className={cn("h-4 w-4", pinned && "fill-current")} />
    </Button>
  );
}

function DeadlinesPage() {
  const [view, setView] = useState<"cards" | "table">("cards");
  const matters = useList("matters").data ?? [];
  const todos = useList("todos").data ?? [];
  const pinDeadline = useUpsert("deadlines", {
    getSuccessMessage: (record) => (record.pinned_to_home ? "已置顶到首页。" : "已取消首页置顶。"),
    refetchOnError: true,
  });
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";
  const toggleHomePin = (deadline: Deadline) => {
    if (deadline.status === "已完成") return;
    pinDeadline.mutate({
      id: deadline.id,
      pinned_to_home: !deadline.pinned_to_home,
    });
  };

  return (
    <ResourcePage
      table="deadlines"
      title="法律时限"
      description="跟踪起算依据、截止日期、提醒日期和律师确认状态。"
      newLabel="新增法律时限"
      searchPlaceholder="搜索时限事项、依据、责任人"
      searchKeys={["matter_text", "basis", "responsible", "ref_doc"]}
      summary={() => <TaskDeadlineSyncPanel todos={todos} matterName={matterName} />}
      viewControls={
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Tabs value={view} onValueChange={(value) => setView(value as "cards" | "table")}>
            <TabsList>
              <TabsTrigger value="cards">卡片</TabsTrigger>
              <TabsTrigger value="table">表格</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button asChild variant="outline" size="sm">
            <Link to="/schedule" search={{ kind: "deadline" }}>
              <CalendarDays />
              日程视图
            </Link>
          </Button>
        </div>
      }
      filters={[
        {
          key: "status",
          placeholder: "状态",
          options: ["全部", ...DEADLINE_STATUSES],
          match: (row, value) => row.status === value,
        },
        {
          key: "risk",
          placeholder: "风险",
          options: ["全部", ...RISK_LEVELS],
          match: (row, value) => row.risk === value,
        },
        {
          key: "confirmed",
          placeholder: "确认",
          options: ["全部", "已确认", "未确认"],
          match: (row, value) => (value === "已确认" ? row.confirmed : !row.confirmed),
        },
      ]}
      columns={[
        {
          header: "所属项目 / 案件",
          className: "min-w-56",
          focus: { width: "14%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "时限事项",
          className: "min-w-72 max-w-[28rem] whitespace-pre-wrap",
          focus: { width: "22%", className: "whitespace-normal break-words" },
          render: (row) => row.matter_text,
        },
        {
          header: "起算依据",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.basis} />,
        },
        {
          header: "起算日期",
          sortValue: (row) => row.start_date,
          render: (row) => <MutedDash value={row.start_date} />,
        },
        {
          header: "期限天数",
          sortValue: (row) => row.days,
          render: (row) => <MutedDash value={row.days} />,
        },
        {
          header: "截止日期",
          focus: { width: "12%" },
          sortValue: (row) => row.due_date,
          render: (row) => <MutedDash value={row.due_date} />,
        },
        {
          header: "距离截止",
          focus: { width: "14%" },
          sortValue: (row) => deadlineBucket(row).days ?? Number.POSITIVE_INFINITY,
          render: (row) => {
            const bucket = deadlineBucket(row);
            return (
              <div className="flex min-w-40 flex-wrap gap-1">
                <StatusPill tone={bucket.tone}>{bucket.label}</StatusPill>
                {bucket.bucketLabel !== bucket.label && (
                  <StatusPill tone={bucket.tone}>{bucket.bucketLabel}</StatusPill>
                )}
              </div>
            );
          },
        },
        {
          header: "提醒日期",
          sortValue: (row) => row.remind_date,
          render: (row) => <MutedDash value={row.remind_date} />,
        },
        { header: "责任人", render: (row) => <MutedDash value={row.responsible} /> },
        {
          header: "依据文件",
          className: "min-w-64 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.ref_doc} />,
        },
        {
          header: "状态",
          focus: { width: "10%" },
          sortValue: (row) => row.status,
          render: (row) => (
            <div className="flex min-w-0 flex-wrap gap-1">
              <StatusPill tone={row.status === "已完成" ? "success" : "default"}>
                {row.status}
              </StatusPill>
              {row.pinned_to_home ? (
                <span data-deadline-home-pin-badge={row.id}>
                  <StatusPill tone="warning">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    首页置顶
                  </StatusPill>
                </span>
              ) : null}
            </div>
          ),
        },
        {
          header: "风险等级",
          focus: { width: "8%" },
          sortValue: (row) => row.risk,
          render: (row) => (
            <StatusPill
              tone={row.risk === "高" ? "destructive" : row.risk === "中" ? "warning" : "muted"}
            >
              {row.risk}
            </StatusPill>
          ),
        },
        {
          header: "律师确认",
          focus: { width: "8%" },
          render: (row) =>
            row.confirmed ? (
              <YesNoPill value yes="已确认" />
            ) : (
              <StatusPill tone="warning">待律师确认</StatusPill>
            ),
        },
      ]}
      rowActions={(deadline) => (
        <DeadlineHomePinButton
          deadline={deadline}
          pending={pinDeadline.isPending && pinDeadline.variables?.id === deadline.id}
          onToggle={toggleHomePin}
        />
      )}
      renderList={
        view === "cards"
          ? ({ rows, isLoading, onEdit, onRemove }) => (
              <DeadlineCardList
                rows={rows}
                isLoading={isLoading}
                matterName={matterName}
                onEdit={onEdit}
                onRemove={onRemove}
                onTogglePin={toggleHomePin}
                pinningId={pinDeadline.isPending ? pinDeadline.variables?.id : undefined}
              />
            )
          : undefined
      }
      getSaveSuccessMessage={(draft) =>
        draft.status === "已完成" && draft.pinned_to_home ? "已完成并取消首页置顶。" : "保存成功"
      }
      refetchOnSaveError
      emptyDraft={() => ({
        matter_id: null,
        matter_text: "",
        basis: "",
        start_date: todayStr(),
        days: 0,
        due_date: todayStr(),
        remind_date: null,
        responsible: "",
        status: "待处理",
        risk: "中",
        ref_doc: "",
        confirmed: false,
        pinned_to_home: false,
      })}
      validate={(draft) => {
        if (!draft.matter_text?.trim()) return "请填写时限事项";
        if (!draft.due_date) return "请选择截止日期";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑法律时限" : "新增法律时限")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属项目 / 案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="责任人">
            <Input
              value={draft.responsible ?? ""}
              onChange={(event) => set("responsible", event.target.value)}
            />
          </Field>
          <Field label="时限事项" span={2}>
            <Input
              value={draft.matter_text ?? ""}
              onChange={(event) => set("matter_text", event.target.value)}
            />
          </Field>
          <Field label="起算依据" span={2}>
            <Textarea
              value={draft.basis ?? ""}
              onChange={(event) => set("basis", event.target.value)}
            />
          </Field>
          <Field label="起算日期">
            <Input
              type="date"
              value={draft.start_date ?? ""}
              onChange={(event) => {
                const value = event.target.value || null;
                set("start_date", value);
                if (value && draft.days !== null && draft.days !== undefined)
                  set("due_date", addDays(value, Number(draft.days)));
              }}
            />
          </Field>
          <Field label="期限天数">
            <Input
              type="number"
              min="0"
              value={draft.days ?? ""}
              onChange={(event) => {
                const value = event.target.value === "" ? null : Number(event.target.value);
                set("days", value);
                if (draft.start_date && value !== null)
                  set("due_date", addDays(draft.start_date, value));
              }}
            />
          </Field>
          <Field label="截止日期">
            <Input
              type="date"
              value={draft.due_date ?? ""}
              onChange={(event) => set("due_date", event.target.value)}
            />
          </Field>
          <Field label="提醒日期">
            <Input
              type="date"
              value={draft.remind_date ?? ""}
              onChange={(event) => set("remind_date", event.target.value || null)}
            />
          </Field>
          <Field label="状态">
            <OptionSelect
              value={draft.status}
              options={DEADLINE_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="风险等级">
            <OptionSelect
              value={draft.risk}
              options={RISK_LEVELS}
              onChange={(value) => set("risk", value)}
            />
          </Field>
          <Field label="关联文书 / 来源" span={2}>
            <Input
              value={draft.ref_doc ?? ""}
              onChange={(event) => set("ref_doc", event.target.value)}
            />
          </Field>
          <Field label="律师确认">
            <BooleanSwitch
              checked={draft.confirmed}
              onChange={(checked) => set("confirmed", checked)}
              label="律师已确认"
            />
          </Field>
        </>
      )}
    />
  );
}

function DeadlineCardList({
  rows,
  isLoading,
  matterName,
  onEdit,
  onRemove,
  onTogglePin,
  pinningId,
}: {
  rows: Deadline[];
  isLoading: boolean;
  matterName: (id: string | null) => string;
  onEdit: (row: Deadline) => void;
  onRemove: (id: string) => void;
  onTogglePin: (row: Deadline) => void;
  pinningId?: string;
}) {
  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        正在加载时限...
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        当前筛选条件下暂无法律时限。
      </div>
    );
  }

  return (
    <div className="grid min-w-0 gap-3 xl:grid-cols-2">
      {rows.map((deadline) => {
        const bucket = deadlineBucket(deadline);
        const urgent = bucket.days !== null && bucket.days <= 3 && deadline.status !== "已完成";

        return (
          <ResourceCard
            key={deadline.id}
            title={deadline.matter_text}
            accent={urgent}
            eyebrow={
              <>
                <StatusPill tone={bucket.tone}>{bucket.label}</StatusPill>
                {bucket.bucketLabel !== bucket.label && (
                  <StatusPill tone={bucket.tone}>{bucket.bucketLabel}</StatusPill>
                )}
                <StatusPill tone={deadlineStatusTone(deadline.status)}>
                  {deadline.status}
                </StatusPill>
                <StatusPill tone={deadlineRiskTone(deadline.risk)}>{deadline.risk}</StatusPill>
              </>
            }
            meta={
              <>
                <ResourceMeta
                  icon={<FileText className="h-4 w-4" />}
                  label="案件"
                  value={matterName(deadline.matter_id)}
                />
                <ResourceMeta
                  icon={<CalendarDays className="h-4 w-4" />}
                  label="截止"
                  value={deadline.due_date}
                />
                <ResourceMeta
                  icon={<Clock3 className="h-4 w-4" />}
                  label="起算"
                  value={deadline.start_date || "-"}
                />
                <ResourceMeta
                  icon={<UserRound className="h-4 w-4" />}
                  label="责任人"
                  value={deadline.responsible || "-"}
                />
              </>
            }
            detail={
              <div className="space-y-1.5">
                <div>起算依据：{deadline.basis || "-"}</div>
                <div>依据文件：{deadline.ref_doc || "-"}</div>
                <div>
                  提醒日期：{deadline.remind_date || "-"} / 期限天数：{deadline.days ?? "-"}
                </div>
              </div>
            }
            tags={
              <>
                {deadline.confirmed ? (
                  <StatusPill tone="success">律师已确认</StatusPill>
                ) : (
                  <StatusPill tone="warning">待律师确认</StatusPill>
                )}
                {deadline.pinned_to_home ? (
                  <span data-deadline-home-pin-badge={deadline.id}>
                    <StatusPill tone="warning">
                      <Star className="h-3.5 w-3.5 fill-current" />
                      首页置顶
                    </StatusPill>
                  </span>
                ) : null}
                {urgent && (
                  <StatusPill tone="destructive">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    优先处理
                  </StatusPill>
                )}
              </>
            }
            actions={
              <>
                <DeadlineHomePinButton
                  deadline={deadline}
                  pending={pinningId === deadline.id}
                  onToggle={onTogglePin}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => onEdit(deadline)}
                  aria-label="编辑"
                  className="text-muted-foreground"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <ConfirmDeleteButton onConfirm={() => onRemove(deadline.id)} />
              </>
            }
          />
        );
      })}
    </div>
  );
}

function deadlineStatusTone(status: string) {
  if (status === "已完成") return "success";
  if (status === "待处理") return "warning";
  return "default";
}

function deadlineRiskTone(risk: string) {
  if (risk === "高") return "destructive";
  if (risk === "中") return "warning";
  return "muted";
}
function TaskDeadlineSyncPanel({
  todos,
  matterName,
}: {
  todos: Todo[];
  matterName: (id: string | null) => string;
}) {
  const actionableDueTodos = todos
    .filter((todo) => isTodoActionable(todo) && todo.due_date)
    .sort((left, right) => String(left.due_date).localeCompare(String(right.due_date)))
    .slice(0, 5);
  const blockedTodos = todos
    .filter(isTodoBlocked)
    .sort((left, right) =>
      String(left.next_follow_up_at ?? left.due_date ?? "").localeCompare(
        String(right.next_follow_up_at ?? right.due_date ?? ""),
      ),
    )
    .slice(0, 5);

  return (
    <div className="mb-4 grid gap-3 xl:grid-cols-2">
      <div className="rounded-md border border-border bg-card p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <CheckSquare className="h-4 w-4 text-primary" />
            任务时限联动
          </div>
          <Link to="/todos" className="text-xs font-medium text-primary hover:underline">
            查看任务清单
          </Link>
        </div>
        <div className="space-y-2">
          {actionableDueTodos.map((todo) => (
            <TaskDeadlineItem
              key={todo.id}
              title={todo.title}
              detail={`${matterName(todo.matter_id)} / 截止 ${todo.due_date}`}
              status={todo.status}
            />
          ))}
          {actionableDueTodos.length === 0 && (
            <div className="rounded-md border border-dashed border-border bg-muted/20 p-3 text-sm text-muted-foreground">
              暂无可推进的任务时限。
            </div>
          )}
        </div>
      </div>

      <div className="rounded-md border border-amber-200 bg-amber-50/45 p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900">
          <AlertTriangle className="h-4 w-4" />
          阻塞中任务
        </div>
        <div className="space-y-2">
          {blockedTodos.map((todo) => (
            <TaskDeadlineItem
              key={todo.id}
              title={todo.title}
              detail={`${matterName(todo.matter_id)} / 跟进 ${
                todo.next_follow_up_at || todo.due_date || "待定"
              }`}
              status="阻塞中"
              muted
            />
          ))}
          {blockedTodos.length === 0 && (
            <div className="rounded-md border border-dashed border-amber-200 bg-background/55 p-3 text-sm text-muted-foreground">
              暂无阻塞中任务。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TaskDeadlineItem({
  title,
  detail,
  status,
  muted = false,
}: {
  title: string;
  detail: string;
  status: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-md border border-border bg-background/75 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="break-words text-sm font-medium leading-6 text-foreground">{title}</div>
          <div className="text-xs leading-5 text-muted-foreground">{detail}</div>
        </div>
        <StatusPill tone={muted ? "warning" : "info"}>{status}</StatusPill>
      </div>
    </div>
  );
}
