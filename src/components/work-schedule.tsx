import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarCheck2, Check, Clock3, FolderOpen, UserRound } from "lucide-react";
import {
  HolidayBadge,
  HolidayCalendarStatus,
  HolidaySelectedDay,
} from "@/components/holiday-calendar-status";
import { useHolidayCalendar, holidayDayLabel } from "@/renderer/services/holiday-calendar-service";
import { getHolidayDateInfo } from "@/shared/holiday-calendar";
import { cn } from "@/lib/utils";
import {
  getDeadlineDaysFromToday,
  hasReachedDeadlineReminder,
} from "@/renderer/services/deadline-attention-service";
import type {
  ScheduleEntry,
  ScheduleKind,
  ScheduleView,
} from "@/renderer/services/work-schedule-service";
import {
  isScheduleDate,
  SCHEDULE_KIND_LABELS as scheduleKindLabels,
} from "@/renderer/services/work-schedule-service";
const kindAbbreviations: Record<ScheduleKind, string> = {
  event: "事",
  deadline: "期",
  todo: "待",
  "follow-up": "跟",
};
const kindStyles: Record<ScheduleKind, string> = {
  event: "bg-emerald-700/10 text-emerald-800 dark:text-emerald-300",
  deadline: "bg-primary/10 text-primary",
  todo: "bg-sky-700/10 text-sky-800 dark:text-sky-300",
  "follow-up": "bg-amber-600/10 text-amber-800 dark:text-amber-300",
};
const weekdays = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export function ScheduleCalendar({
  days,
  selectedDate,
  today,
  entries,
  onSelect,
}: {
  days: string[];
  selectedDate: string;
  today: string;
  entries: ScheduleEntry[];
  onSelect: (date: string) => void;
}) {
  const holidayYear = Number(selectedDate.slice(0, 4));
  const holidays = useHolidayCalendar([holidayYear - 1, holidayYear, holidayYear + 1]);
  const byDate = new Map<string, ScheduleEntry[]>();
  for (const entry of entries) {
    if (entry.date) byDate.set(entry.date, [...(byDate.get(entry.date) ?? []), entry]);
  }
  return (
    <div>
      <div className="grid grid-cols-7 bg-muted/30" aria-hidden="true">
        {weekdays.map((day) => (
          <div key={day} className="py-2.5 text-center text-xs font-medium text-muted-foreground">
            {day}
          </div>
        ))}
      </div>
      <div
        className="grid grid-cols-7 gap-px bg-border/65 sm:auto-rows-fr"
        role="group"
        aria-label="选择日期查看安排"
      >
        {days.map((day) => {
          const items = byDate.get(day) ?? [];
          const selected = day === selectedDate;
          const holiday = getHolidayDateInfo(day, holidays.data.calendars).day;
          const inMonth = day.slice(0, 7) === selectedDate.slice(0, 7);
          return (
            <button
              key={day}
              type="button"
              data-schedule-date={day}
              data-holiday-date={holiday?.date}
              data-holiday-type={holiday ? (holiday.isOffDay ? "off" : "work") : undefined}
              title={holiday ? holidayDayLabel(holiday) : undefined}
              aria-pressed={selected}
              aria-current={day === today ? "date" : undefined}
              aria-label={`${day}${day === today ? "，今天" : ""}，${items.length} 项安排${holiday ? "，" + holidayDayLabel(holiday) : ""}`}
              disabled={!isScheduleDate(day)}
              onClick={() => onSelect(day)}
              className={cn(
                "relative flex min-h-[65px] min-w-0 cursor-pointer flex-col items-stretch gap-1 px-1 py-2 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-[98px] sm:px-2",
                inMonth ? "bg-card" : "bg-background text-muted-foreground",
                selected && "bg-accent/40 ring-2 ring-inset ring-primary/65",
              )}
            >
              <span className="mb-0.5 flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums sm:h-7 sm:w-7 sm:text-sm",
                    holiday?.isOffDay && day !== today && "text-red-700 dark:text-red-300",
                    day === today && "bg-primary text-primary-foreground",
                  )}
                >
                  {Number(day.slice(8))}
                </span>
                {holiday ? (
                  <HolidayBadge day={holiday} className="sm:h-4 sm:min-w-4 sm:text-[10px]" />
                ) : null}
              </span>
              <span className="hidden min-w-0 space-y-1 sm:block" aria-hidden="true">
                {items.slice(0, 2).map((entry) => (
                  <span
                    key={entry.id}
                    className={cn(
                      "block truncate rounded-sm px-1 py-0.5 text-[10px] leading-4",
                      kindStyles[entry.kind],
                      entry.completed && "opacity-55 line-through",
                    )}
                  >
                    {entry.category ?? kindAbbreviations[entry.kind]} · {entry.title}
                  </span>
                ))}
                {items.length > 2 ? (
                  <span className="block px-1 text-[10px] text-muted-foreground">
                    另 {items.length - 2} 项
                  </span>
                ) : null}
              </span>
              <span
                className="flex items-center justify-center gap-0.5 sm:hidden"
                aria-hidden="true"
              >
                {[...new Set(items.map((entry) => entry.kind))].map((kind) => (
                  <span
                    key={kind}
                    className={cn(
                      "h-1 w-1 shrink-0 rounded-full",
                      kind === "event"
                        ? "bg-emerald-700"
                        : kind === "deadline"
                          ? "bg-primary"
                          : kind === "todo"
                            ? "bg-sky-600"
                            : "bg-amber-600",
                    )}
                  />
                ))}
                {items.length > 0 ? (
                  <span className="ml-0.5 text-[9px] leading-3 tabular-nums text-muted-foreground">
                    {items.length}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      <HolidayCalendarStatus
        year={holidayYear}
        snapshot={holidays.data}
        refresh={holidays.refresh}
        isRefreshing={holidays.isRefreshing}
        className="border-t border-border/60 px-4 py-2.5"
      />
    </div>
  );
}

export function ScheduleAgenda({
  entries,
  date,
  today,
  view,
  counts,
  hasFilters,
  onView,
}: {
  entries: ScheduleEntry[];
  date: string;
  today: string;
  view: ScheduleView;
  counts: Record<ScheduleView, number>;
  hasFilters: boolean;
  onView: (view: ScheduleView) => void;
}) {
  const holidayYear = Number(date.slice(0, 4));
  const holidays = useHolidayCalendar([holidayYear - 1, holidayYear, holidayYear + 1]);
  const weekday = new Date(`${date}T12:00:00`).getDay();
  const heading =
    view === "attention"
      ? "期限关注"
      : view === "day"
        ? `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`
        : view === "overdue"
          ? "逾期未结"
          : "未排期事项";
  return (
    <section
      data-schedule-agenda
      aria-label="日程事项"
      className="min-w-0 overflow-hidden rounded-lg border border-border bg-card shadow-sm"
    >
      <div className="border-b border-border px-4 py-4 sm:px-5">
        <div className="mb-4 flex items-start justify-between gap-2">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">
              {view === "day"
                ? `每日安排 · ${weekdays[(weekday + 6) % 7]}`
                : view === "attention"
                  ? "全部月份 · 期限关注"
                  : "待推进事项"}
            </p>
            <h2 className="text-xl font-semibold tabular-nums">{heading}</h2>
            {view === "day" ? (
              <HolidaySelectedDay date={date} snapshot={holidays.data} className="mt-1" />
            ) : null}
          </div>
          {view === "day" && date === today ? (
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              今天
            </span>
          ) : null}
        </div>
        <div
          className="grid grid-cols-2 gap-1 rounded-md bg-muted/60 p-1"
          role="group"
          aria-label="日程列表范围"
        >
          {(["day", "overdue", "undated", "attention"] as const).map((value) => (
            <button
              key={value}
              type="button"
              data-schedule-view={value}
              aria-pressed={view === value}
              onClick={() => onView(value)}
              className={cn(
                "flex min-h-10 min-w-0 cursor-pointer flex-wrap items-center justify-center gap-1 rounded-sm px-1 py-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                view === value
                  ? "bg-card font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "day"
                ? "当天"
                : value === "overdue"
                  ? "逾期未结"
                  : value === "attention"
                    ? "期限关注"
                    : "未排期"}
              <span
                className={cn(
                  "rounded-sm px-1 tabular-nums",
                  value === "overdue" && counts[value] > 0
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {counts[value]}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div
        className="border-b border-border/60 px-4 py-2.5 text-xs leading-5 text-muted-foreground sm:px-5"
        aria-live="polite"
      >
        {view === "attention"
          ? `${entries.length} 项 · 逾期 / 7 日内 / 到日提醒 / 置顶 / 待确认`
          : view === "day"
            ? `${entries.length} 项安排 · 选择事项进入详情`
            : view === "overdue"
              ? `截至 ${today}，${entries.length} 项已过期且未完成`
              : `${entries.length} 项尚未安排日期 · 进入原记录补充日期`}
      </div>
      {entries.length ? (
        <div className="divide-y divide-border/65">
          {entries.map((entry) => (
            <ScheduleEntryRow key={entry.id} entry={entry} today={today} />
          ))}
        </div>
      ) : (
        <div className="flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center">
          <div className="mb-4 rounded-full border border-border/70 bg-muted/50 p-4">
            <CalendarCheck2 className="h-7 w-7 text-primary/70" aria-hidden="true" />
          </div>
          <h3 className="text-base font-semibold">
            {hasFilters
              ? "当前筛选下没有事项"
              : view === "attention"
                ? "暂无需要关注的期限"
                : view === "day"
                  ? "这一天暂无安排"
                  : view === "overdue"
                    ? "暂无逾期未结事项"
                    : "待办均已安排日期"}
          </h3>
          <p className="mt-2 max-w-60 text-sm leading-6 text-muted-foreground">
            {hasFilters
              ? "试试其他案件、类型，或清除筛选。"
              : view === "day"
                ? "可选择其他日期查看，或从快速登记添加事项。"
                : "可以回到当天，继续处理接下来的工作。"}
          </p>
        </div>
      )}
    </section>
  );
}

function ScheduleEntryRow({ entry, today }: { entry: ScheduleEntry; today: string }) {
  const dueDate = entry.reminderForDate ?? entry.date;
  const daysFromToday = dueDate ? getDeadlineDaysFromToday(dueDate, today) : null;
  const overdue =
    daysFromToday !== null &&
    daysFromToday < 0 &&
    entry.source !== "case-major" &&
    !entry.completed &&
    !entry.suspended;
  const forecast = entry.category === "阶段预计";
  const reminderReached =
    !entry.completed &&
    !entry.suspended &&
    !entry.reminderForDate &&
    hasReachedDeadlineReminder(entry.reminderDate, today);
  return (
    <Link
      data-schedule-item={entry.id}
      to={entry.to}
      search={(current) =>
        entry.to === "/schedule" ? { ...current, ...entry.search } : entry.search
      }
      className="group block min-w-0 px-4 py-4 outline-none transition-colors hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className={cn("rounded-sm px-1.5 py-0.5", kindStyles[entry.kind])}>
          {entry.category ?? scheduleKindLabels[entry.kind]}
        </span>
        {entry.source === "case-major" ? (
          <span className="text-muted-foreground">案件时间轴</span>
        ) : null}
        {entry.completed ? (
          <span className="inline-flex items-center gap-1 text-success">
            <Check className="h-3 w-3" />
            已完成
          </span>
        ) : overdue ? (
          <span className={forecast ? "text-muted-foreground" : "font-medium text-destructive"}>
            {forecast
              ? "预计日期已过，待核对"
              : `${entry.estimated ? "已过估算期限" : "已逾期"} ${Math.abs(daysFromToday!)} 天`}
          </span>
        ) : null}
        {!entry.completed &&
        !entry.suspended &&
        !forecast &&
        entry.kind === "deadline" &&
        daysFromToday !== null &&
        daysFromToday >= 0 &&
        daysFromToday <= 7 ? (
          <span className="font-medium text-amber-800 dark:text-amber-300">
            {daysFromToday === 0 ? "今日到期" : "7 日内到期"}
          </span>
        ) : null}
        {reminderReached && !overdue && daysFromToday !== 0 ? (
          <span className="font-medium text-amber-800 dark:text-amber-300">提醒日期已到</span>
        ) : null}
        {entry.pinnedToHome ? <span className="text-primary">首页置顶</span> : null}
        {entry.planId && entry.date === null && !entry.completed && !entry.suspended ? (
          <span className="font-medium text-amber-800 dark:text-amber-300">期限待确认</span>
        ) : null}
        {entry.suspended ? <span className="text-muted-foreground">暂停，待核对</span> : null}
        {entry.planId && entry.date && !forecast ? (
          <span className="text-muted-foreground">{entry.estimated ? "规则估算" : "人工调整"}</span>
        ) : null}
        {entry.kind === "deadline" && entry.confirmed === false ? (
          <span className="text-amber-800 dark:text-amber-300">待律师确认</span>
        ) : null}
        {entry.kind === "todo" && entry.priority === "高" ? (
          <span className="text-destructive">高优先</span>
        ) : null}
      </div>
      <div className="flex items-start justify-between gap-3">
        <h3
          className={cn(
            "min-w-0 break-words text-sm font-semibold leading-6",
            entry.completed && "text-muted-foreground line-through",
          )}
        >
          {entry.title}
        </h3>
        <ArrowUpRight
          aria-hidden="true"
          className="mt-1 h-4 w-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary"
        />
      </div>
      <div className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
        <FolderOpen aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">{entry.matterName}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 tabular-nums",
            overdue && !forecast && !entry.reminderForDate && "text-destructive",
          )}
        >
          <Clock3 aria-hidden="true" className="h-3.5 w-3.5" />
          {entry.date ?? (entry.planId ? "期限待确认" : "日期待安排")}
          {entry.time ? ` ${entry.time}` : ""}
        </span>
        {entry.reminderForDate ? <span>截止 {entry.reminderForDate}</span> : null}
        {entry.responsible ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 break-all">
            <UserRound aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            {entry.responsible}
          </span>
        ) : null}
      </div>
      {entry.detail ? (
        <p className="mt-3 break-words border-l-2 border-border pl-2 text-xs leading-5 text-muted-foreground">
          {entry.detail}
        </p>
      ) : null}
    </Link>
  );
}
