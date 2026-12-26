import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createCaseMajorEventsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "case_major_events",
    columns: [
      "id",
      "matter_id",
      "event_date",
      "event_type",
      "title",
      "content",
      "is_major",
      "related_party",
      "next_action",
      "notes",
      "attachment_link",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["is_major"],
  });
}
