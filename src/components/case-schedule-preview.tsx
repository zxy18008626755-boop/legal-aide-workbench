import { ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import type { CaseSchedulePlan } from "@/shared/case-schedule";
import type { previewCaseScheduleAdjustment } from "@/renderer/services/case-schedule-preview";

type AdjustmentPreview = ReturnType<typeof previewCaseScheduleAdjustment>;

export function CaseSchedulePreview({
  current,
  preview,
  scope = "draft",
}: {
  current: CaseSchedulePlan;
  preview: AdjustmentPreview;
  scope?: "draft" | "restore";
}) {
  const next = preview.plan;
  return (
    <section
      data-case-schedule-preview={scope}
      aria-label={scope === "restore" ? "恢复后的日历安排" : "保存后的日历安排"}
      className="overflow-hidden rounded-xl border border-primary/15 bg-primary/[0.035]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/10 px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
          {scope === "restore" ? "恢复后的日历安排" : "保存后的日历安排"}
        </h3>
        <span className="text-[10px] text-muted-foreground">
          {scope === "restore" ? "确认后生效" : "保存后生效"}
        </span>
      </div>
      {!preview.available ? (
        <p role="status" className="px-4 py-3 text-xs leading-6 text-muted-foreground">
          请重新打开本项期限，获取原记录后再预览调整。
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4 p-4">
            <div className="min-w-0">
              <dt className="text-[11px] text-muted-foreground">本项期限</dt>
              <dd
                data-case-preview-field="due"
                className="mt-1 font-serif text-[17px] font-medium tabular-nums text-primary"
              >
                {next.dueDate ?? "待补充"}
              </dd>
              <dd
                data-case-preview-source="due"
                className="mt-1 text-[10px] leading-5 text-muted-foreground"
              >
                {preview.dueDateSourceLabel}
              </dd>
              {current.dueDate !== next.dueDate ? (
                <dd className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" /> 原为{" "}
                  {current.dueDate ?? "待补充"}
                </dd>
              ) : null}
            </div>
            <div className="min-w-0">
              <dt className="text-[11px] text-muted-foreground">下一阶段预计</dt>
              <dd
                data-case-preview-field="next-date"
                className="mt-1 font-serif text-[17px] font-medium tabular-nums"
              >
                {next.nextStageDate ?? "待安排"}
              </dd>
              <dd
                data-case-preview-source="next-date"
                className="mt-1 text-[10px] leading-5 text-muted-foreground"
              >
                {preview.nextStageDateSourceLabel}
              </dd>
              {current.nextStageDate !== next.nextStageDate ? (
                <dd className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" /> 原为{" "}
                  {current.nextStageDate ?? "待安排"}
                </dd>
              ) : null}
            </div>
          </dl>
          <div className="space-y-2 border-t border-primary/10 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <p
                data-case-preview-field="next-name"
                className="min-w-0 flex-1 break-words leading-5"
              >
                {next.nextStageName || "后续安排待确认"}
              </p>
              <span
                data-case-preview-source="next-name"
                className="text-[10px] leading-5 text-muted-foreground"
              >
                {preview.nextStageNameSourceLabel}
              </span>
            </div>
            <p
              data-case-preview-field="status"
              className="flex items-center gap-1.5 leading-5 text-muted-foreground"
            >
              {next.completed ? <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" /> : null}
              {next.completed
                ? "已处理 · 不再进入期限关注"
                : next.suspended
                  ? "暂停，待核对"
                  : "待处理"}
            </p>
            {preview.changes.length > 0 ? (
              <details className="border-t border-primary/10 pt-2 text-[11px] leading-5 text-muted-foreground">
                <summary className="cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  查看 {preview.changes.length} 项变化
                </summary>
                <ul className="mt-1 space-y-1">
                  {preview.changes.map((change) => (
                    <li key={change}>{change}</li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        </>
      )}
      {preview.available && next.issues.length > 0 ? (
        <ul
          data-case-preview-issues
          role="status"
          className="space-y-1 border-t border-amber-600/15 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-amber-900 dark:text-amber-200"
        >
          {next.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}
      {preview.errors.length > 0 ? (
        <ul
          role="status"
          className="space-y-1 border-t border-destructive/10 bg-destructive/5 px-4 py-3 text-xs leading-5 text-destructive"
        >
          {preview.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
