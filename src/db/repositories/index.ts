import { format, parseISO } from "date-fns";
import type { ResourceDraft, ResourceRow, ResourceTableName } from "@/shared/types";
import {
  persistIntakeDraft,
  type IntakeDraftSubmission,
  type PersistIntakeDraftResult,
} from "@/lib/intake-persistence";
import { isTodoCompleted, TODO_STATUS_COMPLETED } from "@/lib/todo-status";
import type { SqliteDatabase } from "../connection";
import { createAgentFeesRepository } from "./agent-fees-repository";
import { createCaseMajorEventsRepository } from "./case-major-events-repository";
import { createCaseScheduleAdjustmentsRepository } from "./case-schedule-adjustments-repository";
import { createCalendarEventsRepository } from "./calendar-events-repository";
import {
  createAssetsRepository,
  createClaimsRepository,
  createNoticesRepository,
} from "./case-business-repositories";
import { createCommunicationsRepository } from "./communications-repository";
import { DailyMaximsRepository } from "./daily-maxims-repository";
import { createDeadlinesRepository } from "./deadlines-repository";
import { createDocumentsRepository } from "./documents-repository";
import { createExpensesRepository } from "./expenses-repository";
import { FileAssetsRepository } from "./file-assets-repository";
import {
  createCaseDeadlineEventsRepository,
  createCaseDeadlineExtensionsRepository,
  createCaseDeadlinePositionsRepository,
  createCaseDeadlineSuspensionsRepository,
  createCriminalMeasureTimelineRepository,
  createDeadlineRulesRepository,
  createProcedureNodesRepository,
  createStageWorkSuggestionsRepository,
} from "./legal-deadline-repositories";
import { createMattersRepository } from "./matters-repository";
import { createLegalStageWorkflowRepository } from "./legal-stage-workflow-repository";
import { createRisksRepository } from "./risks-repository";
import { createTodosRepository } from "./todos-repository";
import { createWorkLogsRepository, findTaskLogId } from "./work-logs-repository";

export function createRepositories(db: SqliteDatabase) {
  const legalStageWorkflow = createLegalStageWorkflowRepository(db);
  const resources = {
    matters: createMattersRepository(db),
    agent_fees: createAgentFeesRepository(db),
    work_logs: createWorkLogsRepository(db),
    deadlines: createDeadlinesRepository(db),
    todos: createTodosRepository(db),
    documents: createDocumentsRepository(db),
    claims: createClaimsRepository(db),
    assets: createAssetsRepository(db),
    notices: createNoticesRepository(db),
    risks: createRisksRepository(db),
    communications: createCommunicationsRepository(db),
    expenses: createExpensesRepository(db),
    deadline_rules: createDeadlineRulesRepository(db),
    procedure_nodes: createProcedureNodesRepository(db),
    case_deadline_positions: createCaseDeadlinePositionsRepository(db),
    case_deadline_events: createCaseDeadlineEventsRepository(db),
    case_deadline_suspensions: createCaseDeadlineSuspensionsRepository(db),
    case_deadline_extensions: createCaseDeadlineExtensionsRepository(db),
    stage_work_suggestions: createStageWorkSuggestionsRepository(db),
    criminal_measure_timeline: createCriminalMeasureTimelineRepository(db),
    case_major_events: createCaseMajorEventsRepository(db),
    calendar_events: createCalendarEventsRepository(db),
    case_schedule_adjustments: createCaseScheduleAdjustmentsRepository(db),
  };

  // A draft lives in the renderer until it is saved or discarded. Keep its result for retries
  // when the transaction committed but the renderer did not receive the response.
  const savedIntakes = new Map<string, PersistIntakeDraftResult>();
  const saveIntakeTransaction = db.transaction((input: IntakeDraftSubmission) =>
    persistIntakeDraft(input.draft, {
      selectedMatterId: input.selectedMatterId,
      upsertMatter: (record) => resources.matters.upsert(record),
      upsertTodo: (record) => resources.todos.upsert(record),
      upsertDeadline: (record) => resources.deadlines.upsert(record),
    }),
  );

  const completeTodoTransaction = db.transaction(
    (id: string | undefined, draft?: ResourceDraft) => {
      const previous = id ? resources.todos.findById(id) : null;
      if (id !== undefined && !previous) return null;

      const previousTime = previous && isTodoCompleted(previous) ? previous.completed_at : null;
      const completedAt = previousTime || new Date().toISOString();
      let todo = previous;
      if (!previousTime || draft) {
        const todoId = resources.todos.upsert({
          ...draft,
          id,
          status: TODO_STATUS_COMPLETED,
          completed_at: completedAt,
        });
        todo = resources.todos.findById(todoId);
      }
      if (!todo) throw new Error("任务保存后无法读取。");

      const marker = `关联任务ID：${todo.id}`;
      const existingLogId = findTaskLogId(db, marker);
      if (previousTime && existingLogId) {
        if (previous?.matter_id !== todo.matter_id) {
          resources.work_logs.upsert({ id: existingLogId, matter_id: todo.matter_id });
        }
        return todo.id;
      }
      const record = {
        matter_id: todo.matter_id,
        log_date: format(parseISO(completedAt), "yyyy-MM-dd"),
        done: true,
      };
      resources.work_logs.upsert(
        existingLogId
          ? { ...record, id: existingLogId }
          : {
              ...record,
              work_type: "任务完成",
              content: `完成任务：${todo.title}\n${marker}`,
              handler: todo.responsible,
              participants: todo.collaborator,
              hours: 0,
              output: `由任务清单自动生成；${marker}`,
              next_step: todo.next_action || "",
              billable: true,
              out_of_scope: false,
            },
      );
      return todo.id;
    },
  );

  return {
    fileAssets: new FileAssetsRepository(db),
    dailyMaxims: new DailyMaximsRepository(db),
    list<T extends ResourceTableName>(table: T) {
      return resources[table].list() as ResourceRow<T>[];
    },
    upsert<T extends ResourceTableName>(table: T, record: ResourceDraft) {
      return resources[table].upsert(record);
    },
    remove<T extends ResourceTableName>(table: T, id: string) {
      resources[table].remove(id);
    },
    completeTodo(todoId: string) {
      return completeTodoTransaction.immediate(todoId);
    },
    saveCompletedTodo(record: ResourceDraft) {
      return completeTodoTransaction.immediate(record.id, record);
    },
    saveIntakeDraft(input: IntakeDraftSubmission) {
      const saved = savedIntakes.get(input.submissionId);
      if (saved) return saved;

      const result = saveIntakeTransaction(input);
      savedIntakes.set(input.submissionId, result);
      return result;
    },
    advanceLegalStage(input: import("@/shared/types").AdvanceLegalStageInput) {
      return legalStageWorkflow.advance(input);
    },
    setLegalStage(input: import("@/shared/types").SetLegalStageInput) {
      return legalStageWorkflow.set(input);
    },
    attachLegalDocument(input: import("@/shared/types").AttachLegalDocumentInput) {
      return legalStageWorkflow.attachDocument(input);
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
