import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createCommunicationsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "communications",
    columns: [
      "id",
      "matter_id",
      "comm_date",
      "channel",
      "counterparty",
      "subject",
      "summary",
      "participants",
      "follow_up",
      "attachment_link",
      "created_at",
      "updated_at",
    ],
  });
}
