import { z } from "zod";

const matterContextSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string().nullable().optional(),
  client: z.string().nullable().optional(),
  opponent: z.string().nullable().optional(),
  case_number: z.string().nullable().optional(),
  stage: z.string().nullable().optional(),
});

const intakeInputSchema = z.object({
  text: z.string().min(2).max(8000),
  currentDate: z.string(),
  selectedMatterId: z.string().nullable().optional(),
  matters: z.array(matterContextSchema).max(100),
});

export type IntakeMatterContext = z.infer<typeof matterContextSchema>;
type IntakeInput = z.infer<typeof intakeInputSchema>;

const nullableText = z.string().nullable();
const intakeLevel = z.enum(["高", "中", "低"]);

export const aiIntakeDraftSchema = z.object({
  summary: z.string(),
  case_match: z.object({
    action: z.enum(["existing", "new", "unknown"]),
    existing_matter_id: nullableText,
    existing_matter_name: nullableText,
    confidence: intakeLevel,
    reason: z.string(),
    new_matter: z.object({
      name: nullableText,
      type: z.enum(["民事案件", "刑事案件", "破产", "其他"]),
      client: nullableText,
      opponent: nullableText,
      authority: nullableText,
      case_number: nullableText,
      stage: nullableText,
      start_date: nullableText,
      notes: nullableText,
    }),
  }),
  tasks: z.array(
    z.object({
      title: z.string(),
      responsible: nullableText,
      collaborator: nullableText,
      due_date: nullableText,
      priority: intakeLevel,
      source: nullableText,
      next_action: nullableText,
      blocker: nullableText,
    }),
  ),
  deadlines: z.array(
    z.object({
      matter_text: z.string(),
      basis: nullableText,
      start_date: nullableText,
      days: z.number().finite().nullable(),
      due_date: nullableText,
      remind_date: nullableText,
      responsible: nullableText,
      risk: intakeLevel,
      ref_doc: nullableText,
      confirmed: z.boolean(),
    }),
  ),
  questions: z.array(z.string()),
});

export type AiIntakeDraft = z.infer<typeof aiIntakeDraftSchema>;

export async function analyzeTaskIntake(
  args: { data: IntakeInput } | IntakeInput,
): Promise<AiIntakeDraft> {
  const input = intakeInputSchema.parse("data" in args ? args.data : args);
  const lines = input.text
    .split(/\r?\n|；|;/)
    .map((line) => line.trim())
    .filter(Boolean);
  const selectedMatter =
    input.matters.find((matter) => matter.id === input.selectedMatterId) ?? null;
  const matchedMatter = selectedMatter ?? findMatterFromText(input.text, input.matters);
  const dates = extractDateHints(input.text, input.currentDate);
  const type = inferMatterType(input.text);

  return {
    summary: summarize(input.text),
    case_match: {
      action: matchedMatter ? "existing" : lines.length > 0 ? "new" : "unknown",
      existing_matter_id: matchedMatter?.id ?? null,
      existing_matter_name: matchedMatter?.name ?? null,
      confidence: selectedMatter ? "高" : matchedMatter ? "中" : "低",
      reason: matchedMatter
        ? "根据当前选择或文本中的案件名称匹配到既有案件。"
        : "未匹配到既有案件，已按本地规则生成新案件草稿。",
      new_matter: {
        name: matchedMatter ? null : inferMatterName(lines[0] ?? input.text),
        type,
        client: null,
        opponent: null,
        authority: null,
        case_number: null,
        stage: null,
        start_date: dates[0] ?? input.currentDate,
        notes: matchedMatter ? null : summarize(input.text),
      },
    },
    tasks: buildTasks(lines, dates),
    deadlines: buildDeadlines(input.text, dates),
    questions: [
      "请复核案件归属是否正确。",
      "请确认自动识别出的日期是否为法定期限或内部工作节点。",
      "请补充负责人、协办人和材料依据。",
    ],
  };
}

function findMatterFromText(text: string, matters: IntakeMatterContext[]) {
  const normalized = text.toLowerCase();
  return (
    matters.find((matter) => normalized.includes(matter.name.toLowerCase())) ??
    matters.find(
      (matter) => matter.case_number && normalized.includes(matter.case_number.toLowerCase()),
    ) ??
    null
  );
}

function summarize(text: string) {
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed.length > 160 ? `${trimmed.slice(0, 160)}...` : trimmed;
}

function inferMatterName(text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  if (!compact) return "未命名案件";
  return compact.length > 40 ? `${compact.slice(0, 40)}...` : compact;
}

function inferMatterType(text: string): AiIntakeDraft["case_match"]["new_matter"]["type"] {
  if (/刑事|侦查|检察|辩护|取保|会见/.test(text)) return "刑事案件";
  if (/破产|债权|清算|重整/.test(text)) return "破产";
  if (/诉讼|法院|开庭|判决|裁定|执行|合同|侵权|借款/.test(text)) return "民事案件";
  return "其他";
}

function buildTasks(lines: string[], dates: string[]) {
  const candidates = lines.length > 0 ? lines : ["整理输入内容并确认下一步动作"];
  return candidates.slice(0, 8).map((line, index) => ({
    title: line.length > 80 ? `${line.slice(0, 80)}...` : line,
    responsible: null,
    collaborator: null,
    due_date: dates[index] ?? dates[0] ?? null,
    priority: inferPriority(line),
    source: "本地智能录入",
    next_action: line,
    blocker: null,
  }));
}

function buildDeadlines(text: string, dates: string[]): AiIntakeDraft["deadlines"] {
  return dates.slice(0, 6).map((date) => ({
    matter_text: summarize(text),
    basis: null,
    start_date: null,
    days: null,
    due_date: date,
    remind_date: date,
    responsible: null,
    risk: /逾期|截止|必须|立即|紧急/.test(text) ? "高" : "中",
    ref_doc: "本地智能录入",
    confirmed: false,
  }));
}

function inferPriority(text: string): "高" | "中" | "低" {
  if (/紧急|立即|今天|明天|截止|逾期|必须/.test(text)) return "高";
  if (/本周|尽快|提醒|跟进/.test(text)) return "中";
  return "低";
}

function extractDateHints(text: string, currentDate: string) {
  const dates = new Set<string>();
  const current = new Date(`${currentDate}T00:00:00`);

  for (const match of text.matchAll(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})日?/g)) {
    dates.add(formatDate(Number(match[1]), Number(match[2]), Number(match[3])));
  }

  for (const match of text.matchAll(/(\d{1,2})月(\d{1,2})日?/g)) {
    dates.add(formatDate(current.getFullYear(), Number(match[1]), Number(match[2])));
  }

  if (/今天|今日/.test(text)) dates.add(offsetDate(current, 0));
  if (/明天|次日/.test(text)) dates.add(offsetDate(current, 1));
  if (/后天/.test(text)) dates.add(offsetDate(current, 2));
  if (/本周五/.test(text)) dates.add(nextWeekday(current, 5));
  if (/本周一/.test(text)) dates.add(nextWeekday(current, 1));

  return [...dates].sort();
}

function formatDate(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function offsetDate(base: Date, days: number) {
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

function nextWeekday(base: Date, weekday: number) {
  const next = new Date(base);
  const delta = (weekday - next.getDay() + 7) % 7;
  next.setDate(next.getDate() + delta);
  return next.toISOString().slice(0, 10);
}
