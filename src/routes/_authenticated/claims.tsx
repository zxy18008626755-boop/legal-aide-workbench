import { createFileRoute } from "@tanstack/react-router";
import { MutedDash, OptionSelect } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CLAIM_STATUSES, RISK_LEVELS, todayStr, useList } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/claims")({
  component: ClaimsPage,
});

function ClaimsPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="claims"
      title="债权审查"
      description="登记债权申报、证据状态、审查金额、异议点和审查期限。"
      newLabel="新增债权"
      searchPlaceholder="搜索债权人、类型、审查人、异议点"
      searchKeys={["creditor_name", "claim_type", "reviewer", "objection", "notes"]}
      filters={[
        {
          key: "status",
          placeholder: "审查状态",
          options: ["全部", ...CLAIM_STATUSES],
          match: (row, value) => row.status === value,
        },
        {
          key: "risk",
          placeholder: "风险",
          options: ["全部", ...RISK_LEVELS],
          match: (row, value) => row.risk_level === value,
        },
      ]}
      columns={[
        {
          header: "所属案件",
          className: "min-w-56",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "债权人",
          className: "min-w-48",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.creditor_name,
          render: (row) => row.creditor_name,
        },
        {
          header: "类型",
          focus: { width: "10%" },
          sortValue: (row) => row.claim_type,
          render: (row) => <MutedDash value={row.claim_type} />,
        },
        {
          header: "申报金额",
          focus: { width: "13%" },
          sortValue: (row) => row.claimed_amount,
          render: (row) => formatCurrency(row.claimed_amount, row.currency),
        },
        {
          header: "确认金额",
          focus: { width: "13%" },
          sortValue: (row) => row.admitted_amount,
          render: (row) => formatCurrency(row.admitted_amount, row.currency),
        },
        {
          header: "审查期限",
          sortValue: (row) => row.review_due_date,
          render: (row) => <MutedDash value={row.review_due_date} />,
        },
        {
          header: "状态",
          focus: { width: "12%" },
          sortValue: (row) => row.status,
          render: (row) => (
            <StatusPill tone={toneFromClaimStatus(row.status)}>{row.status}</StatusPill>
          ),
        },
        {
          header: "证据状态",
          render: (row) => <MutedDash value={row.evidence_status} />,
        },
        {
          header: "风险",
          focus: { width: "10%" },
          sortValue: (row) => row.risk_level,
          render: (row) => (
            <StatusPill
              tone={
                row.risk_level === "高"
                  ? "destructive"
                  : row.risk_level === "中"
                    ? "warning"
                    : "muted"
              }
            >
              {row.risk_level}
            </StatusPill>
          ),
        },
        { header: "审查人", render: (row) => <MutedDash value={row.reviewer} /> },
        {
          header: "异议点",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.objection} />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        creditor_name: "",
        claim_type: "",
        claimed_amount: 0,
        admitted_amount: null,
        currency: "CNY",
        submitted_date: todayStr(),
        review_due_date: todayStr(),
        status: "待审查",
        evidence_status: "",
        risk_level: "中",
        reviewer: "",
        objection: "",
        notes: "",
        attachment_link: "",
      })}
      validate={(draft) => {
        if (!draft.creditor_name?.trim()) return "请填写债权人";
        if (Number(draft.claimed_amount) < 0) return "申报金额不能为负数";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑债权" : "新增债权")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="债权人">
            <Input
              value={draft.creditor_name ?? ""}
              onChange={(event) => set("creditor_name", event.target.value)}
            />
          </Field>
          <Field label="债权类型">
            <Input
              value={draft.claim_type ?? ""}
              onChange={(event) => set("claim_type", event.target.value)}
            />
          </Field>
          <Field label="审查状态">
            <OptionSelect
              value={draft.status}
              options={CLAIM_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="申报金额">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={draft.claimed_amount ?? ""}
              onChange={(event) => set("claimed_amount", Number(event.target.value || 0))}
            />
          </Field>
          <Field label="确认金额">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={draft.admitted_amount ?? ""}
              onChange={(event) =>
                set(
                  "admitted_amount",
                  event.target.value === "" ? null : Number(event.target.value),
                )
              }
            />
          </Field>
          <Field label="提交日期">
            <Input
              type="date"
              value={draft.submitted_date ?? ""}
              onChange={(event) => set("submitted_date", event.target.value || null)}
            />
          </Field>
          <Field label="审查期限">
            <Input
              type="date"
              value={draft.review_due_date ?? ""}
              onChange={(event) => set("review_due_date", event.target.value || null)}
            />
          </Field>
          <Field label="风险等级">
            <OptionSelect
              value={draft.risk_level}
              options={RISK_LEVELS}
              onChange={(value) => set("risk_level", value)}
            />
          </Field>
          <Field label="审查人">
            <Input
              value={draft.reviewer ?? ""}
              onChange={(event) => set("reviewer", event.target.value)}
            />
          </Field>
          <Field label="证据状态" span={2}>
            <Input
              value={draft.evidence_status ?? ""}
              onChange={(event) => set("evidence_status", event.target.value)}
            />
          </Field>
          <Field label="异议点" span={2}>
            <Textarea
              value={draft.objection ?? ""}
              onChange={(event) => set("objection", event.target.value)}
            />
          </Field>
          <Field label="附件链接" span={2}>
            <Input
              value={draft.attachment_link ?? ""}
              onChange={(event) => set("attachment_link", event.target.value)}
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

function toneFromClaimStatus(status: string) {
  if (status === "已确认") return "success";
  if (status === "已驳回" || status === "有异议") return "destructive";
  if (status === "审查中" || status === "部分确认") return "warning";
  return "muted";
}

function formatCurrency(value: number | null | undefined, currency: string | null | undefined) {
  return `${currency ?? "CNY"} ${Number(value ?? 0).toFixed(2)}`;
}
