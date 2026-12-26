import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ORDER_BY } from "@/shared/constants";
import type { ResourceDraft, ResourceRow, ResourceTableName } from "@/shared/types";
import type { SqliteDatabase } from "../connection";

type RowObject = Record<string, unknown>;

export interface RepositoryConfig<T extends ResourceTableName> {
  table: T;
  columns: Array<keyof ResourceRow<T> & string>;
  booleanColumns?: Array<keyof ResourceRow<T> & string>;
  numericColumns?: Array<keyof ResourceRow<T> & string>;
}

export class BaseRepository<T extends ResourceTableName> {
  private booleanColumns: Set<string>;
  private numericColumns: Set<string>;
  private writableColumns: string[];

  constructor(
    private readonly db: SqliteDatabase,
    private readonly config: RepositoryConfig<T>,
  ) {
    this.booleanColumns = new Set(config.booleanColumns ?? []);
    this.numericColumns = new Set(config.numericColumns ?? []);
    this.writableColumns = config.columns.filter(
      (column) => column !== "created_at" && column !== "updated_at",
    );
  }

  list(): ResourceRow<T>[] {
    const order = ORDER_BY[this.config.table];
    const direction = order.ascending ? "ASC" : "DESC";
    const rows = this.db
      .prepare(
        `SELECT * FROM ${this.config.table} ORDER BY ${order.column} ${direction}, created_at DESC, rowid DESC`,
      )
      .all() as RowObject[];
    return rows.map((row) => this.fromDbRow(row));
  }

  findById(id: string): ResourceRow<T> | null {
    const row = this.db.prepare(`SELECT * FROM ${this.config.table} WHERE id = ?`).get(id) as
      | RowObject
      | undefined;
    return row ? this.fromDbRow(row) : null;
  }

  upsert(record: ResourceDraft): string {
    const id = typeof record.id === "string" && record.id ? record.id : randomUUID();
    const payload = this.toDbPayload({ ...record, id });

    if (this.exists(id)) {
      const columns = Object.keys(payload).filter((column) => column !== "id");
      if (columns.length > 0) {
        const assignments = columns.map((column) => `${column} = @${column}`).join(", ");
        this.db
          .prepare(`UPDATE ${this.config.table} SET ${assignments} WHERE id = @id`)
          .run(payload);
      }
      return id;
    }

    const columns = Object.keys(payload);
    const placeholders = columns.map((column) => `@${column}`).join(", ");
    this.db
      .prepare(`INSERT INTO ${this.config.table} (${columns.join(", ")}) VALUES (${placeholders})`)
      .run(payload);
    return id;
  }

  remove(id: string) {
    this.db.prepare(`DELETE FROM ${this.config.table} WHERE id = ?`).run(id);
  }

  private exists(id: string) {
    const row = this.db.prepare(`SELECT id FROM ${this.config.table} WHERE id = ?`).get(id);
    return !!row;
  }

  private toDbPayload(record: ResourceDraft) {
    validateDraftShape(this.config.table, record);
    const payload: RowObject = {};

    for (const column of this.writableColumns) {
      if (!(column in record) || record[column] === undefined) continue;
      payload[column] = this.toDbValue(column, record[column]);
    }

    return payload;
  }

  private toDbValue(column: string, value: unknown) {
    try {
      if (this.booleanColumns.has(column)) {
        return booleanValueSchema.parse(value) ? 1 : 0;
      }

      if (this.numericColumns.has(column)) {
        return nullableNumberSchema.parse(value);
      }

      return sqliteTextValueSchema.parse(value);
    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new Error(`${this.config.table}.${column} 字段类型不正确。`);
      }
      throw error;
    }
  }

  private fromDbRow(row: RowObject) {
    const next = { ...row };
    for (const column of this.booleanColumns) {
      next[column] = Boolean(next[column]);
    }
    return next as unknown as ResourceRow<T>;
  }
}

const sqliteTextValueSchema = z.union([z.string(), z.null()]);
const nullableNumberSchema = z.union([z.number().finite(), z.null()]);
const booleanValueSchema = z.union([z.boolean(), z.literal(0), z.literal(1)]).transform(Boolean);

const resourceDraftSchema = z.record(z.string(), z.unknown()).refine(
  (record) => {
    const id = record.id;
    return id === undefined || (typeof id === "string" && id.trim().length > 0);
  },
  { message: "资源记录 id 必须是非空字符串。" },
);

function validateDraftShape(table: ResourceTableName, record: ResourceDraft) {
  const result = resourceDraftSchema.safeParse(record);
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? "资源记录格式不正确。";
    throw new Error(`${table} 写入失败：${message}`);
  }
}
