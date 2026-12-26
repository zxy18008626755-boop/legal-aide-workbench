import { useMutation, useQueryClient } from "@tanstack/react-query";
import { analyzeTaskIntake, type AiIntakeDraft, type IntakeMatterContext } from "@/lib/ai-intake";
import type { IntakeDraftSubmission, PersistIntakeDraftResult } from "@/lib/intake-persistence";
import { sendAiAnalyze } from "@/renderer/services/ai-service";
import { requestJson } from "./api-client";

type IntakeInput = {
  text: string;
  currentDate: string;
  selectedMatterId?: string | null;
  matters: IntakeMatterContext[];
};

type LooseRecord = Record<string, unknown>;

export async function analyzeTaskIntakeWithAi(input: IntakeInput): Promise<AiIntakeDraft> {
  const selectedMatter =
    input.matters.find((matter) => matter.id === input.selectedMatterId) ?? null;
  const response = await sendAiAnalyze({
    messages: [
      {
        role: "system",
        content: [
          "你是律师本地工作台中的任务拆解助手。",
          "请从用户输入中拆解：待办任务、负责人、协办人、截止日期、下一步动作、法律或内部时限。",
          "必须只返回 JSON，不要使用 markdown，不要添加解释。",
          "日期必须输出为 YYYY-MM-DD；相对日期以 currentDate 为基准。",
          "无法确认的信息用 null；风险/优先级只能用 高、中、低。",
          "tasks 数组中每一项必须包含非空 title 字段。",
          "deadlines 数组中每一项必须包含非空 matter_text 字段；如果识别到日期，必须填写 due_date。",
          "不要编造案号、法院、客户、负责人或法定依据。",
        ].join("\n"),
      },
      {
        role: "user",
        content: JSON.stringify(
          {
            currentDate: input.currentDate,
            selectedMatter,
            availableMatters: input.matters.slice(0, 80),
            text: input.text,
            outputSchema: {
              summary: "string",
              case_match: {
                action: "existing | new | unknown",
                existing_matter_id: "string | null",
                existing_matter_name: "string | null",
                confidence: "高 | 中 | 低",
                reason: "string",
                new_matter: {
                  name: "string | null",
                  type: "民事案件 | 刑事案件 | 破产 | 其他",
                  client: "string | null",
                  opponent: "string | null",
                  authority: "string | null",
                  case_number: "string | null",
                  stage: "string | null",
                  start_date: "YYYY-MM-DD | null",
                  notes: "string | null",
                },
              },
              tasks: [
                {
                  title: "string",
                  responsible: "string | null",
                  collaborator: "string | null",
                  due_date: "YYYY-MM-DD | null",
                  priority: "高 | 中 | 低",
                  source: "string | null",
                  next_action: "string | null",
                  blocker: "string | null",
                },
              ],
              deadlines: [
                {
                  matter_text: "string",
                  basis: "string | null",
                  start_date: "YYYY-MM-DD | null",
                  days: "number | null",
                  due_date: "YYYY-MM-DD | null",
                  remind_date: "YYYY-MM-DD | null",
                  responsible: "string | null",
                  risk: "高 | 中 | 低",
                  ref_doc: "string | null",
                  confirmed: false,
                },
              ],
              questions: ["string"],
            },
          },
          null,
          2,
        ),
      },
    ],
    temperature: 0.1,
    maxTokens: 3200,
  });

  return normalizeAiDraft(response.content, input);
}

export function analyzeTaskIntakeLocally(input: IntakeInput) {
  return analyzeTaskIntake({ data: input });
}

export function saveIntakeDraft(input: IntakeDraftSubmission) {
  return requestJson<PersistIntakeDraftResult>("/api/ai/intake/save", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function useSaveIntakeDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveIntakeDraft,
    onSuccess: () => {
      for (const table of ["matters", "todos", "deadlines"]) {
        void queryClient.invalidateQueries({ queryKey: [table] });
      }
    },
  });
}

function normalizeAiDraft(content: string, input: IntakeInput): AiIntakeDraft {
  const parsed = JSON.parse(extractJson(content)) as LooseRecord;
  const selectedMatter =
    input.matters.find((matter) => matter.id === input.selectedMatterId) ?? null;
  const caseMatch = asRecord(parsed.case_match);
  const newMatter = asRecord(caseMatch.new_matter);
  const existingId = asString(caseMatch.existing_matter_id);
  const existingMatter =
    selectedMatter ??
    input.matters.find((matter) => matter.id === existingId) ??
    input.matters.find((matter) => matter.name === asString(caseMatch.existing_matter_name));

  const tasks = asArray(parsed.tasks)
    .map((item) => asRecord(item))
    .map((item) => ({
      title: requiredText(
        item.title ?? item.task_title ?? item.content ?? item.action ?? item.next_action,
        "未命名任务",
      ).slice(0, 120),
      responsible: asNullableString(item.responsible),
      collaborator: asNullableString(item.collaborator),
      due_date: asDate(item.due_date),
      priority: asLevel(item.priority),
      source: asNullableString(item.source) ?? "DeepSeek 智能拆解",
      next_action: asNullableString(item.next_action),
      blocker: asNullableString(item.blocker),
    }))
    .filter((task) => task.title.trim());

  const deadlines = asArray(parsed.deadlines)
    .map((item) => asRecord(item))
    .map((item) => ({
      matter_text: requiredText(
        item.matter_text ?? item.title ?? item.content ?? item.deadline_item,
        asString(parsed.summary) || input.text,
      ).slice(0, 160),
      basis: asNullableString(item.basis),
      start_date: asDate(item.start_date),
      days: asNumberOrNull(item.days),
      due_date: asDate(item.due_date),
      remind_date: asDate(item.remind_date) ?? asDate(item.due_date),
      responsible: asNullableString(item.responsible),
      risk: asLevel(item.risk),
      ref_doc: asNullableString(item.ref_doc) ?? "DeepSeek 智能拆解",
      confirmed: false,
    }))
    .filter((deadline) => deadline.due_date);

  return {
    summary: requiredText(parsed.summary, input.text).slice(0, 500),
    case_match: {
      action: existingMatter ? "existing" : asAction(caseMatch.action),
      existing_matter_id: existingMatter?.id ?? null,
      existing_matter_name: existingMatter?.name ?? null,
      confidence: selectedMatter ? "高" : asLevel(caseMatch.confidence),
      reason: selectedMatter
        ? "根据你选择的案件关联。"
        : asString(caseMatch.reason) || "由 DeepSeek 根据输入文本和本地案件列表判断。",
      new_matter: {
        name: existingMatter ? null : asNullableString(newMatter.name),
        type: asMatterType(newMatter.type),
        client: asNullableString(newMatter.client),
        opponent: asNullableString(newMatter.opponent),
        authority: asNullableString(newMatter.authority),
        case_number: asNullableString(newMatter.case_number),
        stage: asNullableString(newMatter.stage),
        start_date: asDate(newMatter.start_date),
        notes: asNullableString(newMatter.notes),
      },
    },
    tasks: tasks.length ? tasks : [],
    deadlines,
    questions: asArray(parsed.questions)
      .map((item) => String(item))
      .filter(Boolean)
      .slice(0, 8),
  };
}

function extractJson(content: string) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);

  return trimmed;
}

function asRecord(value: unknown): LooseRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as LooseRecord) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asNullableString(value: unknown) {
  const text = asString(value);
  return text && text !== "null" ? text : null;
}

function requiredText(value: unknown, fallback: string) {
  return asString(value) || fallback;
}

function asDate(value: unknown) {
  const text = asString(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function asNumberOrNull(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asLevel(value: unknown): "高" | "中" | "低" {
  const text = asString(value);
  return text === "高" || text === "中" || text === "低" ? text : "中";
}

function asAction(value: unknown): "existing" | "new" | "unknown" {
  const text = asString(value);
  if (text === "existing" || text === "new" || text === "unknown") return text;
  return "unknown";
}

function asMatterType(value: unknown): "民事案件" | "刑事案件" | "破产" | "其他" {
  const text = asString(value);
  if (text === "民事案件" || text === "刑事案件" || text === "破产") return text;
  return "其他";
}
