import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Todo, useStore, utils } from "@/lib/store";
import { PageHeader, Field, EmptyRow } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/todos")({
  head: () => ({ meta: [{ title: "待办事项" }] }),
  component: Page,
});

const STATUSES: Todo["status"][] = ["待处理","进行中","已完成","已搁置"];
const PRIORITIES: Todo["priority"][] = ["高","中","低"];

const empty = (): Todo => ({
  id: utils.uid(), projectId: "", title: "", source: "", responsible: "", collaborator: "",
  priority: "中", dueDate: utils.addDays(utils.today(), 3), blocker: "", nextAction: "", status: "待处理",
});

function Page() {
  const { db, setDb } = useStore();
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState("全部");
  const [priF, setPriF] = useState("全部");
  const [editing, setEditing] = useState<Todo | null>(null);

  const list = useMemo(() => {
    return [...db.todos].sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || "")).filter((t) => {
      if (statusF !== "全部" && t.status !== statusF) return false;
      if (priF !== "全部" && t.priority !== priF) return false;
      if (q && !`${t.title}${t.source}${t.responsible}${t.nextAction}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [db.todos, q, statusF, priF]);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";
  const save = (t: Todo) => {
    setDb((prev) => {
      const exists = prev.todos.some((x) => x.id === t.id);
      return { ...prev, todos: exists ? prev.todos.map((x) => x.id === t.id ? t : x) : [t, ...prev.todos] };
    });
    setEditing(null);
    toast.success("保存成功");
  };
  const remove = (id: string) => {
    if (!confirm("确认删除?")) return;
    setDb((prev) => ({ ...prev, todos: prev.todos.filter((x) => x.id !== id) }));
  };

  return (
    <div>
      <PageHeader
        title="待办事项"
        description="跟踪每条待办的来源、障碍与下一步动作。"
        actions={<Button onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />新增待办</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="搜索 标题 / 来源 / 责任人" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Select value={statusF} onValueChange={setStatusF}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部状态</SelectItem>
            {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={priF} onValueChange={setPriF}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部优先级</SelectItem>
            {PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {["项目/案件","待办事项","来源","责任人","配合人","优先级","截止","当前障碍","下一步","状态",""].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <EmptyRow colSpan={11} /> : list.map((t) => (
              <tr key={t.id} className="border-t border-border hover:bg-muted/30 align-top">
                <td className="px-3 py-2">{projectName(t.projectId)}</td>
                <td className="px-3 py-2 font-medium">{t.title}</td>
                <td className="px-3 py-2 text-muted-foreground">{t.source || "—"}</td>
                <td className="px-3 py-2">{t.responsible}</td>
                <td className="px-3 py-2 text-muted-foreground">{t.collaborator || "—"}</td>
                <td className="px-3 py-2">
                  <StatusPill tone={t.priority === "高" ? "destructive" : t.priority === "中" ? "warning" : "muted"}>{t.priority}</StatusPill>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{t.dueDate}</td>
                <td className="px-3 py-2 text-muted-foreground max-w-[180px]">{t.blocker || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground max-w-[200px]">{t.nextAction || "—"}</td>
                <td className="px-3 py-2">
                  <StatusPill tone={t.status === "已完成" ? "success" : t.status === "进行中" ? "info" : t.status === "已搁置" ? "muted" : "warning"}>{t.status}</StatusPill>
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setEditing(t)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(t.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <TodoSheet key={editing.id} value={editing} projects={db.projects} onCancel={() => setEditing(null)} onSave={save} />}
    </div>
  );
}

function TodoSheet({ value, projects, onCancel, onSave }: {
  value: Todo; projects: { id: string; name: string }[];
  onCancel: () => void; onSave: (t: Todo) => void;
}) {
  const [d, setD] = useState<Todo>(value);
  const upd = <K extends keyof Todo>(k: K, v: Todo[K]) => setD({ ...d, [k]: v });
  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4"><SheetTitle>{value.title ? "编辑待办" : "新增待办"}</SheetTitle></SheetHeader>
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
          <Field label="待办事项" span={2}><Input value={d.title} onChange={(e) => upd("title", e.target.value)} /></Field>
          <Field label="来源"><Input value={d.source} onChange={(e) => upd("source", e.target.value)} placeholder="客户邮件 / 法院通知 / 内部" /></Field>
          <Field label="截止时间"><Input type="date" value={d.dueDate} onChange={(e) => upd("dueDate", e.target.value)} /></Field>
          <Field label="责任人"><Input value={d.responsible} onChange={(e) => upd("responsible", e.target.value)} /></Field>
          <Field label="配合人"><Input value={d.collaborator} onChange={(e) => upd("collaborator", e.target.value)} /></Field>
          <Field label="优先级">
            <Select value={d.priority} onValueChange={(v) => upd("priority", v as Todo["priority"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PRIORITIES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="状态">
            <Select value={d.status} onValueChange={(v) => upd("status", v as Todo["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="当前障碍" span={2}><Textarea rows={2} value={d.blocker} onChange={(e) => upd("blocker", e.target.value)} /></Field>
          <Field label="下一步动作" span={2}><Textarea rows={2} value={d.nextAction} onChange={(e) => upd("nextAction", e.target.value)} /></Field>
        </div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => d.title ? onSave(d) : toast.error("请填写待办事项")}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
