import { z } from "zod";
import { aiIntakeDraftSchema, type AiIntakeDraft } from "@/lib/ai-intake";
import { DEADLINE_STATUSES, MATTER_STATUSES, TASK_STATUSES } from "@/shared/constants";
import type { ResourceDraft } from "@/shared/types";

export interface PersistIntakeDraftOptions {
  selectedMatterId?: string | null;
  upsertMatter(record: ResourceDraft): string;
  upsertTodo(record: ResourceDraft): string;
  upsertDeadline(record: ResourceDraft): string;
}

export const intakeDraftSubmissionSchema = z.object({
  submissionId: z.string().uuid(),
  draft: aiIntakeDraftSchema,
  selectedMatterId: z.string().nullable().optional(),
});

export type IntakeDraftSubmission = z.infer<typeof intakeDraftSubmissionSchema>;

export interface PersistIntakeDraftResult {
  matterId: string;
  createdMatterId: string | null;
  tasksCreated: number;
  deadlinesCreated: number;
}

export function resolveIntakeTarget(draft: AiIntakeDraft, selectedMatterId?: string | null) {
  const matterId = selectedMatterId || draft.case_match.existing_matter_id;
  if (matterId) return { kind: "existing", matterId } as const;

  const newMatter = draft.case_match.new_matter;
  if (draft.case_match.action === "new" && newMatter.name) {
    return { kind: "new", name: newMatter.name } as const;
  }

  return { kind: "unresolved" } as const;
}

export function persistIntakeDraft(
  draft: AiIntakeDraft,
  options: PersistIntakeDraftOptions,
): PersistIntakeDraftResult {
  const target = resolveIntakeTarget(draft, options.selectedMatterId);
  let matterId = target.kind === "existing" ? target.matterId : null;
  let createdMatterId: string | null = null;
  const newMatter = draft.case_match.new_matter;

  if (target.kind === "new") {
    matterId = options.upsertMatter({
      name: target.name,
      type: newMatter.type,
      client: newMatter.client ?? "",
      opponent: newMatter.opponent ?? "",
      authority: newMatter.authority ?? "",
      case_number: newMatter.case_number ?? "",
      stage: newMatter.stage ?? "",
      owner: "",
      assistants: "",
      start_date: newMatter.start_date,
      status: MATTER_STATUSES[0],
      notes: newMatter.notes ?? "",
    });
    createdMatterId = matterId;
  }

  if (!matterId) {
    throw new Error("请先选择一个案件，或让草稿中包含可新建的案件名称。");
  }

  for (const task of draft.tasks) {
    options.upsertTodo({
      matter_id: matterId,
      title: task.title,
      source: task.source ?? "AI 智能拆解",
      responsible: task.responsible ?? "",
      collaborator: task.collaborator ?? "",
      priority: task.priority,
      due_date: task.due_date,
      blocker: task.blocker ?? "",
      next_action: task.next_action ?? "",
      status: TASK_STATUSES[0],
    });
  }

  const datedDeadlines = draft.deadlines.filter((item) => item.due_date);
  for (const deadline of datedDeadlines) {
    options.upsertDeadline({
      matter_id: matterId,
      matter_text: deadline.matter_text,
      basis: deadline.basis ?? "",
      start_date: deadline.start_date,
      days: deadline.days,
      due_date: deadline.due_date!,
      remind_date: deadline.remind_date,
      responsible: deadline.responsible ?? "",
      status: DEADLINE_STATUSES[0],
      risk: deadline.risk,
      ref_doc: deadline.ref_doc ?? "AI 智能拆解",
      confirmed: false,
    });
  }

  return {
    matterId,
    createdMatterId,
    tasksCreated: draft.tasks.length,
    deadlinesCreated: datedDeadlines.length,
  };
}
