import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ClipboardList, FileSearch, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { BackupStatusPanel } from "@/components/system-health/backup-status-panel";
import { PageHeader, SectionCard, StatCard } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getDataAuditMarkdown,
  runDataAudit,
  type DataAuditIssue,
  type DataAuditReport,
} from "@/renderer/services/diagnostics-service";

export const Route = createFileRoute("/_authenticated/system-health")({
  component: SystemHealthPage,
});

function SystemHealthPage() {
  const [report, setReport] = useState<DataAuditReport | null>(null);
  const [markdown, setMarkdown] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const issueSummary = useMemo(() => summarizeIssues(report?.issues ?? []), [report]);

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const [nextReport, nextMarkdown] = await Promise.all([
        runDataAudit(),
        getDataAuditMarkdown(),
      ]);
      setReport(nextReport);
      setMarkdown(nextMarkdown);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "数据体检失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const issueCount = report?.issueCount ?? 0;
  const checkedAt = report?.checkedAt
    ? formatCheckedAt(report.checkedAt)
    : loading
      ? "检查中"
      : "-";
  const healthy = !loading && !error && issueCount === 0;

  return (
    <div>
      <PageHeader
        title="系统健康"
        description="这里集中查看本地数据体检结果，帮助发现案件关联断掉、归档文件丢失、文件路径异常等问题。"
        actions={
          <Button onClick={refresh} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            {loading ? "检查中" : "重新体检"}
          </Button>
        }
      />

      {error && (
        <div className="mb-5 rounded-md border border-destructive/40 bg-destructive/10 p-4 text-sm leading-6 text-destructive">
          {error}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <StatCard
          label="数据体检"
          value={healthy ? "正常" : loading ? "检查中" : `${issueCount} 个问题`}
          hint={healthy ? "未发现数据断链或归档异常" : "请查看下方体检明细"}
          icon={healthy ? CheckCircle2 : AlertTriangle}
        />
        <StatCard
          label="问题类型"
          value={issueSummary.length}
          hint="按问题类别汇总，便于集中处理"
          icon={ClipboardList}
        />
        <StatCard
          label="最近检查"
          value={checkedAt}
          hint="来自本机 SQLite 与归档目录"
          icon={FileSearch}
        />
      </div>

      <BackupStatusPanel />

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <SectionCard
          title="数据体检摘要"
          description="先看有没有问题，再看是哪一类问题；绿色代表目前未发现公开可见的数据异常。"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={healthy ? "success" : issueCount > 0 ? "warning" : "muted"}>
                {healthy ? "体检通过" : loading ? "检查中" : "需要关注"}
              </StatusPill>
              {report && (
                <StatusPill tone="info">共检查 {report.issues.length} 条问题记录</StatusPill>
              )}
            </div>
            {issueSummary.length === 0 ? (
              <div className="rounded-md border border-border bg-background/55 p-4 text-sm leading-6 text-muted-foreground">
                {loading ? (
                  "正在读取本地数据体检结果..."
                ) : (
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">本地数据看起来正常</p>
                    <p>No audit issues found.</p>
                    <p>当前没有发现案件关联断掉、归档文件丢失或文件路径异常。</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {issueSummary.map((item) => (
                  <div
                    key={item.type}
                    className="flex items-center justify-between gap-3 rounded-md border border-border bg-background/55 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-foreground">
                        {item.type}
                      </div>
                      <div className="text-xs leading-5 text-muted-foreground">
                        {issueTypeLabel(item.type)}
                      </div>
                      <div className="mt-1 text-xs leading-5 text-muted-foreground">
                        建议处理：{issueTypeAdvice(item.type)}
                      </div>
                    </div>
                    <StatusPill tone="warning">{item.count} 条</StatusPill>
                  </div>
                ))}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="体检报告"
          description="这份报告可以直接复制给维护人员，里面包含问题明细和建议处理方式。"
        >
          <Card className="border-dashed shadow-none">
            <CardHeader className="border-b border-border/80 pb-3">
              <CardTitle className="text-sm">数据体检 Markdown 报告</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <pre className="max-h-[34rem] overflow-auto whitespace-pre-wrap p-4 text-xs leading-6 text-foreground">
                {markdown || (loading ? "正在生成体检报告..." : "暂无体检报告")}
              </pre>
            </CardContent>
          </Card>
        </SectionCard>
      </div>
    </div>
  );
}

function summarizeIssues(issues: DataAuditIssue[]) {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    counts.set(issue.type, (counts.get(issue.type) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([type, count]) => ({ type, count }))
    .sort((left, right) => left.type.localeCompare(right.type));
}

function issueTypeLabel(type: string) {
  const labels: Record<string, string> = {
    orphan_matter_reference: "有记录还指向已经不存在的案件",
    missing_file_asset: "文件登记还在，但归档文件找不到",
    unsafe_file_asset_path: "文件路径跑出了安全归档目录",
    missing_local_file_link: "业务记录里的本地文件链接已经失效",
    unsafe_local_file_link: "业务记录里的本地文件链接路径不安全",
  };
  return labels[type] ?? "需要人工复核的数据问题";
}

function issueTypeAdvice(type: string) {
  const advice: Record<string, string> = {
    orphan_matter_reference:
      "打开对应记录，把它重新关联到正确案件；如果确实不需要，就清空这个案件关联。",
    missing_file_asset:
      "检查原文件是否还在；如果找得到，重新归档一次；如果找不到，请确认是否需要补传。",
    unsafe_file_asset_path: "不要继续使用这个路径，重新把文件导入到系统归档目录。",
    missing_local_file_link: "打开对应业务记录，重新选择有效文件；找不到原文件时先标记待补。",
    unsafe_local_file_link: "把文件重新导入系统归档目录，再替换业务记录里的旧链接。",
  };
  return advice[type] ?? "先查看下方 Markdown 报告，把表名、字段和值交给维护人员复核。";
}

function formatCheckedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
