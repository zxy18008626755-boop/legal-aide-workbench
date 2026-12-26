import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createDocumentsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "documents",
    columns: [
      "id",
      "matter_id",
      "file_name",
      "file_type",
      "category",
      "author",
      "reviser",
      "doc_date",
      "received_date",
      "issued_by",
      "document_number",
      "version",
      "sent_to",
      "link",
      "linked_stage_code",
      "linked_timeline_node_id",
      "tags",
      "sent",
      "notes",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["sent"],
  });
}
