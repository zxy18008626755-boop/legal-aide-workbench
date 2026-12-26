import { useEffect, useId, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Star,
} from "lucide-react";
import {
  HolidayBadge,
  HolidayCalendarStatus,
  HolidaySelectedDay,
} from "@/components/holiday-calendar-status";
import { useHolidayCalendar, holidayDayLabel } from "@/renderer/services/holiday-calendar-service";
import { getHolidayDateInfo } from "@/shared/holiday-calendar";
import { DailyMaximSlip } from "@/components/daily-maxim-slip";
import { CalendarMonthPicker } from "@/components/calendar-month-picker";
import { CalendarEventEditor } from "@/components/calendar-event-editor";
import { Button } from "@/components/ui/button";
import { useWorkScheduleData } from "@/renderer/services/use-work-schedule-data";
import {
  filterScheduleEntries,
  getScheduleMonthDays,
  getUpcomingAppointments,
  getCalendarEventForEntry,
  isScheduleDate,
  scheduleToday,
  shiftScheduleMonth,
  type ScheduleEntry,
} from "@/renderer/services/work-schedule-service";
import type { CalendarEvent } from "@/shared/types";
import { cn } from "@/lib/utils";

const monthNames = [
  "一月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
];
const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

export function HomeScheduleCalendar() {
  const [today, setToday] = useState(scheduleToday);
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const date = selected ?? today;
  const holidayYear = Number(date.slice(0, 4));
  const holidays = useHolidayCalendar([holidayYear - 1, holidayYear, holidayYear + 1]);
  const [editing, setEditing] = useState<Partial<CalendarEvent> | null>(null);
  const { events, entries: allEntries, queries, loading, failed } = useWorkScheduleData(today);
  const entries = useMemo(() => filterScheduleEntries(allEntries), [allEntries]);
  const byDate = new Map<string, typeof entries>();
  for (const entry of entries) {
    if (entry.date) {
      const items = byDate.get(entry.date) ?? [];
      items.push(entry);
      byDate.set(entry.date, items);
    }
  }
  const dailyEntries = byDate.get(date) ?? [];
  const upcoming = getUpcomingAppointments(entries, today);
  const days = getScheduleMonthDays(date);
  const month = date.slice(0, 7);
  const dated = new Date(`${date}T12:00:00`);
  const monthName = monthNames[Number(date.slice(5, 7)) - 1];
  const addEvent = () =>
    setEditing({ event_date: date, category: "会议", important: true, completed: false });

  useEffect(() => {
    const update = () => setToday(scheduleToday());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);

  return (
    <>
      <section
        data-home-calendar
        aria-label="首页日历"
        className="home-calendar-surface my-4 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        <div className="grid lg:grid-cols-[155px_minmax(280px,0.95fr)_minmax(0,1fr)] xl:grid-cols-[180px_minmax(310px,1fr)_minmax(0,1.15fr)]">
          <div
            data-home-calendar-dateplate
            className="home-calendar-dateplate relative flex flex-wrap items-center justify-between gap-x-4 gap-y-3 overflow-hidden border-b border-border/70 px-5 py-4 lg:flex-col lg:items-stretch lg:justify-start lg:gap-0 lg:border-b-0 lg:border-r lg:px-6 lg:py-6"
          >
            <div className="relative z-10">
              <div className="flex items-center gap-2 text-xs tracking-[0.12em] text-primary">
                <span className="home-calendar-seal">日历</span>
                <span>{date.slice(0, 4)}</span>
              </div>
              <h2 className="mt-3 text-2xl font-medium tracking-[0.15em] lg:mt-7">{monthName}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{weekdays[dated.getDay()]}</p>
              <HolidaySelectedDay date={date} snapshot={holidays.data} className="mt-1" />
            </div>
            <div className="relative z-10 text-right lg:mt-2 lg:text-left">
              <span className="font-serif text-[64px] font-light leading-none tracking-[-0.06em] text-primary lg:text-[78px]">
                {date.slice(8)}
              </span>
              <p className="mt-2 text-xs text-muted-foreground">
                {date === today ? "今日" : "所选日期"} ·{" "}
                {loading || failed ? "—" : dailyEntries.length} 项安排
              </p>
            </div>
            <div
              data-home-calendar-maxim
              className="relative z-10 w-full border-t border-primary/10 pt-3 lg:mt-auto lg:border-t-0 lg:pt-6"
            >
              <DailyMaximSlip variant="calendar" />
            </div>
            <svg
              aria-hidden="true"
              viewBox="0 0 180 100"
              className="pointer-events-none absolute bottom-0 left-0 hidden w-full text-primary/[0.075] lg:block"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.8"
            >
              <circle cx="35" cy="100" r="68" />
              <circle cx="35" cy="100" r="83" />
              <path d="M0 76H180M0 84H180M127 0V100" />
            </svg>
          </div>

          <div className="min-w-0 border-b border-border/70 p-4 lg:border-b-0 lg:border-r lg:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <CalendarMonthPicker date={date} onSelect={setSelected} scope="home" compact />
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="首页日历上一月"
                  disabled={month === "0001-01"}
                  onClick={() => setSelected(shiftScheduleMonth(date, -1))}
                >
                  <ChevronLeft />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="px-2 text-xs"
                  onClick={() => {
                    setToday(scheduleToday());
                    setSelected(null);
                  }}
                >
                  今天
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="首页日历下一月"
                  disabled={month === "9999-12"}
                  onClick={() => setSelected(shiftScheduleMonth(date, 1))}
                >
                  <ChevronRight />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7" aria-hidden="true">
              {["一", "二", "三", "四", "五", "六", "日"].map((day) => (
                <span key={day} className="pb-2 text-center text-[11px] text-muted-foreground">
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="选择首页日历日期">
              {days.map((day) => {
                const items = byDate.get(day) ?? [];
                const marked = !loading && !failed && items.length > 0;
                const important = items.some((entry) => entry.kind === "event" && entry.important);
                const holiday = getHolidayDateInfo(day, holidays.data.calendars).day;
                const dayTitle = [
                  holiday ? holidayDayLabel(holiday) : null,
                  ...(loading || failed
                    ? []
                    : items.length
                      ? items.map(
                          (entry) =>
                            `${entry.reminderForDate ? "期限提醒" : (entry.time ?? "全天")} ${entry.title}`,
                        )
                      : ["暂无安排"]),
                ]
                  .filter(Boolean)
                  .join("\n");
                return (
                  <button
                    key={day}
                    type="button"
                    data-home-calendar-date={day}
                    data-holiday-date={holiday?.date}
                    data-holiday-type={holiday ? (holiday.isOffDay ? "off" : "work") : undefined}
                    data-home-calendar-marked={marked ? "true" : undefined}
                    aria-label={`${day}${day === today ? "，今天" : ""}${loading || failed ? "" : `，${items.length} 项安排`}${important ? "，重要日程" : ""}${holiday ? "，" + holidayDayLabel(holiday) : ""}`}
                    aria-pressed={day === date}
                    title={dayTitle}
                    aria-current={day === today ? "date" : undefined}
                    disabled={!isScheduleDate(day)}
                    onClick={() => setSelected(day)}
                    className={cn(
                      "relative flex h-10 min-w-0 cursor-pointer flex-col items-center justify-center rounded-md text-sm tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                      day.startsWith(month) ? "text-foreground" : "text-muted-foreground/65",
                      marked
                        ? "bg-primary/[0.085] font-semibold text-primary hover:bg-primary/15"
                        : "hover:bg-accent/60",
                      important && "ring-1 ring-inset ring-primary/20",
                      holiday?.isOffDay && day !== date && "text-red-700 dark:text-red-300",
                      day === today && "underline decoration-primary/50 underline-offset-4",
                      day === date && "!bg-primary !text-primary-foreground shadow-sm",
                    )}
                  >
                    <span className="absolute inset-x-0 top-3.5 text-center leading-4">
                      {Number(day.slice(8))}
                    </span>
                    {holiday ? (
                      <HolidayBadge day={holiday} className="absolute right-0.5 top-0.5" />
                    ) : null}
                    {important && marked ? (
                      <Star
                        aria-hidden="true"
                        className="absolute left-0.5 top-0.5 h-2 w-2 fill-current"
                      />
                    ) : null}
                    {marked ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute bottom-1 h-1 w-1 rounded-full",
                          day === date ? "bg-primary-foreground/80" : "bg-primary/80",
                        )}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-primary/20" />
                有日程 / 案件期限
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="h-3 w-3 text-primary" />
                重要日程
              </span>
              <span className="ml-auto">点击日期查看</span>
            </div>
            <HolidayCalendarStatus
              year={holidayYear}
              snapshot={holidays.data}
              refresh={holidays.refresh}
              isRefreshing={holidays.isRefreshing}
              className="mt-2 border-t border-border/60 pt-2"
            />
          </div>

          <div className="flex min-w-0 flex-col p-4 lg:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {date === today
                  ? "今日安排"
                  : `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日安排`}
              </h3>
              <Button data-home-calendar-add variant="outline" size="sm" onClick={addEvent}>
                <CalendarPlus />
                标记日程
              </Button>
            </div>
            {failed ? (
              <div
                role="alert"
                className="flex flex-1 flex-col items-start justify-center gap-3 py-5 text-sm"
              >
                <p>日历安排暂时无法完整加载。</p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={queries.some((query) => query.isFetching)}
                  onClick={() =>
                    queries
                      .filter((query) => query.isError)
                      .forEach((query) => void query.refetch())
                  }
                >
                  重新加载
                </Button>
              </div>
            ) : loading ? (
              <div className="flex-1 space-y-3 py-4" aria-busy="true" aria-label="正在加载日历">
                {[0, 1, 2].map((n) => (
                  <div key={n} className="h-12 animate-pulse rounded-md bg-muted/65" />
                ))}
              </div>
            ) : dailyEntries.length ? (
              <HomeCalendarDailyAgenda
                key={date}
                entries={dailyEntries}
                events={events.data ?? []}
                onEdit={setEditing}
              />
            ) : (
              <div className="flex flex-1 flex-col items-start justify-center py-7">
                <p className="font-serif text-lg">这一天，留待安排。</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  开庭、会议和重要事项，
                  <br />
                  记在日历里，打开首页就能看见。
                </p>
                <button
                  type="button"
                  onClick={addEvent}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1 text-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  添加当天日程
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <Link
              to="/schedule"
              search={{ date }}
              className="mt-3 flex min-h-8 items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/35"
            >
              <span>查看完整日程</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        {!loading && !failed && upcoming.length > 0 ? (
          <div
            data-home-calendar-upcoming
            className="border-t border-border/70 bg-muted/15 px-4 py-4 lg:px-5"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-xs font-medium tracking-wide">
                <span className="h-3 w-0.5 rounded-full bg-primary/65" aria-hidden="true" />
                未来七天
                <span className="font-normal tracking-normal text-muted-foreground">
                  {upcoming.length} 项日程
                </span>
              </h3>
              {upcoming.length > 3 ? (
                <button
                  type="button"
                  data-home-calendar-upcoming-toggle
                  aria-expanded={showAllUpcoming}
                  aria-controls="home-upcoming-appointments"
                  onClick={() => setShowAllUpcoming((value) => !value)}
                  className="cursor-pointer rounded-sm text-xs text-primary outline-none underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showAllUpcoming ? "收起" : `展开其余 ${upcoming.length - 3} 项`}
                </button>
              ) : null}
            </div>
            <div id="home-upcoming-appointments" className="grid gap-2 md:grid-cols-3">
              {(showAllUpcoming ? upcoming : upcoming.slice(0, 3)).map((entry) => {
                const event = getCalendarEventForEntry(entry, events.data ?? []);
                if (!entry.date) return null;
                const eventDay = new Date(`${entry.date}T12:00:00`);
                const content = (
                  <>
                    <span className="shrink-0 border-r border-border/70 pr-3 text-center">
                      <span className="block font-serif text-xl leading-6 tabular-nums text-primary">
                        {Number(entry.date.slice(5, 7))}/{Number(entry.date.slice(8))}
                      </span>
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {weekdays[eventDay.getDay()]}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span>
                          {entry.category} · {entry.time ?? "全天"}
                        </span>
                        {entry.important ? (
                          <Star
                            aria-label="重要"
                            className="h-3 w-3 shrink-0 fill-primary/15 text-primary"
                          />
                        ) : null}
                      </span>
                      <span className="mt-1 block truncate text-sm font-medium group-hover:text-primary">
                        {entry.title}
                      </span>
                      {event?.location || entry.source === "case-major" ? (
                        <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                          {event?.location || entry.matterName}
                        </span>
                      ) : null}
                    </span>
                  </>
                );
                const itemClass =
                  "group flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-border/70 bg-card/75 p-3 text-left outline-none transition-colors hover:border-primary/30 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring";
                return event ? (
                  <button
                    key={entry.id}
                    type="button"
                    data-home-calendar-upcoming-event={event.id}
                    onClick={() => {
                      setSelected(entry.date);
                      setEditing(event);
                    }}
                    className={itemClass}
                  >
                    {content}
                  </button>
                ) : (
                  <Link
                    key={entry.id}
                    data-home-calendar-upcoming-entry={entry.id}
                    to={entry.to}
                    search={entry.search}
                    className={itemClass}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>
      <CalendarEventEditor event={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function HomeCalendarDailyAgenda({
  entries,
  events,
  onEdit,
}: {
  entries: ScheduleEntry[];
  events: CalendarEvent[];
  onEdit: (event: CalendarEvent) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const showAll = expanded && entries.length > 3;

  return (
    <>
      <div className={cn("relative min-h-0 flex-1", showAll && "lg:min-h-56")}>
        <div
          id={listId}
          data-home-calendar-daily-list
          className={cn(
            "divide-y divide-border/65",
            showAll &&
              "max-h-80 overflow-y-auto overscroll-contain pr-2 [scrollbar-gutter:stable] lg:absolute lg:inset-0 lg:max-h-none",
          )}
        >
          {(showAll ? entries : entries.slice(0, 3)).map((entry) => {
            const event = getCalendarEventForEntry(entry, events);
            const content = (
              <>
                <span className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-0.5 shrink-0 rounded-sm px-1.5 py-0.5 text-[10px]",
                      entry.kind === "event"
                        ? "bg-primary/10 text-primary"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {entry.category ??
                      (entry.kind === "deadline"
                        ? "期限"
                        : entry.kind === "follow-up"
                          ? "跟进"
                          : "待办")}
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 break-words text-sm font-medium leading-6">
                    {entry.title}
                  </span>
                  {entry.important ? (
                    <Star
                      aria-label="重要"
                      className="mt-1 h-3.5 w-3.5 shrink-0 fill-primary/15 text-primary"
                    />
                  ) : null}
                </span>
                <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="h-3 w-3" />
                    {entry.reminderForDate
                      ? `截止 ${entry.reminderForDate}`
                      : (entry.time ?? "全天")}
                  </span>
                  {entry.planId ? (
                    <span className="text-primary/80">
                      {entry.suspended
                        ? "暂停，待核对"
                        : entry.estimated
                          ? "估算 · 可调整"
                          : "人工调整"}
                    </span>
                  ) : null}
                  {event?.location ? (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{event.location}</span>
                    </span>
                  ) : entry.matterId ? (
                    <span className="truncate">{entry.matterName}</span>
                  ) : null}
                </span>
              </>
            );
            const itemClass =
              "block w-full min-w-0 rounded-sm py-3 text-left outline-none transition-colors hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-ring/35 focus-visible:ring-inset";
            return event ? (
              <button
                key={entry.id}
                type="button"
                data-home-calendar-event={event.id}
                data-home-calendar-entry={entry.id}
                className={cn(itemClass, "cursor-pointer")}
                onClick={() => onEdit(event)}
              >
                {content}
              </button>
            ) : (
              <Link
                key={entry.id}
                data-home-calendar-entry={entry.id}
                to={entry.to}
                search={entry.search}
                className={itemClass}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </div>
      {entries.length > 3 ? (
        <button
          type="button"
          data-home-calendar-daily-toggle
          aria-expanded={showAll}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="mt-2 inline-flex min-h-8 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-md bg-primary/[0.045] px-2.5 text-xs text-primary outline-none transition-colors hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{showAll ? "收起安排" : `展开其余 ${entries.length - 3} 项`}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn("h-3.5 w-3.5 shrink-0", showAll && "rotate-180")}
          />
        </button>
      ) : null}
    </>
  );
}
