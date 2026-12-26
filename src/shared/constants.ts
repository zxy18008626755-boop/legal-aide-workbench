import type { ResourceTableName } from "./types";

export const LOCAL_FILE_LINK_PREFIX = "local-file:";
export const RESOURCE_TABLES: ResourceTableName[] = [
  "matters",
  "agent_fees",
  "work_logs",
  "deadlines",
  "todos",
  "documents",
  "claims",
  "assets",
  "notices",
  "risks",
  "communications",
  "expenses",
  "deadline_rules",
  "procedure_nodes",
  "case_deadline_positions",
  "case_deadline_events",
  "case_deadline_suspensions",
  "case_deadline_extensions",
  "stage_work_suggestions",
  "criminal_measure_timeline",
  "case_major_events",
  "calendar_events",
  "case_schedule_adjustments",
];

export const MATTER_TYPES = [
  "民事案件",
  "刑事案件",
  "破产",
  "清算",
  "重整",
  "诉讼",
  "仲裁",
  "执行",
  "合同审查",
  "法律顾问",
  "专项服务",
  "其他",
] as const;

export const MATTER_STATUSES = ["进行中", "暂停", "已结案", "归档"] as const;
export const PRIORITIES = ["高", "中", "低"] as const;
export const RISK_LEVELS = ["高", "中", "低"] as const;
export const TASK_STATUSES = ["待处理", "进行中", "阻塞中", "已完成", "已搁置"] as const;
export const DEADLINE_STATUSES = ["待处理", "进行中", "已完成", "已延期"] as const;
export const CALENDAR_EVENT_CATEGORIES = ["开庭", "会议", "其他"] as const;
export const RISK_STATUSES = ["待评估", "跟踪中", "已缓解", "已化解", "已发生"] as const;
export const EXPENSE_STATUSES = ["待提交", "已提交", "已审批", "已报销", "已驳回"] as const;
export const CLAIM_STATUSES = [
  "待审查",
  "审查中",
  "已确认",
  "部分确认",
  "已驳回",
  "有异议",
] as const;
export const ASSET_STATUSES = ["待核查", "已查封", "评估中", "处置中", "已处置", "已归档"] as const;
export const NOTICE_STATUSES = ["待发送", "已发送", "已送达", "送达失败", "需跟进"] as const;

export const ORDER_BY: Record<ResourceTableName, { column: string; ascending: boolean }> = {
  matters: { column: "created_at", ascending: false },
  agent_fees: { column: "fee_date", ascending: false },
  work_logs: { column: "log_date", ascending: false },
  deadlines: { column: "due_date", ascending: true },
  todos: { column: "due_date", ascending: true },
  documents: { column: "doc_date", ascending: false },
  claims: { column: "review_due_date", ascending: true },
  assets: { column: "valuation_date", ascending: false },
  notices: { column: "notice_date", ascending: false },
  risks: { column: "identified_date", ascending: false },
  communications: { column: "comm_date", ascending: false },
  expenses: { column: "expense_date", ascending: false },
  deadline_rules: { column: "stage_name", ascending: true },
  procedure_nodes: { column: "order_index", ascending: true },
  case_deadline_positions: { column: "updated_at", ascending: false },
  case_deadline_events: { column: "event_date", ascending: true },
  case_deadline_suspensions: { column: "start_date", ascending: true },
  case_deadline_extensions: { column: "created_at", ascending: false },
  stage_work_suggestions: { column: "stage_code", ascending: true },
  criminal_measure_timeline: { column: "start_date", ascending: false },
  case_major_events: { column: "event_date", ascending: false },
  calendar_events: { column: "event_date", ascending: true },
  case_schedule_adjustments: { column: "updated_at", ascending: false },
};
