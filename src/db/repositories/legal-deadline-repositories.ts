import { BaseRepository } from "./base-repository";
import type { SqliteDatabase } from "../connection";

export function createDeadlineRulesRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "deadline_rules",
    columns: [
      "id",
      "case_type",
      "linked_stage_code",
      "stage_code",
      "stage_name",
      "procedure_category",
      "start_trigger",
      "start_trigger_description",
      "duration_value",
      "duration_unit",
      "can_extend",
      "extension_value",
      "extension_unit",
      "extension_approval_required",
      "can_suspend",
      "can_deduct",
      "max_repeat_count",
      "restart_deadline_after_completed",
      "display_order",
      "next_stage_codes",
      "legal_basis",
      "notes",
      "enabled",
      "created_at",
      "updated_at",
    ],
    booleanColumns: [
      "can_extend",
      "can_suspend",
      "can_deduct",
      "restart_deadline_after_completed",
      "enabled",
    ],
    numericColumns: ["duration_value", "extension_value", "max_repeat_count", "display_order"],
  });
}

export function createProcedureNodesRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "procedure_nodes",
    columns: [
      "id",
      "case_type",
      "stage_group",
      "stage_code",
      "stage_name",
      "order_index",
      "node_type",
      "description",
      "enabled",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["enabled"],
    numericColumns: ["order_index"],
  });
}

export function createCaseDeadlinePositionsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "case_deadline_positions",
    columns: [
      "id",
      "case_id",
      "case_type",
      "current_stage_code",
      "deadline_rule_id",
      "start_date",
      "base_due_date",
      "final_due_date",
      "remaining_days",
      "elapsed_days",
      "total_days",
      "deadline_status",
      "warning_level",
      "is_extended",
      "is_suspended",
      "next_stage_code",
      "notes",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["is_extended", "is_suspended"],
    numericColumns: ["remaining_days", "elapsed_days", "total_days"],
  });
}

export function createCaseDeadlineEventsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "case_deadline_events",
    columns: [
      "id",
      "case_id",
      "stage_code",
      "event_title",
      "event_date",
      "start_date",
      "due_date",
      "linked_file_ids",
      "set_as_current",
      "notes",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["set_as_current"],
  });
}

export function createCaseDeadlineSuspensionsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "case_deadline_suspensions",
    columns: [
      "id",
      "case_id",
      "position_id",
      "start_date",
      "end_date",
      "reason",
      "created_at",
      "updated_at",
    ],
  });
}

export function createCaseDeadlineExtensionsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "case_deadline_extensions",
    columns: [
      "id",
      "case_id",
      "position_id",
      "extended_value",
      "extended_unit",
      "approval_required",
      "approval_status",
      "notes",
      "created_at",
      "updated_at",
    ],
    numericColumns: ["extended_value"],
  });
}

export function createStageWorkSuggestionsRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "stage_work_suggestions",
    columns: [
      "id",
      "stage_code",
      "task_title",
      "priority",
      "description",
      "enabled",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["enabled"],
  });
}

export function createCriminalMeasureTimelineRepository(db: SqliteDatabase) {
  return new BaseRepository(db, {
    table: "criminal_measure_timeline",
    columns: [
      "id",
      "case_id",
      "measure_type",
      "start_date",
      "end_date",
      "current",
      "linked_file_ids",
      "notes",
      "created_at",
      "updated_at",
    ],
    booleanColumns: ["current"],
  });
}
