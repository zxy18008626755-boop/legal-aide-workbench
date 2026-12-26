import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { CalendarEventEditor } from "@/components/calendar-event-editor";
import { CalendarMonthPicker } from "@/components/calendar-month-picker";
import { CaseScheduleEditor } from "@/components/case-schedule-editor";
import type { CaseSchedulePlan } from "@/shared/case-schedule";
import type { CalendarEvent } from "@/shared/types";
import { HomeQuickEntry } from "@/components/home-quick-entry";
import { PageHeader } from "@/components/page-bits";
import { ScheduleAgenda, ScheduleCalendar } from "@/components/work-schedule";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkScheduleData } from "@/renderer/services/use-work-schedule-data";
import {
  SCHEDULE_KIND_LABELS as scheduleKindLabels,
  filterScheduleEntries,
  getScheduleMonthDays,
  isScheduleDate,
  scheduleToday,
  shiftScheduleMonth,
  type ScheduleKind,
  type ScheduleView,
} from "@/renderer/services/work-schedule-service";
import { cn } from "@/lib/utils";
import { selectDeadlineAttention } from "@/renderer/services/deadline-attention-service";

type ScheduleSearch = {
  date?: string;
  kind?: ScheduleKind;
  matter?: string;
  q?: string;
  completed?: boolean;
  view?: ScheduleView;
  focus?: string;
  plan?: string;
};

export const Route = createFileRoute("/_authenticated/schedule")({
  validateSearch: (search): ScheduleSearch => ({
    date: isScheduleDate(search.date) ? search.date : undefined,
    kind:
      search.view === "attention"
        ? "deadline"
        : search.kind === "event" ||
            search.kind === "todo" ||
            search.kind === "follow-up" ||
            search.kind === "deadline"
          ? search.kind
          : undefined,
    matter: typeof search.matter === "string" && search.matter ? search.matter : undefined,
    q: typeof search.q === "string" ? search.q.slice(0, 200) : undefined,
    completed:
      search.view === "attention"
        ? undefined
        : search.completed === true || search.completed === "true" || search.completed === 1
          ? true
          : undefined,
    view:
      search.view === "overdue" || search.view === "undated" || search.view === "attention"
        ? search.view
        : undefined,
    focus: typeof search.focus === "string" && search.focus ? search.focus : undefined,
    plan: typeof search.plan === "string" && search.plan ? search.plan : undefined,
  }),
  component: SchedulePage,
});

function SchedulePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [today, setToday] = useState(scheduleToday);
  const { matters, events, plans, entries, queries, deadlineQueries, deadlineReady } =
    useWorkScheduleData(today);
  const [editingPlan, setEditingPlan] = useState<CaseSchedulePlan | null>(null);
  const [editing, setEditing] = useState<Partial<CalendarEvent> | null>(null);
  const date = search.date ?? today;
  const view = search.view ?? "day";
  const kind = view === "attention" ? "deadline" : (search.kind ?? "all");
  const activeQueries = view === "attention" ? deadlineQueries : queries;
  const loading = activeQueries.some((query) => query.isLoading);
  const failed = activeQueries.some((query) => query.isError);
  const month = date.slice(0, 7);

  useEffect(() => {
    const updateToday = () => setToday(scheduleToday());
    const timer = window.setInterval(updateToday, 60_000);
    window.addEventListener("focus", updateToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateToday);
    };
  }, []);

  useEffect(() => {
    if (!search.focus || !events.isSuccess || events.isError || editing) return;
    const event = events.data.find((item) => item.id === search.focus);
    if (event) setEditing(event);
    else toast.error("这条日程已不存在。");
    void navigate({ replace: true, search: (current) => ({ ...current, focus: undefined }) });
  }, [search.focus, events.isSuccess, events.isError, events.data, editing, navigate]);

  useEffect(() => {
    if (!search.plan || !deadlineReady || editingPlan) return;
    const plan = plans.find((item) => item.id === search.plan);
    if (plan) setEditingPlan(plan);
    else toast.error("该案件阶段已更新，请在日历中查看最新期限。");
    void navigate({ replace: true, search: (current) => ({ ...current, plan: undefined }) });
  }, [search.plan, deadlineReady, plans, editingPlan, navigate]);
  const filtered = useMemo(
    () =>
      filterScheduleEntries(entries, {
        kind,
        matter: search.matter,
        q: search.q,
        completed: view === "attention" ? false : search.completed,
      }),
    [entries, kind, search.matter, search.q, search.completed, view],
  );
  const attentionEntries = useMemo(
    () =>
      selectDeadlineAttention(
        filterScheduleEntries(entries, {
          matter: search.matter,
          q: search.q,
        }),
        today,
      ),
    [entries, search.matter, search.q, today],
  );
  const days = useMemo(() => getScheduleMonthDays(date), [date]);
  const dayEntries = filtered.filter((entry) => entry.date === date);
  const overdueEntries = filtered.filter(
    (entry) =>
      entry.date &&
      entry.date < today &&
      entry.source !== "case-major" &&
      !entry.reminderForDate &&
      !entry.completed &&
      !entry.suspended &&
      entry.category !== "阶段预计",
  );
  const undatedEntries = filtered.filter((entry) => !entry.date && !entry.completed);
  const agenda =
    view === "attention"
      ? attentionEntries
      : view === "overdue"
        ? overdueEntries
        : view === "undated"
          ? undatedEntries
          : dayEntries;
  const calendarEntries = view === "attention" ? attentionEntries : filtered;
  const monthCount = calendarEntries.filter((entry) => entry.date?.startsWith(month)).length;
  const hasFilters = Boolean(
    search.matter || search.q || (view !== "attention" && (search.kind || search.completed)),
  );
  const setSearch = (patch: Partial<ScheduleSearch>) =>
    void navigate({
      replace: true,
      search: (current) => {
        const next = { ...current, ...patch };
        return next.view === "attention"
          ? { ...next, kind: "deadline", completed: undefined }
          : next;
      },
    });

  return (
    <div data-schedule-page>
      <PageHeader
        title="工作日程"
        description="开庭、会议和三类案件期限统一排期，阶段预计与手工调整随时查看。"
        actions={
          <>
            <Button
              data-schedule-add
              disabled={Boolean(
                search.matter && search.matter !== "unassigned" && matters.isLoading,
              )}
              onClick={() =>
                setEditing({
                  event_date: date,
                  matter_id: matters.data?.some((matter) => matter.id === search.matter)
                    ? search.matter
                    : null,
                  category: "会议",
                  important: true,
                  completed: false,
                })
              }
            >
              <CalendarPlus />
              标记日程
            </Button>
            <HomeQuickEntry />
          </>
        }
      />
      <section
        aria-label="日程筛选"
        className="mb-4 rounded-lg border border-border bg-card p-3 shadow-sm sm:p-4"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
            />
            <Input
              data-schedule-search
              aria-label="搜索日程"
              placeholder="搜索事项、案件或责任人"
              value={search.q ?? ""}
              maxLength={200}
              onChange={(event) => setSearch({ q: event.target.value || undefined })}
              className="h-10 pl-9"
            />
          </div>
          <select
            data-schedule-matter-filter
            aria-label="按案件筛选"
            value={search.matter ?? ""}
            onChange={(event) => setSearch({ matter: event.target.value || undefined })}
            className="h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/35 md:w-64"
          >
            <option value="">全部案件</option>
            <option value="unassigned">未关联案件</option>
            {search.matter &&
            search.matter !== "unassigned" &&
            !matters.data?.some((matter) => matter.id === search.matter) ? (
              <option value={search.matter}>所选案件暂不可用</option>
            ) : null}
            {matters.data?.map((matter) => (
              <option key={matter.id} value={matter.id}>
                {matter.name}
              </option>
            ))}
          </select>
          <label className="flex min-h-10 shrink-0 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              data-schedule-completed
              type="checkbox"
              checked={view === "attention" ? false : (search.completed ?? false)}
              disabled={view === "attention"}
              onChange={(event) => setSearch({ completed: event.target.checked || undefined })}
              className="h-4 w-4 accent-primary"
            />
            包含已完成
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          {(["all", "event", "deadline", "todo", "follow-up"] as const).map((value) => (
            <Button
              key={value}
              data-schedule-kind={value}
              aria-pressed={kind === value}
              variant={kind === value ? "secondary" : "ghost"}
              size="sm"
              className={cn("min-h-9 rounded-full px-3.5", kind === value && "ring-1 ring-border")}
              onClick={() =>
                setSearch({
                  kind: value === "all" ? undefined : value,
                  view: view === "attention" && value !== "deadline" ? undefined : search.view,
                })
              }
            >
              {value === "all" ? "全部类型" : scheduleKindLabels[value]}
            </Button>
          ))}
          {hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto min-h-9 text-muted-foreground"
              onClick={() =>
                setSearch({
                  q: undefined,
                  kind: undefined,
                  matter: undefined,
                  completed: undefined,
                })
              }
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              清除筛选
            </Button>
          ) : null}
        </div>
      </section>

      {failed ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-destructive/25 bg-card p-5"
        >
          <div>
            <h2 className="font-semibold">
              {view === "attention" ? "期限关注暂时无法完整加载" : "日程暂时无法完整加载"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {view === "attention"
                ? "请重试以查看案件期限、手动期限、债权审查和通知期限。"
                : "请重试以查看待办、期限和所属案件。"}
            </p>
          </div>
          <Button
            variant="outline"
            disabled={activeQueries.some((query) => query.isFetching)}
            onClick={() =>
              activeQueries
                .filter((query) => query.isError)
                .forEach((query) => void query.refetch())
            }
          >
            <RefreshCw aria-hidden="true" />
            重新加载
          </Button>
        </div>
      ) : loading ? (
        <div
          aria-busy="true"
          aria-label="正在加载工作日程"
          className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]"
        >
          <Skeleton className="h-[570px] rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
          <section
            aria-label="月历"
            className="min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5">
              <div className="flex items-center gap-3">
                <CalendarDays aria-hidden="true" className="h-5 w-5 text-primary" />
                <div>
                  <h2 data-schedule-month-title className="text-lg font-semibold tabular-nums">
                    <CalendarMonthPicker
                      date={date}
                      onSelect={(value) => setSearch({ date: value, view: undefined })}
                      scope="schedule"
                    />
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    当前筛选下，本月 {monthCount} 项安排
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  data-schedule-month="previous"
                  variant="ghost"
                  size="icon"
                  aria-label="上一月"
                  disabled={month === "0001-01"}
                  onClick={() => setSearch({ date: shiftScheduleMonth(date, -1), view: undefined })}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  data-schedule-month="today"
                  variant="outline"
                  size="sm"
                  className="min-h-9"
                  onClick={() => setSearch({ date: today, view: undefined })}
                >
                  今天
                </Button>
                <Button
                  data-schedule-month="next"
                  variant="ghost"
                  size="icon"
                  aria-label="下一月"
                  disabled={month === "9999-12"}
                  onClick={() => setSearch({ date: shiftScheduleMonth(date, 1), view: undefined })}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <ScheduleCalendar
              days={days}
              selectedDate={date}
              today={today}
              entries={calendarEntries}
              onSelect={(value) => setSearch({ date: value, view: undefined })}
            />
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border bg-muted/25 px-4 py-3 text-xs text-muted-foreground">
              <span>事 · 开庭 / 会议</span>
              <span>期 · 期限截止</span>
              <span>待 · 待办截止</span>
              <span>跟 · 阻塞跟进</span>
            </div>
          </section>
          <ScheduleAgenda
            entries={agenda}
            date={date}
            today={today}
            view={view}
            hasFilters={hasFilters}
            counts={{
              day: dayEntries.length,
              overdue: overdueEntries.length,
              undated: undatedEntries.length,
              attention: attentionEntries.length,
            }}
            onView={(value) => setSearch({ view: value === "day" ? undefined : value })}
          />
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        点击案件期限可查看起算依据、核验法条并手工调整。期限关注汇总各月已逾期、7
        日内到期、已到提醒日、首页置顶和日期待确认的期限。
      </p>
      <CalendarEventEditor event={editing} onClose={() => setEditing(null)} />
      <CaseScheduleEditor plan={editingPlan} onClose={() => setEditingPlan(null)} />
    </div>
  );
}
