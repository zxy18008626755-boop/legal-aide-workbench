import {
  BUILTIN_HOLIDAY_CALENDARS,
  getHolidayDateInfo,
  type HolidayYear,
} from "./holiday-calendar";

/** Pure calendar arithmetic for confirmed legal trigger dates; never infers an event occurred. */
export type LegalDurationUnit = "day" | "month" | "year";
export type LegalHolidayPolicy = "extend" | "no-extension" | "review";
export interface LegalCalendarOptions {
  monthEndPolicy?: "preserve-end";
  holidayPolicy?: LegalHolidayPolicy;
  holidayCalendars?: readonly HolidayYear[];
}
export interface LegalCalendarResult {
  date: string | null;
  naturalDate: string | null;
  notes: string[];
}

/** State Council's complete 2026 arrangement, including compensatory working weekends. */
export const LEGAL_HOLIDAY_DATA = {
  year: 2026,
  checkedAt: "2026-09-11",
  sourceUrl: "https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm",
  restRanges: [
    ["2026-01-01", "2026-01-03"],
    ["2026-02-15", "2026-02-23"],
    ["2026-04-04", "2026-04-06"],
    ["2026-05-01", "2026-05-05"],
    ["2026-06-19", "2026-06-21"],
    ["2026-09-25", "2026-09-27"],
    ["2026-10-01", "2026-10-07"],
  ],
  workingDates: [
    "2026-01-04",
    "2026-02-14",
    "2026-02-28",
    "2026-05-09",
    "2026-09-20",
    "2026-10-10",
  ],
} as const;

const DAY_MS = 86_400_000;

function utcDate(year: number, month: number, day: number): Date {
  const value = new Date(0);
  value.setUTCFullYear(year, month - 1, day);
  value.setUTCHours(0, 0, 0, 0);
  return value;
}

function parseDate(value: string): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = utcDate(year, month, day);
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month &&
    parsed.getUTCDate() === day
    ? parsed
    : null;
}

function formatDate(value: Date): string | null {
  const year = value.getUTCFullYear();
  return !Number.isFinite(value.getTime()) || year < 1 || year > 9999
    ? null
    : value.toISOString().slice(0, 10);
}

function monthDays(year: number, month: number): number {
  return utcDate(year, month + 1, 0).getUTCDate();
}

function isKnownRestDate(value: Date, key: string, calendars: readonly HolidayYear[]): boolean {
  const info = getHolidayDateInfo(key, calendars);
  if (info.day) return info.day.isOffDay;
  return value.getUTCDay() === 0 || value.getUTCDay() === 6;
}

/**
 * Input is the actual trigger/receipt date. N days is trigger + N (exclude the
 * trigger once). Months/years use calendar correspondence, never fixed 30/365 days.
 * Default holiday policy is review: callers select extend only for an applicable
 * procedural period, and no-extension for custody periods or statutory point dates.
 */
export function calculateLegalCalendarDate(
  startDate: string,
  durationValue: number,
  durationUnit: LegalDurationUnit,
  options: LegalCalendarOptions = {},
): LegalCalendarResult {
  const start = parseDate(startDate);
  const invalid = (message: string): LegalCalendarResult => ({
    date: null,
    naturalDate: null,
    notes: [message],
  });
  if (!start) return invalid("起算日须为有效的 YYYY-MM-DD 日期。");
  if (
    !Number.isSafeInteger(durationValue) ||
    durationValue < 0 ||
    !["day", "month", "year"].includes(durationUnit)
  ) {
    return invalid("期限须为非负整数，单位仅支持日、月、年；一个半月须分为一个历月与十五日。");
  }
  if (!options || typeof options !== "object" || Array.isArray(options))
    return invalid("期间计算选项无效。");
  const holidayPolicy = options.holidayPolicy ?? "review";
  if (
    !["extend", "no-extension", "review"].includes(holidayPolicy) ||
    (options.monthEndPolicy !== undefined && options.monthEndPolicy !== "preserve-end")
  ) {
    return invalid("期间计算选项无效。");
  }
  const notes: string[] = [
    "以实际起算事件发生日输入，起算日不计入期间；期满估算不代表下一程序已经发生。",
  ];
  let natural: Date;
  if (durationUnit === "day") {
    natural = new Date(start.getTime() + durationValue * DAY_MS);
  } else {
    const months = durationValue * (durationUnit === "year" ? 12 : 1);
    const total = start.getUTCFullYear() * 12 + start.getUTCMonth() + months;
    const year = Math.floor(total / 12);
    const month = (total % 12) + 1;
    if (!Number.isSafeInteger(total) || year > 9999) return invalid("计算结果超出支持的日期范围。");
    const sourceDay = start.getUTCDate();
    const preserveEnd =
      options.monthEndPolicy === "preserve-end" &&
      sourceDay === monthDays(start.getUTCFullYear(), start.getUTCMonth() + 1);
    natural = utcDate(
      year,
      month,
      preserveEnd ? monthDays(year, month) : Math.min(sourceDay, monthDays(year, month)),
    );
    notes.push("月、年按日历对应日计算；目标月无对应日时取月末。");
    if (preserveEnd) notes.push("已按适用规则保留月末起算的月末对应日。");
  }
  const naturalDate = formatDate(natural);
  if (!naturalDate) return invalid("计算结果超出支持的日期范围。");
  if (holidayPolicy === "no-extension") {
    notes.push("本规则期满不因休假日顺延。");
    return { date: naturalDate, naturalDate, notes };
  }
  if (holidayPolicy === "review") {
    notes.push("暂保留自然期满日；须核对具体期间、在押状态及休假日顺延规则后确认。");
    return { date: naturalDate, naturalDate, notes };
  }
  const calendars = options.holidayCalendars ?? BUILTIN_HOLIDAY_CALENDARS;
  if (!getHolidayDateInfo(naturalDate, calendars).knownYear) {
    notes.push(
      `${natural.getUTCFullYear()} 年官方休假及调休数据尚未核验，暂保留自然期满日，末日顺延待核对。`,
    );
    return { date: naturalDate, naturalDate, notes };
  }
  let candidate = natural;
  let date = naturalDate;
  while (isKnownRestDate(candidate, date, calendars)) {
    candidate = new Date(candidate.getTime() + DAY_MS);
    const nextDate = formatDate(candidate);
    if (!nextDate || !getHolidayDateInfo(nextDate, calendars).knownYear) {
      notes.push("顺延跨入尚未核验休假调休数据的年度，暂保留自然期满日，末日顺延待核对。");
      return { date: naturalDate, naturalDate, notes };
    }
    date = nextDate;
  }
  notes.push(
    date === naturalDate
      ? `已核对 ${candidate.getUTCFullYear()} 年休假调休，末日无需顺延。`
      : `自然期满日 ${naturalDate} 为休息日，按已载入的全国休假调休安排顺延至 ${date}。`,
  );
  return { date, naturalDate, notes };
}
