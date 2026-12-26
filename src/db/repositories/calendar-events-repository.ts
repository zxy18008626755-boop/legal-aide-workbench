import { z } from "zod";
import { CALENDAR_EVENT_CATEGORIES } from "@/shared/constants";
import type { ResourceDraft } from "@/shared/types";
import type { SqliteDatabase } from "../connection";
import { BaseRepository } from "./base-repository";

const calendarEventDraftSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    matter_id: z.string().trim().min(1).nullable().optional(),
    title: z.string().trim().min(1, "请填写日程标题。").optional(),
    event_date: z.string().refine(isCalendarEventDate, "请选择有效的日程日期。").optional(),
    event_time: z
      .union([z.string(), z.null()])
      .transform((value) => (typeof value === "string" ? value.trim() || null : null))
      .refine(
        (value) => value === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
        "日程时间须为 HH:mm 格式。",
      )
      .optional(),
    category: z.enum(CALENDAR_EVENT_CATEGORIES).optional(),
    location: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    important: z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
    completed: z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
  })
  .passthrough();

export function createCalendarEventsRepository(db: SqliteDatabase) {
  const base = new BaseRepository(db, {
    table: "calendar_events",
    columns: [
      "id",
      "matter_id",
      "title",
      "event_date",
      "event_time",
      "category",
      "location",
      "notes",
      "important",
      "completed",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["important", "completed"],
  });

  const upsertEvent = db.transaction((record: ResourceDraft) => {
    const parsed = calendarEventDraftSchema.safeParse(record);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new Error(`日程保存失败：${issue.path.join(".") || "记录"} ${issue.message}`);
    }
    const data = parsed.data;
    const existing = data.id
      ? db.prepare("SELECT id FROM calendar_events WHERE id = ?").get(data.id)
      : undefined;
    if (!existing) {
      if (!data.title) throw new Error("请填写日程标题。");
      if (!data.event_date) throw new Error("请选择有效的日程日期。");
    }
    return base.upsert(data);
  });

  return {
    list: () => base.list(),
    upsert: (record: ResourceDraft) => upsertEvent(record),
    remove: (id: string) => base.remove(id),
  };
}

function isCalendarEventDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = month === 2 ? (leapYear ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  return day <= monthDays;
}
