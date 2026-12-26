import type { CaseScheduleAdjustment, DeadlineRule } from "./types";
import type { CaseTypeCode } from "./legal-case-type";

export interface CaseSchedulePlan {
  id: string;
  sourceKey: string;
  sourceKind: "stage" | "measure" | "registered-event";
  matterId: string;
  matterName: string;
  caseType: CaseTypeCode;
  stageCode: string;
  stageName: string;
  rule: DeadlineRule | null;
  startDate: string | null;
  calculatedDueDate: string | null;
  dueDate: string | null;
  estimatedNextStageDate: string | null;
  nextStageDate: string | null;
  nextStageName: string;
  nextStageOptions: { code: string; name: string }[];
  legalBasis: string | null;
  sourceUrls: string[];
  calculationNote: string;
  issues: string[];
  dateOrigin: "law" | "manual" | "missing";
  requiresReview: boolean;
  completed: boolean;
  suspended: boolean;
  adjustment: CaseScheduleAdjustment | null;
  /** Original source dates and status, before any user adjustment is applied. */
  adjustmentBase?: CaseScheduleAdjustmentBase;
}

export type CaseScheduleAdjustmentBase = Pick<
  CaseSchedulePlan,
  | "dueDate"
  | "estimatedNextStageDate"
  | "nextStageDate"
  | "nextStageName"
  | "dateOrigin"
  | "completed"
  | "calculationNote"
  | "issues"
  | "requiresReview"
>;
