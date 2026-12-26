import { useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, CalendarClock, Loader2, RotateCcw, Scale } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useRemove, useUpsert } from "@/renderer/services/resource-service";
import { previewCaseScheduleAdjustment } from "@/renderer/services/case-schedule-preview";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { CaseSchedulePreview } from "@/components/case-schedule-preview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { CaseSchedulePlan } from "@/shared/case-schedule";

export function CaseScheduleEditor({
  plan,
  onClose,
}: {
  plan: CaseSchedulePlan | null;
  onClose: () => void;
}) {
  return plan ? <CaseScheduleForm key={plan.id} plan={plan} onClose={onClose} /> : null;
}
function CaseScheduleForm({ plan, onClose }: { plan: CaseSchedulePlan; onClose: () => void }) {
  const formId = useId();
  const navigate = useNavigate();
  const dueRef = useRef<HTMLInputElement>(null);
  const restoreRef = useRef<HTMLButtonElement>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const writing = useRef(false);
  const upsert = useUpsert("case_schedule_adjustments");
  const remove = useRemove("case_schedule_adjustments");
  const [draft, setDraft] = useState({
    due_date: plan.adjustment?.due_date ?? "",
    next_stage_date: plan.adjustment?.next_stage_date ?? "",
    next_stage_name: plan.adjustment?.next_stage_name ?? "",
    reason: plan.adjustment?.reason ?? "",
    completed: plan.adjustment?.completed ?? false,
  });
  const initialDraft = useRef(draft);
  const pending = upsert.isPending || remove.isPending;
  const isDirty = (Object.keys(draft) as (keyof typeof draft)[]).some((key) =>
    typeof draft[key] === "string"
      ? String(draft[key]).trim() !== String(initialDraft.current[key]).trim()
      : draft[key] !== initialDraft.current[key],
  );
  const guard = useUnsavedChanges({
    isDirty,
    isPending: () => writing.current,
    onClose,
    focusScopeSelector: "[data-case-schedule-editor]",
    getFallbackFocus: () => dueRef.current,
  });
  const close = guard.requestClose;
  const preview = previewCaseScheduleAdjustment(plan, draft);
  const restorePreview = previewCaseScheduleAdjustment(plan, {
    due_date: null,
    next_stage_date: null,
    next_stage_name: null,
    reason: null,
    completed: false,
  });
  const baseCompleted = plan.adjustmentBase?.completed ?? (!plan.adjustment && plan.completed);
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (writing.current) return;
    if (!preview.available || !preview.valid) {
      toast.error(preview.errors[0] || "请核对调整内容。");
      dueRef.current?.focus();
      return;
    }
    writing.current = true;
    upsert.mutate(
      {
        ...(plan.adjustment ? { id: plan.adjustment.id } : {}),
        matter_id: plan.matterId,
        source_key: plan.sourceKey,
        due_date: draft.due_date || null,
        next_stage_date: draft.next_stage_date || null,
        next_stage_name: draft.next_stage_name.trim() || null,
        reason: draft.reason.trim() || null,
        completed: draft.completed,
      },
      {
        onSuccess: onClose,
        onSettled: () => {
          writing.current = false;
        },
      },
    );
  };
  const restore = () => {
    if (!plan.adjustment || writing.current || !restorePreview.available || !restorePreview.valid)
      return;
    writing.current = true;
    remove.mutate(plan.adjustment.id, {
      onSuccess: onClose,
      onSettled: () => {
        writing.current = false;
      },
    });
  };
  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent
        data-case-schedule-editor
        data-case-schedule-plan={plan.id}
        aria-busy={pending}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        onEscapeKeyDown={(event) => {
          if (writing.current) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (writing.current) event.preventDefault();
        }}
      >
        <SheetHeader className="shrink-0 border-b border-border/70 px-6 pb-5 pt-7 text-left">
          <p className="mb-1 flex items-center gap-2 text-xs tracking-widest text-primary">
            <Scale className="h-4 w-4" /> 案件期限与阶段预计
          </p>
          <SheetTitle className="pr-5 text-xl">{plan.matterName}</SheetTitle>
          <SheetDescription>{plan.stageName} · 期限估算和人工调整均同步到日历。</SheetDescription>
        </SheetHeader>
        <form
          id={formId}
          noValidate
          onSubmit={save}
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          <div className="rounded-lg border border-primary/15 bg-primary/5 p-4">
            <p className="text-xs font-medium text-primary">当前计算依据</p>
            <dl className="mt-3 grid grid-cols-[70px_1fr] gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted-foreground">起算日期</dt>
              <dd>{plan.startDate ?? "待补充"}</dd>
              <dt className="text-muted-foreground">规则估算</dt>
              <dd data-case-schedule-calculated className="font-medium tabular-nums">
                {plan.calculatedDueDate ?? "尚不能计算"}
              </dd>
            </dl>
            <details className="mt-3 border-t border-primary/10 pt-3 text-xs">
              <summary className="cursor-pointer font-medium text-primary outline-none focus-visible:underline">
                查看计算过程与适用条件
              </summary>
              <p className="mt-2 whitespace-pre-line leading-6 text-muted-foreground">
                {plan.adjustmentBase?.calculationNote ?? plan.calculationNote}
              </p>
            </details>
            {plan.legalBasis ? <p className="mt-2 text-xs leading-5">{plan.legalBasis}</p> : null}
            {plan.sourceUrls.length ? (
              <div className="mt-2 flex flex-wrap gap-3">
                {plan.sourceUrls.map((url, i) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center text-xs text-primary underline-offset-4 hover:underline"
                  >
                    法条原文{plan.sourceUrls.length > 1 ? i + 1 : ""}
                    <ArrowUpRight className="ml-1 h-3 w-3" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>
          <fieldset disabled={pending} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor={formId + "-due"}>手工指定期限日期</Label>
              <Input
                ref={dueRef}
                id={formId + "-due"}
                data-case-schedule-field="due_date"
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={draft.due_date}
                onChange={(event) => setDraft({ ...draft, due_date: event.target.value })}
              />
              <p className="text-xs leading-5 text-muted-foreground">
                留空沿用原登记日期或规则估算；已有法院通知或实际期限时，可在此指定。
              </p>
            </div>
            <div className="rounded-lg border border-border/75 p-4">
              <h3 className="flex items-center gap-2 text-sm font-medium">
                <CalendarClock className="h-4 w-4 text-primary" /> 下一阶段预计
              </h3>
              <p className="mt-2 text-xs leading-6 text-muted-foreground">
                自动预计：{preview.automaticNextStageDate ?? "待安排"} ·{" "}
                {preview.automaticNextStageName || "下一阶段待确认"}
                。这是排期参考，实际推进以移送、受理或送达等进展为准。
              </p>
              <div className="mt-4 space-y-2">
                <Label htmlFor={formId + "-next-name"}>下一阶段名称</Label>
                <Input
                  id={formId + "-next-name"}
                  data-case-schedule-field="next_stage_name"
                  value={draft.next_stage_name}
                  onChange={(event) => setDraft({ ...draft, next_stage_name: event.target.value })}
                  placeholder={preview.automaticNextStageName || "填写预计进入的阶段"}
                  maxLength={200}
                />
              </div>
              <div className="mt-4 space-y-2">
                <Label htmlFor={formId + "-next-date"}>手工指定预计日期</Label>
                <Input
                  id={formId + "-next-date"}
                  data-case-schedule-field="next_stage_date"
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={draft.next_stage_date}
                  onChange={(event) => setDraft({ ...draft, next_stage_date: event.target.value })}
                />
              </div>
            </div>
            <CaseSchedulePreview current={plan} preview={preview} />
            <div className="space-y-2">
              <Label htmlFor={formId + "-reason"}>调整说明</Label>
              <Textarea
                id={formId + "-reason"}
                data-case-schedule-field="reason"
                value={draft.reason}
                onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
                placeholder="例如：按法院通知调整、获准延期、预计材料补齐日期"
                maxLength={4000}
                rows={3}
              />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3">
              <div className="space-y-1">
                <Label htmlFor={formId + "-completed"}>本项期限已处理</Label>
                {baseCompleted ? (
                  <p className="text-xs leading-5 text-muted-foreground">
                    原记录已结束，本项期限仍按已处理显示。
                  </p>
                ) : null}
              </div>
              <Switch
                id={formId + "-completed"}
                data-case-schedule-field="completed"
                checked={baseCompleted || draft.completed}
                onCheckedChange={(completed) => setDraft({ ...draft, completed })}
                disabled={pending || baseCompleted}
              />
            </div>
          </fieldset>
          <Button asChild variant="outline" className="w-full" disabled={pending}>
            <Link
              data-case-schedule-timeline
              to="/case-timeline"
              search={{ matterId: plan.matterId }}
              aria-disabled={pending}
              tabIndex={pending ? -1 : undefined}
              onClick={(event) => {
                event.preventDefault();
                guard.requestAction(() => {
                  onClose();
                  void navigate({ to: "/case-timeline", search: { matterId: plan.matterId } });
                });
              }}
            >
              查看案件阶段与起算信息
              <ArrowUpRight />
            </Link>
          </Button>
        </form>
        <SheetFooter className="shrink-0 flex-row flex-wrap items-center justify-end border-t border-border/70 bg-card/70 px-6 py-4">
          {plan.adjustment ? (
            <Button
              ref={restoreRef}
              data-case-schedule-restore
              type="button"
              variant="ghost"
              className="mr-auto text-xs"
              disabled={pending}
              onClick={() => !writing.current && setRestoreOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              恢复原安排
            </Button>
          ) : null}
          <Button
            data-case-schedule-cancel
            type="button"
            variant="outline"
            disabled={pending}
            onClick={close}
          >
            取消
          </Button>
          <Button data-case-schedule-save type="submit" form={formId} disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}保存到日历
          </Button>
        </SheetFooter>
        <UnsavedChangesDialog
          guard={guard}
          scope="case-schedule"
          description="本项期限的修改尚未保存。保留编辑可继续调整日期与阶段安排。"
        />
        <AlertDialog
          open={restoreOpen}
          onOpenChange={(open) => {
            if (!writing.current) setRestoreOpen(open);
          }}
        >
          <AlertDialogContent
            data-case-schedule-restore-dialog
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreRef.current?.focus();
            }}
            className="max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md gap-5 overflow-y-auto rounded-xl p-5"
            onEscapeKeyDown={(event) => {
              if (writing.current) event.preventDefault();
            }}
          >
            <AlertDialogHeader className="space-y-2 text-left">
              <AlertDialogTitle className="text-base">恢复原记录与规则安排？</AlertDialogTitle>
              <AlertDialogDescription className="text-left leading-6">
                将清除本项手工指定的日期、阶段名称、调整说明及手工已处理标记，恢复下面的安排。
                {isDirty ? "当前尚未保存的修改也将放弃。" : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <CaseSchedulePreview current={plan} preview={restorePreview} scope="restore" />
            <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:space-x-0">
              <AlertDialogCancel
                data-case-schedule-restore-cancel
                className="mt-0 w-full"
                disabled={pending}
              >
                继续编辑
              </AlertDialogCancel>
              <AlertDialogAction
                data-case-schedule-restore-confirm
                className="w-full"
                disabled={pending || !restorePreview.available || !restorePreview.valid}
                onClick={(event) => {
                  event.preventDefault();
                  restore();
                }}
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}确认恢复
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
