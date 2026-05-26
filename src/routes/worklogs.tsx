import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { WorkLog, useStore, utils } from "@/lib/store";
import { PageHeader, Field, EmptyRow } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/worklogs")({
  head: () => ({ meta: [{ title: "工作日志" }] }),
  component: Page,
});

const WORK_TYPES = ["会议", "文书", "出庭", "调研", "沟通", "尽调", "现场", "审查", "其他"];

const empty = (): WorkLog => ({
  id: utils.uid(), date: utils.today(), projectId: "", workType: "文书", content: "",
  handler: "", participants: "", hours: 1, output: "", nextStep: "",
  done: false, billable: true, outOfScope: false,
});

function Page() {
  const { db, setDb } = useStore();
  const [q, setQ] = useState("");
  const [projectFilter, setProjectFilter] = useState("全部");
  const [doneFilter, setDoneFilter] = useState("全部");
  const [editing, setEditing] = useState<WorkLog | null>(null);

  const list = useMemo(() => {
    return [...db.worklogs].sort((a, b) => b.date.localeCompare(a.date)).filter((l) => {
      if (projectFilter !== "全部" && l.projectId !== projectFilter) return false;
      if (doneFilter === "已完成" && !l.done) return false;
      if (doneFilter === "未完成" && l.done) return false;
      if (q && !`${l.content}${l.workType}${l.handler}${l.output}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [db.worklogs, q, projectFilter, doneFilter]);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";

  const save = (l: WorkLog) => {
    setDb((prev) => {
      const exists = prev.worklogs.some((x) => x.id === l.id);
      return { ...prev, worklogs: exists ? prev.worklogs.map((x) => x.id === l.id ? l : x) : [l, ...prev.worklogs] };
    });
    setEditing(null);
    toast.success("保存成功");
  };
  const remove = (id: string) => {
    if (!confirm("确认删除该日志?")) return;
    setDb((prev) => ({ ...prev, worklogs: prev.worklogs.filter((x) => x.id !== id) }));
  };

  return (
    <div>
      <PageHeader
        title="工作日志"
        description="记录每日工作内容、成果与下一步动作。"
        actions={<Button onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />新增日志</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="搜索 内容 / 类型 / 经办人" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部项目</SelectItem>
            {db.projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={doneFilter} onValueChange={setDoneFilter}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="全部">全部状态</SelectItem>
            <SelectItem value="未完成">未完成</SelectItem>
            <SelectItem value="已完成">已完成</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {["日期","项目/案件","类型","内容","经办人","耗时(h)","成果","下一步","状态","计量","超范围",""].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <EmptyRow colSpan={12} /> : list.map((l) => (
              <tr key={l.id} className="border-t border-border hover:bg-muted/30 align-top">
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{l.date}</td>
                <td className="px-3 py-2">{projectName(l.projectId)}</td>
                <td className="px-3 py-2"><StatusPill tone="info">{l.workType}</StatusPill></td>
                <td className="px-3 py-2 max-w-[280px]">{l.content}</td>
                <td className="px-3 py-2">{l.handler}</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.hours}</td>
                <td className="px-3 py-2 text-muted-foreground">{l.output || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{l.nextStep || "—"}</td>
                <td className="px-3 py-2">
                  <StatusPill tone={l.done ? "success" : "warning"}>{l.done ? "已完成" : "未完成"}</StatusPill>
                </td>
                <td className="px-3 py-2">{l.billable ? "是" : "否"}</td>
                <td className="px-3 py-2">{l.outOfScope ? <StatusPill tone="destructive">疑似超范围</StatusPill> : "—"}</td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={() => setEditing(l)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(l.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && <LogSheet key={editing.id} value={editing} projects={db.projects} onCancel={() => setEditing(null)} onSave={save} />}
    </div>
  );
}

function LogSheet({ value, projects, onCancel, onSave }: {
  value: WorkLog; projects: { id: string; name: string }[];
  onCancel: () => void; onSave: (l: WorkLog) => void;
}) {
  const [d, setD] = useState<WorkLog>(value);
  const upd = <K extends keyof WorkLog>(k: K, v: WorkLog[K]) => setD({ ...d, [k]: v });
  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4"><SheetTitle>{value.content ? "编辑日志" : "新增日志"}</SheetTitle></SheetHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="日期"><Input type="date" value={d.date} onChange={(e) => upd("date", e.target.value)} /></Field>
          <Field label="所属项目 / 案件">
            <Select value={d.projectId || "none"} onValueChange={(v) => upd("projectId", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— 不关联 —</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="工作类型">
            <Select value={d.workType} onValueChange={(v) => upd("workType", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{WORK_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="耗时(小时)"><Input type="number" step="0.5" min="0" value={d.hours} onChange={(e) => upd("hours", Number(e.target.value))} /></Field>
          <Field label="具体工作内容" span={2}><Textarea rows={3} value={d.content} onChange={(e) => upd("content", e.target.value)} /></Field>
          <Field label="经办人"><Input value={d.handler} onChange={(e) => upd("handler", e.target.value)} /></Field>
          <Field label="参与人"><Input value={d.participants} onChange={(e) => upd("participants", e.target.value)} /></Field>
          <Field label="形成成果"><Input value={d.output} onChange={(e) => upd("output", e.target.value)} /></Field>
          <Field label="下一步"><Input value={d.nextStep} onChange={(e) => upd("nextStep", e.target.value)} /></Field>
          <Field label="状态选项" span={2}>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={d.done} onCheckedChange={(v) => upd("done", !!v)} />已完成</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={d.billable} onCheckedChange={(v) => upd("billable", !!v)} />可计入工作量</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={d.outOfScope} onCheckedChange={(v) => upd("outOfScope", !!v)} />可能超出原服务范围</label>
            </div>
          </Field>
        </div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => d.content ? onSave(d) : toast.error("请填写工作内容")}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
