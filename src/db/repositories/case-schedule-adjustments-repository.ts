import { z } from "zod";
import type { ResourceDraft, CaseScheduleAdjustment } from "@/shared/types";
import type { SqliteDatabase } from "../connection";
import { BaseRepository } from "./base-repository";

const optionalDate = z
  .string()
  .trim()
  .nullable()
  .transform((value) => value || null)
  .refine((value) => {
    if (value === null) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.slice(0, 4) === "0000") return false;
    const parsed = new Date(value + "T12:00:00Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "请填写有效日期。")
  .optional();
const schema = z.object({
  id: z.string().trim().min(1).optional(),
  matter_id: z.string().trim().min(1, "请选择关联案件。"),
  source_key: z.string().trim().min(1, "缺少案件阶段信息。").max(500),
  due_date: optionalDate,
  next_stage_date: optionalDate,
  next_stage_name: z.string().trim().max(200).nullable().optional(),
  reason: z.string().trim().max(4000).nullable().optional(),
  completed: z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
});
export function createCaseScheduleAdjustmentsRepository(db: SqliteDatabase) {
  const base = new BaseRepository(db, {
    table: "case_schedule_adjustments",
    columns: [
      "id",
      "matter_id",
      "source_key",
      "due_date",
      "next_stage_date",
      "next_stage_name",
      "reason",
      "completed",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["completed"],
  });
  const save = db.transaction((record: ResourceDraft) => {
    const existing =
      typeof record.id === "string"
        ? (db.prepare("SELECT * FROM case_schedule_adjustments WHERE id = ?").get(record.id) as
            | CaseScheduleAdjustment
            | undefined)
        : undefined;
    const result = schema.safeParse({ ...existing, ...record });
    if (!result.success) throw new Error(result.error.issues[0].message);
    const data = result.data;
    if (
      existing &&
      (existing.matter_id !== data.matter_id || existing.source_key !== data.source_key)
    )
      throw new Error("不能更改日期调整记录所属的案件阶段。");
    const duplicate = db
      .prepare("SELECT id FROM case_schedule_adjustments WHERE matter_id = ? AND source_key = ?")
      .get(data.matter_id, data.source_key) as { id: string } | undefined;
    if (data.id && duplicate && duplicate.id !== data.id)
      throw new Error("该案件阶段已有日期调整，请刷新后重试。");
    return base.upsert({ ...data, ...(duplicate ? { id: duplicate.id } : {}) });
  });
  return {
    list: () => base.list(),
    upsert: (record: ResourceDraft) => save(record),
    remove: (id: string) => base.remove(id),
  };
}
