import { createFileRoute } from "@tanstack/react-router";
import {
  BooleanSwitch,
  MutedDash,
  OptionSelect,
  YesNoPill,
} from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EXPENSE_STATUSES, todayStr, useList } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/expenses")({
  component: ExpensesPage,
});

function ExpensesPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="expenses"
      title="费用报销"
      description="登记办案费用、票据链接、付款方式和报销状态。"
      newLabel="新增费用"
      searchPlaceholder="搜索费用说明、类别、付款人"
      searchKeys={["description", "category", "payer", "payment_method", "notes"]}
      filters={[
        {
          key: "status",
          placeholder: "状态",
          options: ["全部", ...EXPENSE_STATUSES],
          match: (row, value) => row.status === value,
        },
        {
          key: "reimbursable",
          placeholder: "报销",
          options: ["全部", "可报销", "不可报销"],
          match: (row, value) => (value === "可报销" ? row.reimbursable : !row.reimbursable),
        },
      ]}
      columns={[
        {
          header: "所属项目 / 案件",
          className: "min-w-56",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "费用日期",
          focus: { width: "12%" },
          sortValue: (row) => row.expense_date,
          render: (row) => row.expense_date,
        },
        {
          header: "类别",
          className: "min-w-32",
          focus: { width: "10%" },
          render: (row) => <MutedDash value={row.category} />,
        },
        {
          header: "费用说明",
          className: "min-w-72 max-w-[28rem] whitespace-pre-wrap",
          focus: { width: "25%", className: "whitespace-normal break-words" },
          render: (row) => row.description,
        },
        {
          header: "金额",
          className: "min-w-32",
          focus: { width: "13%" },
          sortValue: (row) => row.amount,
          render: (row) => `${row.currency ?? "CNY"} ${Number(row.amount ?? 0).toFixed(2)}`,
        },
        {
          header: "付款方式",
          className: "min-w-32",
          render: (row) => <MutedDash value={row.payment_method} />,
        },
        { header: "付款人", render: (row) => <MutedDash value={row.payer} /> },
        {
          header: "可报销",
          render: (row) => <YesNoPill value={row.reimbursable} yes="可报销" no="不可报销" />,
        },
        {
          header: "状态",
          focus: { width: "13%" },
          sortValue: (row) => row.status,
          render: (row) => (
            <StatusPill tone={row.status === "已报销" ? "success" : "default"}>
              {row.status}
            </StatusPill>
          ),
        },
        {
          header: "票据链接",
          className: "max-w-80 truncate",
          render: (row) =>
            row.receipt_link ? (
              <a
                className="text-primary underline-offset-4 hover:underline"
                href={row.receipt_link}
                target="_blank"
                rel="noreferrer"
              >
                {row.receipt_link}
              </a>
            ) : (
              <MutedDash value={row.receipt_link} />
            ),
        },
        {
          header: "备注",
          className: "min-w-64 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.notes} />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        expense_date: todayStr(),
        category: "",
        description: "",
        amount: 0,
        currency: "CNY",
        payment_method: "",
        payer: "",
        reimbursable: true,
        status: "待提交",
        receipt_link: "",
        notes: "",
      })}
      validate={(draft) => {
        if (!draft.expense_date) return "请选择费用日期";
        if (!draft.description?.trim()) return "请填写费用说明";
        if (Number(draft.amount) < 0) return "金额不能为负数";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑费用报销" : "新增费用报销")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属项目 / 案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="费用日期">
            <Input
              type="date"
              value={draft.expense_date ?? ""}
              onChange={(event) => set("expense_date", event.target.value)}
            />
          </Field>
          <Field label="类别">
            <Input
              value={draft.category ?? ""}
              onChange={(event) => set("category", event.target.value)}
            />
          </Field>
          <Field label="状态">
            <OptionSelect
              value={draft.status}
              options={EXPENSE_STATUSES}
              onChange={(value) => set("status", value)}
            />
          </Field>
          <Field label="费用说明" span={2}>
            <Input
              value={draft.description ?? ""}
              onChange={(event) => set("description", event.target.value)}
            />
          </Field>
          <Field label="金额">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={draft.amount ?? ""}
              onChange={(event) =>
                set("amount", event.target.value === "" ? 0 : Number(event.target.value))
              }
            />
          </Field>
          <Field label="币种">
            <Input
              value={draft.currency ?? ""}
              onChange={(event) => set("currency", event.target.value)}
            />
          </Field>
          <Field label="付款方式">
            <Input
              value={draft.payment_method ?? ""}
              onChange={(event) => set("payment_method", event.target.value)}
            />
          </Field>
          <Field label="付款人">
            <Input
              value={draft.payer ?? ""}
              onChange={(event) => set("payer", event.target.value)}
            />
          </Field>
          <Field label="是否可报销">
            <BooleanSwitch
              checked={draft.reimbursable}
              onChange={(checked) => set("reimbursable", checked)}
              label="可报销"
            />
          </Field>
          <Field label="票据链接" span={2}>
            <Input
              value={draft.receipt_link ?? ""}
              onChange={(event) => set("receipt_link", event.target.value)}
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
