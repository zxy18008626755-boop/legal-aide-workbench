import { useId } from "react";
import { useTimelineNavigation } from "@/hooks/use-timeline-navigation";
import { ChevronLeft, ChevronRight, FileUp, LocateFixed, MousePointer2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DeadlineStatus, TimelineItem } from "@/renderer/services/legal-deadline-service";

export interface CaseLegalTimelineProps {
  caseId: string;
  caseType: "criminal" | "civil" | "bankruptcy" | "other";
  items: TimelineItem[];
  orientation?: "horizontal" | "vertical";
  selectedStageCode?: string;
  onSelectStage?: (stageCode: string) => void;
  onBindFile?: (stageCode: string) => void;
}

const statusStyles: Record<DeadlineStatus, { dot: string; card: string; label: string }> = {
  not_started: {
    dot: "bg-muted-foreground/45",
    card: "border-border bg-background",
    label: "未开始",
  },
  running: {
    dot: "bg-info",
    card: "border-info/35 bg-info/5",
    label: "进行中",
  },
  near_due: {
    dot: "bg-warning",
    card: "border-warning/50 bg-warning/10",
    label: "临期",
  },
  due_today: {
    dot: "bg-orange-600",
    card: "border-orange-500/60 bg-orange-50",
    label: "今日届满",
  },
  overdue: {
    dot: "bg-destructive",
    card: "border-destructive/60 bg-destructive/10",
    label: "已超期",
  },
  completed: {
    dot: "bg-success",
    card: "border-success/40 bg-success/5",
    label: "已完成",
  },
  suspended: {
    dot: "bg-violet-600",
    card: "border-violet-400 bg-violet-50",
    label: "中止/扣除",
  },
};

export function CaseLegalTimeline({
  caseId,
  caseType,
  items,
  orientation = "horizontal",
  selectedStageCode,
  onSelectStage,
  onBindFile,
}: CaseLegalTimelineProps) {
  const isVertical = orientation === "vertical";
  const hasItems = items.length > 0;
  const currentItem = items.find((item) => item.isCurrent);
  const currentStageCode = currentItem?.stageCode;
  const currentIndex = items.findIndex((item) => item.isCurrent);
  const viewportId = useId();
  const {
    viewportRef,
    trackRef,
    currentRef,
    navigation,
    markNavigationUsed,
    markStageUsed,
    browse,
    returnToCurrent,
  } = useTimelineNavigation({
    caseId,
    currentStageCode,
    currentIndex,
    itemCount: items.length,
    isVertical,
  });

  const selectStage = (stageCode: string) => {
    markStageUsed(stageCode);
    onSelectStage?.(stageCode);
  };

  if (!hasItems) {
    return (
      <div className="rounded-md border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
        当前案件类型暂未匹配法定期限规则。
      </div>
    );
  }

  return (
    <div
      className={cn(
        "w-full min-w-0 max-w-full",
        isVertical ? "space-y-0" : "overflow-hidden rounded-md border border-border bg-card",
      )}
      data-case-id={caseId}
      data-case-type={caseType}
    >
      {!isVertical && (
        <div
          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border bg-muted/20 px-3 py-2 sm:px-4"
          data-timeline-navigation
        >
          <div
            className="min-w-0 flex-1 basis-36 truncate text-xs text-muted-foreground"
            title={currentItem?.title}
          >
            当前：
            <span className="font-medium text-foreground">{currentItem?.title ?? "未设置"}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2"
              disabled={!currentItem}
              aria-controls={viewportId}
              data-timeline-return-current
              onClick={() => {
                returnToCurrent();
                if (currentStageCode) onSelectStage?.(currentStageCode);
              }}
            >
              <LocateFixed aria-hidden="true" />
              回到当前阶段
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              aria-label="向左浏览阶段"
              aria-controls={viewportId}
              disabled={!navigation.previous}
              data-timeline-previous
              onClick={() => browse(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="h-8 w-8"
              aria-label="向右浏览阶段"
              aria-controls={viewportId}
              disabled={!navigation.next}
              data-timeline-next
              onClick={() => browse(1)}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
      <div
        id={viewportId}
        ref={viewportRef}
        onPointerDownCapture={markNavigationUsed}
        onFocusCapture={markNavigationUsed}
        onWheelCapture={markNavigationUsed}
        onKeyDownCapture={markNavigationUsed}
        role={isVertical ? undefined : "region"}
        aria-label={isVertical ? undefined : "案件阶段时间轴"}
        data-timeline-viewport={isVertical ? undefined : "horizontal"}
        className={cn(!isVertical && "overflow-x-auto overscroll-x-contain px-3 pb-3 pt-4 sm:px-4")}
      >
        <div
          ref={trackRef}
          className={cn(isVertical ? "space-y-0" : "flex items-stretch gap-3 pb-2")}
        >
          {items.map((item, index) => {
            const style = statusStyles[item.status];
            return (
              <div
                key={item.id}
                data-stage-anchor-code={item.stageCode}
                className={cn(
                  "relative",
                  isVertical
                    ? "grid grid-cols-[28px_minmax(0,1fr)] gap-3 pb-4"
                    : "flex w-[min(17rem,100%)] shrink-0 flex-col",
                )}
              >
                {index < items.length - 1 && (
                  <div
                    className={cn(
                      "absolute bg-border",
                      isVertical
                        ? "left-[7px] top-4 h-full w-px"
                        : "left-4 top-2 h-px w-[calc(100%+0.75rem)]",
                    )}
                  />
                )}
                <button
                  type="button"
                  className={cn(
                    "relative z-10 mt-0.5 h-4 w-4 shrink-0 rounded-full ring-4 ring-background transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-info/50 motion-reduce:transform-none motion-reduce:transition-none",
                    style.dot,
                    isVertical ? "" : "mb-3",
                  )}
                  aria-label={`选择${item.title}`}
                  onClick={() => selectStage(item.stageCode)}
                />
                <div
                  ref={item.isCurrent ? currentRef : undefined}
                  className={cn(
                    "relative z-10 min-w-0 rounded-md border p-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/50",
                    !isVertical && "flex flex-1 flex-col",
                    style.card,
                    selectedStageCode === item.stageCode &&
                      !item.isCurrent &&
                      "border-primary/55 ring-1 ring-primary/20",
                    item.isCurrent && "border-2 border-info shadow-md",
                  )}
                  role="button"
                  tabIndex={0}
                  data-stage-code={item.stageCode}
                  data-stage-current={item.isCurrent ? "true" : "false"}
                  data-stage-selected={selectedStageCode === item.stageCode ? "true" : "false"}
                  aria-pressed={
                    selectedStageCode ? selectedStageCode === item.stageCode : undefined
                  }
                  onClick={() => selectStage(item.stageCode)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      if (!event.repeat) selectStage(item.stageCode);
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-5">{item.title}</div>
                      <div className="mt-1 text-xs leading-5 text-muted-foreground">
                        {item.durationLabel}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[11px] leading-5 text-muted-foreground">
                      {item.isCurrent ? "当前" : style.label}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-1.5 text-xs leading-5 text-muted-foreground">
                    {item.ruleTitle && <TimelineRow label="规则" value={item.ruleTitle} />}
                    <TimelineRow label="起算" value={item.startDate ?? "未设置"} />
                    <TimelineRow label="届满" value={item.dueDate ?? "待计算"} />
                    {item.remainingDays !== null && (
                      <TimelineRow label="剩余" value={`${item.remainingDays} 天`} />
                    )}
                    {item.legalBasis && <TimelineRow label="依据" value={item.legalBasis} />}
                    <TimelineRow label="文件" value={`${item.linkedFileCount} 个`} />
                  </div>

                  {!item.collapsedCount && (
                    <div className={cn("flex flex-wrap gap-2 pt-3", !isVertical && "mt-auto")}>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={(event) => {
                          event.stopPropagation();
                          selectStage(item.stageCode);
                        }}
                      >
                        <MousePointer2 className="h-3.5 w-3.5" />
                        {selectedStageCode === item.stageCode ? "查看中" : "选中"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8"
                        onClick={(event) => {
                          event.stopPropagation();
                          markStageUsed(item.stageCode);
                          onBindFile?.(item.stageCode);
                        }}
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        绑定文件
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TimelineRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[3rem_minmax(0,1fr)] gap-2">
      <span className="text-muted-foreground/75">{label}</span>
      <span className="break-words text-foreground/85">{value}</span>
    </div>
  );
}
