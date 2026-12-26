import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createExpensesRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "expenses",
    columns: [
      "id",
      "matter_id",
      "expense_date",
      "category",
      "description",
      "amount",
      "currency",
      "payment_method",
      "payer",
      "reimbursable",
      "status",
      "receipt_link",
      "notes",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["reimbursable"],
    numericColumns: ["amount"],
  });
}
