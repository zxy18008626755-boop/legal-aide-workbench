import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlarmClock,
  Bot,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  FileText,
  FileUp,
  Landmark,
  ListTodo,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Route as RouteIcon,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { CaseLegalTimeline } from "@/components/case-legal-timeline";
import { AdvanceLegalStageDialog } from "@/components/advance-legal-stage-dialog";
import { CaseWorkspaceNav } from "@/components/case-workspace-nav";
import { useCaseScheduleData } from "@/renderer/services/use-work-schedule-data";
import { scheduleToday } from "@/renderer/services/work-schedule-service";
import { CaseScheduleSummary } from "@/components/case-schedule-summary";
import {
  buildCaseImportantEvents,
  type CaseImportantEvent,
} from "@/renderer/services/important-event-service";
import { PageHeader } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildLegalDeadlineOverview,
  buildTimelineItems,
  calculateDeadline,
  findRuleForMatter,
  formatRuleDuration,
  getCaseRules,
  getCaseTypeCode,
  getDeadlineRulesForNode,
  getProcedureNodes,
  parseNextStageCodes,
  type DeadlineStatus,
  type TimelineItem,
} from "@/renderer/services/legal-deadline-service";
import { useSetLegalStage } from "@/renderer/services/legal-stage-workflow-service";
import { useCaseMatterContext } from "@/hooks/use-case-matter-context";
import { supportsCaseMajorEvents } from "@/lib/case-context";
import {
  todayStr,
  useList,
  useUpsert,
  type CaseDeadlinePosition,
  type CriminalMeasureTimeline,
  type DeadlineRule,
  type Matter,
  type ProcedureNode,
} from "@/lib/db";
import { isTodoActionable } from "@/lib/todo-status";

export const Route = createFileRoute("/_authenticated/case-overview")({
  component: CaseOverviewPage,
});

const EMPTY_LIST: never[] = [];

type CriminalMeasureValue =
  | "none"
  | "criminal_detention"
  | "arrest"
  | "bail_pending_trial"
  | "residential_surveillance";

type PillTone = ComponentProps<typeof StatusPill>["tone"];

function CaseOverviewPage() {
  const mattersQuery = useList("matters");
  const matters = mattersQuery.data ?? EMPTY_LIST;
  const rules = useList("deadline_rules").data ?? EMPTY_LIST;
  const procedureNodes = useList("procedure_nodes").data ?? EMPTY_LIST;
  const positions = useList("case_deadline_positions").data ?? EMPTY_LIST;
  const events = useList("case_deadline_events").data ?? EMPTY_LIST;
  const suspensions = useList("case_deadline_suspensions").data ?? EMPTY_LIST;
  const extensions = useList("case_deadline_extensions").data ?? EMPTY_LIST;
  const suggestions = useList("stage_work_suggestions").data ?? EMPTY_LIST;
  const measures = useList("criminal_measure_timeline").data ?? EMPTY_LIST;
  const documents = useList("documents").data ?? EMPTY_LIST;
  const claims = useList("claims").data ?? EMPTY_LIST;
  const assets = useList("assets").data ?? EMPTY_LIST;
  const notices = useList("notices").data ?? EMPTY_LIST;
  const todos = useList("todos").data ?? EMPTY_LIST;
  const risks = useList("risks").data ?? EMPTY_LIST;
  const expenses = useList("expenses").data ?? EMPTY_LIST;
  const agentFees = useList("agent_fees").data ?? EMPTY_LIST;
  const worklogs = useList("work_logs").data ?? EMPTY_LIST;
  const communications = useList("communications").data ?? EMPTY_LIST;
  const majorEventsQuery = useList("case_major_events");
  const majorEvents = majorEventsQuery.data ?? EMPTY_LIST;
  const calendarEventsQuery = useList("calendar_events");
  const calendarEvents = calendarEventsQuery.data ?? EMPTY_LIST;
  const setLegalStage = useSetLegalStage();
  const upsertTodo = useUpsert("todos");
  const upsertRisk = useUpsert("risks");
  const upsertDocument = useUpsert("documents");
  const upsertNotice = useUpsert("notices");
  const upsertEvent = useUpsert("case_deadline_events");

  const caseMatters = useMemo(
    () => matters.filter((matter) => getCaseTypeCode(matter.type) !== "other"),
    [matters],
  );
  const { selectedMatter, selectMatter } = useCaseMatterContext({
    allMatters: matters,
    eligibleMatters: caseMatters,
    loading: mattersQuery.isLoading || mattersQuery.isError,
  });
  const scheduleData = useCaseScheduleData(scheduleToday());
  const position = selectedMatter
    ? (positions.find((item) => item.case_id === selectedMatter.id) ?? null)
    : null;
  const currentRule = rules.find(
    (rule) =>
      rule.id === position?.deadline_rule_id &&
      rule.enabled &&
      rule.case_type === getCaseTypeCode(selectedMatter?.type),
  );
  const currentPlan =
    scheduleData.plans.find(
      (plan) => plan.matterId === selectedMatter?.id && plan.sourceKind === "stage",
    ) ??
    scheduleData.plans.find(
      (plan) =>
        plan.matterId === selectedMatter?.id &&
        plan.sourceKind === "measure" &&
        ["bail_pending_trial", "residential_surveillance"].includes(plan.stageCode) &&
        (position
          ? position.current_stage_code === plan.stageCode ||
            currentRule?.stage_code === plan.stageCode
          : selectedMatter?.stage === plan.stageCode ||
            selectedMatter?.stage === plan.rule?.stage_name),
    ) ??
    null;
  const overview = selectedMatter
    ? buildLegalDeadlineOverview({
        matter: selectedMatter,
        rules,
        procedureNodes,
        positions,
        events,
        suspensions,
        extensions,
        suggestions,
        criminalMeasures: measures,
        currentPlan,
      })
    : null;
  const timelineItems = useMemo(
    () =>
      selectedMatter
        ? buildTimelineItems({
            matter: selectedMatter,
            rules,
            procedureNodes,
            position,
            events,
            suspensions,
            extensions,
            documents,
            currentPlan,
          })
        : [],
    [
      documents,
      events,
      extensions,
      position,
      procedureNodes,
      rules,
      selectedMatter,
      suspensions,
      currentPlan,
    ],
  );
  const currentItem = timelineItems.find((item) => item.isCurrent) ?? null;

  const caseDocuments = selectedMatter
    ? documents.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseClaims = selectedMatter
    ? claims.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseAssets = selectedMatter
    ? assets.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseNotices = selectedMatter
    ? notices.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseTodos = selectedMatter
    ? todos.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const activeCaseTodos = caseTodos.filter(isTodoActionable);
  const caseRisks = selectedMatter
    ? risks.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseExpenses = selectedMatter
    ? expenses.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseAgentFees = selectedMatter
    ? agentFees.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseLogs = selectedMatter
    ? worklogs.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseCommunications = selectedMatter
    ? communications.filter((item) => item.matter_id === selectedMatter.id)
    : [];
  const caseImportantEvents = useMemo(
    () =>
      buildCaseImportantEvents({
        majorEvents,
        calendarEvents,
        matterId: selectedMatter?.id,
      }),
    [calendarEvents, majorEvents, selectedMatter?.id],
  );
  const debtTasks = activeCaseTodos.filter((item) =>
    includesAny(`${item.title} ${item.source ?? ""}`, ["债权", "申报", "审查"]),
  );
  const assetTasks = activeCaseTodos.filter((item) =>
    includesAny(item.title, ["资产", "财产", "盘点", "处置"]),
  );
  const generatedDocTasks = activeCaseTodos.filter((item) =>
    includesAny(`${item.title} ${item.source ?? ""}`, ["文书", "起草", "生成", "模板"]),
  );

  return (
    <div>
      <PageHeader
        title="案件工作台"
        description="以案件为核心汇总阶段、时限、债权、资产、材料、文书、费用、日志、风险、通知和 AI 辅助。"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link
                to="/case-timeline"
                search={selectedMatter ? { matterId: selectedMatter.id } : {}}
                data-case-route-link="/case-timeline"
              >
                <RouteIcon className="h-4 w-4" />
                阶段时间轴
              </Link>
            </Button>
            <Button asChild>
              <Link
                to="/case-files"
                search={selectedMatter ? { matterId: selectedMatter.id } : {}}
                data-case-route-link="/case-files"
              >
                <FileUp className="h-4 w-4" />
                上传材料
              </Link>
            </Button>
          </div>
        }
      />

      <div className="mb-4 max-w-xl">
        <label className="text-sm font-medium">选择案件</label>
        <select
          data-case-context-select
          className="mt-2 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={selectedMatter?.id ?? ""}
          onChange={(event) => selectMatter(event.target.value)}
        >
          {caseMatters.map((matter) => (
            <option key={matter.id} value={matter.id}>
              {matter.name}
            </option>
          ))}
        </select>
      </div>

      {selectedMatter && (
        <CaseWorkspaceNav
          matterId={selectedMatter.id}
          currentPath="/case-overview"
          showMajorEvents={supportsCaseMajorEvents(selectedMatter.type)}
        />
      )}

      {selectedMatter ? <CaseScheduleSummary matterId={selectedMatter.id} /> : null}

      {mattersQuery.isError ? (
        <OverviewQueryState
          failed
          message="案件列表加载失败，请重试后查看案件工作台。"
          retrying={mattersQuery.isFetching}
          onRetry={() => void mattersQuery.refetch()}
        />
      ) : mattersQuery.isLoading ? (
        <OverviewQueryState message="正在加载案件…" />
      ) : !selectedMatter || !overview ? (
        <EmptyState />
      ) : (
        <div className="space-y-5">
          <CaseHero matter={selectedMatter} currentItem={currentItem} overview={overview} />

          <CoreDataGrid
            matter={selectedMatter}
            currentItem={currentItem}
            documentsCount={caseDocuments.length}
            riskCount={caseRisks.filter((risk) => risk.level === "高").length}
            todoCount={activeCaseTodos.length}
            debtCount={caseClaims.length}
            assetCount={caseAssets.length}
            feeAmount={caseAgentFees.reduce((total, item) => total + Number(item.fee ?? 0), 0)}
          />

          <Tabs defaultValue="overview" className="space-y-4">
            <div className="overflow-x-auto rounded-md border border-border bg-card p-1 shadow-sm">
              <TabsList className="h-auto min-w-max bg-transparent p-0">
                {[
                  ["overview", "概览"],
                  ["debts", "债权"],
                  ["assets", "资产"],
                  ["materials", "材料"],
                  ["documents", "文书"],
                  ["fees", "费用"],
                  ["logs", "日志"],
                  ["risks", "风险"],
                  ["notices", "通知"],
                  ["ai", "AI"],
                ].map(([value, label]) => (
                  <TabsTrigger key={value} value={value} className="h-9">
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            <TabsContent value="overview" className="space-y-4">
              <Card className="rounded-md">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <RouteIcon className="h-4 w-4 text-primary" />
                    阶段时间轴
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CaseLegalTimeline
                    caseId={selectedMatter.id}
                    caseType={getCaseTypeCode(selectedMatter.type)}
                    items={timelineItems}
                    orientation="horizontal"
                  />
                  <div className="mt-4 flex justify-end">
                    <AdvanceLegalStageDialog
                      matterId={selectedMatter.id}
                      caseType={getCaseTypeCode(selectedMatter.type)}
                      currentPositionId={position?.id ?? null}
                      currentItem={currentItem}
                      rules={rules}
                      procedureNodes={procedureNodes}
                    />
                  </div>
                  <TimelineActionPanel
                    matter={selectedMatter}
                    currentItem={currentItem}
                    onCreateTodo={(draft) => upsertTodo.mutate(draft)}
                    onCreateRisk={(draft) => upsertRisk.mutate(draft)}
                    onCreateEvent={(draft) => upsertEvent.mutate(draft)}
                  />
                </CardContent>
              </Card>

              {supportsCaseMajorEvents(selectedMatter.type) && (
                <MajorEventsSummary
                  matter={selectedMatter}
                  events={caseImportantEvents.slice(0, 5)}
                  loading={majorEventsQuery.isLoading || calendarEventsQuery.isLoading}
                  failed={majorEventsQuery.isError || calendarEventsQuery.isError}
                  retrying={majorEventsQuery.isFetching || calendarEventsQuery.isFetching}
                  onRetry={() =>
                    void Promise.all([majorEventsQuery.refetch(), calendarEventsQuery.refetch()])
                  }
                />
              )}

              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
                <CurrentDeadlineCard
                  matter={selectedMatter}
                  currentItem={currentItem}
                  overview={overview}
                  documentsCount={
                    currentItem
                      ? caseDocuments.filter(
                          (document) => document.linked_stage_code === currentItem.stageCode,
                        ).length
                      : 0
                  }
                />
                <StageEditor
                  matter={selectedMatter}
                  rules={rules}
                  procedureNodes={procedureNodes}
                  position={position}
                  currentMeasure={
                    measures.find((item) => item.case_id === selectedMatter.id && item.current) ??
                    null
                  }
                  onSave={async (draft) => {
                    await setLegalStage.mutateAsync({
                      caseId: selectedMatter.id,
                      expectedPositionId: position?.id ?? null,
                      expectedCurrentStageCode: position?.current_stage_code ?? null,
                      targetStageCode: String(draft.position.current_stage_code ?? ""),
                      startDate: String(draft.position.start_date ?? ""),
                      deadlineRuleId:
                        typeof draft.position.deadline_rule_id === "string"
                          ? draft.position.deadline_rule_id
                          : null,
                      criminalMeasure: draft.measure
                        ? {
                            measureType: String(draft.measure.measure_type ?? "none"),
                            startDate:
                              typeof draft.measure.start_date === "string"
                                ? draft.measure.start_date
                                : null,
                          }
                        : null,
                    });
                  }}
                />
              </div>

              <SuggestionPanel
                overview={overview}
                onCreate={(item) =>
                  upsertTodo.mutate({
                    matter_id: selectedMatter.id,
                    title: item.task_title,
                    source: "法定期限时间轴",
                    priority: priorityLabel(item.priority),
                    due_date: overview.calculation?.finalDueDate ?? null,
                    status: "待处理",
                    next_action: item.description ?? "",
                  })
                }
              />
            </TabsContent>

            <TabsContent value="debts">
              <BusinessTab
                icon={<Landmark className="h-4 w-4 text-primary" />}
                title="债权审查"
                description="集中处理债权申报、材料核验、异议提示和审查结论。"
                aiTitle="AI 债权审查"
                aiDetail="可提取申报主体、金额、证据目录、争议点，并形成审查意见草稿。"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link to="/claims">债权台账</Link>
                  </Button>
                }
              >
                <SimpleList
                  items={[
                    ...caseClaims.map((claim) => ({
                      id: claim.id,
                      title: claim.creditor_name,
                      detail: `${claim.claim_type || "类型待补"} / 申报 ${formatCurrency(claim.claimed_amount)} / 确认 ${formatCurrency(claim.admitted_amount)} / ${claim.status}`,
                      tone: toneFromClaimStatus(claim.status),
                    })),
                    ...debtTasks.map((todo) => ({
                      id: todo.id,
                      title: todo.title,
                      detail: `${todo.source || "债权待办"} / ${todo.due_date || "未设期限"}`,
                      tone: "warning" as PillTone,
                    })),
                  ]}
                  empty="当前案件暂无债权审查事项。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="assets">
              <BusinessTab
                icon={<FolderIcon />}
                title="资产管理"
                description="归集资产线索、盘点、评估、处置和关联材料。"
                aiTitle="AI 资产线索检查"
                aiDetail="可从材料中识别资产名称、权属、查封状态、估值信息和处置风险。"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link to="/assets">资产台账</Link>
                  </Button>
                }
              >
                <SimpleList
                  items={[
                    ...caseAssets.map((asset) => ({
                      id: asset.id,
                      title: asset.asset_name,
                      detail: `${asset.asset_type || "类型待补"} / 估值 ${formatCurrency(asset.estimated_value)} / ${asset.status} / ${asset.control_status || "控制状态待补"}`,
                      tone: toneFromAssetStatus(asset.status),
                    })),
                    ...assetTasks.map((todo) => ({
                      id: todo.id,
                      title: todo.title,
                      detail: `${todo.source || "资产待办"} / ${todo.due_date || "未设期限"}`,
                      tone: "warning" as PillTone,
                    })),
                  ]}
                  empty="当前案件暂无资产线索或处置事项。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="materials">
              <BusinessTab
                icon={<FileUp className="h-4 w-4 text-primary" />}
                title="材料卷宗"
                description="按材料类别、阶段和文件状态查看电子卷宗。"
                aiTitle="AI 材料识别"
                aiDetail="可识别案号、当事人、材料类型、形成日期，并提示缺失字段。"
              >
                <SimpleList
                  items={caseDocuments.map((doc) => ({
                    id: doc.id,
                    title: doc.file_name,
                    detail: `${doc.category || "分类待补"} / ${doc.file_type || "类型待补"} / ${doc.doc_date || "日期待补"}`,
                    tone: doc.link ? "info" : "warning",
                  }))}
                  empty="当前案件暂无材料或文书记录。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="documents">
              <BusinessTab
                icon={<FileText className="h-4 w-4 text-primary" />}
                title="文书中心"
                description="查看已生成文书、版本、发送对象和待生成任务。"
                aiTitle="AI 文书生成"
                aiDetail="可基于案件信息、材料、时限节点生成申请书、通知书、报告和清单。"
              >
                <SimpleList
                  items={[
                    ...generatedDocTasks.map((todo) => ({
                      id: todo.id,
                      title: todo.title,
                      detail: `${todo.source || "待办"} / ${todo.due_date || "未设期限"}`,
                      tone: "ai" as PillTone,
                    })),
                    ...caseDocuments.map((doc) => ({
                      id: doc.id,
                      title: doc.file_name,
                      detail: `${doc.version || "-"} / ${doc.sent ? "已发送" : "未发送"} / ${doc.sent_to || "发送对象待维护"}`,
                      tone: doc.sent ? ("success" as PillTone) : ("warning" as PillTone),
                    })),
                  ]}
                  empty="当前案件暂无文书任务或文书成果。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="fees">
              <BusinessTab
                icon={<CheckCircle2 className="h-4 w-4 text-primary" />}
                title="费用与代理费"
                description="查看案件支出、报销状态、代理费和回款情况。"
                aiTitle="AI 费用核对"
                aiDetail="可检查费用状态、票据缺口、报销风险和代理费分配口径。"
              >
                <SimpleList
                  items={[
                    ...caseAgentFees.map((fee) => ({
                      id: fee.id,
                      title: fee.title,
                      detail: `${fee.fee_date} / 代理费 ${formatCurrency(fee.fee)} / ${fee.payment_received ? "已回款" : "未回款"}`,
                      tone: fee.payment_received
                        ? ("success" as PillTone)
                        : ("warning" as PillTone),
                    })),
                    ...caseExpenses.map((expense) => ({
                      id: expense.id,
                      title: expense.description,
                      detail: `${expense.expense_date} / ${formatCurrency(expense.amount)} / ${expense.status}`,
                      tone:
                        expense.status === "已报销"
                          ? ("success" as PillTone)
                          : ("warning" as PillTone),
                    })),
                  ]}
                  empty="当前案件暂无费用或代理费记录。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="logs">
              <BusinessTab
                icon={<ListTodo className="h-4 w-4 text-primary" />}
                title="工作日志"
                description="沉淀工作内容、参与人员、工时、成果和下一步计划。"
                aiTitle="AI 日志整理"
                aiDetail="可从工作日志中生成阶段总结、事项清单和下一步建议。"
              >
                <SimpleList
                  items={caseLogs.map((log) => ({
                    id: log.id,
                    title: log.content,
                    detail: `${log.log_date} / ${log.handler || "未记录人员"} / ${log.hours ?? "-"} 小时`,
                    tone: log.done ? "success" : "info",
                  }))}
                  empty="当前案件暂无工作日志。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="risks">
              <BusinessTab
                icon={<ShieldAlert className="h-4 w-4 text-destructive" />}
                title="风险事项"
                description="跟踪高风险、临期、材料缺口、争议点及应对措施。"
                aiTitle="AI 风险检查"
                aiDetail="可交叉检查期限、材料、任务和日志，提示未闭环风险。"
              >
                <SimpleList
                  items={caseRisks.map((risk) => ({
                    id: risk.id,
                    title: risk.title,
                    detail: `${risk.level}风险 / ${risk.status} / ${risk.mitigation || "应对措施待补"}`,
                    tone:
                      risk.level === "高"
                        ? "destructive"
                        : risk.level === "中"
                          ? "warning"
                          : "muted",
                  }))}
                  empty="当前案件暂无风险事项。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="notices">
              <BusinessTab
                icon={<MessageSquare className="h-4 w-4 text-primary" />}
                title="通知与沟通"
                description="查看对法院、债权人、债务人、客户和团队的沟通记录。"
                aiTitle="AI 通知生成"
                aiDetail="可根据事项和期限生成通知口径、邮件正文和沟通纪要。"
                action={
                  <Button asChild variant="outline" size="sm">
                    <Link to="/notices">通知台账</Link>
                  </Button>
                }
              >
                <SimpleList
                  items={[
                    ...caseNotices.map((item) => ({
                      id: item.id,
                      title: `${item.notice_type || "通知"}：${item.recipient}`,
                      detail: `${item.notice_date} / ${item.channel || "渠道待补"} / ${item.delivery_status} / ${item.deadline_date || "无跟进期限"}`,
                      tone: toneFromNoticeStatus(item.delivery_status),
                    })),
                    ...caseCommunications.map((item) => ({
                      id: item.id,
                      title: item.subject,
                      detail: `${item.comm_date} / ${item.channel || "渠道待补"} / ${item.counterparty || "对象待补"}`,
                      tone: item.follow_up ? ("warning" as PillTone) : ("info" as PillTone),
                    })),
                  ]}
                  empty="当前案件暂无通知或沟通记录。"
                />
              </BusinessTab>
            </TabsContent>

            <TabsContent value="ai">
              <div className="grid gap-4 lg:grid-cols-2">
                <AiCard
                  title="材料识别"
                  detail="从上传材料中提取案号、主体、日期、金额、文件类型和阶段归属。"
                  count={caseDocuments.length}
                  actionLabel="生成材料补录待办"
                  onAction={() =>
                    upsertTodo.mutate({
                      matter_id: selectedMatter.id,
                      title: "AI 建议：补录并分类电子卷宗材料",
                      source: "AI 材料识别",
                      priority: "中",
                      due_date: todayStr(),
                      status: "待处理",
                      next_action: "检查未分类、未关联阶段、缺少文件链接的材料。",
                    })
                  }
                />
                <AiCard
                  title="债权审查"
                  detail="核对申报主体、金额、证据链、时效与异议点。"
                  count={caseClaims.length + debtTasks.length}
                  actionLabel="生成债权审查待办"
                  onAction={() =>
                    upsertTodo.mutate({
                      matter_id: selectedMatter.id,
                      title: "AI 建议：复核债权申报材料与异议点",
                      source: "AI 债权审查",
                      priority: "高",
                      due_date: todayStr(),
                      status: "待处理",
                      next_action: "核对债权金额、证据链、时效、担保和异议理由。",
                    })
                  }
                />
                <AiCard
                  title="文书生成"
                  detail="调用案件字段、材料摘要和模板，生成可编辑文书初稿。"
                  count={generatedDocTasks.length}
                  actionLabel="登记文书初稿"
                  onAction={() =>
                    upsertDocument.mutate({
                      matter_id: selectedMatter.id,
                      file_name: `${selectedMatter.name}-AI文书初稿`,
                      file_type: "AI 生成初稿",
                      category: "文书",
                      author: "AI 助理",
                      doc_date: todayStr(),
                      version: "draft",
                      sent: false,
                      notes: "由案件工作台 AI 动作生成的文书占位记录，请补充正文或关联文件。",
                    })
                  }
                />
                <AiCard
                  title="期限提醒"
                  detail="解释起算时间、截止时间、剩余天数、法律依据和临期动作。"
                  count={timelineItems.length}
                  actionLabel="生成期限提醒"
                  onAction={() =>
                    upsertNotice.mutate({
                      matter_id: selectedMatter.id,
                      notice_date: todayStr(),
                      notice_type: "期限提醒",
                      recipient: selectedMatter.owner || "案件负责人",
                      channel: "系统提醒",
                      delivery_status: "待发送",
                      deadline_date: currentItem?.dueDate ?? null,
                      related_stage_code: currentItem?.stageCode ?? null,
                      content: `请关注 ${currentItem?.title ?? "当前阶段"} 的法定期限。`,
                      follow_up: currentItem?.legalBasis ?? "",
                      ai_generated: true,
                    })
                  }
                />
                <AiCard
                  title="风险检查"
                  detail="综合风险台账、时限、材料和待办，识别未闭环事项。"
                  count={caseRisks.length}
                  actionLabel="登记风险检查"
                  onAction={() =>
                    upsertRisk.mutate({
                      matter_id: selectedMatter.id,
                      title: "AI 风险检查：未闭环事项复核",
                      description:
                        "由案件工作台 AI 动作生成，请结合时限、材料、待办和日志进一步确认。",
                      level: currentItem?.status === "overdue" ? "高" : "中",
                      status: "待评估",
                      identified_date: todayStr(),
                      responsible: selectedMatter.owner,
                      mitigation: "逐项检查临期时限、缺失材料、未完成待办和未送达通知。",
                    })
                  }
                />
                <AiCard
                  title="工作总结"
                  detail="汇总日志、沟通与文书成果，形成阶段报告。"
                  count={caseLogs.length}
                  actionLabel="生成总结待办"
                  onAction={() =>
                    upsertTodo.mutate({
                      matter_id: selectedMatter.id,
                      title: "AI 建议：生成案件阶段工作总结",
                      source: "AI 工作总结",
                      priority: "中",
                      due_date: todayStr(),
                      status: "待处理",
                      next_action: "汇总工作日志、沟通记录、文书成果与下一步计划。",
                    })
                  }
                />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}

function MajorEventsSummary({
  matter,
  events,
  loading,
  failed,
  retrying,
  onRetry,
}: {
  matter: Matter;
  events: CaseImportantEvent[];
  loading: boolean;
  failed: boolean;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <Card data-case-important-summary className="rounded-md">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Star className="h-4 w-4 text-primary" />
            重要事项摘要
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/case-major-events" search={{ matterId: matter.id }}>
                查看完整时间轴
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/case-major-events" search={{ matterId: matter.id, new: "1" }}>
                <CalendarPlus className="h-4 w-4" />
                新增重要事项
              </Link>
            </Button>
          </div>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          最近 5 条案件事项与重要日程，已完成日程保留在记录中。
        </p>
      </CardHeader>
      <CardContent>
        {failed ? (
          <OverviewQueryState
            failed
            message="重要事项加载失败，暂时无法显示完整摘要。"
            retrying={retrying}
            onRetry={onRetry}
          />
        ) : loading ? (
          <OverviewQueryState message="正在加载案件事项与重要日程…" />
        ) : events.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-muted/20 px-4 py-8 text-center text-sm text-muted-foreground">
            当前案件暂无事项记录。新增案件事项，或将关联日程标为重要后，即可在这里查看。
          </div>
        ) : (
          <div className="grid gap-2">
            {events.map((event) => (
              <div
                key={event.id}
                data-case-important-event={event.id}
                data-event-source={event.source}
                className="rounded-md border border-border bg-background px-3 py-3"
              >
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {event.event_date}
                        {event.source === "calendar" && ` · ${event.eventTime || "全天"}`}
                      </span>
                      <StatusPill tone={event.event_type === "风险事件" ? "destructive" : "info"}>
                        {event.event_type}
                      </StatusPill>
                      <StatusPill tone="muted">
                        {event.source === "calendar" ? "日历日程" : "案件事项"}
                      </StatusPill>
                      {event.is_major && <StatusPill tone="warning">重要事项</StatusPill>}
                      {event.source === "calendar" && event.completed && (
                        <StatusPill tone="success">已完成</StatusPill>
                      )}
                    </div>
                    <div className="break-words text-sm font-medium leading-6 text-foreground">
                      {event.title}
                    </div>
                    {event.location && (
                      <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs leading-5 text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{event.location}</span>
                      </div>
                    )}
                    {event.next_action && (
                      <div className="mt-1 break-words text-xs leading-5 text-muted-foreground">
                        下一步：{event.next_action}
                      </div>
                    )}
                  </div>
                  <Button asChild variant="ghost" size="sm" className="shrink-0">
                    <Link
                      to="/case-major-events"
                      search={{
                        matterId: matter.id,
                        ...(event.source === "calendar"
                          ? { calendarEvent: event.recordId }
                          : { focus: event.recordId }),
                      }}
                    >
                      查看
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OverviewQueryState({
  failed = false,
  message,
  retrying = false,
  onRetry,
}: {
  failed?: boolean;
  message: string;
  retrying?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div
      data-case-important-state={failed ? "error" : "loading"}
      role={failed ? "alert" : "status"}
      className="flex min-h-28 flex-col items-center justify-center gap-3 rounded-md border border-border bg-muted/20 px-4 py-6 text-center"
    >
      {!failed && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      <p className="text-sm text-muted-foreground">{message}</p>
      {failed && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying}>
          <RefreshCw className={`h-4 w-4 ${retrying ? "animate-spin" : ""}`} />
          {retrying ? "正在重试…" : "重新加载"}
        </Button>
      )}
    </div>
  );
}

function CaseHero({
  matter,
  currentItem,
  overview,
}: {
  matter: Matter;
  currentItem: TimelineItem | null;
  overview: NonNullable<ReturnType<typeof buildLegalDeadlineOverview>>;
}) {
  return (
    <Card className="rounded-md border-primary/15 bg-card shadow-sm">
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-2">
              <StatusPill tone="info">{matter.type}</StatusPill>
              <StatusPill tone={toneFromStatus(currentItem?.status)}>
                {statusLabel(currentItem?.status)}
              </StatusPill>
              {overview.criminalMeasure && (
                <StatusPill tone="warning">
                  强制措施：{measureLabel(overview.criminalMeasure.measure_type)}
                </StatusPill>
              )}
            </div>
            <h2 className="font-serif text-2xl font-semibold leading-tight text-foreground">
              {matter.name}
            </h2>
            <div className="mt-3 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2 xl:grid-cols-4">
              <span>案号：{matter.case_number || "待维护"}</span>
              <span>委托人：{matter.client || "待维护"}</span>
              <span>相对方：{matter.opponent || "待维护"}</span>
              <span>机构：{matter.authority || "待维护"}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/documents">
                <FileText className="h-4 w-4" />
                文书中心
              </Link>
            </Button>
            <Button asChild>
              <Link to="/ai">
                <Bot className="h-4 w-4" />
                AI 工作台
              </Link>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CoreDataGrid({
  matter,
  currentItem,
  documentsCount,
  riskCount,
  todoCount,
  debtCount,
  assetCount,
  feeAmount,
}: {
  matter: Matter;
  currentItem: TimelineItem | null;
  documentsCount: number;
  riskCount: number;
  todoCount: number;
  debtCount: number;
  assetCount: number;
  feeAmount: number;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        label="当前阶段"
        value={matter.stage || currentItem?.title || "待维护"}
        tone="info"
      />
      <MetricCard
        label="截止时间"
        value={currentItem?.dueDate ?? "待计算"}
        sub={
          currentItem?.remainingDays !== null && currentItem?.remainingDays !== undefined
            ? `剩余 ${currentItem.remainingDays} 天`
            : "请维护起算日"
        }
        tone={toneFromStatus(currentItem?.status)}
      />
      <MetricCard
        label="材料/文书"
        value={`${documentsCount} 件`}
        sub="电子卷宗记录"
        tone="muted"
      />
      <MetricCard
        label="债权/资产"
        value={`${debtCount}/${assetCount}`}
        sub="待审查与待处置线索"
        tone="info"
      />
      <MetricCard
        label="待办事项"
        value={`${todoCount} 项`}
        sub="未完成任务"
        tone={todoCount ? "warning" : "success"}
      />
      <MetricCard
        label="高风险"
        value={`${riskCount} 项`}
        sub="需重点盯办"
        tone={riskCount ? "destructive" : "success"}
      />
      <MetricCard
        label="代理费"
        value={formatCurrency(feeAmount)}
        sub="已登记代理费合计"
        tone="muted"
      />
      <MetricCard label="AI 建议" value="已嵌入" sub="材料、债权、文书、时限、风险" tone="ai" />
    </div>
  );
}

function MetricCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone: PillTone;
}) {
  return (
    <Card className="rounded-md">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs leading-5 text-muted-foreground">{label}</div>
            <div className="mt-1 truncate text-lg font-semibold">{value}</div>
            {sub && <div className="mt-1 text-xs leading-5 text-muted-foreground">{sub}</div>}
          </div>
          <StatusPill tone={tone}>状态</StatusPill>
        </div>
      </CardContent>
    </Card>
  );
}

function CurrentDeadlineCard({
  matter,
  currentItem,
  overview,
  documentsCount,
}: {
  matter: Matter;
  currentItem: TimelineItem | null;
  overview: NonNullable<ReturnType<typeof buildLegalDeadlineOverview>>;
  documentsCount: number;
}) {
  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlarmClock className="h-4 w-4 text-primary" />
          当前法定期限
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
        <Info label="案件名称" value={matter.name} />
        <Info label="当前阶段" value={overview.currentStageName} />
        <Info label="当前节点" value={currentItem?.title ?? overview.currentStageName} />
        {currentItem?.stageGroup && (
          <Info label="阶段组" value={stageGroupLabel(currentItem.stageGroup)} />
        )}
        <Info label="强制措施" value={measureLabel(overview.criminalMeasure?.measure_type)} />
        <Info label="起算时间" value={currentItem?.startDate ?? overview.startDate ?? "未设置"} />
        <Info label="截止时间" value={currentItem?.dueDate ?? "待计算"} />
        <Info label="期限规则" value={currentItem?.ruleTitle ?? "待选择"} />
        <Info
          label="法定期限"
          value={currentItem?.durationLabel ?? formatRuleDuration(overview.rule)}
        />
        <Info
          label="剩余天数"
          value={
            currentItem?.remainingDays !== null && currentItem?.remainingDays !== undefined
              ? `${currentItem.remainingDays} 天`
              : "待计算"
          }
        />
        <Info
          label="法律依据"
          value={currentItem?.legalBasis ?? overview.rule?.legal_basis ?? "未维护"}
        />
        <Info label="关联材料" value={`${documentsCount} 件`} />
        <Info label="关联任务" value={`${overview.suggestions.length} 项建议`} />
        <Info label="下一节点" value={overview.nextStageNames.join(" / ") || "待确认"} />
      </CardContent>
    </Card>
  );
}

function StageEditor({
  matter,
  rules,
  procedureNodes,
  position,
  currentMeasure,
  onSave,
}: {
  matter: Matter;
  rules: DeadlineRule[];
  procedureNodes: ProcedureNode[];
  position: CaseDeadlinePosition | null;
  currentMeasure: CriminalMeasureTimeline | null;
  onSave: (draft: {
    position: Record<string, unknown>;
    matter: Record<string, unknown>;
    measure: Record<string, unknown> | null;
  }) => Promise<void>;
}) {
  const caseType = getCaseTypeCode(matter.type);
  const caseRules = useMemo(() => getCaseRules(rules, caseType), [caseType, rules]);
  const nodes = useMemo(
    () => getProcedureNodes(procedureNodes, caseType),
    [caseType, procedureNodes],
  );
  const currentRule = findRuleForMatter(matter, rules, position);
  const currentNode =
    nodes.find((node) => node.stage_code === position?.current_stage_code) ??
    nodes.find((node) => node.stage_code === currentRule?.linked_stage_code) ??
    nodes[0] ??
    null;
  const [stageGroup, setStageGroup] = useState(
    currentNode?.stage_group ?? nodes[0]?.stage_group ?? "",
  );
  const [nodeCode, setNodeCode] = useState(
    currentNode?.stage_code ?? currentRule?.stage_code ?? caseRules[0]?.stage_code ?? "",
  );
  const currentRuleOptions =
    caseType === "criminal" ? getDeadlineRulesForNode(rules, nodeCode, caseType) : caseRules;
  const [ruleId, setRuleId] = useState(currentRule?.id ?? currentRuleOptions[0]?.id ?? "");
  const [startDate, setStartDate] = useState(
    position?.start_date ?? matter.start_date ?? todayStr(),
  );
  const [measure, setMeasure] = useState<CriminalMeasureValue>(
    (currentMeasure?.measure_type ?? "none") as CriminalMeasureValue,
  );
  const groupNodes = nodes.filter((node) => node.stage_group === stageGroup);
  const selectedNode = nodes.find((node) => node.stage_code === nodeCode) ?? null;
  const ruleOptions =
    caseType === "criminal" ? getDeadlineRulesForNode(rules, nodeCode, caseType) : caseRules;
  const selectedRule = ruleOptions.find((rule) => rule.id === ruleId) ?? ruleOptions[0] ?? null;

  useEffect(() => {
    const nextNode =
      nodes.find((node) => node.stage_code === position?.current_stage_code) ??
      nodes.find((node) => node.stage_code === currentRule?.linked_stage_code) ??
      nodes[0] ??
      null;
    setStageGroup(nextNode?.stage_group ?? nodes[0]?.stage_group ?? "");
    setNodeCode(nextNode?.stage_code ?? currentRule?.stage_code ?? caseRules[0]?.stage_code ?? "");
    setRuleId(currentRule?.id ?? "");
    setStartDate(position?.start_date ?? matter.start_date ?? todayStr());
    setMeasure((currentMeasure?.measure_type ?? "none") as CriminalMeasureValue);
  }, [
    caseRules,
    nodes,
    currentMeasure?.measure_type,
    currentRule?.id,
    currentRule?.linked_stage_code,
    currentRule?.stage_code,
    matter.id,
    matter.start_date,
    position?.current_stage_code,
    position?.start_date,
  ]);

  useEffect(() => {
    if (caseType !== "criminal") return;
    const firstNode = groupNodes[0];
    if (firstNode && !groupNodes.some((node) => node.stage_code === nodeCode)) {
      setNodeCode(firstNode.stage_code);
    }
  }, [caseType, groupNodes, nodeCode]);

  useEffect(() => {
    if (!ruleOptions.some((rule) => rule.id === ruleId)) {
      setRuleId(ruleOptions[0]?.id ?? "");
    }
  }, [ruleId, ruleOptions]);

  const save = async () => {
    if (!selectedRule || !startDate) {
      toast.error("请选择当前节点并填写起算日期");
      return;
    }
    const calculation = calculateDeadline({
      startDate,
      durationValue: selectedRule.duration_value,
      durationUnit: selectedRule.duration_unit,
      extensionValue: selectedRule.extension_value,
      extensionUnit: selectedRule.extension_unit,
    });
    await onSave({
      position: {
        id: position?.id,
        case_id: matter.id,
        case_type: caseType,
        current_stage_code:
          selectedNode?.stage_code ?? selectedRule.linked_stage_code ?? selectedRule.stage_code,
        deadline_rule_id: selectedRule.id,
        start_date: startDate,
        base_due_date: calculation.baseDueDate,
        final_due_date: calculation.finalDueDate,
        remaining_days: calculation.remainingDays,
        elapsed_days: calculation.elapsedDays,
        total_days: calculation.totalDays,
        deadline_status: calculation.deadlineStatus,
        warning_level: calculation.warningLevel,
        is_extended: false,
        is_suspended: false,
        next_stage_code: parseNextStageCodes(selectedRule.next_stage_codes)[0] ?? null,
      },
      matter: {
        id: matter.id,
        stage: selectedNode?.stage_name ?? selectedRule.stage_name,
      },
      measure:
        caseType === "criminal"
          ? {
              id: currentMeasure?.id,
              case_id: matter.id,
              measure_type: measure,
              start_date: startDate,
              end_date: null,
              current: true,
              linked_file_ids: "[]",
              notes: "",
            }
          : null,
    });
  };

  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">变更当前阶段</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {caseType === "criminal" ? (
          <>
            <Field label="阶段组">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={stageGroup}
                onChange={(event) => setStageGroup(event.target.value)}
              >
                {[...new Set(nodes.map((node) => node.stage_group))].map((group) => (
                  <option key={group} value={group}>
                    {stageGroupLabel(group)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="程序节点">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={nodeCode}
                onChange={(event) => setNodeCode(event.target.value)}
              >
                {groupNodes.map((node) => (
                  <option key={node.id} value={node.stage_code}>
                    {node.stage_name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="期限规则">
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={ruleId}
                onChange={(event) => setRuleId(event.target.value)}
              >
                {ruleOptions.map((rule) => (
                  <option key={rule.id} value={rule.id}>
                    {rule.stage_name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : (
          <Field label="当前程序节点">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={ruleId}
              onChange={(event) => setRuleId(event.target.value)}
            >
              {caseRules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.stage_name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="起算日期">
          <Input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </Field>
        {caseType === "criminal" && (
          <Field label="当前强制措施">
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={measure}
              onChange={(event) => setMeasure(event.target.value as CriminalMeasureValue)}
            >
              <option value="none">无/未登记</option>
              <option value="criminal_detention">刑事拘留</option>
              <option value="arrest">逮捕</option>
              <option value="bail_pending_trial">取保候审</option>
              <option value="residential_surveillance">监视居住</option>
            </select>
          </Field>
        )}
        <Button type="button" className="w-full" onClick={save}>
          <CalendarPlus className="h-4 w-4" />
          保存当前法定期限
        </Button>
      </CardContent>
    </Card>
  );
}

function SuggestionPanel({
  overview,
  onCreate,
}: {
  overview: NonNullable<ReturnType<typeof buildLegalDeadlineOverview>>;
  onCreate: (item: {
    id: string;
    task_title: string;
    priority: "low" | "medium" | "high";
    description: string | null;
  }) => void;
}) {
  const items =
    overview.suggestions.length > 0
      ? overview.suggestions
      : [
          {
            id: "fallback",
            task_title: "确认当前节点、起算日期和适用规则",
            priority: "medium" as const,
            description: "当前案件还没有匹配到明确的律师工作建议。",
          },
        ];
  return (
    <Card className="rounded-md">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ListTodo className="h-4 w-4 text-primary" />
          关联任务与律师建议
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <Button key={item.id} type="button" variant="outline" onClick={() => onCreate(item)}>
              <ListTodo className="h-4 w-4" />
              {item.task_title}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function TimelineActionPanel({
  matter,
  currentItem,
  onCreateTodo,
  onCreateRisk,
  onCreateEvent,
}: {
  matter: Matter;
  currentItem: TimelineItem | null;
  onCreateTodo: (draft: Record<string, unknown>) => void;
  onCreateRisk: (draft: Record<string, unknown>) => void;
  onCreateEvent: (draft: Record<string, unknown>) => void;
}) {
  if (!currentItem) return null;
  const missingMaterials = currentItem.linkedFileCount === 0;
  const overdue = currentItem.status === "overdue";

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-4">
      <ActionTile
        title="补充关联材料"
        detail={
          missingMaterials ? "当前阶段暂无关联材料" : `已有 ${currentItem.linkedFileCount} 件材料`
        }
        tone={missingMaterials ? "warning" : "success"}
        onClick={() =>
          onCreateTodo({
            matter_id: matter.id,
            title: `补充「${currentItem.title}」阶段关联材料`,
            source: "阶段时间轴",
            priority: missingMaterials ? "高" : "中",
            due_date: todayStr(),
            status: "待处理",
            next_action: "上传或绑定与当前阶段相关的申请、通知、裁定、证据或送达材料。",
          })
        }
      />
      <ActionTile
        title="记录阶段完成"
        detail="形成阶段事件，保留审计痕迹"
        tone="info"
        onClick={() =>
          onCreateEvent({
            case_id: matter.id,
            stage_code: currentItem.stageCode,
            event_title: `${currentItem.title} 阶段完成确认`,
            event_date: todayStr(),
            start_date: currentItem.startDate,
            due_date: currentItem.dueDate,
            linked_file_ids: "[]",
            set_as_current: false,
            notes: "由案件工作台时间轴动作记录。",
          })
        }
      />
      <ActionTile
        title="生成推进待办"
        detail={currentItem.nextStageCodes.length ? "准备进入下一程序节点" : "暂无下一节点配置"}
        tone="ai"
        onClick={() =>
          onCreateTodo({
            matter_id: matter.id,
            title: `推进「${currentItem.title}」后续阶段`,
            source: "阶段时间轴",
            priority: "中",
            due_date: currentItem.dueDate ?? todayStr(),
            status: "待处理",
            next_action: currentItem.nextStageCodes.length
              ? `核对下一阶段：${currentItem.nextStageCodes.join(" / ")}`
              : "确认下一程序节点、起算日期和适用规则。",
          })
        }
      />
      <ActionTile
        title="登记期限风险"
        detail={overdue ? "当前节点已超期" : "用于临期或争议事项"}
        tone={overdue ? "destructive" : "warning"}
        onClick={() =>
          onCreateRisk({
            matter_id: matter.id,
            title: `${currentItem.title} 期限风险`,
            description: `${currentItem.title}：起算 ${currentItem.startDate ?? "未设置"}，截止 ${currentItem.dueDate ?? "待计算"}。`,
            level: overdue ? "高" : "中",
            status: "待评估",
            identified_date: todayStr(),
            responsible: matter.owner,
            mitigation: "复核起算依据、法律依据、材料提交状态和是否存在中止/扣除/延长情形。",
          })
        }
      />
    </div>
  );
}

function ActionTile({
  title,
  detail,
  tone,
  onClick,
}: {
  title: string;
  detail: string;
  tone: PillTone;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-border bg-background/60 p-3 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-medium">{title}</div>
        <StatusPill tone={tone}>动作</StatusPill>
      </div>
      <div className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</div>
    </button>
  );
}

function BusinessTab({
  icon,
  title,
  description,
  aiTitle,
  aiDetail,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  aiTitle: string;
  aiDetail: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {icon}
                {title}
              </CardTitle>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
            </div>
            {action}
          </div>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      <AiCard title={aiTitle} detail={aiDetail} count={null} />
    </div>
  );
}

function AiCard({
  title,
  detail,
  count,
  actionLabel,
  onAction,
}: {
  title: string;
  detail: string;
  count: number | null;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card className="rounded-md border-violet-200 bg-violet-50/55">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center justify-between gap-3 text-base">
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-600" />
            {title}
          </span>
          {count !== null && <StatusPill tone="ai">{count} 项</StatusPill>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
        <div>{detail}</div>
        {actionLabel && onAction && (
          <Button type="button" variant="outline" size="sm" onClick={onAction}>
            <Sparkles className="h-4 w-4" />
            {actionLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function SimpleList({
  items,
  empty,
}: {
  items: Array<{ id: string; title: string; detail: string; tone: PillTone }>;
  empty: string;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-5 text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.id} className="rounded-md border border-border bg-background/50 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="line-clamp-2 text-sm font-medium leading-6">{item.title}</div>
              <div className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</div>
            </div>
            <StatusPill tone={item.tone}>状态</StatusPill>
          </div>
        </div>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

function Info({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md bg-muted/30 p-3">
      <div className="text-xs leading-5 text-muted-foreground">{label}</div>
      <div className="mt-0.5 break-words font-medium leading-6">{value}</div>
    </div>
  );
}

function EmptyState() {
  return (
    <Card className="rounded-md">
      <CardContent className="flex min-h-52 flex-col items-center justify-center gap-3 text-center">
        <AlarmClock className="h-8 w-8 text-muted-foreground" />
        <div className="font-medium">暂无可生成法定期限时间轴的案件</div>
        <div className="text-sm text-muted-foreground">请先新增民事案件、刑事案件或破产案件。</div>
      </CardContent>
    </Card>
  );
}

function FolderIcon() {
  return <Landmark className="h-4 w-4 text-primary" />;
}

function priorityLabel(value: string) {
  if (value === "high") return "高";
  if (value === "low") return "低";
  return "中";
}

function toneFromStatus(status: DeadlineStatus | null | undefined): PillTone {
  if (status === "overdue") return "destructive";
  if (status === "near_due" || status === "due_today") return "warning";
  if (status === "completed") return "success";
  if (status === "running") return "info";
  return "muted";
}

function toneFromClaimStatus(status: string): PillTone {
  if (status === "已确认") return "success";
  if (status === "已驳回" || status === "有异议") return "destructive";
  if (status === "审查中" || status === "部分确认") return "warning";
  return "muted";
}

function toneFromAssetStatus(status: string): PillTone {
  if (status === "已处置" || status === "已归档") return "success";
  if (status === "评估中" || status === "处置中") return "info";
  if (status === "已查封") return "warning";
  return "muted";
}

function toneFromNoticeStatus(status: string): PillTone {
  if (status === "已送达") return "success";
  if (status === "已发送") return "info";
  if (status === "送达失败") return "destructive";
  if (status === "需跟进") return "warning";
  return "muted";
}

function statusLabel(status: DeadlineStatus | null | undefined) {
  const map: Record<DeadlineStatus, string> = {
    not_started: "未开始",
    running: "进行中",
    near_due: "临期",
    due_today: "今日届满",
    overdue: "已超期",
    completed: "已完成",
    suspended: "中止/扣除",
  };
  return status ? map[status] : "待确认";
}

function measureLabel(value: string | null | undefined) {
  const map: Record<string, string> = {
    none: "无/未登记",
    criminal_detention: "刑事拘留",
    arrest: "逮捕",
    bail_pending_trial: "取保候审",
    residential_surveillance: "监视居住",
  };
  return value ? (map[value] ?? value) : "不适用";
}

function stageGroupLabel(value: string) {
  const map: Record<string, string> = {
    investigation: "侦查阶段",
    review_prosecution: "审查起诉阶段",
    trial: "一审阶段",
    second_instance: "二审阶段",
    execution: "执行阶段",
  };
  return map[value] ?? value;
}

function includesAny(text: string | null | undefined, keywords: string[]) {
  const value = text ?? "";
  return keywords.some((keyword) => value.includes(keyword));
}

function formatCurrency(value: number | null | undefined) {
  return `¥ ${Number(value ?? 0).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
