import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Deadline, useStore, utils, deadlineBucket, daysUntil } from "@/lib/store";
import { PageHeader, Field, EmptyRow } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/deadlines")({
  head: () => ({ meta: [{ title: "法律时限" }] }),
  component: Page,
});

const STATUSES: Deadline["status"][] = ["待处理","进行中","已完成","已延期"];
const RISKS: Deadline["risk"][] = ["高","中","低"];

const empty = (): Deadline => ({
  id: utils.uid(), projectId: "", matter: "", basis: "", startDate: utils.today(),
  days: 15, dueDate: utils.addDays(utils.today(), 15), remindDate: utils.addDays(utils.today(), 10),
  responsible: "", status: "待处理", risk: "中", refDoc: "", confirmed: false,
});

function Page() {
  const { db, setDb } = useStore();
  const [q, setQ] = useState("");
  const [bucketFilter, setBucketFilter] = useState("全部");
  const [editing, setEditing] = useState<Deadline | null>(null);

  const list = useMemo(() => {
    return [...db.deadlines].sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate)).filter((d) => {
      if (q && !`${d.matter}${d.basis}${d.responsible}${d.refDoc}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (bucketFilter !== "全部") {
        const n = daysUntil(d.dueDate);
        if (bucketFilter === "逾期" && !(d.status !== "已完成" && n < 0)) return false;
        if (bucketFilter === "3日内" && !(d.status !== "已完成" && n >= 0 && n <= 3)) return false;
        if (bucketFilter === "7日内" && !(d.status !== "已完成" && n > 3 && n <= 7)) return false;
        if (bucketFilter === "15日内" && !(d.status !== "已完成" && n > 7 && n <= 15)) return false;
        if (bucketFilter === "已完成" && d.status !== "已完成") return false;
      }
      return true;
    });
  }, [db.deadlines, q, bucketFilter]);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";
  const save = (d: Deadline) => {
    setDb((prev) => {
      const exists = prev.deadlines.some((x) => x.id === d.id);
      return { ...prev, deadlines: exists ? prev.deadlines.map((x) => x.id === d.id ? d : x) : [d, ...prev.deadlines] };
    });
    setEditing(null);
    toast.success("保存成功");
  };
  const remove = (id: string) => {
    if (!confirm("确认删除?")) return;
    setDb((prev) => ({ ...prev, deadlines: prev.deadlines.filter((x) => x.id !== id) }));
  };

  return (
    <div>
      <PageHeader
        title="法律时限"
        description="按逾期 / 3 日内 / 7 日内 / 15 日内进行风险标记。"
        actions={<Button onClick={() => setEditing(empty())}><Plus className="h-4 w-4" />新增时限</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="搜索 事项 / 责任人 / 依据" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
        <Select value={bucketFilter} onValueChange={setBucketFilter}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            {["全部","逾期","3日内","7日内","15日内","已完成"].map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {["项目/案件","时限事项","起算日期","期限","截止日期","提醒","责任人","风险","状态","确认","紧迫度",""].map((h) => (
                <th key={h} className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? <EmptyRow colSpan={12} /> : list.map((d) => {
              const b = deadlineBucket(d);
              return (
                <tr key={d.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-3 py-2">{projectName(d.projectId)}</td>
                  <td className="px-3 py-2 font-medium">{d.matter}</td>
                  <td className="px-3 py-2 text-muted-foreground">{d.startDate}</td>
                  <td className="px-3 py-2 text-muted-foreground">{d.days} 天</td>
                  <td className="px-3 py-2">{d.dueDate}</td>
                  <td className="px-3 py-2 text-muted-foreground">{d.remindDate || "—"}</td>
                  <td className="px-3 py-2">{d.responsible}</td>
                  <td className="px-3 py-2">
                    <StatusPill tone={d.risk === "高" ? "destructive" : d.risk === "中" ? "warning" : "muted"}>{d.risk}</StatusPill>
                  </td>
                  <td className="px-3 py-2">{d.status}</td>
                  <td className="px-3 py-2">{d.confirmed ? <StatusPill tone="success">已确认</StatusPill> : <StatusPill tone="warning">未确认</StatusPill>}</td>
                  <td className="px-3 py-2"><StatusPill tone={b.tone}>{b.label}</StatusPill></td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setEditing(d)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => remove(d.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && <DeadlineSheet key={editing.id} value={editing} projects={db.projects} onCancel={() => setEditing(null)} onSave={save} />}
    </div>
  );
}

function DeadlineSheet({ value, projects, onCancel, onSave }: {
  value: Deadline; projects: { id: string; name: string }[];
  onCancel: () => void; onSave: (d: Deadline) => void;
}) {
  const [d, setD] = useState<Deadline>(value);
  const upd = <K extends keyof Deadline>(k: K, v: Deadline[K]) => {
    const next = { ...d, [k]: v };
    if (k === "startDate" || k === "days") {
      next.dueDate = utils.addDays(next.startDate, Number(next.days) || 0);
    }
    setD(next);
  };
  return (
    <Sheet open onOpenChange={(o) => !o && onCancel()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto p-6">
        <SheetHeader className="p-0 mb-4"><SheetTitle>{value.matter ? "编辑时限" : "新增时限"}</SheetTitle></SheetHeader>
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
          <Field label="时限事项" span={2}><Input value={d.matter} onChange={(e) => upd("matter", e.target.value)} /></Field>
          <Field label="起算依据"><Input value={d.basis} onChange={(e) => upd("basis", e.target.value)} /></Field>
          <Field label="依据文件"><Input value={d.refDoc} onChange={(e) => upd("refDoc", e.target.value)} /></Field>
          <Field label="起算日期"><Input type="date" value={d.startDate} onChange={(e) => upd("startDate", e.target.value)} /></Field>
          <Field label="期限天数"><Input type="number" min="0" value={d.days} onChange={(e) => upd("days", Number(e.target.value))} /></Field>
          <Field label="截止日期"><Input type="date" value={d.dueDate} onChange={(e) => upd("dueDate", e.target.value)} /></Field>
          <Field label="提醒日期"><Input type="date" value={d.remindDate} onChange={(e) => upd("remindDate", e.target.value)} /></Field>
          <Field label="责任人"><Input value={d.responsible} onChange={(e) => upd("responsible", e.target.value)} /></Field>
          <Field label="风险等级">
            <Select value={d.risk} onValueChange={(v) => upd("risk", v as Deadline["risk"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{RISKS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="状态">
            <Select value={d.status} onValueChange={(v) => upd("status", v as Deadline["status"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="是否已由律师确认" span={2}>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={d.confirmed} onCheckedChange={(v) => upd("confirmed", !!v)} />已确认
            </label>
          </Field>
        </div>
        <SheetFooter className="mt-6 p-0">
          <Button variant="outline" onClick={onCancel}>取消</Button>
          <Button onClick={() => d.matter ? onSave(d) : toast.error("请填写时限事项")}>保存</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
