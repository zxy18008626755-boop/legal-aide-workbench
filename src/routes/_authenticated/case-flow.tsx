import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  Scale,
} from "lucide-react";
import { PageHeader } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isCaseMatterType, type CaseMatterType } from "@/lib/case-flow";
import {
  buildLegalDeadlineOverview,
  type LegalDeadlineOverview,
  type WarningLevel,
} from "@/renderer/services/legal-deadline-service";
import {
  useList,
  type CaseDeadlineEvent,
  type CaseDeadlineExtension,
  type CaseDeadlinePosition,
  type CaseDeadlineSuspension,
  type CriminalMeasureTimeline,
  type Deadline,
  type DeadlineRule,
  type Matter,
  type StageWorkSuggestion,
  type Todo,
} from "@/lib/db";
import { isTodoActionable } from "@/lib/todo-status";

export const Route = createFileRoute("/_authenticated/case-flow")({
  component: CaseFlowPage,
});

function CaseFlowPage() {
  const matters = useList("matters").data ?? [];
  const deadlines = useList("deadlines").data ?? [];
  const todos = useList("todos").data ?? [];
  const deadlineRules = useList("deadline_rules").data ?? [];
  const positions = useList("case_deadline_positions").data ?? [];
  const events = useList("case_deadline_events").data ?? [];
  const suspensions = useList("case_deadline_suspensions").data ?? [];
  const extensions = useList("case_deadline_extensions").data ?? [];
  const suggestions = useList("stage_work_suggestions").data ?? [];
  const criminalMeasures = useList("criminal_measure_timeline").data ?? [];

  const caseMatters = matters.filter((matter) => isCaseMatterType(matter.type));
  const civilCases = caseMatters.filter((matter) => matter.type === "民事案件");
  const criminalCases = caseMatters.filter((matter) => matter.type === "刑事案件");
  const bankruptcyCases = caseMatters.filter((matter) => matter.type === "破产");
  const urgentCases = caseMatters.filter((matter) => {
    const overview = buildOverview(matter, {
      deadlineRules,
      positions,
      events,
      suspensions,
      extensions,
      suggestions,
      criminalMeasures,
    });
    const days = overview.calculation?.remainingDays;
    return days !== null && days !== undefined && days <= 7;
  });
  const pendingCases = caseMatters.filter((matter) => {
    const overview = buildOverview(matter, {
      deadlineRules,
      positions,
      events,
      suspensions,
      extensions,
      suggestions,
      criminalMeasures,
    });
    return !overview.rule || !overview.startDate;
  });

  return (
    <div>
      <PageHeader
        title="案件流程板"
        description="根据案件类型、当前环节和起算日期自动匹配流程期限规则，并提示临期风险。"
        actions={
          <Button asChild>
            <Link to="/projects">
              <FolderKanban className="h-4 w-4" />
              维护案件
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard icon={Scale} label="民事案件" value={civilCases.length} />
        <MetricCard icon={ClipboardList} label="刑事案件" value={criminalCases.length} />
        <MetricCard icon={FolderKanban} label="破产案件" value={bankruptcyCases.length} />
        <MetricCard icon={AlertTriangle} label="7 日内 / 逾期" value={urgentCases.length} urgent />
        <MetricCard icon={CalendarClock} label="待补环节 / 起算" value={pendingCases.length} />
      </div>

      <Tabs defaultValue="all" className="mt-6 space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="all">全部</TabsTrigger>
          <TabsTrigger value="civil">民事案件</TabsTrigger>
          <TabsTrigger value="criminal">刑事案件</TabsTrigger>
          <TabsTrigger value="bankruptcy">破产案件</TabsTrigger>
          <TabsTrigger value="urgent">临期 / 逾期</TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          <CaseGrid
            matters={caseMatters}
            deadlines={deadlines}
            todos={todos}
            deadlineRules={deadlineRules}
            positions={positions}
            events={events}
            suspensions={suspensions}
            extensions={extensions}
            suggestions={suggestions}
            criminalMeasures={criminalMeasures}
          />
        </TabsContent>
        <TabsContent value="civil">
          <CaseGrid
            matters={civilCases}
            deadlines={deadlines}
            todos={todos}
            deadlineRules={deadlineRules}
            positions={positions}
            events={events}
            suspensions={suspensions}
            extensions={extensions}
            suggestions={suggestions}
            criminalMeasures={criminalMeasures}
            emptyText="暂无民事案件。请先在项目 / 案件管理中新增或修改案件类型。"
          />
        </TabsContent>
        <TabsContent value="criminal">
          <CaseGrid
            matters={criminalCases}
            deadlines={deadlines}
            todos={todos}
            deadlineRules={deadlineRules}
            positions={positions}
            events={events}
            suspensions={suspensions}
            extensions={extensions}
            suggestions={suggestions}
            criminalMeasures={criminalMeasures}
            emptyText="暂无刑事案件。请先在项目 / 案件管理中新增或修改案件类型。"
          />
        </TabsContent>
        <TabsContent value="bankruptcy">
          <CaseGrid
            matters={bankruptcyCases}
            deadlines={deadlines}
            todos={todos}
            deadlineRules={deadlineRules}
            positions={positions}
            events={events}
            suspensions={suspensions}
            extensions={extensions}
            suggestions={suggestions}
            criminalMeasures={criminalMeasures}
            emptyText="暂无破产案件。请先在项目 / 案件管理中新增或修改案件类型。"
          />
        </TabsContent>
        <TabsContent value="urgent">
          <CaseGrid
            matters={urgentCases}
            deadlines={deadlines}
            todos={todos}
            deadlineRules={deadlineRules}
            positions={positions}
            events={events}
            suspensions={suspensions}
            extensions={extensions}
            suggestions={suggestions}
            criminalMeasures={criminalMeasures}
            emptyText="暂无 7 日内到期或已逾期的案件审限。"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  urgent = false,
}: {
  icon: typeof Scale;
  label: string;
  value: number;
  urgent?: boolean;
}) {
  return (
    <Card
      className={`h-full rounded-md ${urgent && value > 0 ? "border-destructive/30 bg-destructive/5" : ""}`}
    >
      <CardContent className="flex min-h-28 flex-col justify-between gap-3 p-4">
        <Icon
          className={
            urgent && value > 0 ? "h-4 w-4 text-destructive" : "h-4 w-4 text-muted-foreground"
          }
        />
        <div>
          <div className="font-serif text-3xl font-semibold leading-none">{value}</div>
          <div className="mt-2 text-sm leading-5 text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

type OverviewContext = {
  deadlineRules: DeadlineRule[];
  positions: CaseDeadlinePosition[];
  events: CaseDeadlineEvent[];
  suspensions: CaseDeadlineSuspension[];
  extensions: CaseDeadlineExtension[];
  suggestions: StageWorkSuggestion[];
  criminalMeasures: CriminalMeasureTimeline[];
};

type PillTone = "default" | "destructive" | "warning" | "info" | "success" | "muted";

function buildOverview(matter: Matter, context: OverviewContext) {
  return buildLegalDeadlineOverview({
    matter,
    rules: context.deadlineRules,
    positions: context.positions,
    events: context.events,
    suspensions: context.suspensions,
    extensions: context.extensions,
    suggestions: context.suggestions,
    criminalMeasures: context.criminalMeasures,
  });
}

function CaseGrid({
  matters,
  deadlines,
  todos,
  deadlineRules,
  positions,
  events,
  suspensions,
  extensions,
  suggestions,
  criminalMeasures,
  emptyText = "暂无案件。请先在项目 / 案件管理中把类型设为民事案件、刑事案件或破产。",
}: {
  matters: Matter[];
  deadlines: Deadline[];
  todos: Todo[];
  deadlineRules: DeadlineRule[];
  positions: CaseDeadlinePosition[];
  events: CaseDeadlineEvent[];
  suspensions: CaseDeadlineSuspension[];
  extensions: CaseDeadlineExtension[];
  suggestions: StageWorkSuggestion[];
  criminalMeasures: CriminalMeasureTimeline[];
  emptyText?: string;
}) {
  if (matters.length === 0) {
    return (
      <div className="rounded-md border border-border bg-card p-10 text-center text-sm text-muted-foreground">
        {emptyText}
      </div>
    );
  }

  const sorted = [...matters].sort((left, right) => {
    const leftOverview = buildOverview(left, {
      deadlineRules,
      positions,
      events,
      suspensions,
      extensions,
      suggestions,
      criminalMeasures,
    });
    const rightOverview = buildOverview(right, {
      deadlineRules,
      positions,
      events,
      suspensions,
      extensions,
      suggestions,
      criminalMeasures,
    });
    const leftDays = leftOverview.calculation?.remainingDays ?? Number.POSITIVE_INFINITY;
    const rightDays = rightOverview.calculation?.remainingDays ?? Number.POSITIVE_INFINITY;
    return leftDays - rightDays;
  });

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {sorted.map((matter) => (
        <CaseCard
          key={matter.id}
          matter={matter}
          deadlines={deadlines}
          todos={todos}
          overview={buildOverview(matter, {
            deadlineRules,
            positions,
            events,
            suspensions,
            extensions,
            suggestions,
            criminalMeasures,
          })}
        />
      ))}
    </div>
  );
}

function CaseCard({
  matter,
  deadlines,
  todos,
  overview,
}: {
  matter: Matter;
  deadlines: Deadline[];
  todos: Todo[];
  overview: LegalDeadlineOverview;
}) {
  const openDeadlines = deadlines.filter(
    (deadline) => deadline.matter_id === matter.id && deadline.status !== "已完成",
  );
  const openTodos = todos.filter((todo) => todo.matter_id === matter.id && isTodoActionable(todo));
  const type = matter.type as CaseMatterType;
  const calculation = overview.calculation;
  const tone = toneFromWarning(calculation?.warningLevel);
  const rule = overview.rule;
  const currentStatusLabel = calculation
    ? statusLabel(calculation.deadlineStatus)
    : overview.startDate
      ? "待匹配期限规则"
      : "待补起算日期";
  const suggestedTasks =
    overview.suggestions.length > 0
      ? overview.suggestions.map((suggestion) => suggestion.task_title)
      : ["补充案件类型、当前环节和起算日期", "由律师确认适用期限规则"];

  return (
    <Card className={`rounded-md ${tone === "destructive" ? "border-destructive/30" : ""}`}>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <CardTitle className="text-base leading-6">{matter.name}</CardTitle>
            <div className="mt-2 flex flex-wrap gap-1">
              <StatusPill
                tone={type === "刑事案件" ? "warning" : type === "破产" ? "success" : "info"}
              >
                {type}
              </StatusPill>
              <StatusPill tone={tone}>{calculation?.message ?? currentStatusLabel}</StatusPill>
              <StatusPill tone={rule ? "success" : "warning"}>
                {rule ? "已匹配期限规则" : "待匹配期限规则"}
              </StatusPill>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="w-fit">
            <Link to="/case-overview" search={{ matterId: matter.id }}>
              查看并推进阶段
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <InfoItem label="当前环节" value={overview.currentStageName} />
          <InfoItem label="起算事件" value={rule?.start_trigger ?? "待匹配"} />
          <InfoItem label="起算日期" value={overview.startDate ?? "未填写"} />
          <InfoItem label="法定期间" value={formatRuleDuration(rule)} />
          <InfoItem label="标准到期" value={calculation?.baseDueDate ?? "待计算"} />
          <InfoItem
            label="当前期限届满"
            value={calculation?.finalDueDate ?? calculation?.baseDueDate ?? "待计算"}
          />
          {overview.criminalMeasure && (
            <InfoItem
              label="当前强制措施"
              value={`${measureLabel(overview.criminalMeasure.measure_type)} / ${overview.criminalMeasure.start_date}`}
            />
          )}
          <InfoItem
            label="关联事项"
            value={`${openDeadlines.length} 个时限 / ${openTodos.length} 个待办`}
          />
        </div>

        <div className="rounded-md border border-border bg-muted/20 p-3 text-sm">
          <div className="mb-1 flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
            规则依据
          </div>
          <p className="leading-6 text-muted-foreground">
            {rule?.legal_basis ?? "当前环节暂无内置期限规则，需要律师人工确认。"}
          </p>
          {rule?.extension_approval_required && (
            <p className="mt-1 leading-6 text-muted-foreground">
              延长 / 特殊情形：{rule.extension_approval_required}
            </p>
          )}
          {rule?.notes && <p className="mt-1 leading-6 text-muted-foreground">{rule.notes}</p>}
        </div>

        <Tabs defaultValue="legal" className="space-y-3">
          <TabsList className="flex h-auto flex-wrap justify-start">
            <TabsTrigger value="legal">法定期限</TabsTrigger>
            <TabsTrigger value="facts">事实时间轴</TabsTrigger>
          </TabsList>
          <TabsContent value="legal" className="space-y-3">
            <div className="rounded-md border border-border bg-background p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-medium">{overview.currentStageName}</div>
                  <div className="mt-1 text-xs leading-5 text-muted-foreground">
                    {calculation
                      ? `${calculation.startDate} 起算，${calculation.finalDueDate} 届满`
                      : "请先补充当前阶段与起算日期，系统即可计算当前审限。"}
                  </div>
                </div>
                <StatusPill tone={tone}>{currentStatusLabel}</StatusPill>
              </div>
              {calculation && (
                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                  <InfoItem label="已过天数" value={`${calculation.elapsedDays ?? 0} 天`} />
                  <InfoItem
                    label="剩余天数"
                    value={
                      calculation.remainingDays !== null
                        ? `${calculation.remainingDays} 天`
                        : "待计算"
                    }
                  />
                  <InfoItem label="中止 / 顺延" value={`${calculation.suspendedDays} 天`} />
                </div>
              )}
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-3 text-sm">
              <div className="font-medium">下一节点</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {(overview.nextStageNames.length > 0
                  ? overview.nextStageNames
                  : ["待律师确认下一程序节点"]
                ).map((stageName) => (
                  <span
                    key={stageName}
                    className="rounded-md border border-border bg-background px-2 py-1 text-xs leading-5 text-muted-foreground"
                  >
                    {stageName}
                  </span>
                ))}
              </div>
            </div>
          </TabsContent>
          <TabsContent value="facts" className="space-y-2">
            {overview.events.length > 0 ? (
              overview.events.map((event) => (
                <div key={event.id} className="rounded-md border border-border bg-background p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-medium">{event.title}</div>
                    <StatusPill tone={toneFromWarning(event.warningLevel)}>
                      {statusLabel(event.status)}
                    </StatusPill>
                  </div>
                  <div className="mt-1 text-xs leading-5 text-muted-foreground">
                    发生 / 起算：{event.startDate ?? "未填写"}；期限届满：
                    {event.dueDate ?? "待计算"}
                    {event.remainingDays !== null ? `；剩余 ${event.remainingDays} 天` : ""}
                  </div>
                  {event.notes && (
                    <div className="mt-2 text-xs leading-5 text-muted-foreground">
                      {event.notes}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                暂无事实事件。后续可把拘留、逮捕、移送审查起诉、退回补充侦查、开庭、判决等节点登记到这里。
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div>
          <div className="mb-2 text-sm font-medium">律师工作建议</div>
          <div className="flex flex-wrap gap-2">
            {suggestedTasks.map((task) => (
              <span
                key={task}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs leading-5 text-muted-foreground"
              >
                {task}
              </span>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function InfoItem({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-muted/30 p-2">
      <div className="text-xs leading-5 text-muted-foreground">{label}</div>
      <div className="mt-0.5 break-words font-medium leading-6">{value}</div>
    </div>
  );
}

function toneFromWarning(level: WarningLevel | null | undefined): PillTone {
  if (level === "overdue") return "destructive";
  if (level === "critical" || level === "warning") return "warning";
  if (level === "notice") return "info";
  return "success";
}

function statusLabel(status: string | null | undefined) {
  const map: Record<string, string> = {
    not_started: "未开始",
    running: "进行中",
    near_due: "临期",
    due_today: "今日届满",
    overdue: "已逾期",
    completed: "已完成",
    suspended: "中止",
  };
  return status ? (map[status] ?? status) : "待确认";
}

function formatRuleDuration(rule: DeadlineRule | null) {
  if (!rule?.duration_value) return "待匹配";
  const unit = rule.duration_unit === "month" ? "个月" : "天";
  return `${rule.duration_value}${unit}`;
}

function measureLabel(value: string | null | undefined) {
  const map: Record<string, string> = {
    detention: "拘留",
    arrest: "逮捕",
    bail_pending_trial: "取保候审",
    residential_surveillance: "监视居住",
  };
  return value ? (map[value] ?? value) : "未登记";
}
