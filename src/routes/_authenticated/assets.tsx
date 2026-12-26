import { createFileRoute } from "@tanstack/react-router";
import { MutedDash, OptionSelect } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ASSET_STATUSES, RISK_LEVELS, todayStr, useList } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/assets")({
  component: AssetsPage,
});

function AssetsPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="assets"
      title="资产清单"
      description="登记资产线索、权属、估值、控制状态、处置计划和风险等级。"
      newLabel="新增资产"
      searchPlaceholder="搜索资产、类型、权属、位置、处置计划"
      searchKeys={[
        "asset_name",
        "asset_type",
        "owner",
        "location",
        "control_status",
        "disposal_plan",
        "notes",
      ]}
      filters={[
        {
          key: "status",
          placeholder: "资产状态",
          options: ["全部", ...ASSET_STATUSES],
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
          focus: { width: "18%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "资产名称",
          className: "min-w-56",
          focus: { width: "22%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.asset_name,
          render: (row) => row.asset_name,
        },
        {
          header: "类型",
          focus: { width: "10%" },
          sortValue: (row) => row.asset_type,
          render: (row) => <MutedDash value={row.asset_type} />,
        },
        { header: "权属", render: (row) => <MutedDash value={row.owner} /> },
        {
          header: "估值",
          focus: { width: "14%" },
          sortValue: (row) => row.estimated_value,
          render: (row) =>
            `${row.currency ?? "CNY"} ${Number(row.estimated_value ?? 0).toFixed(2)}`,
        },
        {
          header: "状态",
          focus: { width: "12%" },
          sortValue: (row) => row.status,
          render: (row) => (
            <StatusPill tone={toneFromAssetStatus(row.status)}>{row.status}</StatusPill>
          ),
        },
        { header: "控制状态", render: (row) => <MutedDash value={row.control_status} /> },
        {
          header: "估值日期",
          sortValue: (row) => row.valuation_date,
          render: (row) => <MutedDash value={row.valuation_date} />,
        },
        {
          header: "风险",
          focus: { width: "12%" },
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
        {
          header: "处置计划",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.disposal_plan} />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        asset_name: "",
        asset_type: "",
        owner: "",
        estimated_value: 0,
        currency: "CNY",
        status: "待核查",
        location: "",
        control_status: "",
        valuation_date: todayStr(),
        disposal_plan: "",
        risk_level: "中",
        notes: "",
        attachment_link: "",
      })}
      validate={(draft) => {
        if (!draft.asset_name?.trim()) return "请填写资产名称";
        if (Number(draft.estimated_value ?? 0) < 0) return "估值不能为负数";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑资产" : "新增资产")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="资产名称">
            <Input
              value={draft.asset_name ?? ""}
              onChange={(event) => set("asset_name", event.target.value)}
            />
          </Field>
          <Field label="资产类型">
            <Input
              value={draft.asset_type ?? ""}
              onChange={(event) => set("asset_type", event.target.value)}
            />
          </Field>
          <Field label="资产状态">
            <OptionSelect
              value={draft.status}
              options={ASSET_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="权属主体">
            <Input
              value={draft.owner ?? ""}
              onChange={(event) => set("owner", event.target.value)}
            />
          </Field>
          <Field label="所在地">
            <Input
              value={draft.location ?? ""}
              onChange={(event) => set("location", event.target.value)}
            />
          </Field>
          <Field label="估值">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={draft.estimated_value ?? ""}
              onChange={(event) =>
                set(
                  "estimated_value",
                  event.target.value === "" ? null : Number(event.target.value),
                )
              }
            />
          </Field>
          <Field label="估值日期">
            <Input
              type="date"
              value={draft.valuation_date ?? ""}
              onChange={(event) => set("valuation_date", event.target.value || null)}
            />
          </Field>
          <Field label="控制状态">
            <Input
              value={draft.control_status ?? ""}
              onChange={(event) => set("control_status", event.target.value)}
            />
          </Field>
          <Field label="风险等级">
            <OptionSelect
              value={draft.risk_level}
              options={RISK_LEVELS}
              onChange={(value) => set("risk_level", value)}
            />
          </Field>
          <Field label="处置计划" span={2}>
            <Textarea
              value={draft.disposal_plan ?? ""}
              onChange={(event) => set("disposal_plan", event.target.value)}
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

function toneFromAssetStatus(status: string) {
  if (status === "已处置" || status === "已归档") return "success";
  if (status === "评估中" || status === "处置中") return "info";
  if (status === "已查封") return "warning";
  return "muted";
}
