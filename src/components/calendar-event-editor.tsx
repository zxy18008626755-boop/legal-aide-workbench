import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, CalendarDays, Clock3, Copy, Loader2, Star } from "lucide-react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { supportsCaseMajorEvents } from "@/lib/case-context";
import { toast } from "sonner";
import { ConfirmDeleteButton } from "@/components/page-bits";
import { Button } from "@/components/ui/button";
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useList, useRemove, useUpsert } from "@/renderer/services/resource-service";
import { getCalendarDayContext, isScheduleDate } from "@/renderer/services/work-schedule-service";
import type { CalendarEvent } from "@/shared/types";

type CalendarEventEditorProps = { event: Partial<CalendarEvent> | null; onClose: () => void };
const categories = ["开庭", "会议", "其他"];
const selectClassName =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/35 disabled:cursor-not-allowed disabled:opacity-50";

export function CalendarEventEditor({ event, onClose }: CalendarEventEditorProps) {
  return event ? (
    <CalendarEventForm
      key={event.id ?? event.event_date ?? "new"}
      event={event}
      onClose={onClose}
    />
  ) : null;
}

function CalendarEventForm({
  event,
  onClose,
}: {
  event: Partial<CalendarEvent>;
  onClose: () => void;
}) {
  const formId = useId();
  const navigate = useNavigate();
  const inCaseTimeline = useRouterState({
    select: (state) => state.location.pathname === "/case-major-events",
  });
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const writingRef = useRef(false);

  const mattersQuery = useList("matters");
  const eventsQuery = useList("calendar_events");
  const [copying, setCopying] = useState(false);
  const recordId = copying ? undefined : event.id;
  const upsert = useUpsert("calendar_events");
  const remove = useRemove("calendar_events");
  const [draft, setDraft] = useState(() => ({
    title: event.title ?? "",
    event_date: event.event_date ?? "",
    event_time: event.event_time ?? "",
    category: event.category ?? "会议",
    location: event.location ?? "",
    matter_id: event.matter_id ?? "",
    notes: event.notes ?? "",
    important: event.important ?? true,
    completed: event.completed ?? false,
  }));
  const initialDraft = useRef(draft);
  const savedValue = (value: typeof draft) =>
    JSON.stringify({
      ...value,
      title: value.title.trim(),
      location: value.location.trim(),
      notes: value.notes.trim(),
    });
  const hasUnsavedChanges = copying || savedValue(draft) !== savedValue(initialDraft.current);
  const pending = upsert.isPending || remove.isPending;
  const guard = useUnsavedChanges({
    isDirty: hasUnsavedChanges,
    isPending: () => writingRef.current,
    onClose,
    focusScopeSelector: "[data-calendar-event-editor]",
    getFallbackFocus: () => titleRef.current,
  });
  const dayContext = getCalendarDayContext(eventsQuery.data ?? [], { ...draft, id: recordId });
  const sameTimeIds = new Set(dayContext.sameTime.map((item) => item.id));

  useEffect(() => {
    if (copying) dateRef.current?.focus();
  }, [copying]);

  function copyToNewEvent() {
    if (writingRef.current || !recordId) return;
    setDraft((current) => ({ ...current, event_date: "", completed: false }));
    setCopying(true);
  }
  const matters = mattersQuery.data ?? [];
  const savedTimelineMatter =
    recordId && event.important
      ? matters.find(
          (matter) => matter.id === event.matter_id && supportsCaseMajorEvents(matter.type),
        )
      : undefined;
  const unavailableMatter =
    !!draft.matter_id && !matters.some((matter) => matter.id === draft.matter_id);
  function update<K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (writingRef.current) return;
    if (!draft.title.trim()) {
      toast.error("请填写日程标题");
      titleRef.current?.focus();
      return;
    }
    if (!isScheduleDate(draft.event_date)) {
      toast.error("请选择有效的日程日期");
      dateRef.current?.focus();
      return;
    }
    if (draft.event_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.event_time)) {
      toast.error("请填写有效的时间，例如 09:30");
      timeRef.current?.focus();
      return;
    }
    writingRef.current = true;
    upsert.mutate(
      {
        ...(recordId ? { id: recordId } : {}),
        title: draft.title.trim(),
        event_date: draft.event_date,
        event_time: draft.event_time || null,
        category: draft.category,
        location: draft.location.trim() || null,
        matter_id: draft.matter_id || null,
        notes: draft.notes.trim() || null,
        important: draft.important,
        completed: draft.completed,
      },
      {
        onSuccess: onClose,
        onSettled: () => {
          writingRef.current = false;
        },
      },
    );
  }
  function deleteEvent() {
    if (!recordId || writingRef.current) return;
    writingRef.current = true;
    remove.mutate(recordId, {
      onSuccess: onClose,
      onSettled: () => {
        writingRef.current = false;
      },
    });
  }
  return (
    <Sheet open onOpenChange={(open) => !open && guard.requestClose()}>
      <SheetContent
        data-calendar-event-editor
        data-calendar-event-mode={copying ? "copy" : recordId ? "edit" : "new"}
        aria-busy={pending}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
        onEscapeKeyDown={(interaction) => {
          if (writingRef.current) interaction.preventDefault();
        }}
        onInteractOutside={(interaction) => {
          if (writingRef.current) interaction.preventDefault();
        }}
      >
        <SheetHeader className="shrink-0 border-b border-border/70 px-6 pb-5 pt-7 text-left">
          <div className="mb-2 flex items-center gap-2 text-xs tracking-[0.2em] text-primary">
            <CalendarDays className="h-4 w-4" />
            事有所记 · 行有所期
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SheetTitle className="text-xl tracking-wide">
              {copying ? "复制为新日程" : recordId ? "编辑日程" : "记一项日程"}
            </SheetTitle>
            {recordId ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-calendar-event-copy
                disabled={pending}
                onClick={copyToNewEvent}
              >
                <Copy className="h-3.5 w-3.5" />
                复制为新日程
              </Button>
            ) : null}
          </div>
          <SheetDescription>
            {copying
              ? "已带入当前内容，请选择新日期后保存。原日程保持不变。"
              : "记录开庭、会议和重要安排，保存后会标注在首页日历。"}
          </SheetDescription>
        </SheetHeader>
        <form
          id={formId}
          noValidate
          onSubmit={save}
          className="min-h-0 flex-1 overflow-y-auto px-6 py-5"
        >
          <fieldset disabled={pending} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor={`${formId}-title`}>
                日程标题 <span className="text-primary">*</span>
              </Label>
              <Input
                ref={titleRef}
                id={`${formId}-title`}
                data-calendar-event-field="title"
                value={draft.title}
                onChange={(input) => update("title", input.target.value)}
                placeholder="例如：建设工程案开庭、债权人会议"
                required
                autoFocus
                className="h-11"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-date`}>
                  日期 <span className="text-primary">*</span>
                </Label>
                <Input
                  ref={dateRef}
                  id={`${formId}-date`}
                  data-calendar-event-field="date"
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={draft.event_date}
                  onChange={(input) => update("event_date", input.target.value)}
                  required
                  className="h-10"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-time`}>时间</Label>
                <Input
                  ref={timeRef}
                  id={`${formId}-time`}
                  data-calendar-event-field="time"
                  type="time"
                  value={draft.event_time}
                  onChange={(input) => update("event_time", input.target.value)}
                  aria-describedby={`${formId}-time-hint`}
                  className="h-10"
                />
                <p id={`${formId}-time-hint`} className="text-xs text-muted-foreground">
                  留空表示全天安排
                </p>
              </div>
            </div>
            <section
              data-calendar-day-context
              aria-label="当天其他日程"
              className="overflow-hidden rounded-lg border border-border/75 bg-muted/20"
            >
              <div className="flex items-center justify-between gap-2 px-3.5 py-3 text-xs">
                <h3 className="flex items-center gap-2 font-medium">
                  <CalendarDays className="h-3.5 w-3.5 text-primary/75" />
                  当天其他日程
                </h3>
                {isScheduleDate(draft.event_date) &&
                !eventsQuery.isLoading &&
                !eventsQuery.isError ? (
                  <span className="text-muted-foreground">{dayContext.appointments.length} 项</span>
                ) : null}
              </div>
              {!isScheduleDate(draft.event_date) ? (
                <p className="px-3.5 pb-3 text-xs text-muted-foreground">
                  选择日期后，查看当天已有安排。
                </p>
              ) : eventsQuery.isLoading ? (
                <p
                  className="flex items-center gap-2 px-3.5 pb-3 text-xs text-muted-foreground"
                  aria-busy="true"
                >
                  <Loader2 className="h-3 w-3 animate-spin" /> 正在查看当天安排…
                </p>
              ) : eventsQuery.isError ? (
                <div
                  data-calendar-day-context-error
                  className="flex items-start justify-between gap-3 px-3.5 pb-3 text-xs"
                >
                  <p className="leading-5 text-muted-foreground">
                    暂时无法核对当天日程，可继续填写并保存。
                  </p>
                  <button
                    type="button"
                    disabled={eventsQuery.isFetching}
                    onClick={() => void eventsQuery.refetch()}
                    className="shrink-0 cursor-pointer rounded-sm py-1 text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  >
                    重试
                  </button>
                </div>
              ) : (
                <>
                  {dayContext.sameTime.length > 0 ? (
                    <p
                      data-calendar-same-time
                      role="status"
                      className="mx-3.5 mb-3 rounded-md border border-amber-600/20 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-900 dark:text-amber-200"
                    >
                      {draft.event_time} 已有 {dayContext.sameTime.length}{" "}
                      项安排，请核对是否需要调整时间。
                    </p>
                  ) : null}
                  {dayContext.appointments.length ? (
                    <ul className="max-h-40 overflow-y-auto border-t border-border/60 px-3.5">
                      {dayContext.appointments.map((item) => (
                        <li
                          key={item.id}
                          data-calendar-day-context-event={item.id}
                          className="flex items-start gap-3 border-b border-border/50 py-2.5 last:border-b-0"
                        >
                          <span className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] tabular-nums text-muted-foreground">
                            <Clock3 className="h-3 w-3" /> {item.event_time ?? "全天"}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block break-words text-xs font-medium leading-5">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                              {item.category}
                              {item.location ? ` · ${item.location}` : ""}
                            </span>
                          </span>
                          {sameTimeIds.has(item.id) ? (
                            <span className="shrink-0 rounded-sm bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-900 dark:text-amber-200">
                              同一时间
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-3.5 pb-3 text-xs text-muted-foreground">
                      当天暂无其他未完成日程。
                    </p>
                  )}
                </>
              )}
            </section>
            <div className="grid grid-cols-2 gap-4">
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-category`}>日程类型</Label>
                <select
                  id={`${formId}-category`}
                  data-calendar-event-field="category"
                  value={draft.category}
                  onChange={(input) => update("category", input.target.value)}
                  className={selectClassName}
                >
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor={`${formId}-location`}>地点</Label>
                <Input
                  id={`${formId}-location`}
                  data-calendar-event-field="location"
                  value={draft.location}
                  onChange={(input) => update("location", input.target.value)}
                  placeholder="法院、会议室或线上"
                  className="h-10"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${formId}-matter`}>关联案件</Label>
              <select
                id={`${formId}-matter`}
                data-calendar-event-field="matter"
                value={draft.matter_id}
                onChange={(input) => update("matter_id", input.target.value)}
                disabled={mattersQuery.isLoading}
                className={selectClassName}
              >
                <option value="">不关联案件</option>
                {unavailableMatter && (
                  <option value={draft.matter_id}>原关联案件（暂不可用）</option>
                )}
                {matters.map((matter) => (
                  <option key={matter.id} value={matter.id}>
                    {matter.name}
                  </option>
                ))}
              </select>
              {mattersQuery.isError && (
                <p className="text-xs text-destructive">
                  案件列表加载失败，可保留当前关联并保存日程。
                </p>
              )}
            </div>
            <div className="rounded-lg border border-primary/15 bg-primary/5 px-4 py-3.5">
              <div className="flex items-center justify-between gap-4">
                <Label htmlFor={`${formId}-important`} className="flex items-center gap-2 text-sm">
                  <Star className="h-4 w-4 text-primary" />
                  标为重要事项
                </Label>
                <Switch
                  id={`${formId}-important`}
                  data-calendar-event-field="important"
                  checked={draft.important}
                  onCheckedChange={(checked) => update("important", checked)}
                  disabled={pending}
                />
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                重要安排会醒目标示；关联民事、刑事或破产案件后，保存即同步到案件重要事项时间轴。
              </p>
              {savedTimelineMatter && !inCaseTimeline && (
                <Link
                  data-calendar-event-timeline
                  to="/case-major-events"
                  search={{ matterId: savedTimelineMatter.id, calendarEvent: recordId }}
                  aria-disabled={pending}
                  tabIndex={pending ? -1 : undefined}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={(interaction) => {
                    interaction.preventDefault();
                    guard.requestAction(() => {
                      onClose();
                      void navigate({
                        to: "/case-major-events",
                        search: { matterId: savedTimelineMatter.id, calendarEvent: recordId },
                      });
                    });
                  }}
                >
                  查看已保存的案件事项
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
            {recordId && (
              <div className="flex items-center justify-between gap-4 rounded-lg border border-border px-4 py-3.5">
                <Label htmlFor={`${formId}-completed`}>已完成</Label>
                <Switch
                  id={`${formId}-completed`}
                  data-calendar-event-field="completed"
                  checked={draft.completed}
                  onCheckedChange={(checked) => update("completed", checked)}
                  disabled={pending}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor={`${formId}-notes`}>备注</Label>
              <Textarea
                id={`${formId}-notes`}
                data-calendar-event-field="notes"
                value={draft.notes}
                onChange={(input) => update("notes", input.target.value)}
                placeholder="参会人员、需准备的材料或其他说明"
                rows={3}
                className="resize-y"
              />
            </div>
          </fieldset>
        </form>
        <SheetFooter className="shrink-0 flex-row items-center justify-end border-t border-border/70 bg-card/60 px-6 py-4">
          {recordId && (
            <fieldset disabled={pending} data-calendar-event-delete className="mr-auto">
              <ConfirmDeleteButton
                label="确认删除这项日程？"
                description="删除后，日历和关联案件时间轴中的这项日程会一并移除。此操作无法恢复。"
                onConfirm={deleteEvent}
              />
            </fieldset>
          )}
          <Button type="button" variant="outline" disabled={pending} onClick={guard.requestClose}>
            取消
          </Button>
          <Button type="submit" form={formId} data-calendar-event-save disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {upsert.isPending ? "正在保存…" : remove.isPending ? "正在删除…" : "保存日程"}
          </Button>
        </SheetFooter>
        <UnsavedChangesDialog
          guard={guard}
          scope="calendar"
          description={
            copying
              ? "这份新日程尚未保存，放弃后需重新复制。"
              : "尚未保存的内容将丢失。保留编辑可继续填写。"
          }
        />
      </SheetContent>
    </Sheet>
  );
}
