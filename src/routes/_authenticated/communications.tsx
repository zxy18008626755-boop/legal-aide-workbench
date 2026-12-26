import { createFileRoute } from "@tanstack/react-router";
import { MutedDash, OptionSelect } from "@/components/resource-form-controls";
import { Field, MatterSelect, ResourcePage } from "@/components/resource-page";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useList } from "@/lib/db";

const CHANNELS = ["全部", "电话", "会议", "微信", "邮件", "庭审", "现场", "其他"];
const CHANNEL_OPTIONS = CHANNELS.filter((channel) => channel !== "全部");

function nowDateTimeLocal() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

function toDateTimeLocal(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toTimestamp(value: string) {
  return value ? new Date(value).toISOString() : "";
}

export const Route = createFileRoute("/_authenticated/communications")({
  component: CommunicationsPage,
});

function CommunicationsPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="communications"
      title="沟通记录"
      description="记录会议、电话、邮件等沟通内容和后续跟进。"
      newLabel="新增沟通记录"
      searchPlaceholder="搜索主题、对象、参与人、纪要"
      searchKeys={["subject", "counterparty", "participants", "summary", "follow_up", "channel"]}
      filters={[
        {
          key: "channel",
          placeholder: "渠道",
          options: CHANNELS,
          match: (row, value) => row.channel === value,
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
          header: "沟通时间",
          className: "min-w-40",
          focus: { width: "14%" },
          sortValue: (row) => row.comm_date,
          render: (row) => toDateTimeLocal(row.comm_date).replace("T", " "),
        },
        {
          header: "渠道",
          sortValue: (row) => row.channel,
          render: (row) => <MutedDash value={row.channel} />,
        },
        {
          header: "沟通对象",
          className: "min-w-40",
          focus: { width: "16%", className: "whitespace-normal break-words" },
          render: (row) => <MutedDash value={row.counterparty} />,
        },
        {
          header: "主题",
          className: "min-w-72 max-w-[28rem] whitespace-pre-wrap",
          focus: { width: "26%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.subject,
          render: (row) => row.subject,
        },
        {
          header: "纪要",
          className: "min-w-80 max-w-[32rem] whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.summary} />,
        },
        {
          header: "参与人",
          className: "min-w-40",
          render: (row) => <MutedDash value={row.participants} />,
        },
        {
          header: "跟进事项",
          className: "min-w-72 max-w-96 whitespace-pre-wrap",
          focus: { width: "16%", className: "whitespace-normal break-words" },
          render: (row) => <MutedDash value={row.follow_up} />,
        },
        {
          header: "附件链接",
          className: "max-w-80 truncate",
          render: (row) =>
            row.attachment_link ? (
              <a
                className="text-primary underline-offset-4 hover:underline"
                href={row.attachment_link}
                target="_blank"
                rel="noreferrer"
              >
                {row.attachment_link}
              </a>
            ) : (
              <MutedDash value={row.attachment_link} />
            ),
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        comm_date: toTimestamp(nowDateTimeLocal()),
        channel: "电话",
        counterparty: "",
        subject: "",
        summary: "",
        participants: "",
        follow_up: "",
        attachment_link: "",
      })}
      validate={(draft) => {
        if (!draft.comm_date) return "请选择沟通时间";
        if (!draft.subject?.trim()) return "请填写沟通主题";
        return null;
      }}
      formTitle={(isEdit) => (isEdit ? "编辑沟通记录" : "新增沟通记录")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属项目 / 案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="沟通时间">
            <Input
              type="datetime-local"
              value={toDateTimeLocal(draft.comm_date)}
              onChange={(event) => set("comm_date", toTimestamp(event.target.value))}
            />
          </Field>
          <Field label="渠道">
            <OptionSelect
              value={draft.channel || "电话"}
              options={CHANNEL_OPTIONS}
              onChange={(value) => set("channel", value)}
            />
          </Field>
          <Field label="沟通对象">
            <Input
              value={draft.counterparty ?? ""}
              onChange={(event) => set("counterparty", event.target.value)}
            />
          </Field>
          <Field label="主题" span={2}>
            <Input
              value={draft.subject ?? ""}
              onChange={(event) => set("subject", event.target.value)}
            />
          </Field>
          <Field label="参与人" span={2}>
            <Input
              value={draft.participants ?? ""}
              onChange={(event) => set("participants", event.target.value)}
            />
          </Field>
          <Field label="纪要" span={2}>
            <Textarea
              value={draft.summary ?? ""}
              onChange={(event) => set("summary", event.target.value)}
            />
          </Field>
          <Field label="跟进事项" span={2}>
            <Textarea
              value={draft.follow_up ?? ""}
              onChange={(event) => set("follow_up", event.target.value)}
            />
          </Field>
          <Field label="附件链接" span={2}>
            <Input
              value={draft.attachment_link ?? ""}
              onChange={(event) => set("attachment_link", event.target.value)}
            />
          </Field>
        </>
      )}
    />
  );
}
