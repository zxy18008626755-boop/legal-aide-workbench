import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { FileUp, PanelRightOpen } from "lucide-react";
import { CaseLegalTimeline } from "@/components/case-legal-timeline";
import { AdvanceLegalStageDialog } from "@/components/advance-legal-stage-dialog";
import { CaseWorkspaceNav } from "@/components/case-workspace-nav";
import { useCaseScheduleData } from "@/renderer/services/use-work-schedule-data";
import { scheduleToday } from "@/renderer/services/work-schedule-service";
import { CaseScheduleSummary } from "@/components/case-schedule-summary";
import { PageHeader } from "@/components/page-bits";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildLegalDeadlineOverview,
  buildTimelineItems,
  getCaseTypeCode,
  type DeadlineStatus,
  type TimelineItem,
} from "@/renderer/services/legal-deadline-service";
import { useList } from "@/lib/db";
import { useCaseMatterContext } from "@/hooks/use-case-matter-context";
import { supportsCaseMajorEvents } from "@/lib/case-context";

export const Route = createFileRoute("/_authenticated/case-timeline")({
  component: CaseTimelinePage,
});

const EMPTY_LIST: never[] = [];

function CaseTimelinePage() {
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

  const caseMatters = useMemo(
    () => matters.filter((matter) => getCaseTypeCode(matter.type) !== "other"),
    [matters],
  );
  const { selectedMatter, selectMatter } = useCaseMatterContext({
    allMatters: matters,
    eligibleMatters: caseMatters,
    loading: mattersQuery.isLoading,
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
  const items = useMemo(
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
  const matterId = selectedMatter?.id ?? null;
  const currentItem = items.find((item) => item.isCurrent) ?? null;
  const currentStageCode =
    currentItem?.stageCode ??
    currentPlan?.stageCode ??
    position?.current_stage_code ??
    selectedMatter?.stage ??
    "";
  const defaultStageCode = currentItem?.stageCode ?? items[0]?.stageCode ?? "";
  const [stageSelection, setStageSelection] = useState({
    matterId: null as string | null,
    currentStageCode: "",
    stageCode: "",
  });
  // Scope the selection before rendering so switching between similar cases cannot
  // briefly show the previous case's chosen stage while its data is still loading.
  const selectionInContext =
    stageSelection.matterId === matterId &&
    (scheduleData.loading || stageSelection.currentStageCode === currentStageCode);
  const selectedItem =
    (selectionInContext
      ? items.find((item) => item.stageCode === stageSelection.stageCode)
      : null) ??
    currentItem ??
    items[0] ??
    null;

  useEffect(() => {
    setStageSelection((previous) => {
      const sameMatter = previous.matterId === matterId;
      // Keep a same-case choice during initial/partial loading; background refetches
      // retain their data and are reconciled below without resetting valid choices.
      if (sameMatter && scheduleData.loading) return previous;
      const stageCode =
        sameMatter &&
        previous.currentStageCode === currentStageCode &&
        items.some((item) => item.stageCode === previous.stageCode)
          ? previous.stageCode
          : defaultStageCode;
      if (
        sameMatter &&
        previous.currentStageCode === currentStageCode &&
        previous.stageCode === stageCode
      ) {
        return previous;
      }
      return { matterId, currentStageCode, stageCode };
    });
  }, [matterId, currentStageCode, defaultStageCode, items, scheduleData.loading]);

  const selectStage = (stageCode: string) => {
    setStageSelection({ matterId, currentStageCode, stageCode });
  };

  return (
    <div>
      <PageHeader
        title="法定期限时间轴"
        description="按程序节点、起算日期、法定期限、当前位置和剩余时限绘制办案导航线。"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link
                to="/case-overview"
                search={selectedMatter ? { matterId: selectedMatter.id } : {}}
                data-case-route-link="/case-overview"
              >
                <PanelRightOpen className="h-4 w-4" />
                案件总览
              </Link>
            </Button>
            <Button asChild>
              <Link
                to="/case-files"
                search={selectedMatter ? { matterId: selectedMatter.id } : {}}
                data-case-route-link="/case-files"
              >
                <FileUp className="h-4 w-4" />
                绑定文件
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
          currentPath="/case-timeline"
          showMajorEvents={supportsCaseMajorEvents(selectedMatter.type)}
        />
      )}

      {selectedMatter ? <CaseScheduleSummary matterId={selectedMatter.id} /> : null}

      {!selectedMatter ? (
        <div className="rounded-md border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
          暂无可展示时间轴的案件。
        </div>
      ) : (
        <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-2xl font-semibold">{selectedMatter.name}</h2>
              <StatusPill tone="info">{selectedMatter.type}</StatusPill>
              {overview?.criminalMeasure && (
                <StatusPill tone="warning">
                  强制措施：{measureLabel(overview.criminalMeasure.measure_type)}
                </StatusPill>
              )}
            </div>
            <CaseLegalTimeline
              caseId={selectedMatter.id}
              caseType={getCaseTypeCode(selectedMatter.type)}
              items={items}
              orientation="horizontal"
              selectedStageCode={selectedItem?.stageCode}
              onSelectStage={selectStage}
              onBindFile={selectStage}
            />
          </div>

          <StageDetail
            item={selectedItem}
            matterId={selectedMatter.id}
            caseType={getCaseTypeCode(selectedMatter.type)}
            currentPositionId={position?.id ?? null}
            rules={rules}
            procedureNodes={procedureNodes}
            nextNames={
              selectedItem
                ? selectedItem.nextStageCodes.map(
                    (code) =>
                      procedureNodes.find((node) => node.stage_code === code)?.stage_name ??
                      rules.find((rule) => rule.stage_code === code)?.stage_name ??
                      code,
                  )
                : []
            }
          />
        </div>
      )}
    </div>
  );
}

function StageDetail({
  item,
  nextNames,
  matterId,
  caseType,
  currentPositionId,
  rules,
  procedureNodes,
}: {
  item: TimelineItem | null;
  nextNames: string[];
  matterId: string;
  caseType: import("@/shared/legal-case-type").CaseTypeCode;
  currentPositionId: string | null;
  rules: import("@/shared/types").DeadlineRule[];
  procedureNodes: import("@/shared/types").ProcedureNode[];
}) {
  return (
    <Card className="rounded-md" data-timeline-detail-stage={item?.stageCode ?? ""}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base">节点详情</CardTitle>
          <StatusPill tone={toneFromStatus(item?.status)}>{statusLabel(item?.status)}</StatusPill>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!item ? (
          <div className="text-muted-foreground">请选择一个期限节点。</div>
        ) : (
          <>
            <Info label="节点名称" value={item.title} />
            <Info label="起算日期" value={item.startDate ?? "未设置"} />
            <Info label="法定期限" value={item.durationLabel} />
            <Info label="届满日期" value={item.dueDate ?? "待计算"} />
            <Info
              label="剩余天数"
              value={
                item.remainingDays !== null && item.remainingDays !== undefined
                  ? `${item.remainingDays} 天`
                  : "待计算"
              }
            />
            <Info label="关联文件" value={`${item.linkedFileCount} 个`} />
            <Info label="下一节点" value={nextNames.join(" / ") || "待确认"} />
            <Info label="法律依据" value={item.legalBasis ?? "未维护"} />
            {item.description && <Info label="说明" value={item.description} />}
            <div className="flex justify-end border-t border-border pt-3">
              <AdvanceLegalStageDialog
                matterId={matterId}
                caseType={caseType}
                currentPositionId={currentPositionId}
                currentItem={item}
                rules={rules}
                procedureNodes={procedureNodes}
              />
            </div>
          </>
        )}
      </CardContent>
    </Card>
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

function toneFromStatus(status: DeadlineStatus | null | undefined) {
  if (status === "overdue") return "destructive";
  if (status === "near_due" || status === "due_today") return "warning";
  if (status === "completed") return "success";
  if (status === "running") return "info";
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
  return value ? (map[value] ?? value) : "未登记";
}
