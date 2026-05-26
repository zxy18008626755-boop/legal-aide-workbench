import { createFileRoute, Link } from "@tanstack/react-router";
import { useStore, deadlineBucket, daysUntil } from "@/lib/store";
import { PageHeader } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlarmClock, CheckSquare, ClipboardList, FileText, AlertTriangle, ListTodo,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "首页仪表盘 — 律师工作台" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { db } = useStore();
  const todayStr = new Date().toISOString().slice(0, 10);

  const todayTodos = db.todos.filter(
    (t) => t.status !== "已完成" && (t.dueDate === todayStr || (t.dueDate && t.dueDate < todayStr)),
  );
  const within7 = db.deadlines.filter((d) => {
    if (d.status === "已完成") return false;
    const n = daysUntil(d.dueDate);
    return n <= 7;
  }).sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate));

  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 6);
  const weekStartStr = weekStart.toISOString().slice(0, 10);
  const weekLogs = db.worklogs.filter((l) => l.date >= weekStartStr);

  const unfinished = db.todos.filter((t) => t.status !== "已完成");
  const highRisk = db.deadlines.filter((d) => d.status !== "已完成" && d.risk === "高");
  const recentDocs = [...db.docs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";

  const stats = [
    { label: "今日待办", value: todayTodos.length, icon: CheckSquare, to: "/todos" },
    { label: "7 日内到期时限", value: within7.length, icon: AlarmClock, to: "/deadlines" },
    { label: "本周工作日志", value: weekLogs.length, icon: ClipboardList, to: "/worklogs" },
    { label: "未完成事项", value: unfinished.length, icon: ListTodo, to: "/todos" },
    { label: "高风险事项", value: highRisk.length, icon: AlertTriangle, to: "/deadlines" },
    { label: "最近文书成果", value: recentDocs.length, icon: FileText, to: "/documents" },
  ];

  return (
    <div>
      <PageHeader title="首页仪表盘" description={`今天是 ${todayStr},祝您工作顺利。`} />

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
          <CardHeader><CardTitle className="text-base">今日 / 逾期 待办</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {todayTodos.length === 0 && <p className="text-sm text-muted-foreground">暂无,做得很好。</p>}
            {todayTodos.map((t) => (
              <div key={t.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{t.title}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {projectName(t.projectId)} · 负责 {t.responsible || "—"} · 截止 {t.dueDate || "—"}
                  </div>
                </div>
                <StatusPill tone={t.priority === "高" ? "destructive" : t.priority === "中" ? "warning" : "muted"}>
                  {t.priority}优先
                </StatusPill>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">7 日内法律时限</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {within7.length === 0 && <p className="text-sm text-muted-foreground">近期无到期时限。</p>}
            {within7.map((d) => {
              const b = deadlineBucket(d);
              return (
                <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                  <div>
                    <div className="text-sm font-medium">{d.matter}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {projectName(d.projectId)} · 截止 {d.dueDate} · 责任 {d.responsible}
                    </div>
                  </div>
                  <StatusPill tone={b.tone}>{b.label}</StatusPill>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">高风险事项</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {highRisk.length === 0 && <p className="text-sm text-muted-foreground">暂无。</p>}
            {highRisk.map((d) => (
              <div key={d.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                <div>
                  <div className="text-sm font-medium">{d.matter}</div>
                  <div className="mt-1 text-xs text-muted-foreground">{projectName(d.projectId)} · 截止 {d.dueDate}</div>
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
                  <div className="text-sm font-medium">{d.fileName}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {projectName(d.projectId)} · {d.fileType} · {d.date} · {d.version}
                  </div>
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
