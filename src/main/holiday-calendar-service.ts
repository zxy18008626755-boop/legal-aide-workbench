import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  BUILTIN_HOLIDAY_CALENDARS,
  type HolidayDay,
  type HolidaySnapshot,
  type HolidayYear,
} from "../shared/holiday-calendar";

export interface HolidayCalendarServiceOptions {
  /** Pass a directory beneath Electron userData for persistent offline data. */
  cacheDir?: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export interface HolidayCalendarService {
  getSnapshot(years: number[]): Promise<HolidaySnapshot>;
  refresh(years: number[]): Promise<HolidaySnapshot>;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_RESPONSE_BYTES = 256 * 1024;
const CACHE_VERSION = 1;

class UnpublishedYearError extends Error {}

/** Public announcement-derived cache only; no case or other business data is sent. */
export function createHolidayCalendarService(
  options: HolidayCalendarServiceOptions = {},
): HolidayCalendarService {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const now = options.now ?? (() => new Date());
  const timeoutMs = boundedOption(options.timeoutMs, DEFAULT_TIMEOUT_MS, 30_000);
  const maxResponseBytes = boundedOption(
    options.maxResponseBytes,
    MAX_RESPONSE_BYTES,
    MAX_RESPONSE_BYTES,
  );
  const calendars = new Map(
    BUILTIN_HOLIDAY_CALENDARS.map((calendar) => [calendar.year, cloneYear(calendar)]),
  );
  const loaded = new Map<number, Promise<void>>();
  const inFlight = new Map<number, Promise<void>>();
  const attempted = new Set<number>();
  const checked = new Map<number, string>();
  const errors = new Map<number, string>();

  function snapshot(years: number[]): HolidaySnapshot {
    const checkedDates = years.flatMap((year) => checked.get(year) ?? []).sort();
    return {
      calendars: years.flatMap((year) => {
        const calendar = calendars.get(year);
        return calendar ? [cloneYear(calendar)] : [];
      }),
      refreshing: years.some((year) => inFlight.has(year)),
      checkedAt: checkedDates.at(-1) ?? null,
      unavailableYears: years.filter((year) => !calendars.has(year)),
      error: years.flatMap((year) => errors.get(year) ?? []).join("；") || null,
    };
  }

  function loadYear(year: number): Promise<void> {
    const existing = loaded.get(year);
    if (existing) return existing;
    const pending = (async () => {
      if (!options.cacheDir) return;
      try {
        const filename = join(options.cacheDir, `${year}.json`);
        if ((await stat(filename)).size > maxResponseBytes) throw new Error("Cache is too large");
        const raw: unknown = JSON.parse(await readFile(filename, "utf8"));
        if (
          !isRecord(raw) ||
          raw.version !== CACHE_VERSION ||
          !validTimestamp(raw.updatedAt, now())
        ) {
          throw new Error("Invalid cache metadata");
        }
        const calendar = validateCalendar(raw, year);
        calendars.set(year, { ...calendar, updatedAt: raw.updatedAt as string, source: "cache" });
      } catch (error) {
        if (!isMissingFile(error))
          errors.set(year, `${year} 年本地节假日缓存无法读取，正在保留可用数据`);
      }
    })();
    loaded.set(year, pending);
    return pending;
  }

  async function persist(calendar: HolidayYear): Promise<void> {
    if (!options.cacheDir) return;
    await mkdir(options.cacheDir, { recursive: true });
    const filename = join(options.cacheDir, `${calendar.year}.json`);
    const temporary = join(options.cacheDir, `${calendar.year}.${randomUUID()}.tmp`);
    try {
      const file = await open(temporary, "wx");
      try {
        await file.writeFile(
          JSON.stringify({
            version: CACHE_VERSION,
            year: calendar.year,
            papers: calendar.papers,
            days: calendar.days,
            updatedAt: calendar.updatedAt,
          }),
          "utf8",
        );
        await file.sync();
      } finally {
        await file.close();
      }
      // Atomic replacement retains the previous valid file if download or write fails.
      await rename(temporary, filename);
    } finally {
      await rm(temporary, { force: true }).catch(() => undefined);
    }
  }

  function startRefresh(year: number): Promise<void> {
    const existing = inFlight.get(year);
    if (existing) return existing;
    attempted.add(year);
    const pending = (async () => {
      await loadYear(year);
      let unpublished = false;
      for (const url of sourceUrls(year)) {
        try {
          const raw = await readOnlineJson(url, fetchImpl, timeoutMs, maxResponseBytes);
          const calendar: HolidayYear = {
            ...validateCalendar(raw, year),
            updatedAt: now().toISOString(),
            source: "online",
          };
          calendars.set(year, calendar);
          errors.delete(year);
          try {
            await persist(calendar);
          } catch {
            errors.set(year, `${year} 年节假日已更新，但本地缓存保存失败`);
          }
          return;
        } catch (error) {
          unpublished ||= error instanceof UnpublishedYearError;
        }
      }
      if (unpublished) {
        errors.set(
          year,
          `${year} 年暂未取得已发布的休假调休安排${calendars.has(year) ? "，继续使用已保存数据" : ""}`,
        );
      } else {
        errors.set(
          year,
          `${year} 年节假日联网更新失败${calendars.has(year) ? "，继续使用本地数据" : "，暂无可用年度数据"}`,
        );
      }
    })().finally(() => {
      checked.set(year, now().toISOString());
      inFlight.delete(year);
    });
    inFlight.set(year, pending);
    return pending;
  }

  return {
    async getSnapshot(inputYears) {
      const years = normalizeYears(inputYears);
      await Promise.all(years.map(loadYear));
      // One automatic attempt per year per process session, including after restart.
      // Reading the cache or polling the snapshot never awaits network requests.
      for (const year of years) {
        if (!attempted.has(year)) void startRefresh(year).catch(() => undefined);
      }
      return snapshot(years);
    },
    async refresh(inputYears) {
      const years = normalizeYears(inputYears);
      await Promise.all(years.map(startRefresh));
      return snapshot(years);
    },
  };
}

function normalizeYears(years: number[]): number[] {
  if (
    !Array.isArray(years) ||
    years.length > 12 ||
    years.some((year) => !Number.isInteger(year) || year < 2000 || year > 2100)
  ) {
    throw new Error("节假日查询仅支持 2000—2100 年，每次最多 12 个年度。");
  }
  return [...new Set(years)].sort((left, right) => left - right);
}

function sourceUrls(year: number): string[] {
  return [
    `https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/${year}.json`,
    `https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/${year}.json`,
  ];
}

async function readOnlineJson(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  maxResponseBytes: number,
): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Holiday download timed out"));
    }, timeoutMs);
  });
  let cancelBody: (() => void) | undefined;
  const download = (async () => {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      redirect: "error",
      headers: { Accept: "application/json" },
    });
    if (response.status === 404) throw new UnpublishedYearError();
    if (!response.ok) throw new Error("Holiday download failed");
    const declaredSize = Number(response.headers.get("content-length"));
    if (declaredSize > maxResponseBytes) throw new Error("Holiday download is too large");
    if (!response.body) throw new Error("Holiday download is empty");
    const reader = response.body.getReader();
    cancelBody = () => {
      void reader.cancel().catch(() => undefined);
    };
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > maxResponseBytes) throw new Error("Holiday download is too large");
        chunks.push(chunk.value);
      }
    } finally {
      // Do not await cancellation: a stalled remote stream must not defeat the deadline.
      void reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  })();
  try {
    return await Promise.race([download, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
    cancelBody?.();
    controller.abort();
  }
}

function validateCalendar(
  value: unknown,
  year: number,
): Pick<HolidayYear, "year" | "papers" | "days"> {
  if (
    !isRecord(value) ||
    value.year !== year ||
    !Array.isArray(value.days) ||
    !Array.isArray(value.papers)
  ) {
    throw new Error("Invalid holiday calendar");
  }
  if (!value.days.length && !value.papers.length) throw new UnpublishedYearError();
  if (
    !value.days.length ||
    value.days.length > 160 ||
    !value.papers.length ||
    value.papers.length > 20
  ) {
    throw new Error("Invalid holiday calendar length");
  }
  const papers = value.papers.map((paper: unknown) => {
    if (typeof paper !== "string" || paper.length > 2048)
      throw new Error("Invalid announcement URL");
    const url = new URL(paper);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      (url.hostname !== "gov.cn" && !url.hostname.endsWith(".gov.cn")) ||
      url.username ||
      url.password ||
      url.port
    ) {
      throw new Error("Invalid announcement host");
    }
    url.protocol = "https:";
    return url.href;
  });
  const seen = new Set<string>();
  const days: HolidayDay[] = value.days.map((day: unknown) => {
    if (
      !isRecord(day) ||
      typeof day.name !== "string" ||
      !day.name.trim() ||
      day.name.length > 64 ||
      [...day.name].some(
        (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      ) ||
      typeof day.date !== "string" ||
      typeof day.isOffDay !== "boolean"
    ) {
      throw new Error("Invalid holiday entry");
    }
    const date = day.date;
    const dateYear = Number(date.slice(0, 4));
    const parsed = new Date(`${date}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date ||
      Math.abs(dateYear - year) > 1 ||
      seen.has(date)
    ) {
      throw new Error("Invalid or duplicate holiday date");
    }
    seen.add(date);
    return { name: day.name.trim(), date, isOffDay: day.isOffDay };
  });
  // A syntactically valid but truncated annual file must never establish full-year coverage.
  const names = days.map((day) => day.name).join(" ");
  const requiredNames =
    year >= 2008
      ? ["元旦", "春节", "清明", "劳动", "端午", "中秋", "国庆"]
      : ["元旦", "春节", "劳动", "国庆"];
  if (
    days.length < 20 ||
    days.filter((day) => day.isOffDay).length < 15 ||
    requiredNames.some((name) => !names.includes(name))
  ) {
    throw new Error("Incomplete annual holiday calendar");
  }
  return {
    year,
    papers: [...new Set(papers)],
    days: days.sort((left, right) => left.date.localeCompare(right.date)),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validTimestamp(value: unknown, now: Date): boolean {
  if (typeof value !== "string") return false;
  const timestamp = new Date(value);
  return (
    Number.isFinite(timestamp.getTime()) &&
    timestamp.toISOString() === value &&
    timestamp.getTime() <= now.getTime()
  );
}

function isMissingFile(error: unknown): boolean {
  return isRecord(error) && error.code === "ENOENT";
}

function boundedOption(value: number | undefined, fallback: number, maximum: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0
    ? Math.min(value, maximum)
    : fallback;
}

function cloneYear(calendar: HolidayYear): HolidayYear {
  return {
    ...calendar,
    papers: [...calendar.papers],
    days: calendar.days.map((day) => ({ ...day })),
  };
}
