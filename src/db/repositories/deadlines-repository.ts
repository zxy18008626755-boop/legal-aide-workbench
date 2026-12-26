import type { ResourceDraft } from "@/shared/types";
import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export const DEADLINE_HOME_PIN_LIMIT = 2;
export const DEADLINE_HOME_PIN_LIMIT_ERROR = "首页最多置顶 2 条，请先取消一条已有置顶。";

type ExistingDeadlinePolicyRow = {
  status: string;
  pinned_to_home: number;
};

export function createDeadlinesRepository(db: SqliteDatabase) {
  const base = new BaseRepository(db, {
    table: "deadlines",
    columns: [
      "id",
      "matter_id",
      "matter_text",
      "basis",
      "start_date",
      "days",
      "due_date",
      "remind_date",
      "responsible",
      "status",
      "risk",
      "ref_doc",
      "confirmed",
      "pinned_to_home",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["confirmed", "pinned_to_home"],
    numericColumns: ["days"],
  });

  const upsertDeadline = db.transaction((record: ResourceDraft) => {
    const id = typeof record.id === "string" ? record.id : "";
    const existing = id
      ? (db.prepare("SELECT status, pinned_to_home FROM deadlines WHERE id = ?").get(id) as
          | ExistingDeadlinePolicyRow
          | undefined)
      : undefined;
    const effectiveStatus =
      typeof record.status === "string" ? record.status : (existing?.status ?? "待处理");
    const requestedPin =
      record.pinned_to_home === undefined
        ? Boolean(existing?.pinned_to_home)
        : record.pinned_to_home === true || record.pinned_to_home === 1;
    const effectivePin = effectiveStatus === "已完成" ? false : requestedPin;

    if (effectivePin) {
      const row = db
        .prepare(
          `SELECT COUNT(*) AS count
           FROM deadlines
           WHERE pinned_to_home = 1
             AND status <> '已完成'
             AND id <> ?`,
        )
        .get(id) as { count: number };
      if (row.count >= DEADLINE_HOME_PIN_LIMIT) {
        throw new Error(DEADLINE_HOME_PIN_LIMIT_ERROR);
      }
    }

    return base.upsert({ ...record, pinned_to_home: effectivePin });
  });

  return {
    list: () => base.list(),
    upsert: (record: ResourceDraft) => upsertDeadline(record),
    remove: (id: string) => base.remove(id),
  };
}
