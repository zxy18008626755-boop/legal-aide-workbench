import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useStore, deadlineBucket, daysUntil } from "@/lib/store";
import { PageHeader } from "@/components/page-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileSpreadsheet, FileBarChart, AlarmClockCheck, ScrollText, Megaphone, Sparkles, Copy } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/ai")({
  head: () => ({ meta: [{ title: "AI 生成中心" }] }),
  component: Page,
});

type ActionKey = "weekly" | "stage" | "deadline" | "billable" | "remind";

const ACTIONS: { key: ActionKey; title: string; desc: string; icon: any }[] = [
  { key: "weekly",   title: "根据工作日志生成周报",   desc: "汇总本周日志,按项目/类型整理。", icon: FileSpreadsheet },
  { key: "stage",    title: "根据项目台账生成阶段性汇报", desc: "按项目阶段输出对客户的汇报。",   icon: FileBarChart },
  { key: "deadline", title: "根据法律时限生成提醒清单", desc: "按紧迫度排序,标注高风险。",     icon: AlarmClockCheck },
  { key: "billable", title: "根据文书成果生成工作量清单", desc: "按起草/修改成果生成工作量。",   icon: ScrollText },
  { key: "remind",   title: "根据待办事项生成催办清单", desc: "按责任人/截止生成催办文案。",     icon: Megaphone },
];

function Page() {
  const { db } = useStore();
  const [active, setActive] = useState<ActionKey | null>(null);
  const [output, setOutput] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const projectName = (id: string) => db.projects.find((p) => p.id === id)?.name ?? "—";

  const generate = (key: ActionKey) => {
    setActive(key); setLoading(true); setOutput("");
    setTimeout(() => {
      let text = "";
      const today = new Date().toISOString().slice(0, 10);
      if (key === "weekly") {
        const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 6);
        const ws = weekStart.toISOString().slice(0, 10);
        const logs = db.worklogs.filter((l) => l.date >= ws);
        text = `【本周工作周报】 ${ws} ~ ${today}\n共记录 ${logs.length} 条日志,总耗时 ${logs.reduce((s, l) => s + (l.hours || 0), 0)} 小时。\n\n`;
        const byProj: Record<string, typeof logs> = {};
        logs.forEach((l) => { (byProj[l.projectId] ??= []).push(l); });
        Object.entries(byProj).forEach(([pid, arr]) => {
          text += `■ ${projectName(pid)}\n`;
          arr.forEach((l) => { text += `  · ${l.date} [${l.workType}] ${l.content}  成果:${l.output || "—"}  下一步:${l.nextStep || "—"}\n`; });
          text += "\n";
        });
      } else if (key === "stage") {
        text = `【项目阶段性汇报】 ${today}\n\n`;
        db.projects.forEach((p) => {
          text += `■ ${p.name}(${p.type})\n  客户:${p.client}\n  当前阶段:${p.stage || "—"}\n  状态:${p.status}\n  备注:${p.notes || "—"}\n\n`;
        });
      } else if (key === "deadline") {
        const list = [...db.deadlines].filter((d) => d.status !== "已完成")
          .sort((a, b) => daysUntil(a.dueDate) - daysUntil(b.dueDate));
        text = `【法律时限提醒清单】 ${today}\n共 ${list.length} 项未完成时限。\n\n`;
        list.forEach((d) => {
          const b = deadlineBucket(d);
          text += `· [${b.label}] ${projectName(d.projectId)} - ${d.matter}  截止:${d.dueDate}  责任:${d.responsible}  风险:${d.risk}\n`;
        });
      } else if (key === "billable") {
        text = `【文书工作量清单】 ${today}\n共 ${db.docs.length} 份文书成果。\n\n`;
        db.docs.forEach((d) => {
          text += `· ${d.date} ${projectName(d.projectId)} - 《${d.fileName}》 ${d.fileType} ${d.version} 起草:${d.author} ${d.sent ? "(已发送)" : "(未发送)"}\n`;
        });
      } else if (key === "remind") {
        const list = db.todos.filter((t) => t.status !== "已完成");
        text = `【待办催办清单】 ${today}\n共 ${list.length} 项未完成待办。\n\n`;
        list.forEach((t) => {
          text += `· [${t.priority}优先] ${projectName(t.projectId)} - ${t.title}\n  责任:${t.responsible} 配合:${t.collaborator || "—"} 截止:${t.dueDate}\n  下一步:${t.nextAction || "—"}  障碍:${t.blocker || "—"}\n\n`;
        });
      }
      setOutput(text || "暂无数据。");
      setLoading(false);
    }, 400);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(output);
    toast.success("已复制到剪贴板");
  };

  return (
    <div>
      <PageHeader
        title="AI 生成中心"
        description="基于本地台账数据一键生成周报、汇报、提醒、催办、工作量等清单。"
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACTIONS.map((a) => (
          <Card key={a.key} className={active === a.key ? "border-primary/50" : ""}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <a.icon className="h-4 w-4 text-primary" />
                {a.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">{a.desc}</p>
              <Button size="sm" className="w-full" onClick={() => generate(a.key)} disabled={loading && active === a.key}>
                <Sparkles className="h-4 w-4" />
                {loading && active === a.key ? "生成中…" : "生成"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base">生成结果预览</CardTitle>
          {output && (
            <Button size="sm" variant="outline" onClick={copy}><Copy className="h-4 w-4" />复制</Button>
          )}
        </CardHeader>
        <CardContent>
          {output ? (
            <pre className="whitespace-pre-wrap rounded-md bg-muted/50 p-4 text-xs leading-relaxed text-foreground font-mono max-h-[520px] overflow-auto">
              {output}
            </pre>
          ) : (
            <p className="text-sm text-muted-foreground">点击上方按钮生成内容。当前为前端模拟,后续可接入 AI 接口。</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
