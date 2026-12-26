import type { Matter } from "@/lib/db";

export type CaseMatterType = "民事案件" | "刑事案件" | "破产";
export type CaseRiskTone = "default" | "destructive" | "warning" | "info" | "success" | "muted";

export interface CaseStageRule {
  type: CaseMatterType;
  stage: string;
  startEvent: string;
  standardDays?: number;
  latestDays?: number;
  extensionText?: string;
  basis: string;
  notes?: string;
  suggestedTasks: string[];
}

export interface CaseStageEvaluation {
  rule: CaseStageRule | null;
  statusLabel: string;
  confirmationLabel: string;
  tone: CaseRiskTone;
  standardDueDate: string | null;
  latestDueDate: string | null;
  daysLeft: number | null;
}

export const CASE_MATTER_TYPES = ["民事案件", "刑事案件", "破产"] as const;

export const CIVIL_STAGE_OPTIONS = [
  "诉前准备",
  "立案/受理",
  "一审普通程序",
  "一审简易程序",
  "小额诉讼程序",
  "开庭审理",
  "判决/裁定送达",
  "二审判决上诉",
  "二审裁定上诉",
  "再审审查",
  "执行立案后执行",
  "结案归档",
] as const;

export const CRIMINAL_STAGE_OPTIONS = [
  "侦查阶段",
  "审查起诉",
  "一审公诉案件",
  "一审简易程序",
  "一审速裁程序",
  "二审上诉/抗诉",
  "发回重审",
  "审判监督程序再审",
  "死刑复核",
  "刑事裁判涉财产执行",
  "结案归档",
] as const;

export const BANKRUPTCY_STAGE_OPTIONS = [
  "破产申请审查",
  "裁定受理/指定管理人",
  "通知公告",
  "债权申报",
  "第一次债权人会议",
  "债权核查",
  "重整计划草案",
  "和解程序",
  "破产宣告",
  "变价分配",
  "终结程序",
  "结案归档",
] as const;

export const CASE_STAGE_RULES: CaseStageRule[] = [
  {
    type: "民事案件",
    stage: "一审普通程序",
    startEvent: "立案日",
    standardDays: 180,
    latestDays: 180,
    extensionText: "有特殊情况经本院院长批准可延长六个月；还需延长的，报请上级法院批准。",
    basis: "《民事诉讼法》第一百五十二条",
    suggestedTasks: [
      "核对立案材料和案号",
      "整理证据目录",
      "准备庭审提纲",
      "跟踪排期开庭和审限风险",
    ],
  },
  {
    type: "民事案件",
    stage: "一审简易程序",
    startEvent: "立案日",
    standardDays: 90,
    latestDays: 120,
    extensionText: "有特殊情况经本院院长批准，可以延长一个月。",
    basis: "《民事诉讼法》第一百六十四条",
    suggestedTasks: [
      "确认是否仍适用简易程序",
      "准备证据交换材料",
      "形成代理意见初稿",
      "临近三个月时核查是否转普通程序",
    ],
  },
  {
    type: "民事案件",
    stage: "小额诉讼程序",
    startEvent: "立案日",
    standardDays: 60,
    latestDays: 90,
    extensionText: "有特殊情况经本院院长批准，可以延长一个月。",
    basis: "《民事诉讼法》第一百六十八条",
    suggestedTasks: [
      "核对小额诉讼适用条件",
      "准备一次开庭审结材料",
      "提示一审终审风险",
      "跟踪当庭宣判或裁判送达",
    ],
  },
  {
    type: "民事案件",
    stage: "二审判决上诉",
    startEvent: "第二审立案日",
    standardDays: 90,
    latestDays: 90,
    basis: "《民事诉讼法》第一百八十三条",
    suggestedTasks: [
      "确认二审立案日期",
      "梳理上诉请求和争议焦点",
      "准备二审代理意见",
      "跟踪是否开庭或询问",
    ],
  },
  {
    type: "民事案件",
    stage: "执行立案后执行",
    startEvent: "执行立案日",
    standardDays: 180,
    latestDays: 180,
    basis: "《最高人民法院关于人民法院办理执行案件若干期限的规定》第一条",
    suggestedTasks: [
      "提交或补充财产线索",
      "跟踪执行通知和财产调查",
      "申请查控/评估/拍卖措施",
      "临近六个月时核查延期或终本风险",
    ],
  },
  {
    type: "刑事案件",
    stage: "审查起诉",
    startEvent: "检察院收到移送审查起诉案件材料日",
    standardDays: 30,
    latestDays: 45,
    extensionText: "重大、复杂案件可以延长十五日；退回补充侦查、改变管辖等情形需重新确认起算。",
    basis: "《刑事诉讼法》第一百七十二条",
    suggestedTasks: [
      "确认移送审查起诉日期",
      "申请阅卷并制作阅卷摘录",
      "安排会见",
      "提交辩护意见或取保候审意见",
    ],
  },
  {
    type: "刑事案件",
    stage: "一审公诉案件",
    startEvent: "人民法院受理日",
    standardDays: 60,
    latestDays: 90,
    basis: "《刑事诉讼法》第二百零八条",
    suggestedTasks: [
      "核对法院受理日期",
      "确认起诉书送达和开庭通知",
      "准备质证意见",
      "形成辩护词初稿",
    ],
  },
  {
    type: "刑事案件",
    stage: "一审简易程序",
    startEvent: "人民法院受理日",
    standardDays: 20,
    latestDays: 45,
    basis: "《刑事诉讼法》第二百二十条",
    suggestedTasks: [
      "确认被告人是否同意适用简易程序",
      "核对认罪认罚材料",
      "准备简化庭审质证意见",
      "跟踪二十日/一个半月节点",
    ],
  },
  {
    type: "刑事案件",
    stage: "一审速裁程序",
    startEvent: "人民法院受理日",
    standardDays: 10,
    latestDays: 15,
    basis: "《刑事诉讼法》第二百二十五条",
    suggestedTasks: [
      "确认速裁程序适用条件",
      "核对量刑建议和具结书",
      "进行程序风险告知",
      "跟踪十日/十五日节点",
    ],
  },
  {
    type: "刑事案件",
    stage: "二审上诉/抗诉",
    startEvent: "第二审人民法院受理日",
    standardDays: 60,
    latestDays: 120,
    basis: "《刑事诉讼法》第二百四十三条",
    suggestedTasks: [
      "确认二审受理日期",
      "梳理上诉或抗诉理由",
      "准备二审辩护意见",
      "跟踪是否开庭和检察院阅卷期间",
    ],
  },
  {
    type: "破产",
    stage: "通知公告",
    startEvent: "裁定受理破产申请日",
    standardDays: 25,
    latestDays: 25,
    basis: "《企业破产法》第十四条",
    suggestedTasks: [
      "核对受理裁定日期",
      "整理已知债权人名单",
      "跟踪通知和公告",
      "准备债权申报指引",
    ],
  },
  {
    type: "破产",
    stage: "债权申报",
    startEvent: "人民法院发布受理破产申请公告日",
    standardDays: 30,
    latestDays: 90,
    extensionText:
      "债权申报期限由人民法院确定，自公告之日起计算，最短不少于三十日，最长不超过三个月。",
    basis: "《企业破产法》第四十五条",
    suggestedTasks: [
      "整理债权申报通知",
      "建立债权申报台账",
      "核查申报材料完整性",
      "临近截止日提醒未申报债权人",
    ],
  },
  {
    type: "破产",
    stage: "第一次债权人会议",
    startEvent: "债权申报期限届满日",
    standardDays: 15,
    latestDays: 15,
    basis: "《企业破产法》第六十二条",
    suggestedTasks: [
      "准备第一次债权人会议材料",
      "整理债权表和核查意见",
      "准备管理人工作报告",
      "跟踪表决事项",
    ],
  },
  {
    type: "破产",
    stage: "破产宣告",
    startEvent: "破产宣告裁定作出日",
    standardDays: 10,
    latestDays: 10,
    basis: "《企业破产法》第一百零七条",
    suggestedTasks: [
      "核对破产宣告裁定",
      "跟踪送达和公告",
      "更新债权人通知台账",
      "准备后续变价分配事项",
    ],
  },
];

export function isCaseMatterType(type: string | null | undefined): type is CaseMatterType {
  return type === "民事案件" || type === "刑事案件" || type === "破产";
}

export function getStageOptions(type: string | null | undefined) {
  if (type === "民事案件") return CIVIL_STAGE_OPTIONS;
  if (type === "刑事案件") return CRIMINAL_STAGE_OPTIONS;
  if (type === "破产") return BANKRUPTCY_STAGE_OPTIONS;
  return [];
}

export function getCaseStageRule(
  type: string | null | undefined,
  stage: string | null | undefined,
) {
  if (!isCaseMatterType(type) || !stage) return null;
  return CASE_STAGE_RULES.find((rule) => rule.type === type && rule.stage === stage) ?? null;
}

export function evaluateCaseStage(
  matter: Pick<Matter, "type" | "stage" | "start_date">,
): CaseStageEvaluation {
  if (!isCaseMatterType(matter.type)) {
    return emptyEvaluation("非流程案件", "无需流程确认", "muted");
  }
  if (!matter.stage) {
    return emptyEvaluation("待选择环节", "待人工选择", "warning");
  }

  const rule = getCaseStageRule(matter.type, matter.stage);
  if (!rule) {
    return {
      ...emptyEvaluation("已记录环节", "暂无匹配规则", "muted"),
      rule: null,
    };
  }
  if (!matter.start_date) {
    return {
      rule,
      statusLabel: "待补起算日",
      confirmationLabel: "已匹配规则",
      tone: "warning",
      standardDueDate: null,
      latestDueDate: null,
      daysLeft: null,
    };
  }

  const standardDueDate =
    rule.standardDays === undefined ? null : addDays(matter.start_date, rule.standardDays);
  const latestDueDate =
    rule.latestDays === undefined ? standardDueDate : addDays(matter.start_date, rule.latestDays);
  const targetDate = latestDueDate ?? standardDueDate;
  if (!targetDate) {
    return {
      rule,
      statusLabel: "流程性环节",
      confirmationLabel: "已匹配规则",
      tone: "info",
      standardDueDate,
      latestDueDate,
      daysLeft: null,
    };
  }

  const daysLeft = daysUntil(targetDate);
  return {
    rule,
    statusLabel: describeDays(daysLeft),
    confirmationLabel: "已匹配规则",
    tone: riskTone(daysLeft),
    standardDueDate,
    latestDueDate,
    daysLeft,
  };
}

function emptyEvaluation(
  statusLabel: string,
  confirmationLabel: string,
  tone: CaseRiskTone,
): CaseStageEvaluation {
  return {
    rule: null,
    statusLabel,
    confirmationLabel,
    tone,
    standardDueDate: null,
    latestDueDate: null,
    daysLeft: null,
  };
}

function addDays(date: string, days: number) {
  const value = new Date(`${date.slice(0, 10)}T00:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function daysUntil(date: string) {
  const due = new Date(`${date.slice(0, 10)}T00:00:00`).getTime();
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00`).getTime();
  return Math.round((due - today) / (1000 * 60 * 60 * 24));
}

function describeDays(days: number) {
  if (days < 0) return `已逾期 ${Math.abs(days)} 天`;
  if (days === 0) return "今日到期";
  if (days <= 3) return `剩余 ${days} 天`;
  if (days <= 7) return "7 日内到期";
  if (days <= 15) return "15 日内到期";
  return `剩余 ${days} 天`;
}

function riskTone(days: number): CaseRiskTone {
  if (days <= 3) return "destructive";
  if (days <= 7) return "warning";
  if (days <= 15) return "info";
  return "success";
}
