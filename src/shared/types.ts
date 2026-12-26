export type ResourceTableName =
  | "matters"
  | "agent_fees"
  | "work_logs"
  | "deadlines"
  | "todos"
  | "documents"
  | "claims"
  | "assets"
  | "notices"
  | "risks"
  | "communications"
  | "expenses"
  | "deadline_rules"
  | "procedure_nodes"
  | "case_deadline_positions"
  | "case_deadline_events"
  | "case_deadline_suspensions"
  | "case_deadline_extensions"
  | "stage_work_suggestions"
  | "criminal_measure_timeline"
  | "case_major_events"
  | "calendar_events"
  | "case_schedule_adjustments";

export interface BaseRow {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface Matter extends BaseRow {
  name: string;
  type: string;
  client: string | null;
  opponent: string | null;
  authority: string | null;
  case_number: string | null;
  stage: string | null;
  owner: string | null;
  assistants: string | null;
  start_date: string | null;
  status: string;
  notes: string | null;
}

export interface AgentFee extends BaseRow {
  matter_id: string | null;
  fee_date: string;
  title: string;
  fee: number;
  prepaid_management_fee: number;
  prepaid_by_user: boolean;
  prepaid_management_fee_payer: string | null;
  tax_reserve_target_rate: number | null;
  tax_reserve_rate: number;
  firm_tax_withheld_rate: number | null;
  firm_tax_withheld_amount: number | null;
  current_year_agent_fee_total: number | null;
  source_fee_rate: number;
  enable_source_share: boolean;
  source_share_rate: number;
  finance_applied: boolean;
  payment_received: boolean;
  desired_share_percent: number | null;
  desired_retained_cash: number | null;
  desired_real_income: number | null;
  total_pass_through_fee: number | null;
  fixed_real_income: number | null;
  fixed_account_retained: number | null;
  distribution_mode: string | null;
  fee_items_json: string | null;
  actual_cash_received_total_override: number | null;
  user_current_account_retained_override: number | null;
  note: string | null;
}

export interface WorkLog extends BaseRow {
  matter_id: string | null;
  log_date: string;
  work_type: string | null;
  content: string;
  handler: string | null;
  participants: string | null;
  hours: number | null;
  output: string | null;
  next_step: string | null;
  done: boolean;
  billable: boolean;
  out_of_scope: boolean;
}

export interface Deadline extends BaseRow {
  matter_id: string | null;
  matter_text: string;
  basis: string | null;
  start_date: string | null;
  days: number | null;
  due_date: string;
  remind_date: string | null;
  responsible: string | null;
  status: string;
  risk: string;
  ref_doc: string | null;
  confirmed: boolean;
  pinned_to_home: boolean;
}

export interface Todo extends BaseRow {
  matter_id: string | null;
  title: string;
  source: string | null;
  responsible: string | null;
  collaborator: string | null;
  priority: string;
  due_date: string | null;
  blocker: string | null;
  next_action: string | null;
  status: string;
  completed_at: string | null;
  blocked_at: string | null;
  next_follow_up_at: string | null;
}

export interface DocOutput extends BaseRow {
  matter_id: string | null;
  file_name: string;
  file_type: string | null;
  category: string | null;
  author: string | null;
  reviser: string | null;
  doc_date: string | null;
  received_date: string | null;
  issued_by: string | null;
  document_number: string | null;
  version: string | null;
  sent_to: string | null;
  link: string | null;
  linked_stage_code: string | null;
  linked_timeline_node_id: string | null;
  tags: string | null;
  sent: boolean;
  notes: string | null;
}

export interface Claim extends BaseRow {
  matter_id: string | null;
  creditor_name: string;
  claim_type: string | null;
  claimed_amount: number;
  admitted_amount: number | null;
  currency: string | null;
  submitted_date: string | null;
  review_due_date: string | null;
  status: string;
  evidence_status: string | null;
  risk_level: string;
  reviewer: string | null;
  objection: string | null;
  notes: string | null;
  attachment_link: string | null;
}

export interface Asset extends BaseRow {
  matter_id: string | null;
  asset_name: string;
  asset_type: string | null;
  owner: string | null;
  estimated_value: number | null;
  currency: string | null;
  status: string;
  location: string | null;
  control_status: string | null;
  valuation_date: string | null;
  disposal_plan: string | null;
  risk_level: string;
  notes: string | null;
  attachment_link: string | null;
}

export interface Notice extends BaseRow {
  matter_id: string | null;
  notice_date: string;
  notice_type: string | null;
  recipient: string;
  channel: string | null;
  delivery_status: string;
  deadline_date: string | null;
  related_stage_code: string | null;
  related_document_id: string | null;
  content: string | null;
  follow_up: string | null;
  attachment_link: string | null;
  ai_generated: boolean;
}

export interface Risk extends BaseRow {
  matter_id: string | null;
  title: string;
  description: string | null;
  level: string;
  status: string;
  identified_date: string | null;
  responsible: string | null;
  mitigation: string | null;
  impact: string | null;
  notes: string | null;
}

export interface Communication extends BaseRow {
  matter_id: string | null;
  comm_date: string;
  channel: string | null;
  counterparty: string | null;
  subject: string;
  summary: string | null;
  participants: string | null;
  follow_up: string | null;
  attachment_link: string | null;
}

export interface Expense extends BaseRow {
  matter_id: string | null;
  expense_date: string;
  category: string | null;
  description: string;
  amount: number;
  currency: string | null;
  payment_method: string | null;
  payer: string | null;
  reimbursable: boolean;
  status: string;
  receipt_link: string | null;
  notes: string | null;
}

export interface DeadlineRule extends BaseRow {
  case_type: string;
  linked_stage_code: string | null;
  stage_code: string;
  stage_name: string;
  procedure_category: string | null;
  start_trigger: string;
  start_trigger_description: string | null;
  duration_value: number | null;
  duration_unit: "day" | "month" | "year" | "configurable";
  can_extend: boolean;
  extension_value: number | null;
  extension_unit: "day" | "month" | "year" | "configurable" | null;
  extension_approval_required: string | null;
  can_suspend: boolean;
  can_deduct: boolean;
  max_repeat_count: number | null;
  restart_deadline_after_completed: boolean;
  display_order: number | null;
  next_stage_codes: string;
  legal_basis: string | null;
  notes: string | null;
  enabled: boolean;
}

export interface ProcedureNode extends BaseRow {
  case_type: string;
  stage_group: string;
  stage_code: string;
  stage_name: string;
  order_index: number;
  node_type: string;
  description: string | null;
  enabled: boolean;
}

export interface CaseDeadlinePosition extends BaseRow {
  case_id: string;
  case_type: string;
  current_stage_code: string;
  deadline_rule_id: string | null;
  start_date: string;
  base_due_date: string | null;
  final_due_date: string | null;
  remaining_days: number | null;
  elapsed_days: number | null;
  total_days: number | null;
  deadline_status: string;
  warning_level: string;
  is_extended: boolean;
  is_suspended: boolean;
  next_stage_code: string | null;
  notes: string | null;
}

export interface CaseDeadlineEvent extends BaseRow {
  case_id: string;
  stage_code: string;
  event_title: string;
  event_date: string;
  start_date: string | null;
  due_date: string | null;
  linked_file_ids: string;
  set_as_current: boolean;
  notes: string | null;
}

export interface AdvanceLegalStageInput {
  caseId: string;
  expectedPositionId: string;
  expectedCurrentStageCode: string;
  targetStageCode: string;
  startDate: string;
  deadlineRuleId?: string | null;
  notes?: string | null;
}

export interface AdvanceLegalStageResult {
  caseId: string;
  positionId: string;
  previousStageCode: string;
  currentStageCode: string;
  currentStageName: string;
}

export interface AttachLegalDocumentInput {
  caseId: string;
  expectedPositionId: string | null;
  expectedCurrentStageCode: string | null;
  targetStageCode: string;
  startDate: string;
  deadlineRuleId?: string | null;
  setAsCurrent: boolean;
  notes?: string | null;
  document: {
    fileName: string;
    fileType?: string | null;
    category?: string | null;
    documentDate?: string | null;
    receivedDate?: string | null;
    issuedBy?: string | null;
    documentNumber?: string | null;
    version?: string | null;
    link: string;
    linkedTimelineNodeId?: string | null;
    tags?: string | null;
  };
}

export interface AttachLegalDocumentResult {
  caseId: string;
  documentId: string;
  positionId: string | null;
  currentStageCode: string;
}

export interface SetLegalStageInput {
  caseId: string;
  expectedPositionId: string | null;
  expectedCurrentStageCode?: string | null;
  targetStageCode: string;
  startDate: string;
  deadlineRuleId?: string | null;
  notes?: string | null;
  criminalMeasure?: {
    measureType: string;
    startDate?: string | null;
    notes?: string | null;
  } | null;
  event?: {
    title: string;
    eventDate: string;
    linkedFileIds?: string[];
    notes?: string | null;
  } | null;
}

export interface CaseDeadlineSuspension extends BaseRow {
  case_id: string;
  position_id: string | null;
  start_date: string;
  end_date: string;
  reason: string | null;
}

export interface CaseDeadlineExtension extends BaseRow {
  case_id: string;
  position_id: string | null;
  extended_value: number;
  extended_unit: "day" | "month";
  approval_required: string | null;
  approval_status: string | null;
  notes: string | null;
}

export interface StageWorkSuggestion extends BaseRow {
  stage_code: string;
  task_title: string;
  priority: "low" | "medium" | "high";
  description: string | null;
  enabled: boolean;
}

export interface CriminalMeasureTimeline extends BaseRow {
  case_id: string;
  measure_type:
    | "criminal_detention"
    | "arrest"
    | "bail_pending_trial"
    | "residential_surveillance"
    | "none";
  start_date: string | null;
  end_date: string | null;
  current: boolean;
  linked_file_ids: string;
  notes: string | null;
}

export interface CaseMajorEvent extends BaseRow {
  matter_id: string;
  event_date: string;
  event_type: string;
  title: string;
  content: string | null;
  is_major: boolean;
  related_party: string | null;
  next_action: string | null;
  notes: string | null;
  attachment_link: string | null;
}

export interface CaseScheduleAdjustment extends BaseRow {
  matter_id: string;
  source_key: string;
  due_date: string | null;
  next_stage_date: string | null;
  next_stage_name: string | null;
  reason: string | null;
  completed: boolean;
}

export interface CalendarEvent extends BaseRow {
  matter_id: string | null;
  title: string;
  event_date: string;
  event_time: string | null;
  category: string;
  location: string | null;
  notes: string | null;
  important: boolean;
  completed: boolean;
}

export interface FileAsset extends BaseRow {
  original_name: string;
  stored_name: string;
  relative_path: string;
  mime_type: string | null;
  extension: string | null;
  size: number;
}

export interface TableRows {
  matters: Matter;
  agent_fees: AgentFee;
  work_logs: WorkLog;
  deadlines: Deadline;
  todos: Todo;
  documents: DocOutput;
  claims: Claim;
  assets: Asset;
  notices: Notice;
  risks: Risk;
  communications: Communication;
  expenses: Expense;
  deadline_rules: DeadlineRule;
  procedure_nodes: ProcedureNode;
  case_deadline_positions: CaseDeadlinePosition;
  case_deadline_events: CaseDeadlineEvent;
  case_deadline_suspensions: CaseDeadlineSuspension;
  case_deadline_extensions: CaseDeadlineExtension;
  stage_work_suggestions: StageWorkSuggestion;
  criminal_measure_timeline: CriminalMeasureTimeline;
  case_major_events: CaseMajorEvent;
  calendar_events: CalendarEvent;
  case_schedule_adjustments: CaseScheduleAdjustment;
}

export type Tables = {
  [K in keyof TableRows]: {
    Row: TableRows[K];
    Insert: Partial<TableRows[K]> & Record<string, unknown>;
    Update: Partial<TableRows[K]> & Record<string, unknown>;
  };
};

export type ResourceRow<T extends ResourceTableName = ResourceTableName> = TableRows[T];
export type ResourceDraft = Record<string, unknown> & { id?: string };

export type GlobalSearchKind =
  | "matter"
  | "todo"
  | "deadline"
  | "document"
  | "claim"
  | "asset"
  | "notice"
  | "risk"
  | "communication"
  | "agent_fee"
  | "expense"
  | "work_log"
  | "major_event"
  | "calendar_event";

export interface GlobalSearchResult {
  id: string;
  kind: GlobalSearchKind;
  kindLabel: string;
  title: string;
  subtitle: string;
  snippet: string;
  matterId: string | null;
  matterName: string | null;
  href: string;
  score: number;
  updatedAt: string;
}

export interface GlobalSearchResponse {
  query: string;
  results: GlobalSearchResult[];
  truncated: boolean;
}

export interface AiChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type DailyMaximSourceKind = "wikisource" | "builtin" | "cache";
export type DailyMaximVerificationStatus = "verified" | "builtin" | "cached";
export type DailyMaximDeliveryMode = "network" | "fallback" | "cache";

export interface DailyMaximRecord extends BaseRow {
  display_date: string;
  text: string;
  attribution: string;
  source_url: string | null;
  source_kind: DailyMaximSourceKind;
  verification_status: DailyMaximVerificationStatus;
  verified_at: string | null;
  text_fingerprint: string;
  delivery_mode: DailyMaximDeliveryMode;
}

export type DailyMaximDraft = Omit<DailyMaximRecord, "id" | "created_at" | "updated_at"> & {
  id?: string;
};

export interface DailyMaximResponse {
  date: string;
  text: string;
  attribution: string;
  sourceUrl: string | null;
  verificationStatus: DailyMaximVerificationStatus;
  deliveryMode: DailyMaximDeliveryMode;
  verifiedAt: string | null;
}

export interface AiChatRequest {
  messages: AiChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface AiChatResponse {
  provider: string;
  model: string;
  content: string;
  finishReason: string | null;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    [key: string]: unknown;
  };
  latencyMs: number;
}

export interface AiRuntimeStatus {
  configured: boolean;
  provider?: string;
  model?: string;
  baseUrl?: string;
  missing: string[];
}

export interface ImportedFile {
  id: string;
  name: string;
  type: string;
  size: number;
  relativePath: string;
  link: string;
}

export interface BackupManifest {
  formatVersion: 1;
  createdAt: string;
  appVersion: string;
  database: {
    fileName: "legal-aide.sqlite";
    size: number;
    quickCheck: "ok";
  };
  archive: {
    directory: "files";
    fileCount: number;
    totalBytes: number;
    fileSizes?: Record<string, number>;
  };
  totalBytes: number;
}

export interface BackupResult {
  backupPath: string;
  createdAt: string;
  databaseBytes: number;
  archiveFileCount: number;
  archiveBytes: number;
  totalBytes: number;
}

export interface BackupCreationResult extends BackupResult {
  statusRemembered: boolean;
}

export type BackupStatus =
  | { state: "never" }
  | { state: "available"; result: BackupResult }
  | { state: "missing"; result: BackupResult }
  | { state: "invalid"; message: string; result?: BackupResult };

export interface LegalAideApi {
  resources: {
    list<T extends ResourceTableName>(table: T): Promise<ResourceRow<T>[]>;
    upsert<T extends ResourceTableName>(table: T, record: ResourceDraft): Promise<string>;
    remove<T extends ResourceTableName>(table: T, id: string): Promise<void>;
  };
  files: {
    importFile(): Promise<ImportedFile | null>;
    discardImportedFile(id: string): Promise<void>;
    openFile(linkOrPath: string): Promise<void>;
    revealFile(linkOrPath: string): Promise<void>;
  };
  backup: {
    create(): Promise<BackupCreationResult | null>;
    status(): Promise<BackupStatus>;
    reveal(backupPath: string): Promise<void>;
  };
}
