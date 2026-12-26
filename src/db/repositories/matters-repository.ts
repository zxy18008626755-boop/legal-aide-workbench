import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createMattersRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "matters",
    columns: [
      "id",
      "name",
      "type",
      "client",
      "opponent",
      "authority",
      "case_number",
      "stage",
      "owner",
      "assistants",
      "start_date",
      "status",
      "notes",
      "created_at",
      "updated_at",
    ],
  });
}
