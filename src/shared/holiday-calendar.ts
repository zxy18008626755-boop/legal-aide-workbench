export interface HolidayDay {
  name: string;
  date: string;
  isOffDay: boolean;
}

export interface HolidayYear {
  year: number;
  papers: string[];
  days: HolidayDay[];
  updatedAt: string | null;
  source: "builtin" | "online" | "cache";
}

export interface HolidaySnapshot {
  calendars: HolidayYear[];
  refreshing: boolean;
  checkedAt: string | null;
  unavailableYears: number[];
  error: string | null;
}

/**
 * Derived from the State Council's 2026 notice, checked on 2026-09-11:
 * https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
 * Online updates use the public NateScarlet/holiday-cn dataset (MIT), not an official API.
 */
export const BUILTIN_HOLIDAY_CALENDARS: HolidayYear[] = [
  {
    year: 2026,
    papers: ["https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm"],
    days: [
      ...offDays("元旦", "2026-01-01", 3),
      { name: "元旦", date: "2026-01-04", isOffDay: false },
      { name: "春节", date: "2026-02-14", isOffDay: false },
      ...offDays("春节", "2026-02-15", 9),
      { name: "春节", date: "2026-02-28", isOffDay: false },
      ...offDays("清明节", "2026-04-04", 3),
      ...offDays("劳动节", "2026-05-01", 5),
      { name: "劳动节", date: "2026-05-09", isOffDay: false },
      ...offDays("端午节", "2026-06-19", 3),
      { name: "国庆节", date: "2026-09-20", isOffDay: false },
      ...offDays("中秋节", "2026-09-25", 3),
      ...offDays("国庆节", "2026-10-01", 7),
      { name: "国庆节", date: "2026-10-10", isOffDay: false },
    ],
    updatedAt: null,
    source: "builtin",
  },
];

function offDays(name: string, firstDate: string, count: number): HolidayDay[] {
  const first = Date.parse(`${firstDate}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => ({
    name,
    date: new Date(first + index * 86_400_000).toISOString().slice(0, 10),
    isOffDay: true,
  }));
}

/** Explicit dates from the newer announcement year win when years overlap. */
export function getHolidayDateInfo(
  date: string,
  calendars: readonly HolidayYear[],
): { day: HolidayDay | null; knownYear: boolean } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { day: null, knownYear: false };
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { day: null, knownYear: false };
  }
  const year = Number(date.slice(0, 4));
  let day: HolidayDay | null = null;
  let announcementYear = -Infinity;
  let knownYear = false;
  for (const calendar of calendars) {
    if (!calendar.days.length || !calendar.papers.length) continue;
    if (calendar.year === year) knownYear = true;
    if (calendar.year < announcementYear) continue;
    const candidate = calendar.days.find((entry) => entry.date === date);
    if (candidate) {
      day = candidate;
      announcementYear = calendar.year;
    }
  }
  // A date in a neighboring year's notice does not establish full-year coverage.
  return { day, knownYear };
}
