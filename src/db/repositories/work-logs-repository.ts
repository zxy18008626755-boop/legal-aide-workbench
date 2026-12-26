import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";
import type { WorkLog } from "@/shared/types";

export function findTaskLogId(db: SqliteDatabase, marker: string) {
  const candidates = db
    .prepare(
      `SELECT id, content, output, next_step FROM work_logs
       WHERE instr(content, @marker) OR instr(output, @marker) OR instr(next_step, @marker)
       ORDER BY log_date DESC, created_at DESC, rowid DESC`,
    )
    .all({ marker }) as Pick<WorkLog, "id" | "content" | "output" | "next_step">[];

  return candidates.find((log) =>
    [log.content, log.output, log.next_step].some((value) =>
      value?.split(/[\r\n；;]/).some((part) => part.trim() === marker),
    ),
  )?.id;
}

export function createWorkLogsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "work_logs",
    columns: [
      "id",
      "matter_id",
      "log_date",
      "work_type",
      "content",
      "handler",
      "participants",
      "hours",
      "output",
      "next_step",
      "done",
      "billable",
      "out_of_scope",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["done", "billable", "out_of_scope"],
    numericColumns: ["hours"],
  });
}
