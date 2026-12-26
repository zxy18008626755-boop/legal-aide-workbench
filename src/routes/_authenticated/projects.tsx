import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BriefcaseBusiness, Building2, CalendarDays, Pencil, UserRound } from "lucide-react";
import { ConfirmDeleteButton, EmptyState } from "@/components/page-bits";
import { MutedDash, OptionSelect } from "@/components/resource-form-controls";
import { Field, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { MATTER_STATUSES, MATTER_TYPES, todayStr, type Matter } from "@/lib/db";
import { getStageOptions } from "@/lib/case-flow";

export const Route = createFileRoute("/_authenticated/projects")({
  component: ProjectsPage,
});

function ProjectsPage() {
  const [view, setView] = useState<"cards" | "table">("cards");

  return (
    <ResourcePage
      table="matters"
      title="项目 / 案件管理"
      description="统一管理案件、顾问项目和专项服务的基础台账。"
      newLabel="新增项目 / 案件"
      searchPlaceholder="搜索名称、客户、案号、负责人"
      searchKeys={["name", "client", "opponent", "case_number", "stage", "owner", "notes"]}
      viewControls={
        <Tabs
          value={view}
          onValueChange={(value) => setView(value as "cards" | "table")}
          className="mb-4"
        >
          <TabsList>
            <TabsTrigger value="cards">卡片</TabsTrigger>
            <TabsTrigger value="table">表格</TabsTrigger>
          </TabsList>
        </Tabs>
      }
      filters={[
        {
          key: "type",
          placeholder: "案件类型",
          options: ["全部", ...MATTER_TYPES],
          match: (row, value) => row.type === value,
        },
        {
          key: "status",
          placeholder: "状态",
          options: ["全部", ...MATTER_STATUSES],
          match: (row, value) => row.status === value,
        },
      ]}
      columns={[
        {
          header: "名称",
          className: "min-w-64",
          focus: { width: "22%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.name,
          render: (row) => <div className="font-medium leading-6">{row.name}</div>,
        },
        {
          header: "类型",
          focus: { width: "12%" },
          sortValue: (row) => row.type,
          render: (row) => <StatusPill tone="info">{row.type}</StatusPill>,
        },
        {
          header: "客户 / 委托人",
          className: "min-w-40",
          focus: { width: "18%", className: "whitespace-normal break-words" },
          render: (row) => <MutedDash value={row.client} />,
        },
        {
          header: "对方主体",
          className: "min-w-40",
          render: (row) => <MutedDash value={row.opponent} />,
        },
        {
          header: "案号",
          className: "min-w-40",
          render: (row) => <MutedDash value={row.case_number} />,
        },
        {
          header: "当前阶段",
          className: "min-w-44",
          focus: { width: "14%" },
          render: (row) => <MutedDash value={row.stage} />,
        },
        {
          header: "负责人",
          focus: { width: "10%" },
          render: (row) => <MutedDash value={row.owner} />,
        },
        {
          header: "状态",
          focus: { width: "12%" },
          sortValue: (row) => row.status,
          render: (row) => (
            <StatusPill
              tone={
                row.status === "进行中" ? "success" : row.status === "暂停" ? "warning" : "muted"
              }
            >
              {row.status}
            </StatusPill>
          ),
        },
        {
          header: "开始日期",
          sortValue: (row) => row.start_date,
          render: (row) => <MutedDash value={row.start_date} />,
        },
        {
          header: "备注",
          className: "max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.notes} />,
        },
      ]}
      renderList={
        view === "cards"
          ? ({ rows, isLoading, onEdit, onRemove }) => (
              <ProjectCardList
                rows={rows}
                isLoading={isLoading}
                onEdit={onEdit}
                onRemove={onRemove}
              />
            )
          : undefined
      }
      emptyDraft={() => ({
        name: "",
        type: "其他",
        client: "",
        opponent: "",
        authority: "",
        case_number: "",
        stage: "",
        owner: "",
        assistants: "",
        start_date: todayStr(),
        status: "进行中",
        notes: "",
      })}
      validate={(draft) => (draft.name?.trim() ? null : "请填写项目 / 案件名称")}
      formTitle={(isEdit) => (isEdit ? "编辑项目 / 案件" : "新增项目 / 案件")}
      renderForm={(draft, set) => (
        <>
          <Field label="名称" span={2}>
            <Input value={draft.name ?? ""} onChange={(event) => set("name", event.target.value)} />
          </Field>
          <Field label="案件类型">
            <OptionSelect
              value={draft.type}
              options={MATTER_TYPES}
              onChange={(value) => set("type", value)}
            />
          </Field>
          <Field label="状态">
            <OptionSelect
              value={draft.status}
              options={MATTER_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="客户 / 委托人">
            <Input
              value={draft.client ?? ""}
              onChange={(event) => set("client", event.target.value)}
            />
          </Field>
          <Field label="对方主体">
            <Input
              value={draft.opponent ?? ""}
              onChange={(event) => set("opponent", event.target.value)}
            />
          </Field>
          <Field label="案号">
            <Input
              value={draft.case_number ?? ""}
              onChange={(event) => set("case_number", event.target.value)}
            />
          </Field>
          <Field label="受理机关 / 机构">
            <Input
              value={draft.authority ?? ""}
              onChange={(event) => set("authority", event.target.value)}
            />
          </Field>
          <Field label="当前阶段">
            {getStageOptions(draft.type).length > 0 ? (
              <OptionSelect
                value={draft.stage || "待选择"}
                options={["待选择", ...getStageOptions(draft.type)]}
                onChange={(value) => set("stage", value === "待选择" ? "" : value)}
              />
            ) : (
              <Input
                value={draft.stage ?? ""}
                onChange={(event) => set("stage", event.target.value)}
              />
            )}
          </Field>
          <Field label="负责人">
            <Input
              value={draft.owner ?? ""}
              onChange={(event) => set("owner", event.target.value)}
            />
          </Field>
          <Field label="协办人">
            <Input
              value={draft.assistants ?? ""}
              onChange={(event) => set("assistants", event.target.value)}
            />
          </Field>
          <Field label="开始日期">
            <Input
              type="date"
              value={draft.start_date ?? ""}
              onChange={(event) => set("start_date", event.target.value || null)}
            />
          </Field>
          <Field label="备注" span={2}>
            <Textarea
              value={draft.notes ?? ""}
              onChange={(event) => set("notes", event.target.value)}
            />
          </Field>
        </>
      )}
    />
  );
}

function ProjectCardList({
  rows,
  isLoading,
  onEdit,
  onRemove,
}: {
  rows: Matter[];
  isLoading: boolean;
  onEdit: (row: Matter) => void;
  onRemove: (id: string) => void;
}) {
  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        正在加载案件...
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title="暂无案件" description="当前筛选条件下没有匹配的案件或项目。" />;
  }

  return (
    <div className="grid min-w-0 gap-3 xl:grid-cols-2">
      {rows.map((matter) => (
        <article
          key={matter.id}
          className="min-w-0 rounded-md border border-border bg-card p-4 shadow-sm transition-colors hover:border-primary/25"
        >
          <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <StatusPill tone="info">{matter.type}</StatusPill>
                <StatusPill tone={matterStatusTone(matter.status)}>{matter.status}</StatusPill>
              </div>
              <h2 className="break-words text-base font-semibold leading-7 text-foreground">
                {matter.name}
              </h2>
              <div className="mt-3 grid min-w-0 gap-2 text-sm sm:grid-cols-2">
                <ProjectMeta
                  icon={<UserRound className="h-4 w-4" />}
                  label="负责人"
                  value={matter.owner}
                />
                <ProjectMeta
                  icon={<CalendarDays className="h-4 w-4" />}
                  label="开始日期"
                  value={matter.start_date}
                />
                <ProjectMeta
                  icon={<Building2 className="h-4 w-4" />}
                  label="机构"
                  value={matter.authority}
                />
                <ProjectMeta
                  icon={<BriefcaseBusiness className="h-4 w-4" />}
                  label="案号"
                  value={matter.case_number}
                />
              </div>
              <div className="mt-3 grid min-w-0 gap-2 text-sm">
                <ProjectDetail label="当前阶段">{matter.stage || "-"}</ProjectDetail>
                {(matter.client || matter.opponent) && (
                  <ProjectDetail label="主体">
                    委托人：{matter.client || "-"}；对方：{matter.opponent || "-"}
                  </ProjectDetail>
                )}
                {matter.notes && <ProjectDetail label="备注">{matter.notes}</ProjectDetail>}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
              <Button asChild size="sm" variant="outline">
                <Link to="/case-overview" search={{ matterId: matter.id }}>
                  <BriefcaseBusiness className="h-4 w-4" />
                  工作台
                </Link>
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => onEdit(matter)}
                aria-label="编辑"
                className="text-muted-foreground"
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <ConfirmDeleteButton onConfirm={() => onRemove(matter.id)} />
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function ProjectMeta({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2">
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-sm text-foreground">{value || "-"}</span>
    </div>
  );
}

function ProjectDetail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-border/70 bg-muted/20 px-3 py-2">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="whitespace-pre-wrap break-words text-sm text-foreground">{children}</div>
    </div>
  );
}

function matterStatusTone(status: string) {
  if (status === "进行中") return "success";
  if (status === "暂停") return "warning";
  return "muted";
}
