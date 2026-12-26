import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createClaimsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "claims",
    columns: [
      "id",
      "matter_id",
      "creditor_name",
      "claim_type",
      "claimed_amount",
      "admitted_amount",
      "currency",
      "submitted_date",
      "review_due_date",
      "status",
      "evidence_status",
      "risk_level",
      "reviewer",
      "objection",
      "notes",
      "attachment_link",
      "created_at",
      "updated_at",
    ],
    numericColumns: ["claimed_amount", "admitted_amount"],
  });
}

export function createAssetsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "assets",
    columns: [
      "id",
      "matter_id",
      "asset_name",
      "asset_type",
      "owner",
      "estimated_value",
      "currency",
      "status",
      "location",
      "control_status",
      "valuation_date",
      "disposal_plan",
      "risk_level",
      "notes",
      "attachment_link",
      "created_at",
      "updated_at",
    ],
    numericColumns: ["estimated_value"],
  });
}

export function createNoticesRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "notices",
    columns: [
      "id",
      "matter_id",
      "notice_date",
      "notice_type",
      "recipient",
      "channel",
      "delivery_status",
      "deadline_date",
      "related_stage_code",
      "related_document_id",
      "content",
      "follow_up",
      "attachment_link",
      "ai_generated",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["ai_generated"],
  });
}
