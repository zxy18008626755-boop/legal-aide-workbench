import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, Copy, RefreshCw, Save, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-bits";
import { MatterSelect } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { AiIntakeDraft } from "@/lib/ai-intake";
import { resolveIntakeTarget, type IntakeDraftSubmission } from "@/lib/intake-persistence";
import {
  deadlineBucket,
  daysUntil,
  todayStr,
  useList,
  type Communication,
  type Deadline,
  type DocOutput,
  type Matter,
  type Risk,
  type Todo,
  type WorkLog,
} from "@/lib/db";
import { isTodoActionable } from "@/lib/todo-status";
import { getAiRuntimeStatus, sendAiChat } from "@/renderer/services/ai-service";
import {
  analyzeTaskIntakeLocally,
  analyzeTaskIntakeWithAi,
  useSaveIntakeDraft,
} from "@/renderer/services/ai-intake-service";
import type { AiRuntimeStatus } from "@/shared/types";

export const Route = createFileRoute("/_authenticated/ai")({
  component: AiPage,
});

function AiPage() {
  const matters = useList("matters").data ?? [];
  const workLogs = useList("work_logs").data ?? [];
  const deadlines = useList("deadlines").data ?? [];
  const todos = useList("todos").data ?? [];
  const docs = useList("documents").data ?? [];
  const risks = useList("risks").data ?? [];
  const communications = useList("communications").data ?? [];
  const saveIntake = useSaveIntakeDraft();

  const today = todayStr();
  const [intakeText, setIntakeText] = useState("");
  const [intakeMatterId, setIntakeMatterId] = useState<string | null>(null);
  const [intakeSubmission, setIntakeSubmission] = useState<IntakeDraftSubmission | null>(null);
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeReviewNeeded, setIntakeReviewNeeded] = useState(false);
  const intakeInputRevision = useRef(0);
  const intakeSaving = saveIntake.isPending;
  const [weekStart, setWeekStart] = useState(today);
  const [weekEnd, setWeekEnd] = useState(today);
  const [weekMatterId, setWeekMatterId] = useState<string | null>(null);
  const [reportMatterId, setReportMatterId] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<Record<string, string>>({});
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiOutput, setAiOutput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiRuntimeStatus | null>(null);
  const [includeAiContext, setIncludeAiContext] = useState(true);
  const [polishingKey, setPolishingKey] = useState<string | null>(null);

  const intakeTarget = intakeSubmission
    ? resolveIntakeTarget(intakeSubmission.draft, intakeSubmission.selectedMatterId)
    : null;
  const intakeTargetMatter =
    intakeTarget?.kind === "existing"
      ? matters.find((matter) => matter.id === intakeTarget.matterId)
      : undefined;
  const intakeTargetReady = Boolean(intakeTargetMatter || intakeTarget?.kind === "new");
  const intakeDestination = intakeTargetMatter
    ? `保存到「${intakeTargetMatter.name}」`
    : intakeTarget?.kind === "new"
      ? `新建「${intakeTarget.name}」并保存`
      : "请选择关联案件后重新拆解";

  const matterName = (id: string | null) =>
    matters.find((matter) => matter.id === id)?.name ?? "未关联项目/案件";
  const context = { matters, workLogs, deadlines, todos, docs, risks, communications, matterName };
  const setOutput = (key: string, value: string) =>
    setOutputs((current) => ({ ...current, [key]: value }));

  const refreshAiStatus = async () => {
    try {
      setAiStatus(await getAiRuntimeStatus());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "读取 AI 配置失败");
    }
  };

  useEffect(() => {
    void refreshAiStatus();
  }, []);

  const runAiChat = async () => {
    if (!aiPrompt.trim()) {
      toast.error("请先输入要让 DeepSeek 处理的内容");
      return;
    }

    setAiLoading(true);
    try {
      const response = await sendAiChat({
        messages: [
          {
            role: "system",
            content:
              "你是一个服务于律师本地工作台的中文法律业务助理。回答要清晰、稳妥、可直接复制到工作文档中；不要编造事实，遇到不确定内容要提示核实。",
          },
          {
            role: "user",
            content: `${includeAiContext ? `${buildAiContextSummary(context)}\n\n` : ""}${aiPrompt}`,
          },
        ],
        temperature: 0.3,
        maxTokens: 2400,
      });
      setAiOutput(response.content);
      toast.success(`DeepSeek 已返回，耗时 ${response.latencyMs}ms`);
      setAiStatus({
        configured: true,
        provider: response.provider,
        model: response.model,
        missing: [],
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "DeepSeek 调用失败");
    } finally {
      setAiLoading(false);
    }
  };

  const polishOutput = async (key: string, label: string) => {
    const source = outputs[key];
    if (!source?.trim()) {
      toast.error("请先生成本地草稿，再调用 DeepSeek 润色");
      return;
    }

    setPolishingKey(key);
    try {
      const response = await sendAiChat({
        messages: [
          {
            role: "system",
            content:
              "你是一个严谨的中文法律文书助理。请只基于用户提供的内容优化表达，保留所有事实、日期、金额、人名、案号和责任人，不新增事实。",
          },
          {
            role: "user",
            content: `请将下面这份${label}整理得更正式、清晰、适合直接复制给团队或客户。保留条目结构：\n\n${source}`,
          },
        ],
        temperature: 0.25,
        maxTokens: 2400,
      });
      setOutput(key, response.content);
      toast.success(`DeepSeek 已润色，耗时 ${response.latencyMs}ms`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "AI 润色失败");
    } finally {
      setPolishingKey(null);
    }
  };

  const intakeInput = () => ({
    text: intakeText,
    currentDate: today,
    selectedMatterId: intakeMatterId,
    matters: matters.map((matter) => ({
      id: matter.id,
      name: matter.name,
      type: matter.type,
      client: matter.client,
      opponent: matter.opponent,
      case_number: matter.case_number,
      stage: matter.stage,
    })),
  });

  const invalidateIntakeReview = () => {
    intakeInputRevision.current += 1;
    if (intakeSubmission || intakeLoading) setIntakeReviewNeeded(true);
    setIntakeSubmission(null);
  };

  const runIntake = async (mode: "ai" | "local") => {
    if (intakeSaving || intakeLoading) return;
    if (!intakeText.trim()) {
      toast.error("请先输入要识别的任务或案件信息");
      return;
    }

    const input = intakeInput();
    const revision = intakeInputRevision.current;
    const useLocalRules = mode === "local";
    const analyze = useLocalRules ? analyzeTaskIntakeLocally : analyzeTaskIntakeWithAi;
    setIntakeLoading(true);
    try {
      const draft = await analyze(input);
      if (revision !== intakeInputRevision.current) return;

      setIntakeSubmission({
        draft,
        selectedMatterId: input.selectedMatterId,
        submissionId: crypto.randomUUID(),
      });
      setIntakeReviewNeeded(false);
      toast.success(useLocalRules ? "已用本地规则生成结构化草稿" : "DeepSeek 已拆解任务和时限");
    } catch (error) {
      if (revision === intakeInputRevision.current) {
        toast.error(
          error instanceof Error
            ? error.message
            : useLocalRules
              ? "本地拆解失败"
              : "DeepSeek 拆解失败",
        );
      }
    } finally {
      setIntakeLoading(false);
    }
  };

  const saveIntakeDraft = async () => {
    if (!intakeSubmission || !intakeTargetReady || intakeSaving || intakeLoading) return;
    try {
      const result = await saveIntake.mutateAsync(intakeSubmission);

      toast.success(`已添加 ${result.tasksCreated} 条任务、${result.deadlinesCreated} 条时限`);
      setIntakeText("");
      setIntakeSubmission(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存草稿失败");
    }
  };

  return (
    <div>
      <PageHeader
        title="AI 生成中心"
        description="基于本地台账数据生成可复制的工作文本和结构化草稿。"
      />

      <Tabs defaultValue="chat" className="space-y-4">
        <TabsList className="grid h-auto grid-cols-2 gap-1 p-1 sm:grid-cols-4 xl:inline-grid xl:grid-cols-7">
          <TabsTrigger className="min-h-9" value="chat">
            DeepSeek 对话
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="intake">
            智能录入
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="weekly">
            周报
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="deadlines">
            时限提醒
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="workload">
            工作量清单
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="todos">
            催办清单
          </TabsTrigger>
          <TabsTrigger className="min-h-9" value="matter">
            阶段汇报
          </TabsTrigger>
        </TabsList>

        <TabsContent value="chat">
          <AiChatPanel
            prompt={aiPrompt}
            output={aiOutput}
            loading={aiLoading}
            status={aiStatus}
            includeContext={includeAiContext}
            onPromptChange={setAiPrompt}
            onIncludeContextChange={setIncludeAiContext}
            onRun={runAiChat}
            onRefreshStatus={refreshAiStatus}
            onCopy={() => copyText(aiOutput)}
          />
        </TabsContent>

        <TabsContent value="intake">
          <Card className="rounded-md">
            <CardHeader>
              <CardTitle className="text-base">文字 AI 拆解任务、负责人和时限</CardTitle>
              <p className="text-sm leading-6 text-muted-foreground">
                输入自然语言，DeepSeek
                会拆成可确认的任务草稿和时限草稿；确认后可一键写入待办事项和法律时限。
              </p>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-5 xl:grid-cols-[20rem_1fr]">
                <FieldBlock label="优先关联案件">
                  <fieldset disabled={intakeSaving} data-intake-matter>
                    <MatterSelect
                      value={intakeMatterId}
                      onChange={(matterId) => {
                        if (intakeSaving || matterId === intakeMatterId) return;
                        invalidateIntakeReview();
                        setIntakeMatterId(matterId);
                      }}
                      matters={matters}
                    />
                  </fieldset>
                </FieldBlock>
                <FieldBlock label="原始输入">
                  <Textarea
                    data-intake-input
                    value={intakeText}
                    onChange={(event) => {
                      invalidateIntakeReview();
                      setIntakeText(event.target.value);
                    }}
                    disabled={intakeSaving}
                    className="min-h-40 leading-6"
                    placeholder="例如：张律师负责明天联系当事人补委托手续；王律师周五前完成阅卷摘录；6月18日前由李律师提交取保候审申请，并提醒复核期限依据。"
                  />
                </FieldBlock>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => void runIntake("ai")}
                  disabled={intakeLoading || intakeSaving}
                >
                  <Sparkles className="h-4 w-4" />
                  {intakeLoading ? "拆解中..." : "DeepSeek 拆解"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => void runIntake("local")}
                  disabled={intakeLoading || intakeSaving}
                >
                  本地备用拆解
                </Button>
                <Button
                  variant="outline"
                  onClick={saveIntakeDraft}
                  disabled={!intakeTargetReady || intakeLoading || intakeSaving}
                >
                  <Save className="h-4 w-4" />
                  {intakeSaving ? "添加中..." : "一键添加到任务和时限"}
                </Button>
              </div>
              {intakeReviewNeeded && (
                <p
                  data-intake-review-status
                  role="status"
                  className="text-sm text-muted-foreground"
                >
                  输入或关联案件已修改，请重新拆解并核对草稿。
                </p>
              )}
              {intakeSubmission && (
                <IntakeDraftPreview
                  draft={intakeSubmission.draft}
                  destination={intakeDestination}
                  destinationReady={intakeTargetReady}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="weekly">
          <GeneratorPanel
            title="根据工作日志生成周报"
            output={outputs.weekly ?? ""}
            onCopy={() => copyText(outputs.weekly ?? "")}
            onAiPolish={() => polishOutput("weekly", "工作周报")}
            polishing={polishingKey === "weekly"}
            controls={
              <>
                <FieldBlock label="开始日期">
                  <Input
                    type="date"
                    value={weekStart}
                    onChange={(event) => setWeekStart(event.target.value)}
                  />
                </FieldBlock>
                <FieldBlock label="结束日期">
                  <Input
                    type="date"
                    value={weekEnd}
                    onChange={(event) => setWeekEnd(event.target.value)}
                  />
                </FieldBlock>
                <FieldBlock label="项目 / 案件">
                  <MatterSelect value={weekMatterId} onChange={setWeekMatterId} matters={matters} />
                </FieldBlock>
                <Button
                  onClick={() =>
                    setOutput(
                      "weekly",
                      buildWeeklyReport(context, {
                        start: weekStart,
                        end: weekEnd,
                        matterId: weekMatterId,
                      }),
                    )
                  }
                >
                  <Sparkles className="h-4 w-4" />
                  生成
                </Button>
              </>
            }
          />
        </TabsContent>

        <TabsContent value="deadlines">
          <GeneratorPanel
            title="生成近期时限提醒"
            output={outputs.deadlines ?? ""}
            onCopy={() => copyText(outputs.deadlines ?? "")}
            onAiPolish={() => polishOutput("deadlines", "时限提醒")}
            polishing={polishingKey === "deadlines"}
            controls={
              <Button onClick={() => setOutput("deadlines", buildDeadlineReminder(context))}>
                <Sparkles className="h-4 w-4" />
                生成
              </Button>
            }
          />
        </TabsContent>

        <TabsContent value="workload">
          <GeneratorPanel
            title="生成工作量清单"
            output={outputs.workload ?? ""}
            onCopy={() => copyText(outputs.workload ?? "")}
            onAiPolish={() => polishOutput("workload", "工作量清单")}
            polishing={polishingKey === "workload"}
            controls={
              <Button onClick={() => setOutput("workload", buildWorkloadList(context))}>
                <Sparkles className="h-4 w-4" />
                生成
              </Button>
            }
          />
        </TabsContent>

        <TabsContent value="todos">
          <GeneratorPanel
            title="生成催办清单"
            output={outputs.todos ?? ""}
            onCopy={() => copyText(outputs.todos ?? "")}
            onAiPolish={() => polishOutput("todos", "催办清单")}
            polishing={polishingKey === "todos"}
            controls={
              <Button onClick={() => setOutput("todos", buildTodoReminder(context))}>
                <Sparkles className="h-4 w-4" />
                生成
              </Button>
            }
          />
        </TabsContent>

        <TabsContent value="matter">
          <GeneratorPanel
            title="生成项目 / 案件阶段汇报"
            output={outputs.matter ?? ""}
            onCopy={() => copyText(outputs.matter ?? "")}
            onAiPolish={() => polishOutput("matter", "项目 / 案件阶段汇报")}
            polishing={polishingKey === "matter"}
            controls={
              <>
                <FieldBlock label="项目 / 案件">
                  <MatterSelect
                    value={reportMatterId}
                    onChange={setReportMatterId}
                    matters={matters}
                  />
                </FieldBlock>
                <Button
                  onClick={() => {
                    if (!reportMatterId) {
                      toast.error("请选择项目 / 案件");
                      return;
                    }
                    setOutput("matter", buildMatterReport(context, reportMatterId));
                  }}
                >
                  <Sparkles className="h-4 w-4" />
                  生成
                </Button>
              </>
            }
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function FieldBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Label className="mb-2 block text-xs font-medium leading-5 text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function AiChatPanel({
  prompt,
  output,
  loading,
  status,
  includeContext,
  onPromptChange,
  onIncludeContextChange,
  onRun,
  onRefreshStatus,
  onCopy,
}: {
  prompt: string;
  output: string;
  loading: boolean;
  status: AiRuntimeStatus | null;
  includeContext: boolean;
  onPromptChange: (value: string) => void;
  onIncludeContextChange: (value: boolean) => void;
  onRun: () => void;
  onRefreshStatus: () => void;
  onCopy: () => void;
}) {
  return (
    <Card className="rounded-md">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-primary" />
              DeepSeek 直接调用
            </CardTitle>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              这里会通过后端接口调用云端模型，页面不会直接接触模型密钥。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone={status?.configured ? "success" : "warning"}>
              {status?.configured ? "已配置" : "待配置"}
            </StatusPill>
            {status?.model && <StatusPill tone="info">{status.model}</StatusPill>}
            <Button variant="outline" size="sm" onClick={onRefreshStatus}>
              <RefreshCw className="h-4 w-4" />
              刷新状态
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {status && !status.configured && (
          <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm leading-6">
            AI 配置不完整，缺少：{status.missing.join(", ")}
          </div>
        )}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-3">
            <FieldBlock label="给 DeepSeek 的指令">
              <Textarea
                value={prompt}
                onChange={(event) => onPromptChange(event.target.value)}
                className="min-h-80"
                placeholder="例如：根据当前案件台账，帮我整理一份明天上午团队例会要看的风险提示和待办清单。"
              />
            </FieldBlock>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={includeContext}
                onChange={(event) => onIncludeContextChange(event.target.checked)}
                className="h-4 w-4"
              />
              自动带入当前本地台账概览
            </label>
            <Button onClick={onRun} disabled={loading || !status?.configured}>
              <Sparkles className="h-4 w-4" />
              {loading ? "调用中..." : "调用 DeepSeek"}
            </Button>
          </div>
          <div className="rounded-md border border-border bg-background">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="text-sm font-medium">AI 返回结果</div>
              <Button variant="outline" size="sm" onClick={onCopy} disabled={!output}>
                <Copy className="h-4 w-4" />
                复制
              </Button>
            </div>
            <pre className="min-h-80 whitespace-pre-wrap p-4 text-sm leading-7 text-foreground sm:p-5">
              {output || "调用后会在这里显示 DeepSeek 返回内容。"}
            </pre>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function GeneratorPanel({
  title,
  controls,
  output,
  onCopy,
  onAiPolish,
  polishing = false,
}: {
  title: string;
  controls: ReactNode;
  output: string;
  onCopy: () => void;
  onAiPolish?: () => void;
  polishing?: boolean;
}) {
  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-4 rounded-md border border-border bg-muted/20 p-4">
          {controls}
        </div>
        <div className="rounded-md border border-border bg-background">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="text-sm font-medium">生成结果</div>
            <div className="flex flex-wrap justify-end gap-2">
              {onAiPolish && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onAiPolish}
                  disabled={!output || polishing}
                >
                  <Wand2 className="h-4 w-4" />
                  {polishing ? "润色中..." : "AI 润色"}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={onCopy} disabled={!output}>
                <Copy className="h-4 w-4" />
                复制
              </Button>
            </div>
          </div>
          <pre className="min-h-72 whitespace-pre-wrap p-4 text-sm leading-7 text-foreground sm:p-5">
            {output || "点击生成后显示内容。"}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

function IntakeDraftPreview({
  draft,
  destination,
  destinationReady,
}: {
  draft: AiIntakeDraft;
  destination: string;
  destinationReady: boolean;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <Card className="rounded-md xl:col-span-3">
        <CardHeader>
          <CardTitle className="text-base">识别摘要</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6">
          <p>{draft.summary}</p>
          <div className="flex flex-wrap gap-2">
            <span data-intake-destination>
              <StatusPill tone={destinationReady ? "success" : "warning"}>{destination}</StatusPill>
            </span>
            <StatusPill tone="info">置信度：{draft.case_match.confidence}</StatusPill>
          </div>
          <p className="text-muted-foreground">{draft.case_match.reason}</p>
        </CardContent>
      </Card>
      <PreviewList
        title={`待办草稿（${draft.tasks.length}）`}
        empty="暂无待办"
        items={draft.tasks.map((task) =>
          [
            task.title,
            `负责人：${task.responsible || "-"}`,
            `截止：${task.due_date || "-"}`,
            `优先级：${task.priority}`,
            task.next_action ? `下一步：${task.next_action}` : null,
          ]
            .filter(Boolean)
            .join(" / "),
        )}
      />
      <PreviewList
        title={`时限草稿（${draft.deadlines.filter((item) => item.due_date).length}）`}
        empty="暂无时限"
        items={draft.deadlines.map((deadline) =>
          [
            deadline.matter_text,
            `负责人：${deadline.responsible || "-"}`,
            `截止：${deadline.due_date || "-"}`,
            `风险：${deadline.risk}`,
            deadline.basis ? `依据：${deadline.basis}` : null,
          ]
            .filter(Boolean)
            .join(" / "),
        )}
      />
      <PreviewList title="待确认问题" empty="暂无问题" items={draft.questions} />
    </div>
  );
}

function PreviewList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <Card className="rounded-md">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
        {items.map((item) => (
          <div
            key={item}
            className="rounded-md border border-border bg-background/60 p-3 text-sm leading-6"
          >
            {item}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

type GeneratorContext = {
  matters: Matter[];
  workLogs: WorkLog[];
  deadlines: Deadline[];
  todos: Todo[];
  docs: DocOutput[];
  risks: Risk[];
  communications: Communication[];
  matterName: (id: string | null) => string;
};

function buildAiContextSummary(ctx: GeneratorContext) {
  const activeMatters = ctx.matters.filter((matter) => matter.status !== "已结案");
  const pendingTodos = ctx.todos
    .filter(isTodoActionable)
    .slice(0, 8)
    .map(
      (todo, index) =>
        `${index + 1}. ${ctx.matterName(todo.matter_id)}｜${todo.title}｜截止：${todo.due_date || "-"}｜优先级：${todo.priority}`,
    );
  const pendingDeadlines = ctx.deadlines
    .filter((deadline) => deadline.status !== "已完成")
    .sort((a, b) => daysUntil(a.due_date) - daysUntil(b.due_date))
    .slice(0, 8)
    .map((deadline, index) => {
      const bucket = deadlineBucket(deadline);
      return `${index + 1}. ${ctx.matterName(deadline.matter_id)}｜${deadline.matter_text}｜${bucket.label}｜截止：${deadline.due_date}`;
    });
  const highRisks = ctx.risks
    .filter((risk) => risk.level === "高" && risk.status !== "已化解")
    .slice(0, 6)
    .map(
      (risk, index) =>
        `${index + 1}. ${ctx.matterName(risk.matter_id)}｜${risk.title}｜${risk.status}`,
    );

  return [
    "以下是本地台账概览，供回答时参考；如果信息不足，请提示用户核实：",
    `- 项目/案件总数：${ctx.matters.length}，未结案件：${activeMatters.length}`,
    `- 可推进待办：${ctx.todos.filter(isTodoActionable).length}`,
    `- 未完成时限：${ctx.deadlines.filter((deadline) => deadline.status !== "已完成").length}`,
    `- 高风险事项：${ctx.risks.filter((risk) => risk.level === "高").length}`,
    "",
    "近期待办：",
    ...(pendingTodos.length ? pendingTodos : ["暂无"]),
    "",
    "近期时限：",
    ...(pendingDeadlines.length ? pendingDeadlines : ["暂无"]),
    "",
    "高风险事项：",
    ...(highRisks.length ? highRisks : ["暂无"]),
  ].join("\n");
}

function buildWeeklyReport(
  ctx: GeneratorContext,
  options: { start: string; end: string; matterId: string | null },
) {
  const logs = ctx.workLogs.filter((log) => {
    const inRange = log.log_date >= options.start && log.log_date <= options.end;
    const inMatter = !options.matterId || log.matter_id === options.matterId;
    return inRange && inMatter;
  });

  const totalHours = logs.reduce((sum, log) => sum + Number(log.hours ?? 0), 0);
  const lines = [
    `工作周报（${options.start} 至 ${options.end}）`,
    options.matterId ? `项目 / 案件：${ctx.matterName(options.matterId)}` : "项目 / 案件：全部",
    "",
    `一、工作概览`,
    `本周期共记录工作 ${logs.length} 项，累计 ${totalHours.toFixed(2)} 小时。`,
    "",
    "二、主要工作",
    ...logs.map(
      (log, index) =>
        `${index + 1}. ${log.log_date}｜${ctx.matterName(log.matter_id)}｜${log.content}${log.output ? `｜成果：${log.output}` : ""}`,
    ),
  ];

  if (logs.length === 0) lines.push("暂无符合条件的工作日志。");
  return lines.join("\n");
}

function buildDeadlineReminder(ctx: GeneratorContext) {
  const items = ctx.deadlines
    .filter((deadline) => deadline.status !== "已完成")
    .filter((deadline) => Number.isFinite(daysUntil(deadline.due_date)))
    .sort((a, b) => daysUntil(a.due_date) - daysUntil(b.due_date))
    .slice(0, 20);

  return [
    "近期法律时限提醒",
    "",
    ...items.map((deadline, index) => {
      const bucket = deadlineBucket(deadline);
      return `${index + 1}. ${bucket.label}｜${ctx.matterName(deadline.matter_id)}｜${deadline.matter_text}｜截止 ${deadline.due_date}｜责任人：${deadline.responsible || "-"}`;
    }),
    items.length === 0 ? "暂无待提醒时限。" : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildWorkloadList(ctx: GeneratorContext) {
  const logs = [...ctx.workLogs].slice(0, 30);
  return [
    "工作量清单",
    "",
    ...logs.map(
      (log, index) =>
        `${index + 1}. ${log.log_date}｜${ctx.matterName(log.matter_id)}｜${log.content}｜${Number(log.hours ?? 0).toFixed(2)} 小时`,
    ),
    logs.length === 0 ? "暂无工作日志。" : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildTodoReminder(ctx: GeneratorContext) {
  const pending = ctx.todos
    .filter(isTodoActionable)
    .sort((a, b) =>
      String(a.due_date ?? "9999-12-31").localeCompare(String(b.due_date ?? "9999-12-31")),
    )
    .slice(0, 30);

  return [
    "待办催办清单",
    "",
    ...pending.map(
      (todo, index) =>
        `${index + 1}. ${ctx.matterName(todo.matter_id)}｜${todo.title}｜截止：${todo.due_date || "-"}｜责任人：${todo.responsible || "-"}｜优先级：${todo.priority}`,
    ),
    pending.length === 0 ? "暂无未完成待办。" : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildMatterReport(ctx: GeneratorContext, matterId: string) {
  const matter = ctx.matters.find((item) => item.id === matterId);
  if (!matter) return "未找到该项目 / 案件。";

  const logs = ctx.workLogs.filter((log) => log.matter_id === matterId).slice(0, 12);
  const deadlines = ctx.deadlines.filter(
    (deadline) => deadline.matter_id === matterId && deadline.status !== "已完成",
  );
  const todos = ctx.todos.filter((todo) => todo.matter_id === matterId && isTodoActionable(todo));
  const risks = ctx.risks.filter((risk) => risk.matter_id === matterId && risk.status !== "已化解");
  const docs = ctx.docs.filter((doc) => doc.matter_id === matterId).slice(0, 12);

  return [
    `项目 / 案件阶段汇报：${matter.name}`,
    "",
    `一、基本信息`,
    `类型：${matter.type}｜状态：${matter.status}｜阶段：${matter.stage || "-"}｜负责人：${matter.owner || "-"}`,
    `客户 / 委托人：${matter.client || "-"}｜对方主体：${matter.opponent || "-"}｜案号：${matter.case_number || "-"}`,
    "",
    `二、近期工作`,
    ...(logs.length
      ? logs.map((log, index) => `${index + 1}. ${log.log_date}｜${log.content}`)
      : ["暂无工作日志。"]),
    "",
    `三、未完成待办`,
    ...(todos.length
      ? todos.map(
          (todo, index) =>
            `${index + 1}. ${todo.title}｜截止：${todo.due_date || "-"}｜责任人：${todo.responsible || "-"}`,
        )
      : ["暂无未完成待办。"]),
    "",
    `四、待关注时限`,
    ...(deadlines.length
      ? deadlines.map(
          (deadline, index) =>
            `${index + 1}. ${deadline.matter_text}｜截止：${deadline.due_date}｜风险：${deadline.risk}`,
        )
      : ["暂无待关注时限。"]),
    "",
    `五、风险与文书`,
    `风险事项：${risks.length} 项；文书成果：${docs.length} 项。`,
  ].join("\n");
}

async function copyText(text: string) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    toast.success("已复制");
  } catch {
    toast.error("复制失败，请手动选择文本复制");
  }
}
