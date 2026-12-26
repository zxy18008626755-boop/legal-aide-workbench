import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CalendarDays, Pencil, ShieldAlert, UserRound } from "lucide-react";
import { ResourceCard, ResourceMeta } from "@/components/common/resource-card";
import { ConfirmDeleteButton } from "@/components/page-bits";
import { MutedDash, OptionSelect } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { RISK_LEVELS, RISK_STATUSES, todayStr, useList, type Risk } from "@/lib/db";
import { isRiskResolved, isUnresolvedHighRisk } from "@/lib/risk-status";

type RiskSearch = {
  scope?: "unresolved-high";
  focus?: string;
  new?: 1;
};

export const Route = createFileRoute("/_authenticated/risks")({
  validateSearch: (search): RiskSearch => ({
    scope: search.scope === "unresolved-high" ? "unresolved-high" : undefined,
    focus: typeof search.focus === "string" ? search.focus : undefined,
    new: Number(search.new) === 1 ? 1 : undefined,
  }),
  component: RisksPage,
});

function RiskCardList({
  rows,
  isLoading,
  matterName,
  onEdit,
  onRemove,
}: {
  rows: Risk[];
  isLoading: boolean;
  matterName: (id: string | null) => string;
  onEdit: (row: Risk) => void;
  onRemove: (id: string) => void;
}) {
  if (isLoading) {
    return (
      <div className="rounded-md border border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        正在加载风险事项...
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
        当前筛选条件下暂无风险事项。
      </div>
    );
  }

  return (
    <div data-risk-list className="grid min-w-0 gap-3 xl:grid-cols-2">
      {rows.map((risk) => {
        const highRisk = isUnresolvedHighRisk(risk);

        return (
          <ResourceCard
            key={risk.id}
            title={risk.title}
            accent={highRisk}
            eyebrow={
              <>
                <StatusPill tone={riskLevelTone(risk.level)}>{risk.level}</StatusPill>
                <StatusPill tone={riskStatusTone(risk.status)}>{risk.status}</StatusPill>
                {highRisk && (
                  <StatusPill tone="destructive">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    重点关注
                  </StatusPill>
                )}
              </>
            }
            meta={
              <>
                <ResourceMeta label="案件" value={matterName(risk.matter_id)} />
                <ResourceMeta
                  icon={<CalendarDays className="h-4 w-4" />}
                  label="识别日期"
                  value={risk.identified_date || "-"}
                />
                <ResourceMeta
                  icon={<UserRound className="h-4 w-4" />}
                  label="责任人"
                  value={risk.responsible || "-"}
                />
              </>
            }
            detail={
              <div className="space-y-1.5">
                <div>风险描述：{risk.description || "-"}</div>
                <div>影响：{risk.impact || "-"}</div>
                <div>缓解措施：{risk.mitigation || "-"}</div>
                {risk.notes && <div>备注：{risk.notes}</div>}
              </div>
            }
            actions={
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => onEdit(risk)}
                  aria-label="编辑"
                  className="text-muted-foreground"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <ConfirmDeleteButton onConfirm={() => onRemove(risk.id)} />
              </>
            }
          />
        );
      })}
    </div>
  );
}

function riskLevelTone(level: string) {
  if (level === "高") return "destructive";
  if (level === "中") return "warning";
  return "muted";
}

function riskStatusTone(status: string) {
  if (isRiskResolved(status)) return "success";
  if (status === "处置中") return "info";
  return "default";
}
function RisksPage() {
  const { scope } = Route.useSearch();
  const [view, setView] = useState<"cards" | "table">("cards");
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="risks"
      title="风险事项"
      description="跟踪案件风险、影响、责任人和缓解措施。"
      newLabel="新增风险"
      searchPlaceholder="搜索风险、责任人、措施"
      searchKeys={["title", "description", "responsible", "mitigation", "impact", "notes"]}
      dataFilter={scope === "unresolved-high" ? isUnresolvedHighRisk : undefined}
      viewControls={
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Tabs value={view} onValueChange={(value) => setView(value as "cards" | "table")}>
            <TabsList>
              <TabsTrigger value="cards">卡片</TabsTrigger>
              <TabsTrigger value="table">表格</TabsTrigger>
            </TabsList>
          </Tabs>
          {scope === "unresolved-high" && (
            <div data-risk-scope={scope} className="flex flex-wrap items-center gap-2">
              <StatusPill tone="destructive">未化解高风险</StatusPill>
              <Button asChild size="sm" variant="outline">
                <Link to="/risks" search={{}}>
                  查看全部风险
                </Link>
              </Button>
            </div>
          )}
        </div>
      }
      filters={[
        {
          key: "level",
          placeholder: "等级",
          options: ["全部", ...RISK_LEVELS],
          match: (row, value) => row.level === value,
        },
        {
          key: "status",
          placeholder: "状态",
          options: ["全部", ...RISK_STATUSES],
          match: (row, value) => row.status === value,
        },
      ]}
      columns={[
        {
          header: "所属项目 / 案件",
          className: "min-w-56",
          focus: { width: "16%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "风险事项",
          className: "min-w-72 max-w-[28rem] whitespace-pre-wrap",
          focus: { width: "24%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.title,
          render: (row) => row.title,
        },
        {
          header: "风险描述",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.description} />,
        },
        {
          header: "风险等级",
          focus: { width: "10%" },
          sortValue: (row) => row.level,
          render: (row) => (
            <StatusPill
              tone={row.level === "高" ? "destructive" : row.level === "中" ? "warning" : "muted"}
            >
              {row.level}
            </StatusPill>
          ),
        },
        {
          header: "状态",
          focus: { width: "10%" },
          sortValue: (row) => row.status,
          render: (row) => <StatusPill tone={riskStatusTone(row.status)}>{row.status}</StatusPill>,
        },
        {
          header: "识别日期",
          sortValue: (row) => row.identified_date,
          render: (row) => <MutedDash value={row.identified_date} />,
        },
        {
          header: "责任人",
          focus: { width: "10%" },
          render: (row) => <MutedDash value={row.responsible} />,
        },
        {
          header: "影响",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.impact} />,
        },
        {
          header: "缓解措施",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          focus: { width: "18%", className: "whitespace-normal break-words" },
          render: (row) => <MutedDash value={row.mitigation} />,
        },
        {
          header: "备注",
          className: "min-w-64 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.notes} />,
        },
      ]}
      renderList={
        view === "cards"
          ? ({ rows, isLoading, onEdit, onRemove }) => (
              <RiskCardList
                rows={rows}
                isLoading={isLoading}
                matterName={matterName}
                onEdit={onEdit}
                onRemove={onRemove}
              />
            )
          : undefined
      }
      emptyDraft={() => ({
        matter_id: null,
        title: "",
        description: "",
        level: "中",
        status: "待评估",
        identified_date: todayStr(),
        responsible: "",
        mitigation: "",
        impact: "",
        notes: "",
      })}
      validate={(draft) => (draft.title?.trim() ? null : "请填写风险事项")}
      formTitle={(isEdit) => (isEdit ? "编辑风险事项" : "新增风险事项")}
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
          <Field label="风险事项" span={2}>
            <Input
              value={draft.title ?? ""}
              onChange={(event) => set("title", event.target.value)}
            />
          </Field>
          <Field label="风险等级">
            <OptionSelect
              value={draft.level}
              options={RISK_LEVELS}
              onChange={(value) => set("level", value)}
            />
          </Field>
          <Field label="状态">
            <OptionSelect
              value={draft.status}
              options={RISK_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="识别日期">
            <Input
              type="date"
              value={draft.identified_date ?? ""}
              onChange={(event) => set("identified_date", event.target.value || null)}
            />
          </Field>
          <Field label="风险描述" span={2}>
            <Textarea
              value={draft.description ?? ""}
              onChange={(event) => set("description", event.target.value)}
            />
          </Field>
          <Field label="影响" span={2}>
            <Textarea
              value={draft.impact ?? ""}
              onChange={(event) => set("impact", event.target.value)}
            />
          </Field>
          <Field label="缓解措施" span={2}>
            <Textarea
              value={draft.mitigation ?? ""}
              onChange={(event) => set("mitigation", event.target.value)}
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
