import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createRisksRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "risks",
    columns: [
      "id",
      "matter_id",
      "title",
      "description",
      "level",
      "status",
      "identified_date",
      "responsible",
      "mitigation",
      "impact",
      "notes",
      "created_at",
      "updated_at",
    ],
  });
}
