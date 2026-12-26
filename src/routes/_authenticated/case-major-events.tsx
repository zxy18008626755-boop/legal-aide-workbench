import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, useRouterState } from "@tanstack/react-router";
import {
  CalendarDays,
  CheckCircle2,
  FileText,
  Filter,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Star,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { ActionToolbar, ConfirmDeleteButton, EmptyState, PageHeader } from "@/components/page-bits";
import { CaseWorkspaceNav } from "@/components/case-workspace-nav";
import { CalendarEventEditor } from "@/components/calendar-event-editor";
import { Field, MatterSelect } from "@/components/resource-page";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  todayStr,
  useList,
  useRemove,
  useUpsert,
  type CaseMajorEvent,
  type Matter,
} from "@/lib/db";
import { useCaseMatterContext } from "@/hooks/use-case-matter-context";
import { supportsCaseMajorEvents } from "@/lib/case-context";
import { readFocusId, readRouteSearchFromHref } from "@/lib/resource-focus";
import {
  buildCaseImportantEvents,
  type CaseImportantEvent,
} from "@/renderer/services/important-event-service";
import { isScheduleDate } from "@/renderer/services/work-schedule-service";
import type { CalendarEvent } from "@/shared/types";

export const Route = createFileRoute("/_authenticated/case-major-events")({
  component: CaseMajorEventsPage,
});

const EVENT_TYPES = [
  "程序节点",
  "接管进场",
  "资产处置",
  "债权审查",
  "会议沟通",
  "风险事件",
  "其他",
];

function CaseMajorEventsPage() {
  const mattersQuery = useList("matters");
  const matters = useMemo(() => mattersQuery.data ?? [], [mattersQuery.data]);
  const eventsQuery = useList("case_major_events");
  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);
  const calendarEventsQuery = useList("calendar_events");
  const calendarEvents = useMemo(() => calendarEventsQuery.data ?? [], [calendarEventsQuery.data]);
  const upsertEvent = useUpsert("case_major_events");
  const removeEvent = useRemove("case_major_events");
  const removeCalendarEvent = useRemove("calendar_events");
  const eligibleMatters = useMemo(
    () => matters.filter((matter) => supportsCaseMajorEvents(matter.type)),
    [matters],
  );
  const { resolution, selectedMatter, selectMatter } = useCaseMatterContext({
    allMatters: matters,
    eligibleMatters,
    loading: mattersQuery.isLoading || mattersQuery.isError,
  });
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("全部");
  const [majorFilter, setMajorFilter] = useState("全部");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [editing, setEditing] = useState<Partial<CaseMajorEvent> | null>(null);
  const [editingCalendarEvent, setEditingCalendarEvent] = useState<CalendarEvent | null>(null);
  const savingRef = useRef(false);
  const location = useRouterState({ select: (state) => state.location });
  const navigate = Route.useNavigate();
  const loading = eventsQuery.isLoading || calendarEventsQuery.isLoading;
  const failed = eventsQuery.isError || calendarEventsQuery.isError;
  const refreshing = eventsQuery.isFetching || calendarEventsQuery.isFetching;

  useEffect(() => {
    if (!selectedMatter || editing || editingCalendarEvent || mattersQuery.isError) return;
    const routeSearch =
      typeof window === "undefined"
        ? location.searchStr
        : readRouteSearchFromHref(window.location.href);
    const params = new URLSearchParams(routeSearch);
    const requestedMatterId = params.get("matterId");
    if (requestedMatterId && requestedMatterId !== selectedMatter.id) return;
    const calendarEventId = params.get("calendarEvent")?.trim();
    const focusId = readFocusId(routeSearch);
    const consumeAction = () =>
      void navigate({
        replace: true,
        search: (current) => ({
          ...current,
          matterId: selectedMatter.id,
          calendarEvent: undefined,
          focus: undefined,
          new: undefined,
        }),
      });

    if (calendarEventId) {
      if (!calendarEventsQuery.isSuccess || calendarEventsQuery.isError) return;
      const focusedEvent = calendarEvents.find(
        (event) => event.id === calendarEventId && event.matter_id === selectedMatter.id,
      );
      consumeAction();
      if (focusedEvent) setEditingCalendarEvent(focusedEvent);
      else toast.error("这条日程已不存在，或已移至其他案件。");
      return;
    }
    if (focusId) {
      if (!eventsQuery.isSuccess || eventsQuery.isError) return;
      const focusedEvent = events.find(
        (event) => event.id === focusId && event.matter_id === selectedMatter.id,
      );
      consumeAction();
      if (focusedEvent) setEditing(focusedEvent);
      else toast.error("这条事项已不存在，或已移至其他案件。");
      return;
    }
    if (params.get("new") === "1") {
      consumeAction();
      setEditing(createEmptyEvent(selectedMatter.id));
    }
  }, [
    calendarEvents,
    calendarEventsQuery.isError,
    calendarEventsQuery.isSuccess,
    editing,
    editingCalendarEvent,
    events,
    eventsQuery.isError,
    eventsQuery.isSuccess,
    location,
    mattersQuery.isError,
    navigate,
    selectedMatter,
  ]);

  const importantEvents = useMemo(
    () =>
      selectedMatter
        ? buildCaseImportantEvents({
            majorEvents: events,
            calendarEvents,
            matterId: selectedMatter.id,
          })
        : [],
    [calendarEvents, events, selectedMatter],
  );
  const eventTypes = useMemo(
    () => [...new Set([...EVENT_TYPES, ...importantEvents.map((event) => event.event_type)])],
    [importantEvents],
  );

  const caseEvents = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return importantEvents
      .filter((event) => {
        if (typeFilter !== "全部" && event.event_type !== typeFilter) return false;
        if (majorFilter === "重要事项" && !event.is_major) return false;
        if (majorFilter === "普通事项" && event.is_major) return false;
        if (!normalizedQuery) return true;
        return [
          event.title,
          event.content,
          event.related_party,
          event.next_action,
          event.notes,
          event.event_type,
          event.location,
        ]
          .map((value) => value ?? "")
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      })
      .sort((left, right) => {
        const result =
          left.event_date.localeCompare(right.event_date) ||
          (left.eventTime ?? "").localeCompare(right.eventTime ?? "") ||
          left.id.localeCompare(right.id);
        return sortOrder === "asc" ? result : -result;
      });
  }, [importantEvents, majorFilter, query, sortOrder, typeFilter]);

  const editEvent = (event: CaseImportantEvent) => {
    if (event.source === "calendar") {
      const original = calendarEvents.find((item) => item.id === event.recordId);
      if (original) setEditingCalendarEvent(original);
      return;
    }
    const original = events.find((item) => item.id === event.recordId);
    if (original) setEditing(original);
  };

  const saveDraft = (draft: Partial<CaseMajorEvent>) => {
    if (!selectedMatter || savingRef.current) return;
    if (!draft.title?.trim()) {
      toast.error("请填写事项标题");
      return;
    }
    if (!draft.event_date || !isScheduleDate(draft.event_date)) {
      toast.error("请选择有效的发生日期");
      return;
    }
    if (!eligibleMatters.some((matter) => matter.id === draft.matter_id)) {
      toast.error("请选择所属案件");
      return;
    }

    savingRef.current = true;
    upsertEvent.mutate(
      {
        ...draft,
        title: draft.title.trim(),
        matter_id: draft.matter_id,
        event_type: draft.event_type || "其他",
        is_major: !!draft.is_major,
      },
      {
        onSuccess: () => setEditing(null),
        onSettled: () => {
          savingRef.current = false;
        },
      },
    );
  };

  return (
    <div data-case-important-timeline>
      <PageHeader
        title="案件重要事项时间轴"
        description="汇总当前案件的事项记录与标为重要的日历日程，编辑后同步更新，已完成日程保留在时间轴中。"
        actions={
          selectedMatter && (
            <Button onClick={() => setEditing(createEmptyEvent(selectedMatter.id))}>
              <Plus className="h-4 w-4" />
              新增重要事项
            </Button>
          )
        }
      />

      {mattersQuery.isError ? (
        <TimelineQueryState
          failed
          message="案件列表加载失败，请重试后查看当前案件。"
          retrying={mattersQuery.isFetching}
          onRetry={() => void mattersQuery.refetch()}
        />
      ) : mattersQuery.isLoading ? (
        <TimelineQueryState message="正在加载案件…" />
      ) : resolution.status === "unsupported" ? (
        <EmptyState
          title="当前案件暂不支持重要事项时间轴"
          description="重要事项时间轴适用于民事、刑事和破产案件。"
          actions={
            <Button asChild variant="outline">
              <Link to="/case-overview" search={{ matterId: resolution.matterId }}>
                返回当前案件总览
              </Link>
            </Button>
          }
        />
      ) : eligibleMatters.length === 0 ? (
        <EmptyState title="暂无可选案件" description="请先在案件名册中新增民事、刑事或破产案件。" />
      ) : (
        <>
          <div className="mb-4 rounded-md border border-border bg-card p-4 shadow-sm">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px_220px] lg:items-end">
              <div>
                <label className="mb-2 block text-xs font-medium text-muted-foreground">
                  当前案件
                </label>
                <select
                  data-case-context-select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={selectedMatter?.id ?? ""}
                  onChange={(event) => selectMatter(event.target.value)}
                >
                  {eligibleMatters.map((matter) => (
                    <option key={matter.id} value={matter.id}>
                      {matter.name}
                    </option>
                  ))}
                </select>
              </div>
              <CaseInfo label="案件状态" value={selectedMatter?.status} />
              <CaseInfo label="当前阶段" value={selectedMatter?.stage} />
            </div>
          </div>

          {selectedMatter && (
            <CaseWorkspaceNav
              matterId={selectedMatter.id}
              currentPath="/case-major-events"
              showMajorEvents
            />
          )}

          <ActionToolbar className="mb-4">
            <div className="flex min-w-0 flex-1 flex-col gap-3 xl:flex-row xl:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索标题、内容、地点、相关主体"
                  className="h-10 bg-card pl-9"
                />
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <div className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-muted/45 px-3 text-xs font-medium text-muted-foreground">
                  <Filter className="h-3.5 w-3.5" />
                  筛选
                </div>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="h-10 w-[9rem] bg-card">
                    <SelectValue placeholder="事项类型" />
                  </SelectTrigger>
                  <SelectContent>
                    {["全部", ...eventTypes].map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={majorFilter} onValueChange={setMajorFilter}>
                  <SelectTrigger className="h-10 w-[9rem] bg-card">
                    <SelectValue placeholder="是否重要" />
                  </SelectTrigger>
                  <SelectContent>
                    {["全部", "重要事项", "普通事项"].map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={sortOrder}
                  onValueChange={(value) => setSortOrder(value as "desc" | "asc")}
                >
                  <SelectTrigger className="h-10 w-[9rem] bg-card">
                    <SelectValue placeholder="排序" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="desc">最新在上</SelectItem>
                    <SelectItem value="asc">最早在上</SelectItem>
                  </SelectContent>
                </Select>
                <div className="inline-flex h-10 items-center rounded-md border border-border bg-muted/40 px-3 text-xs font-medium text-muted-foreground">
                  {failed ? "加载未完成" : loading ? "正在加载…" : `共 ${caseEvents.length} 条`}
                </div>
              </div>
            </div>
          </ActionToolbar>

          {failed ? (
            <TimelineQueryState
              failed
              message="重要事项加载失败，暂时无法显示完整时间轴。"
              retrying={refreshing}
              onRetry={() =>
                void Promise.all([eventsQuery.refetch(), calendarEventsQuery.refetch()])
              }
            />
          ) : loading ? (
            <TimelineQueryState message="正在加载案件事项与重要日程…" />
          ) : caseEvents.length === 0 ? (
            <EmptyState
              title={importantEvents.length ? "没有符合筛选条件的事项" : "暂无重要事项"}
              description={
                importantEvents.length
                  ? "可调整关键词或筛选条件后查看。"
                  : "新增案件事项，或在日历中关联当前案件并标为重要，即可在这里查看。"
              }
            />
          ) : (
            <div className="relative space-y-3 before:absolute before:bottom-0 before:left-4 before:top-0 before:w-px before:bg-border md:before:left-5">
              {caseEvents.map((event) => (
                <MajorEventCard
                  key={event.id}
                  event={event}
                  onEdit={() => editEvent(event)}
                  deleting={removeEvent.isPending || removeCalendarEvent.isPending}
                  onDelete={() => {
                    if (removeEvent.isPending || removeCalendarEvent.isPending) return;
                    if (event.source === "calendar") removeCalendarEvent.mutate(event.recordId);
                    else removeEvent.mutate(event.recordId);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <MajorEventFormSheet
          key={editing.id ?? "new"}
          title={editing.id ? "编辑重要事项" : "新增重要事项"}
          initial={editing}
          matters={eligibleMatters}
          pending={upsertEvent.isPending}
          onCancel={() => setEditing(null)}
          onSave={saveDraft}
        />
      )}
      <CalendarEventEditor
        event={editingCalendarEvent}
        onClose={() => setEditingCalendarEvent(null)}
      />
    </div>
  );
}

function MajorEventCard({
  event,
  onEdit,
  onDelete,
  deleting,
}: {
  event: CaseImportantEvent;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  return (
    <article
      data-case-important-event={event.id}
      data-event-source={event.source}
      className="relative ml-7 rounded-md border border-border bg-card p-4 shadow-sm md:ml-12"
    >
      <div
        className={`absolute -left-[1.3rem] top-5 h-3 w-3 rounded-full border-2 border-background md:-left-[2.55rem] ${
          event.is_major ? "bg-amber-500" : "bg-primary"
        }`}
      />
      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <StatusPill tone={eventTone(event)}>{event.event_type}</StatusPill>
            <StatusPill tone="muted">
              {event.source === "calendar" ? "日历日程" : "案件事项"}
            </StatusPill>
            {event.is_major && (
              <StatusPill tone="warning">
                <Star className="mr-1 h-3 w-3" />
                重要事项
              </StatusPill>
            )}
            {event.source === "calendar" && (
              <StatusPill tone={event.completed ? "success" : "muted"}>
                {event.completed && <CheckCircle2 className="mr-1 h-3 w-3" />}
                {event.completed ? "已完成" : "未完成"}
              </StatusPill>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              {event.event_date}
              {event.source === "calendar" && ` · ${event.eventTime || "全天"}`}
            </span>
          </div>
          <h2 className="break-words text-base font-semibold leading-7 text-foreground">
            {event.title}
          </h2>
          {event.content && (
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
              {event.content}
            </p>
          )}
          {event.source === "calendar" && event.location && (
            <div className="mt-3 text-sm">
              <EventMeta
                icon={<MapPin className="h-4 w-4" />}
                label="地点"
                value={event.location}
              />
            </div>
          )}
          {event.source === "case-major" && (
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <EventMeta
                icon={<UsersRound className="h-4 w-4" />}
                label="相关主体"
                value={event.related_party}
              />
              <EventMeta
                icon={<FileText className="h-4 w-4" />}
                label="相关文件"
                value={event.attachment_link}
              />
            </div>
          )}
          {(event.next_action || event.notes) && (
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              {event.next_action && (
                <EventDetail label="下一步动作">{event.next_action}</EventDetail>
              )}
              {event.notes && <EventDetail label="备注">{event.notes}</EventDetail>}
            </div>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button asChild size="sm" variant="ghost">
            <Link
              to="/schedule"
              search={{
                date: event.event_date,
                matter: event.matter_id,
                ...(event.source === "calendar"
                  ? { focus: event.recordId, completed: event.completed || undefined }
                  : {}),
              }}
            >
              <CalendarDays className="h-4 w-4" />
              查看日历
            </Link>
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={deleting}>
            <Pencil className="h-4 w-4" />
            编辑
          </Button>
          <fieldset disabled={deleting}>
            <ConfirmDeleteButton
              onConfirm={onDelete}
              description={
                event.source === "calendar"
                  ? "删除后，日历与案件时间轴中将同步移除这项日程。此操作无法恢复。"
                  : "删除后，案件时间轴和日历将同步移除这项事项记录。此操作无法恢复。"
              }
            />
          </fieldset>
        </div>
      </div>
    </article>
  );
}

function MajorEventFormSheet({
  title,
  initial,
  matters,
  pending,
  onCancel,
  onSave,
}: {
  title: string;
  initial: Partial<CaseMajorEvent>;
  matters: Matter[];
  pending: boolean;
  onCancel: () => void;
  onSave: (draft: Partial<CaseMajorEvent>) => void;
}) {
  const [draft, setDraft] = useState<Partial<CaseMajorEvent>>(initial);
  const set = (key: keyof CaseMajorEvent, value: unknown) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <Sheet open onOpenChange={(open) => !open && !pending && onCancel()}>
      <SheetContent
        data-case-major-event-editor
        aria-busy={pending}
        className="w-full overflow-y-auto p-0 sm:max-w-3xl"
        onEscapeKeyDown={(event) => pending && event.preventDefault()}
        onInteractOutside={(event) => pending && event.preventDefault()}
      >
        <SheetHeader className="border-b border-border px-6 py-5 text-left">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            记录案件推进过程中的事项，标为重要后也会显示在日历中。
          </SheetDescription>
        </SheetHeader>
        <fieldset
          disabled={pending}
          className="grid grid-cols-1 gap-x-5 gap-y-5 px-6 py-5 sm:grid-cols-2"
        >
          <Field label="所属案件">
            <div data-case-major-event-field="matter">
              <MatterSelect
                value={draft.matter_id ?? null}
                onChange={(value) => set("matter_id", value ?? "")}
                matters={matters}
              />
            </div>
          </Field>
          <Field label="发生日期">
            <Input
              data-case-major-event-field="date"
              type="date"
              value={draft.event_date ?? ""}
              onChange={(event) => set("event_date", event.target.value)}
            />
          </Field>
          <Field label="事项类型">
            <Select
              disabled={pending}
              value={draft.event_type ?? "其他"}
              onValueChange={(value) => set("event_type", value)}
            >
              <SelectTrigger data-case-major-event-field="type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EVENT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="是否重要事项">
            <Select
              disabled={pending}
              value={draft.is_major ? "yes" : "no"}
              onValueChange={(value) => set("is_major", value === "yes")}
            >
              <SelectTrigger data-case-major-event-field="important">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">重要事项</SelectItem>
                <SelectItem value="no">普通事项</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="事项标题" span={2}>
            <Input
              data-case-major-event-field="title"
              value={draft.title ?? ""}
              onChange={(event) => set("title", event.target.value)}
            />
          </Field>
          <Field label="事项内容" span={2}>
            <Textarea
              value={draft.content ?? ""}
              onChange={(event) => set("content", event.target.value)}
            />
          </Field>
          <Field label="相关主体">
            <Input
              value={draft.related_party ?? ""}
              onChange={(event) => set("related_party", event.target.value)}
            />
          </Field>
          <Field label="相关文件">
            <Input
              value={draft.attachment_link ?? ""}
              onChange={(event) => set("attachment_link", event.target.value)}
            />
          </Field>
          <Field label="下一步动作" span={2}>
            <Textarea
              value={draft.next_action ?? ""}
              onChange={(event) => set("next_action", event.target.value)}
            />
          </Field>
          <Field label="备注" span={2}>
            <Textarea
              value={draft.notes ?? ""}
              onChange={(event) => set("notes", event.target.value)}
            />
          </Field>
        </fieldset>
        <SheetFooter className="sticky bottom-0 border-t border-border bg-background px-6 py-4">
          <Button variant="outline" onClick={onCancel} disabled={pending}>
            取消
          </Button>
          <Button data-case-major-event-save onClick={() => onSave(draft)} disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {pending ? "正在保存…" : "保存"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function createEmptyEvent(matterId: string): Partial<CaseMajorEvent> {
  return {
    matter_id: matterId,
    event_date: todayStr(),
    event_type: "其他",
    title: "",
    content: "",
    is_major: true,
    related_party: "",
    next_action: "",
    notes: "",
    attachment_link: "",
  };
}

function CaseInfo({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <div className="mb-2 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="flex h-10 items-center rounded-md border border-border bg-muted/30 px-3 text-sm">
        {value || "-"}
      </div>
    </div>
  );
}

function EventMeta({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2">
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-sm text-foreground">{value || "-"}</span>
    </div>
  );
}

function EventDetail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-border/70 bg-muted/20 px-3 py-2">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      <div className="whitespace-pre-wrap break-words text-sm text-foreground">{children}</div>
    </div>
  );
}

function eventTone(event: CaseMajorEvent) {
  if (event.event_type === "风险事件") return "destructive";
  if (event.event_type === "程序节点") return "info";
  if (event.is_major) return "warning";
  return "muted";
}

function TimelineQueryState({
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
      className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-md border border-border bg-card px-5 py-8 text-center"
    >
      {!failed && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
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
