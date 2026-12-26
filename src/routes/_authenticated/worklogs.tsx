import { createFileRoute } from "@tanstack/react-router";
import { BooleanSwitch, MutedDash, YesNoPill } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { todayStr, useList } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/worklogs")({
  component: WorklogsPage,
});

function WorklogsPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="work_logs"
      title="工作日志"
      description="记录每日工作内容、耗时、成果和下一步安排。"
      newLabel="新增工作日志"
      searchPlaceholder="搜索内容、经办人、参与人、成果"
      searchKeys={["work_type", "content", "handler", "participants", "output", "next_step"]}
      filters={[
        {
          key: "completion",
          placeholder: "完成状态",
          options: ["全部", "未完成", "已完成"],
          match: (row, value) => (value === "已完成" ? row.done : !row.done),
        },
        {
          key: "billable",
          placeholder: "工作量",
          options: ["全部", "可计入", "不计入"],
          match: (row, value) => (value === "可计入" ? row.billable : !row.billable),
        },
        {
          key: "scope",
          placeholder: "服务范围",
          options: ["全部", "范围内", "可能超范围"],
          match: (row, value) => (value === "可能超范围" ? row.out_of_scope : !row.out_of_scope),
        },
      ]}
      columns={[
        {
          header: "日期",
          focus: { width: "12%" },
          sortValue: (row) => row.log_date,
          render: (row) => row.log_date,
        },
        {
          header: "所属项目 / 案件",
          className: "min-w-56",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "工作类型",
          className: "min-w-32",
          focus: { width: "11%" },
          render: (row) => <MutedDash value={row.work_type} />,
        },
        {
          header: "具体内容",
          className: "min-w-80 max-w-[32rem] whitespace-pre-wrap",
          focus: { width: "22%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.content,
          render: (row) => row.content,
        },
        {
          header: "经办人",
          focus: { width: "10%" },
          render: (row) => <MutedDash value={row.handler} />,
        },
        {
          header: "参与人",
          className: "min-w-36",
          render: (row) => <MutedDash value={row.participants} />,
        },
        {
          header: "耗时",
          focus: { width: "8%" },
          sortValue: (row) => row.hours,
          render: (row) => <MutedDash value={row.hours == null ? null : `${row.hours} 小时`} />,
        },
        {
          header: "形成成果",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.output} />,
        },
        {
          header: "下一步",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.next_step} />,
        },
        {
          header: "完成",
          focus: { width: "10%" },
          sortValue: (row) => (row.done ? 1 : 0),
          render: (row) => <YesNoPill value={row.done} yes="已完成" no="未完成" />,
        },
        {
          header: "计入工作量",
          render: (row) => <YesNoPill value={row.billable} yes="可计入" no="不计入" />,
        },
        {
          header: "服务范围",
          render: (row) => <YesNoPill value={row.out_of_scope} yes="可能超范围" no="范围内" />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        log_date: todayStr(),
        work_type: "",
        content: "",
        handler: "",
        participants: "",
        hours: 0,
        output: "",
        next_step: "",
        done: false,
        billable: true,
        out_of_scope: false,
      })}
      validate={(draft) => {
        if (!draft.log_date) return "请选择日志日期";
        if (!draft.content?.trim()) return "请填写具体工作内容";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑工作日志" : "新增工作日志")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属项目 / 案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="日期">
            <Input
              type="date"
              value={draft.log_date ?? ""}
              onChange={(event) => set("log_date", event.target.value)}
            />
          </Field>
          <Field label="工作类型">
            <Input
              value={draft.work_type ?? ""}
              onChange={(event) => set("work_type", event.target.value)}
            />
          </Field>
          <Field label="经办人">
            <Input
              value={draft.handler ?? ""}
              onChange={(event) => set("handler", event.target.value)}
            />
          </Field>
          <Field label="参与人">
            <Input
              value={draft.participants ?? ""}
              onChange={(event) => set("participants", event.target.value)}
            />
          </Field>
          <Field label="耗时">
            <Input
              type="number"
              min="0"
              step="0.25"
              value={draft.hours ?? ""}
              onChange={(event) =>
                set("hours", event.target.value === "" ? null : Number(event.target.value))
              }
            />
          </Field>
          <Field label="具体内容" span={2}>
            <Textarea
              value={draft.content ?? ""}
              onChange={(event) => set("content", event.target.value)}
            />
          </Field>
          <Field label="形成成果" span={2}>
            <Textarea
              value={draft.output ?? ""}
              onChange={(event) => set("output", event.target.value)}
            />
          </Field>
          <Field label="下一步" span={2}>
            <Textarea
              value={draft.next_step ?? ""}
              onChange={(event) => set("next_step", event.target.value)}
            />
          </Field>
          <Field label="是否完成">
            <BooleanSwitch
              checked={draft.done}
              onChange={(checked) => set("done", checked)}
              label="已完成"
            />
          </Field>
          <Field label="是否计入工作量">
            <BooleanSwitch
              checked={draft.billable}
              onChange={(checked) => set("billable", checked)}
              label="可计入工作量"
            />
          </Field>
          <Field label="是否可能超出服务范围">
            <BooleanSwitch
              checked={draft.out_of_scope}
              onChange={(checked) => set("out_of_scope", checked)}
              label="可能超出服务范围"
            />
          </Field>
        </>
      )}
    />
  );
}
