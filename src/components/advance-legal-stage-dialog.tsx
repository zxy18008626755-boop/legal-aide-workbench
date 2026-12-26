import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { todayStr } from "@/lib/db";
import {
  getAvailableNextStageCodes,
  getDeadlineRulesForNode,
  type TimelineItem,
} from "@/renderer/services/legal-deadline-service";
import { useAdvanceLegalStage } from "@/renderer/services/legal-stage-workflow-service";
import type { CaseTypeCode } from "@/shared/legal-case-type";
import type { DeadlineRule, ProcedureNode } from "@/shared/types";

export function AdvanceLegalStageDialog({
  matterId,
  caseType,
  currentItem,
  currentPositionId,
  rules,
  procedureNodes,
}: {
  matterId: string;
  caseType: CaseTypeCode;
  currentItem: TimelineItem | null;
  currentPositionId: string | null;
  rules: DeadlineRule[];
  procedureNodes: ProcedureNode[];
}) {
  const [open, setOpen] = useState(false);
  const [targetStageCode, setTargetStageCode] = useState("");
  const [deadlineRuleId, setDeadlineRuleId] = useState("");
  const [startDate, setStartDate] = useState(todayStr());
  const advanceStage = useAdvanceLegalStage();
  const nextStageCodes = useMemo(
    () =>
      getAvailableNextStageCodes(
        currentItem?.nextStageCodes ?? [],
        caseType,
        procedureNodes,
        rules,
      ),
    [caseType, currentItem, procedureNodes, rules],
  );
  const targetRules = useMemo(
    () => getDeadlineRulesForNode(rules, targetStageCode, caseType),
    [caseType, rules, targetStageCode],
  );

  useEffect(() => {
    if (!open) return;
    const nextCode = nextStageCodes[0] ?? "";
    const nextRules = getDeadlineRulesForNode(rules, nextCode, caseType);
    setTargetStageCode(nextCode);
    setDeadlineRuleId(nextRules[0]?.id ?? "");
    setStartDate(todayStr());
  }, [caseType, currentItem?.stageCode, nextStageCodes, open, rules]);

  useEffect(() => {
    if (!targetRules.some((rule) => rule.id === deadlineRuleId)) {
      setDeadlineRuleId(targetRules[0]?.id ?? "");
    }
  }, [deadlineRuleId, targetRules]);

  if (!currentItem?.isCurrent || !currentPositionId || nextStageCodes.length === 0) return null;

  const targetName = stageName(targetStageCode, caseType, procedureNodes, rules);

  const submit = async () => {
    if (!targetStageCode || !startDate) return;
    try {
      await advanceStage.mutateAsync({
        caseId: matterId,
        expectedPositionId: currentPositionId,
        expectedCurrentStageCode: currentItem.stageCode,
        targetStageCode,
        startDate,
        deadlineRuleId: deadlineRuleId || null,
      });
      setOpen(false);
    } catch {
      // The mutation already shows a precise error toast; keep the dialog open for correction.
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" data-legal-stage-advance-trigger>
          <ArrowRight className="h-4 w-4" />
          推进下一阶段
        </Button>
      </DialogTrigger>
      <DialogContent data-legal-stage-advance-dialog className="max-w-md rounded-md">
        <DialogHeader>
          <DialogTitle>推进法定期限阶段</DialogTitle>
          <DialogDescription className="leading-6">
            确认后会结束“{currentItem.title}”，并从新起算日开始计算下一阶段期限。
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-border bg-muted/25 p-3 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <span className="min-w-0 truncate">{currentItem.title}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate text-primary">{targetName}</span>
          </div>
        </div>

        <label className="grid gap-2 text-sm">
          <span className="font-medium">下一程序节点</span>
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={targetStageCode}
            onChange={(event) => setTargetStageCode(event.target.value)}
          >
            {nextStageCodes.map((stageCode) => (
              <option key={stageCode} value={stageCode}>
                {stageName(stageCode, caseType, procedureNodes, rules)}
              </option>
            ))}
          </select>
        </label>

        {targetRules.length > 0 && (
          <label className="grid gap-2 text-sm">
            <span className="font-medium">适用期限规则</span>
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={deadlineRuleId}
              onChange={(event) => setDeadlineRuleId(event.target.value)}
            >
              {targetRules.map((rule) => (
                <option key={rule.id} value={rule.id}>
                  {rule.stage_name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="grid gap-2 text-sm">
          <span className="font-medium">下一阶段起算日</span>
          <Input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>

        <p className="text-xs leading-5 text-muted-foreground">
          系统会保留原阶段记录，并同步更新案件总览、流程页、时间轴和文件关联页。
        </p>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button
            type="button"
            data-legal-stage-advance-confirm
            disabled={!targetStageCode || !startDate || advanceStage.isPending}
            onClick={() => void submit()}
          >
            {advanceStage.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {advanceStage.isPending ? "正在推进" : "确认推进"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function stageName(
  stageCode: string,
  caseType: CaseTypeCode,
  nodes: ProcedureNode[],
  rules: DeadlineRule[],
) {
  return (
    nodes.find(
      (node) => node.enabled && node.case_type === caseType && node.stage_code === stageCode,
    )?.stage_name ??
    rules.find(
      (rule) =>
        rule.enabled &&
        rule.case_type === caseType &&
        (rule.linked_stage_code === stageCode || rule.stage_code === stageCode),
    )?.stage_name ??
    stageCode
  );
}
