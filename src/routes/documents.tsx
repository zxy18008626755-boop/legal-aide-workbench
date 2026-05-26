import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { DocOutput, useStore, utils } from "@/lib/store";
import { PageHeader, Field, EmptyRow } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, ExternalLink } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/documents")({
  head: () => ({ meta: [{ title: "文书成果" }] }),
  component: Page,
});

const FILE_TYPES = ["代理意见","起诉状","答辩状","审查意见","法律意见书","会议纪要","合同","公告","报告","其他"];

const empty = (): DocOutput => ({
  id: utils.uid(), projectId: "", fileName: "", fileType: "代理意见", author: "", reviser: "",
  date: utils.today(), version: "v1", sentTo: "", link: "", sent: false, notes: "",
});

function Page() {
  const { db, setDb } = useStore();
  const [q, setQ] = useState("");
  const [typeF, setTypeF] = useState("全部");
  const [sentF, setSentF] = useState("全部");
  const [editing, setEditing] = useState<DocOutput | null>(null);

  const list = useMemo(() => {
    return [...db.docs].sort((a, b) => b.date.localeCompare(a.date)).filter((d) => {
      if (typeF !== "全部" && d.fileType !== typeF) return false;
      if (sentF === "已发送" && !d.sent) return false;
      if (sentF === "未发送" && d.sent) return false;
      if (q && !`${d.fileName}${d.fileType}${d.author}${d.sentTo}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [db.docs, q, typeF, sentF]);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";
  const save = (d: DocOutput) => {
    setDb((prev) => {
      const exists = prev.docs.some((x) => x.id === d.id);
      return { ...prev, docs: exists ? prev.docs.map((x) => x.id === d.id ? d : x) : [d, ...prev.docs] };
    });
    setEditing(null);
    toast.success("保存成功");
  };
  const remove = (id: string) => {
    if (!confirm("确认删除?")) return;
    setDb((prev) => ({ ...prev, docs: prev.docs.filter((x) => x.id !== id) }));
  };

  return (
    <div>
      <PageHeader
        title="文书成果"
        description="登记每一份对外文书的版本、起草人与发送状态。"
        actions={<Button onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />新增文书</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="搜索 文件名 / 起草人 / 发送对象" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Select value={typeF} onValueChange={setTypeF}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部类型</SelectItem>
            {FILE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sentF} onValueChange={setSentF}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部状态</SelectItem>
            <SelectItem value="未发送">未发送</SelectItem>
            <SelectItem value="已发送">已发送</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {["项目/案件","文件名称","类型","起草人","修改人","日期","版本","发送对象","链接","状态",""].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <EmptyRow colSpan={11} /> : list.map((d) => (
              <tr key={d.id} className="border-t border-border hover:bg-muted/30">
                <td className="px-3 py-2">{projectName(d.projectId)}</td>
                <td className="px-3 py-2 font-medium">{d.fileName}</td>
                <td className="px-3 py-2"><StatusPill tone="info">{d.fileType}</StatusPill></td>
                <td className="px-3 py-2">{d.author}</td>
                <td className="px-3 py-2 text-muted-foreground">{d.reviser || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{d.date}</td>
                <td className="px-3 py-2">{d.version}</td>
                <td className="px-3 py-2 text-muted-foreground">{d.sentTo || "—"}</td>
                <td className="px-3 py-2">
                  {d.link ? (
                    <a href={d.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-info hover:underline">
                      打开 <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : "—"}
                </td>
                <td className="px-3 py-2">
                  <StatusPill tone={d.sent ? "success" : "warning"}>{d.sent ? "已发送" : "未发送"}</StatusPill>
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setEditing(d)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(d.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <DocSheet key={editing.id} value={editing} projects={db.projects} onCancel={() => setEditing(null)} onSave={save} />}
    </div>
  );
}

function DocSheet({ value, projects, onCancel, onSave }: {
  value: DocOutput; projects: { id: string; name: string }[];
  onCancel: () => void; onSave: (d: DocOutput) => void;
}) {
  const [d, setD] = useState<DocOutput>(value);
  const upd = <K extends keyof DocOutput>(k: K, v: DocOutput[K]) => setD({ ...d, [k]: v });
  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4"><SheetTitle>{value.fileName ? "编辑文书" : "新增文书"}</SheetTitle></SheetHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="所属项目 / 案件" span={2}>
            <Select value={d.projectId || "none"} onValueChange={(v) => upd("projectId", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— 不关联 —</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="文件名称" span={2}><Input value={d.fileName} onChange={(e) => upd("fileName", e.target.value)} /></Field>
          <Field label="文件类型">
            <Select value={d.fileType} onValueChange={(v) => upd("fileType", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{FILE_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="当前版本"><Input value={d.version} onChange={(e) => upd("version", e.target.value)} /></Field>
          <Field label="起草人"><Input value={d.author} onChange={(e) => upd("author", e.target.value)} /></Field>
          <Field label="修改人"><Input value={d.reviser} onChange={(e) => upd("reviser", e.target.value)} /></Field>
          <Field label="形成日期"><Input type="date" value={d.date} onChange={(e) => upd("date", e.target.value)} /></Field>
          <Field label="发送对象"><Input value={d.sentTo} onChange={(e) => upd("sentTo", e.target.value)} /></Field>
          <Field label="文件路径 / 链接" span={2}><Input value={d.link} onChange={(e) => upd("link", e.target.value)} placeholder="https://... 或本地路径" /></Field>
          <Field label="是否已发送" span={2}>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={d.sent} onCheckedChange={(v) => upd("sent", !!v)} />已发送
            </label>
          </Field>
          <Field label="备注" span={2}><Textarea rows={2} value={d.notes} onChange={(e) => upd("notes", e.target.value)} /></Field>
        </div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => d.fileName ? onSave(d) : toast.error("请填写文件名称")}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
