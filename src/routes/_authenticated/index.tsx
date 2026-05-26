import { createFileRoute, Link } from "@tanstack/react-router";
import { useList, deadlineBucket, daysUntil, todayStr } from "@/lib/db";
import { PageHeader } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlarmClock, CheckSquare, ClipboardList, FileText, AlertTriangle, ListTodo, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "首页仪表盘 — 律师工作台" }] }),
  component: Dashboard,
});

function Dashboard() {
  const matters = useList("matters").data ?? [];
  const todos = useList("todos").data ?? [];
  const deadlines = useList("deadlines").data ?? [];
  const worklogs = useList("work_logs").data ?? [];
  const docs = useList("documents").data ?? [];
  const risks = useList("risks").data ?? [];

  const today = todayStr();
  const todayTodos = todos.filter((t) => t.status !== "已完成" && t.due_date && t.due_date <= today);
  const within7 = deadlines.filter((d) => d.status !== "已完成" && daysUntil(d.due_date) <= 7)
    .sort((a, b) => daysUntil(a.due_date) - daysUntil(b.due_date));
  const overdue = deadlines.filter((d) => d.status !== "已完成" && daysUntil(d.due_date) < 0);
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 6);
  const ws = weekStart.toISOString().slice(0, 10);
  const weekLogs = worklogs.filter((l) => l.log_date >= ws);
  const unfinished = todos.filter((t) => t.status !== "已完成");
  const highRiskDeadlines = deadlines.filter((d) => d.status !== "已完成" && d.risk === "高");
  const highRisks = risks.filter((r) => r.level === "高" && r.status !== "已化解" && r.status !== "已缓解");
  const recentDocs = [...docs].slice(0, 6);
  const projectName = (id: string | null) => matters.find((p) => p.id === id)?.name ?? "—";

  const stats = [
    { label: "今日 / 逾期待办", value: todayTodos.length, icon: CheckSquare, to: "/todos" },
    { label: "7 日内到期", value: within7.length, icon: AlarmClock, to: "/deadlines" },
    { label: "本周工作日志", value: weekLogs.length, icon: ClipboardList, to: "/worklogs" },
    { label: "未完成事项", value: unfinished.length, icon: ListTodo, to: "/todos" },
    { label: "高风险事项", value: highRiskDeadlines.length + highRisks.length, icon: AlertTriangle, to: "/risks" },
    { label: "最近文书", value: recentDocs.length, icon: FileText, to: "/documents" },
  ];

  return (
    <div>
      <PageHeader title="首页仪表盘" description={`今天是 ${today},全部数据实时来自数据库。`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="group">
            <Card className="transition-colors group-hover:border-primary/40">
              <CardContent className="flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between">
                  <s.icon className="h-4 w-4 text-muted-foreground" />
                  <span className="text-[11px] text-muted-foreground">查看 →</span>
                </div>
                <div className="text-3xl font-semibold font-serif">{s.value}</div>
                <div className="text-xs text-muted-foreground">{s.label}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" />逾期时限</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overdue.length === 0 && <p className="text-sm text-muted-foreground">暂无逾期。</p>}
            {overdue.map((d) => {
              const b = deadlineBucket(d);
              return (
                <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3">
                  <div>
                    <div className="text-sm font-medium">{d.matter_text}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{projectName(d.matter_id)} · 截止 {d.due_date} · 责任 {d.responsible}</div>
                  </div>
                  <StatusPill tone={b.tone}>{b.label}</StatusPill>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">7 日内到期时限</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {within7.length === 0 && <p className="text-sm text-muted-foreground">近期无到期时限。</p>}
            {within7.map((d) => {
              const b = deadlineBucket(d);
              return (
                <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                  <div>
                    <div className="text-sm font-medium">{d.matter_text}</div>
                    <div className="mt-1 text-xs text-muted-foreground">{projectName(d.matter_id)} · 截止 {d.due_date} · 责任 {d.responsible}</div>
                  </div>
                  <StatusPill tone={b.tone}>{b.label}</StatusPill>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-destructive" />高风险事项</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {highRiskDeadlines.length === 0 && highRisks.length === 0 && <p className="text-sm text-muted-foreground">暂无。</p>}
            {highRiskDeadlines.map((d) => (
              <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{d.matter_text}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{projectName(d.matter_id)} · 时限 · 截止 {d.due_date}</div>
                </div>
                <StatusPill tone="destructive">高风险</StatusPill>
              </div>
            ))}
            {highRisks.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{r.title}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{projectName(r.matter_id)} · {r.status}</div>
                </div>
                <StatusPill tone="destructive">高风险</StatusPill>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">最近文书成果</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {recentDocs.length === 0 && <p className="text-sm text-muted-foreground">暂无。</p>}
            {recentDocs.map((d) => (
              <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{d.file_name}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{projectName(d.matter_id)} · {d.file_type} · {d.doc_date} · {d.version}</div>
                </div>
                <StatusPill tone={d.sent ? "success" : "muted"}>{d.sent ? "已发送" : "未发送"}</StatusPill>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
