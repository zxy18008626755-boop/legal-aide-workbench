import { holidayDayLabel } from "@/renderer/services/holiday-calendar-service";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getHolidayDateInfo,
  type HolidayDay,
  type HolidaySnapshot,
} from "@/shared/holiday-calendar";

export function HolidayBadge({ day, className }: { day: HolidayDay; className?: string }) {
  return (
    <span
      aria-hidden="true"
      title={holidayDayLabel(day)}
      className={cn(
        "inline-flex h-3 min-w-3 shrink-0 items-center justify-center rounded-[3px] text-[9px] font-medium leading-none",
        day.isOffDay
          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200"
          : "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200",
        className,
      )}
    >
      {day.isOffDay ? "休" : "班"}
    </span>
  );
}

export function HolidaySelectedDay({
  date,
  snapshot,
  className,
}: {
  date: string;
  snapshot: HolidaySnapshot;
  className?: string;
}) {
  const info = getHolidayDateInfo(date, snapshot.calendars);
  if (info.knownYear && !info.day) return null;
  return (
    <p
      data-holiday-selected={date}
      className={cn(
        "text-xs leading-5",
        info.day?.isOffDay
          ? "text-red-700 dark:text-red-300"
          : info.day
            ? "text-teal-800 dark:text-teal-300"
            : "text-muted-foreground",
        className,
      )}
    >
      {info.day ? holidayDayLabel(info.day) : date.slice(0, 4) + " 年安排待公布 / 未获取"}
    </p>
  );
}

export function HolidayCalendarStatus({
  year,
  snapshot,
  refresh,
  isRefreshing,
  className,
}: {
  year: number;
  snapshot: HolidaySnapshot;
  refresh: () => Promise<void>;
  isRefreshing: boolean;
  className?: string;
}) {
  const calendar = snapshot.calendars.find(
    (calendar) => calendar.year === year && calendar.days.length && calendar.papers.length,
  );
  const updatedAt = calendar?.updatedAt;
  const stamp =
    updatedAt && Number.isFinite(Date.parse(updatedAt))
      ? new Date(updatedAt).toLocaleString("zh-CN", {
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : null;
  const currentYearError = snapshot.error?.split("；").find((message) => {
    const affectedYears = [...message.matchAll(/(\d{4})\s*年/g)].map((match) => Number(match[1]));
    return affectedYears.length === 0 || affectedYears.includes(year);
  });
  const status = isRefreshing
    ? "正在联网更新"
    : !calendar
      ? year + " 年安排待公布 / 未获取"
      : currentYearError
        ? "联网未成功 · 使用已保存安排"
        : stamp
          ? (calendar.source === "cache" ? "本地安排 · 更新于 " : "更新于 ") + stamp
          : "预置年度安排 · 待联网更新";
  const statusTitle = currentYearError
    ? currentYearError + (stamp ? "；最近更新于 " + stamp : "")
    : status;
  return (
    <div
      data-holiday-status
      className={cn("space-y-1.5 text-[10px] leading-4 text-muted-foreground", className)}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1">
          <HolidayBadge day={{ date: "", name: "", isOffDay: true }} />
          节假日
        </span>
        <span className="inline-flex items-center gap-1">
          <HolidayBadge day={{ date: "", name: "", isOffDay: false }} />
          调休上班
        </span>
        {calendar?.papers[0] ? (
          <a
            data-holiday-announcement
            href={calendar.papers[0]}
            target="_blank"
            rel="noopener noreferrer"
            title="依据国务院公告整理的全国休假调休安排；联网更新使用公开节假日数据集。"
            className="ml-auto inline-flex items-center gap-0.5 rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            全国安排
            <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span data-holiday-update-status aria-live="polite" title={statusTitle} className="min-w-0">
          {status}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 shrink-0 gap-1 px-1.5 text-[10px]"
          data-holiday-refresh
          aria-label="联网更新节假日安排"
          disabled={isRefreshing || year < 2000 || year > 2100}
          onClick={() => void refresh()}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn("!h-3 !w-3", isRefreshing && "animate-spin motion-reduce:animate-none")}
          />
          更新
        </Button>
      </div>
    </div>
  );
}
