import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Project, PROJECT_TYPES, useStore, utils } from "@/lib/store";
import { PageHeader, Field, EmptyRow } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/projects")({
  head: () => ({ meta: [{ title: "项目 / 案件管理" }] }),
  component: Page,
});

const STATUSES: Project["status"][] = ["进行中", "暂停", "已结案", "归档"];

const empty = (): Project => ({
  id: utils.uid(), name: "", type: "诉讼", client: "", opponent: "", authority: "",
  caseNumber: "", stage: "", owner: "", assistants: "", startDate: utils.today(),
  status: "进行中", notes: "",
});

function Page() {
  const { db, setDb } = useStore();
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("全部");
  const [statusFilter, setStatusFilter] = useState<string>("全部");
  const [editing, setEditing] = useState<Project | null>(null);

  const list = useMemo(() => {
    return db.projects.filter((p) => {
      if (typeFilter !== "全部" && p.type !== typeFilter) return false;
      if (statusFilter !== "全部" && p.status !== statusFilter) return false;
      if (q) {
        const t = `${p.name}${p.client}${p.opponent}${p.caseNumber}${p.authority}${p.owner}`;
        if (!t.toLowerCase().includes(q.toLowerCase())) return false;
      }
      return true;
    });
  }, [db.projects, q, typeFilter, statusFilter]);

  const save = (p: Project) => {
    setDb((prev) => {
      const exists = prev.projects.some((x) => x.id === p.id);
      return { ...prev, projects: exists ? prev.projects.map((x) => x.id === p.id ? p : x) : [p, ...prev.projects] };
    });
    setEditing(null);
    toast.success("保存成功");
  };

  const remove = (id: string) => {
    if (!confirm("确认删除该项目?")) return;
    setDb((prev) => ({ ...prev, projects: prev.projects.filter((x) => x.id !== id) }));
    toast.success("已删除");
  };

  return (
    <div>
      <PageHeader
        title="项目 / 案件管理"
        description="管理所有破产、诉讼、合同、顾问等业务台账。"
        actions={<Button onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />新增项目</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="搜索 名称 / 客户 / 案号" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部类型</SelectItem>
            {PROJECT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部状态</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {["名称","类型","委托人","对方","机关","案号","阶段","负责人","开始","状态",""].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <EmptyRow colSpan={11} /> : list.map((p) => (
              <tr key={p.id} className="border-t border-border hover:bg-muted/30">
                <td className="px-3 py-2 font-medium">{p.name}</td>
                <td className="px-3 py-2"><StatusPill tone="info">{p.type}</StatusPill></td>
                <td className="px-3 py-2">{p.client}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.opponent || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.authority || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.caseNumber || "—"}</td>
                <td className="px-3 py-2">{p.stage || "—"}</td>
                <td className="px-3 py-2">{p.owner || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.startDate}</td>
                <td className="px-3 py-2">
                  <StatusPill tone={p.status === "进行中" ? "success" : p.status === "已结案" ? "muted" : "warning"}>
                    {p.status}
                  </StatusPill>
                </td>
                <td className="px-3 py-2 text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(p.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ProjectSheet value={editing} onCancel={() => setEditing(null)} onSave={save} />
    </div>
  );
}

function ProjectSheet({ value, onCancel, onSave }: {
  value: Project | null; onCancel: () => void; onSave: (p: Project) => void;
}) {
  const [draft, setDraft] = useState<Project | null>(value);
  if (value && (!draft || draft.id !== value.id)) setDraft(value);
  if (!draft || !value) return <Sheet open={false} onOpenChange={(o) => !o && onCancel()}><SheetContent /></Sheet>;
  const upd = <K extends keyof Project>(k: K, v: Project[K]) => setDraft({ ...draft, [k]: v });

  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4">
          <SheetTitle>{value.name ? "编辑项目" : "新增项目"}</SheetTitle>
        </SheetHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="名称" span={2}><Input value={draft.name} onChange={(e) => upd("name", e.target.value)} /></Field>
          <Field label="类型">
            <Select value={draft.type} onValueChange={(v) => upd("type", v as Project["type"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PROJECT_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="当前状态">
            <Select value={draft.status} onValueChange={(v) => upd("status", v as Project["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="委托人 / 客户"><Input value={draft.client} onChange={(e) => upd("client", e.target.value)} /></Field>
          <Field label="对方主体"><Input value={draft.opponent} onChange={(e) => upd("opponent", e.target.value)} /></Field>
          <Field label="法院 / 仲裁委 / 政府部门"><Input value={draft.authority} onChange={(e) => upd("authority", e.target.value)} /></Field>
          <Field label="案号"><Input value={draft.caseNumber} onChange={(e) => upd("caseNumber", e.target.value)} /></Field>
          <Field label="当前阶段"><Input value={draft.stage} onChange={(e) => upd("stage", e.target.value)} /></Field>
          <Field label="负责人"><Input value={draft.owner} onChange={(e) => upd("owner", e.target.value)} /></Field>
          <Field label="协办人"><Input value={draft.assistants} onChange={(e) => upd("assistants", e.target.value)} /></Field>
          <Field label="开始日期"><Input type="date" value={draft.startDate} onChange={(e) => upd("startDate", e.target.value)} /></Field>
          <Field label="备注" span={2}><Textarea rows={3} value={draft.notes} onChange={(e) => upd("notes", e.target.value)} /></Field>
        </div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => draft.name ? onSave(draft) : toast.error("请填写名称")}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
