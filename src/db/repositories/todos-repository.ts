import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createTodosRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "todos",
    columns: [
      "id",
      "matter_id",
      "title",
      "source",
      "responsible",
      "collaborator",
      "priority",
      "due_date",
      "blocker",
      "next_action",
      "status",
      "completed_at",
      "blocked_at",
      "next_follow_up_at",
      "created_at",
      "updated_at",
    ],
  });
}
