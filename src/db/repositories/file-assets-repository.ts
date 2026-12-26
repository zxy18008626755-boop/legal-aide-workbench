import { randomUUID } from "node:crypto";
import type { FileAsset } from "@/shared/types";
import type { SqliteDatabase } from "../connection";

export class FileAssetsRepository {
  constructor(private readonly db: SqliteDatabase) {}

  create(input: Omit<FileAsset, "id" | "created_at" | "updated_at">) {
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO file_assets (
          id,
          original_name,
          stored_name,
          relative_path,
          mime_type,
          extension,
          size
        ) VALUES (
          @id,
          @original_name,
          @stored_name,
          @relative_path,
          @mime_type,
          @extension,
          @size
        )`,
      )
      .run({ id, ...input });

    return this.findById(id)!;
  }

  findById(id: string) {
    return this.db.prepare("SELECT * FROM file_assets WHERE id = ?").get(id) as
      | FileAsset
      | undefined;
  }

  remove(id: string) {
    this.db.prepare("DELETE FROM file_assets WHERE id = ?").run(id);
  }
}
