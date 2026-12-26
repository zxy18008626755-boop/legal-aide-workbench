import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Download, ExternalLink, FileUp } from "lucide-react";
import { ResourcePage, Field, MatterSelect } from "@/components/resource-page";
import { BooleanSwitch, MutedDash, YesNoPill } from "@/components/resource-form-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { todayStr, useList } from "@/lib/db";
import {
  downloadArchivedFile,
  formatFileSize,
  isArchiveLink,
  openArchivedFile,
  saveFileToArchive,
} from "@/lib/file-archive";

export const Route = createFileRoute("/_authenticated/documents")({
  component: DocumentsPage,
});

function DocumentsPage() {
  const matters = useList("matters").data ?? [];
  const matterName = (id: string | null) => matters.find((matter) => matter.id === id)?.name ?? "-";

  return (
    <ResourcePage
      table="documents"
      title="文书成果"
      description="归集起草、修改、发送和归档的文书成果。"
      newLabel="新增文书"
      searchPlaceholder="搜索文件名、类型、起草人、发送对象"
      searchKeys={["file_name", "file_type", "author", "reviser", "sent_to", "link", "notes"]}
      filters={[
        {
          key: "sent",
          placeholder: "发送状态",
          options: ["全部", "已发送", "未发送"],
          match: (row, value) => (value === "已发送" ? row.sent : !row.sent),
        },
      ]}
      columns={[
        {
          header: "所属项目/案件",
          focus: { width: "15%", className: "whitespace-normal break-words" },
          render: (row) => matterName(row.matter_id),
        },
        {
          header: "文件名称",
          className: "min-w-56",
          focus: { width: "25%", className: "whitespace-normal break-words" },
          sortValue: (row) => row.file_name,
          render: (row) => row.file_name,
        },
        {
          header: "文件类型",
          focus: { width: "12%" },
          sortValue: (row) => row.file_type,
          render: (row) => <MutedDash value={row.file_type} />,
        },
        { header: "起草人", render: (row) => <MutedDash value={row.author} /> },
        { header: "修改人", render: (row) => <MutedDash value={row.reviser} /> },
        {
          header: "形成日期",
          focus: { width: "12%" },
          sortValue: (row) => row.doc_date,
          render: (row) => <MutedDash value={row.doc_date} />,
        },
        {
          header: "当前版本",
          focus: { width: "10%" },
          sortValue: (row) => row.version,
          render: (row) => <MutedDash value={row.version} />,
        },
        { header: "发送对象", render: (row) => <MutedDash value={row.sent_to} /> },
        {
          header: "文件路径/链接",
          className: "max-w-72 truncate",
          render: (row) => <DocumentLink link={row.link} />,
        },
        {
          header: "是否已发送",
          focus: { width: "14%" },
          sortValue: (row) => (row.sent ? 1 : 0),
          render: (row) => <YesNoPill value={row.sent} yes="已发送" no="未发送" />,
        },
        {
          header: "备注",
          className: "max-w-72 whitespace-pre-wrap",
          render: (row) => <MutedDash value={row.notes} />,
        },
      ]}
      emptyDraft={() => ({
        matter_id: null,
        file_name: "",
        file_type: "",
        author: "",
        reviser: "",
        doc_date: todayStr(),
        version: "v1",
        sent_to: "",
        link: "",
        sent: false,
        notes: "",
      })}
      validate={(draft) => (draft.file_name?.trim() ? null : "请填写文件名称")}
      formTitle={(isEdit) => (isEdit ? "编辑文书成果" : "新增文书成果")}
      renderForm={(draft, set) => (
        <>
          <Field label="所属项目/案件">
            <MatterSelect
              value={draft.matter_id ?? null}
              onChange={(value) => set("matter_id", value)}
              matters={matters}
            />
          </Field>
          <Field label="文件类型">
            <Input
              value={draft.file_type ?? ""}
              onChange={(event) => set("file_type", event.target.value)}
            />
          </Field>
          <Field label="文件名称" span={2}>
            <Input
              value={draft.file_name ?? ""}
              onChange={(event) => set("file_name", event.target.value)}
            />
          </Field>
          <Field label="起草人">
            <Input
              value={draft.author ?? ""}
              onChange={(event) => set("author", event.target.value)}
            />
          </Field>
          <Field label="修改人">
            <Input
              value={draft.reviser ?? ""}
              onChange={(event) => set("reviser", event.target.value)}
            />
          </Field>
          <Field label="形成日期">
            <Input
              type="date"
              value={draft.doc_date ?? ""}
              onChange={(event) => set("doc_date", event.target.value || null)}
            />
          </Field>
          <Field label="当前版本">
            <Input
              value={draft.version ?? ""}
              onChange={(event) => set("version", event.target.value)}
            />
          </Field>
          <Field label="发送对象">
            <Input
              value={draft.sent_to ?? ""}
              onChange={(event) => set("sent_to", event.target.value)}
            />
          </Field>
          <Field label="是否已发送">
            <BooleanSwitch
              checked={draft.sent}
              onChange={(checked) => set("sent", checked)}
              label="已发送"
            />
          </Field>
          <Field label="文件路径/链接" span={2}>
            <Input value={draft.link ?? ""} onChange={(event) => set("link", event.target.value)} />
          </Field>
          <Field label="本地文件" span={2}>
            <ArchiveUploadField draft={draft} set={set} />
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

function DocumentLink({ link }: { link?: string | null }) {
  if (!link) return <MutedDash value={link} />;

  if (!isArchiveLink(link)) {
    return (
      <a
        className="text-primary underline-offset-4 hover:underline"
        href={link}
        target="_blank"
        rel="noreferrer"
      >
        {link}
      </a>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => openArchivedFile(link).catch(showFileError)}
      >
        <ExternalLink className="h-4 w-4" />
        打开
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => downloadArchivedFile(link).catch(showFileError)}
      >
        <Download className="h-4 w-4" />
        下载/定位
      </Button>
    </div>
  );
}

function ArchiveUploadField({
  draft,
  set,
}: {
  draft: any;
  set: (key: string, value: any) => void;
}) {
  const [uploading, setUploading] = useState(false);

  const importFile = async () => {
    setUploading(true);
    try {
      const archived = await saveFileToArchive();
      if (!archived) return;

      set("link", archived.link);
      if (!draft.file_name) set("file_name", archived.name);
      if (!draft.file_type) set("file_type", archived.type);

      const sizeText = formatFileSize(archived.size);
      const noteLine = `本地文件：${archived.name}${sizeText ? `（${sizeText}）` : ""}`;
      set("notes", draft.notes ? `${draft.notes}\n${noteLine}` : noteLine);
      toast.success("文件已复制到本地 files 目录");
    } catch (error) {
      showFileError(error);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border border-dashed border-border bg-muted/20 p-4 text-sm">
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={uploading}
        onClick={importFile}
      >
        <FileUp className="h-4 w-4" />
        {uploading ? "正在导入..." : "选择并导入文件"}
      </Button>
      <div className="text-xs text-muted-foreground">
        文件本体会复制到本机 files 目录，数据库只保存文件路径和元数据。
      </div>
    </div>
  );
}

function showFileError(error: unknown) {
  toast.error(error instanceof Error ? error.message : "文件操作失败");
}
