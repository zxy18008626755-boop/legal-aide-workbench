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
import { NOTICE_STATUSES, todayStr, useList } from "@/lib/db";

export const Route = createFileRoute("/_authenticated/notices")({
  component: NoticesPage,
});

function NoticesPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="notices"
      title="通知送达"
      description="跟踪通知、公告、函件、送达状态和后续跟进。"
      newLabel="新增通知"
      searchPlaceholder="搜索通知类型、接收人、内容、跟进事项"
      searchKeys={["notice_type", "recipient", "channel", "content", "follow_up"]}
      filters={[
        {
          key: "status",
          placeholder: "送达状态",
          options: ["全部", ...NOTICE_STATUSES],
          match: (row, value) => row.delivery_status === value,
        },
        {
          key: "ai",
          placeholder: "AI",
          options: ["全部", "AI 生成", "人工记录"],
          match: (row, value) => (value === "AI 生成" ? row.ai_generated : !row.ai_generated),
        },
      ]}
      columns={[
        {
          header: "所属案件",
          className: "min-w-56",
          focus: { width: "16%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "通知日期",
          focus: { width: "12%" },
          sortValue: (row) => row.notice_date,
          render: (row) => row.notice_date,
        },
        {
          header: "类型",
          focus: { width: "12%" },
          sortValue: (row) => row.notice_type,
          render: (row) => <MutedDash value={row.notice_type} />,
        },
        {
          header: "接收人",
          className: "min-w-40",
          focus: { width: "16%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.recipient,
          render: (row) => row.recipient,
        },
        { header: "渠道", render: (row) => <MutedDash value={row.channel} /> },
        {
          header: "送达状态",
          focus: { width: "14%" },
          sortValue: (row) => row.delivery_status,
          render: (row) => (
            <StatusPill tone={toneFromNoticeStatus(row.delivery_status)}>
              {row.delivery_status}
            </StatusPill>
          ),
        },
        {
          header: "跟进期限",
          focus: { width: "18%" },
          sortValue: (row) => row.deadline_date,
          render: (row) => <MutedDash value={row.deadline_date} />,
        },
        {
          header: "内容摘要",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.content} />,
        },
        {
          header: "AI",
          sortValue: (row) => (row.ai_generated ? 1 : 0),
          render: (row) => <YesNoPill value={row.ai_generated} yes="AI 生成" no="人工记录" />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        notice_date: todayStr(),
        notice_type: "",
        recipient: "",
        channel: "",
        delivery_status: "待发送",
        deadline_date: null,
        related_stage_code: "",
        related_document_id: "",
        content: "",
        follow_up: "",
        attachment_link: "",
        ai_generated: false,
      })}
      validate={(draft) => {
        if (!draft.notice_date) return "请选择通知日期";
        if (!draft.recipient?.trim()) return "请填写接收人";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑通知" : "新增通知")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="通知日期">
            <Input
              type="date"
              value={draft.notice_date ?? ""}
              onChange={(event) => set("notice_date", event.target.value)}
            />
          </Field>
          <Field label="通知类型">
            <Input
              value={draft.notice_type ?? ""}
              onChange={(event) => set("notice_type", event.target.value)}
            />
          </Field>
          <Field label="接收人">
            <Input
              value={draft.recipient ?? ""}
              onChange={(event) => set("recipient", event.target.value)}
            />
          </Field>
          <Field label="渠道">
            <Input
              value={draft.channel ?? ""}
              onChange={(event) => set("channel", event.target.value)}
            />
          </Field>
          <Field label="送达状态">
            <OptionSelect
              value={draft.delivery_status}
              options={NOTICE_STATUSES}
              onChange={(value) => set("delivery_status", value)}
            />
          </Field>
          <Field label="跟进期限">
            <Input
              type="date"
              value={draft.deadline_date ?? ""}
              onChange={(event) => set("deadline_date", event.target.value || null)}
            />
          </Field>
          <Field label="关联阶段">
            <Input
              value={draft.related_stage_code ?? ""}
              onChange={(event) => set("related_stage_code", event.target.value)}
            />
          </Field>
          <Field label="AI 生成">
            <BooleanSwitch
              checked={draft.ai_generated}
              onChange={(checked) => set("ai_generated", checked)}
              label="由 AI 生成或辅助"
            />
          </Field>
          <Field label="附件链接">
            <Input
              value={draft.attachment_link ?? ""}
              onChange={(event) => set("attachment_link", event.target.value)}
            />
          </Field>
          <Field label="内容摘要" span={2}>
            <Textarea
              value={draft.content ?? ""}
              onChange={(event) => set("content", event.target.value)}
            />
          </Field>
          <Field label="跟进事项" span={2}>
            <Textarea
              value={draft.follow_up ?? ""}
              onChange={(event) => set("follow_up", event.target.value)}
            />
          </Field>
        </>
      )}
    />
  );
}

function toneFromNoticeStatus(status: string) {
  if (status === "已送达") return "success";
  if (status === "已发送") return "info";
  if (status === "送达失败") return "destructive";
  if (status === "需跟进") return "warning";
  return "muted";
}
