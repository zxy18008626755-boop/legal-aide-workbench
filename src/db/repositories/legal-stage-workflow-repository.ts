import { randomUUID } from "node:crypto";
import { addDays, addMonths, addYears, differenceInCalendarDays, format, parseISO } from "date-fns";
import type { SqliteDatabase } from "../connection";
import type {
  AttachLegalDocumentInput,
  AttachLegalDocumentResult,
  AdvanceLegalStageInput,
  AdvanceLegalStageResult,
  CaseDeadlinePosition,
  DeadlineRule,
  Matter,
  ProcedureNode,
  SetLegalStageInput,
} from "@/shared/types";
import { getCaseTypeCode } from "@/shared/legal-case-type";

type WorkflowMatter = Pick<Matter, "id" | "type" | "stage" | "start_date">;

export function createLegalStageWorkflowRepository(db: SqliteDatabase) {
  const advanceTransaction = db.transaction(
    (input: AdvanceLegalStageInput): AdvanceLegalStageResult => {
      validateInput(input);

      const matter = db
        .prepare("SELECT id, type, stage, start_date FROM matters WHERE id = ?")
        .get(input.caseId) as WorkflowMatter | undefined;
      if (!matter) throw new Error("案件不存在，无法推进法定期限阶段。");

      const currentPosition = db
        .prepare(
          `SELECT * FROM case_deadline_positions
           WHERE case_id = ?
           ORDER BY updated_at DESC, created_at DESC, rowid DESC
           LIMIT 1`,
        )
        .get(input.caseId) as CaseDeadlinePosition | undefined;
      if (!currentPosition) {
        throw new Error("当前案件尚未设置法定期限阶段，请先设置当前阶段。");
      }
      const matterCaseType = getCaseTypeCode(matter.type);
      if (matterCaseType !== "other" && matterCaseType !== currentPosition.case_type) {
        throw new Error("案件类型与当前期限阶段不一致，请先使用手工变更阶段完成修正。");
      }
      const currentStageCode = normalizeStageCode(
        db,
        currentPosition.case_type,
        currentPosition.current_stage_code,
      );
      if (currentStageCode !== input.expectedCurrentStageCode) {
        throw new Error("案件阶段已发生变化，请刷新页面后再推进。");
      }
      if (!input.expectedPositionId || currentPosition.id !== input.expectedPositionId) {
        throw new Error("案件阶段记录已被更新，请刷新页面后再推进。");
      }

      const currentNode = findProcedureNode(db, currentPosition.case_type, currentStageCode);
      const currentRule = currentPosition.deadline_rule_id
        ? findDeadlineRuleById(db, currentPosition.deadline_rule_id)
        : findFirstRuleForStage(db, currentPosition.case_type, currentPosition.current_stage_code);
      const targetStageCode = normalizeStageCode(
        db,
        currentPosition.case_type,
        input.targetStageCode,
      );
      const allowedTargets = resolveAllowedTargets(
        db,
        currentPosition.case_type,
        currentNode,
        currentRule,
      );
      if (!allowedTargets.includes(targetStageCode)) {
        throw new Error("所选节点不是当前阶段配置的下一节点，已阻止跨阶段跳转。");
      }

      const targetNode = findProcedureNode(db, currentPosition.case_type, targetStageCode);
      const targetRule = resolveTargetRule(
        db,
        currentPosition.case_type,
        targetStageCode,
        input.deadlineRuleId,
      );
      if (!targetNode && !targetRule) {
        throw new Error("下一节点缺少程序节点或期限规则配置，暂不能推进。");
      }

      const targetName = targetNode?.stage_name ?? targetRule?.stage_name ?? targetStageCode;
      const previousName =
        currentNode?.stage_name ??
        currentRule?.stage_name ??
        matter.stage ??
        input.expectedCurrentStageCode;
      const calculation = calculateRuleDeadline(input.startDate, targetRule);
      const positionId = randomUUID();
      const nextStageCode =
        resolveAllowedTargets(db, currentPosition.case_type, targetNode, targetRule)[0] ?? null;

      db.prepare(
        `INSERT INTO case_deadline_positions (
          id, case_id, case_type, current_stage_code, deadline_rule_id, start_date,
          base_due_date, final_due_date, remaining_days, elapsed_days, total_days,
          deadline_status, warning_level, is_extended, is_suspended, next_stage_code, notes
        ) VALUES (
          @id, @case_id, @case_type, @current_stage_code, @deadline_rule_id, @start_date,
          @base_due_date, @final_due_date, @remaining_days, @elapsed_days, @total_days,
          @deadline_status, @warning_level, 0, 0, @next_stage_code, @notes
        )`,
      ).run({
        id: positionId,
        case_id: input.caseId,
        case_type: currentPosition.case_type,
        current_stage_code: targetStageCode,
        deadline_rule_id: targetRule?.id ?? null,
        start_date: input.startDate,
        base_due_date: calculation.baseDueDate,
        final_due_date: calculation.finalDueDate,
        remaining_days: calculation.remainingDays,
        elapsed_days: calculation.elapsedDays,
        total_days: calculation.totalDays,
        deadline_status: calculation.deadlineStatus,
        warning_level: calculation.warningLevel,
        next_stage_code: nextStageCode,
        notes: input.notes?.trim() || null,
      });

      db.prepare("UPDATE matters SET stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
        targetName,
        input.caseId,
      );

      insertStageEvent(db, {
        caseId: input.caseId,
        stageCode: currentStageCode,
        title: `${previousName}阶段完成`,
        eventDate: input.startDate,
        startDate: currentPosition.start_date,
        dueDate: currentPosition.final_due_date,
        setAsCurrent: false,
        notes: input.notes?.trim() || "推进下一程序节点时自动记录。",
      });
      insertStageEvent(db, {
        caseId: input.caseId,
        stageCode: targetStageCode,
        title: `${targetName}阶段开始`,
        eventDate: input.startDate,
        startDate: input.startDate,
        dueDate: calculation.finalDueDate,
        setAsCurrent: true,
        notes: input.notes?.trim() || "推进下一程序节点时自动记录。",
      });

      return {
        caseId: input.caseId,
        positionId,
        previousStageCode: currentStageCode,
        currentStageCode: targetStageCode,
        currentStageName: targetName,
      };
    },
  );

  const setTransaction = db.transaction((input: SetLegalStageInput): AdvanceLegalStageResult => {
    validateSetInput(input);
    const matter = db
      .prepare("SELECT id, type, stage, start_date FROM matters WHERE id = ?")
      .get(input.caseId) as WorkflowMatter | undefined;
    if (!matter) throw new Error("案件不存在，无法设置法定期限阶段。");

    const currentPosition = db
      .prepare(
        `SELECT * FROM case_deadline_positions
         WHERE case_id = ?
         ORDER BY updated_at DESC, created_at DESC, rowid DESC
         LIMIT 1`,
      )
      .get(input.caseId) as CaseDeadlinePosition | undefined;
    if (
      input.expectedCurrentStageCode &&
      currentPosition?.current_stage_code !== input.expectedCurrentStageCode
    ) {
      throw new Error("案件阶段已发生变化，请刷新页面后再保存。");
    }
    if (
      (currentPosition && !input.expectedPositionId) ||
      (currentPosition?.id ?? null) !== input.expectedPositionId
    ) {
      throw new Error("案件阶段记录已被更新，请刷新页面后再保存。");
    }

    const requestedRule = input.deadlineRuleId
      ? findDeadlineRuleById(db, input.deadlineRuleId)
      : undefined;
    const inferredNode = findAnyProcedureNode(db, input.targetStageCode);
    const matterCaseType = getCaseTypeCode(matter.type);
    const caseType =
      (matterCaseType !== "other" ? matterCaseType : null) ??
      requestedRule?.case_type ??
      inferredNode?.case_type ??
      currentPosition?.case_type;
    if (!caseType) throw new Error("无法确定案件程序类型，请先选择有效节点或期限规则。");

    const targetStageCode = normalizeStageCode(db, caseType, input.targetStageCode);
    const targetNode = findProcedureNode(db, caseType, targetStageCode);
    const targetRule = resolveTargetRule(db, caseType, targetStageCode, input.deadlineRuleId);
    if (!targetNode && !targetRule) {
      throw new Error("所选阶段缺少有效的程序节点或期限规则配置。");
    }

    const targetName = targetNode?.stage_name ?? targetRule?.stage_name ?? targetStageCode;
    const calculation = calculateRuleDeadline(input.startDate, targetRule);
    const positionId = randomUUID();
    const nextStageCode = resolveAllowedTargets(db, caseType, targetNode, targetRule)[0] ?? null;

    db.prepare(
      `INSERT INTO case_deadline_positions (
        id, case_id, case_type, current_stage_code, deadline_rule_id, start_date,
        base_due_date, final_due_date, remaining_days, elapsed_days, total_days,
        deadline_status, warning_level, is_extended, is_suspended, next_stage_code, notes
      ) VALUES (
        @id, @case_id, @case_type, @current_stage_code, @deadline_rule_id, @start_date,
        @base_due_date, @final_due_date, @remaining_days, @elapsed_days, @total_days,
        @deadline_status, @warning_level, 0, 0, @next_stage_code, @notes
      )`,
    ).run({
      id: positionId,
      case_id: input.caseId,
      case_type: caseType,
      current_stage_code: targetStageCode,
      deadline_rule_id: targetRule?.id ?? null,
      start_date: input.startDate,
      base_due_date: calculation.baseDueDate,
      final_due_date: calculation.finalDueDate,
      remaining_days: calculation.remainingDays,
      elapsed_days: calculation.elapsedDays,
      total_days: calculation.totalDays,
      deadline_status: calculation.deadlineStatus,
      warning_level: calculation.warningLevel,
      next_stage_code: nextStageCode,
      notes: input.notes?.trim() || null,
    });

    db.prepare("UPDATE matters SET stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
      targetName,
      input.caseId,
    );

    if (input.event) {
      insertStageEvent(db, {
        caseId: input.caseId,
        stageCode: targetStageCode,
        title: input.event.title,
        eventDate: input.event.eventDate,
        startDate: input.startDate,
        dueDate: calculation.finalDueDate,
        setAsCurrent: true,
        linkedFileIds: input.event.linkedFileIds,
        notes: input.event.notes?.trim() || "由案件文件更新当前阶段。",
      });
    }

    if (input.criminalMeasure) {
      db.prepare(
        "UPDATE criminal_measure_timeline SET current = 0, updated_at = CURRENT_TIMESTAMP WHERE case_id = ? AND current = 1",
      ).run(input.caseId);
      db.prepare(
        `INSERT INTO criminal_measure_timeline (
          id, case_id, measure_type, start_date, end_date, current, linked_file_ids, notes
        ) VALUES (?, ?, ?, ?, NULL, 1, '[]', ?)`,
      ).run(
        randomUUID(),
        input.caseId,
        input.criminalMeasure.measureType,
        input.criminalMeasure.startDate || input.startDate,
        input.criminalMeasure.notes?.trim() || null,
      );
    }

    return {
      caseId: input.caseId,
      positionId,
      previousStageCode: currentPosition?.current_stage_code ?? targetStageCode,
      currentStageCode: targetStageCode,
      currentStageName: targetName,
    };
  });

  const attachDocumentTransaction = db.transaction(
    (input: AttachLegalDocumentInput): AttachLegalDocumentResult => {
      validateAttachDocumentInput(input);
      const currentPosition = db
        .prepare(
          `SELECT * FROM case_deadline_positions
           WHERE case_id = ?
           ORDER BY updated_at DESC, created_at DESC, rowid DESC
           LIMIT 1`,
        )
        .get(input.caseId) as CaseDeadlinePosition | undefined;
      if (
        (currentPosition && !input.expectedPositionId) ||
        (currentPosition?.id ?? null) !== input.expectedPositionId
      ) {
        throw new Error("案件阶段记录已被更新，请刷新页面后重新绑定文件。");
      }

      const matter = db
        .prepare("SELECT id, type, stage, start_date FROM matters WHERE id = ?")
        .get(input.caseId) as WorkflowMatter | undefined;
      if (!matter) throw new Error("案件不存在，无法绑定文件。");
      const matterCaseType = getCaseTypeCode(matter.type);
      const caseType = matterCaseType !== "other" ? matterCaseType : currentPosition?.case_type;
      if (!caseType) throw new Error("无法确定案件程序类型，请刷新案件资料后重新绑定文件。");
      const targetStageCode = normalizeStageCode(db, caseType, input.targetStageCode);
      const targetNode = findProcedureNode(db, caseType, targetStageCode);
      const targetRule = resolveTargetRule(db, caseType, targetStageCode, input.deadlineRuleId);
      if (!targetNode && !targetRule) {
        throw new Error("所选文件绑定节点已失效或不属于当前案件类型，请刷新后重选。");
      }

      let stageResult: AdvanceLegalStageResult | null = null;
      if (input.setAsCurrent) {
        stageResult = setTransaction({
          caseId: input.caseId,
          expectedPositionId: input.expectedPositionId,
          expectedCurrentStageCode: input.expectedCurrentStageCode,
          targetStageCode,
          startDate: input.startDate,
          deadlineRuleId: input.deadlineRuleId,
          notes: input.notes,
        });
      }

      const documentId = randomUUID();
      db.prepare(
        `INSERT INTO documents (
          id, matter_id, file_name, file_type, category, author, reviser, doc_date,
          received_date, issued_by, document_number, version, sent_to, link,
          linked_stage_code, linked_timeline_node_id, tags, sent, notes
        ) VALUES (
          @id, @matter_id, @file_name, @file_type, @category, NULL, NULL, @doc_date,
          @received_date, @issued_by, @document_number, @version, NULL, @link,
          @linked_stage_code, @linked_timeline_node_id, @tags, 0, @notes
        )`,
      ).run({
        id: documentId,
        matter_id: input.caseId,
        file_name: input.document.fileName.trim(),
        file_type: input.document.fileType?.trim() || null,
        category: input.document.category?.trim() || null,
        doc_date: input.document.documentDate || input.startDate,
        received_date: input.document.receivedDate || null,
        issued_by: input.document.issuedBy?.trim() || null,
        document_number: input.document.documentNumber?.trim() || null,
        version: input.document.version?.trim() || "v1",
        link: input.document.link,
        linked_stage_code: targetStageCode,
        linked_timeline_node_id: input.document.linkedTimelineNodeId || "",
        tags: input.document.tags?.trim() || null,
        notes: input.notes?.trim() || null,
      });

      const storedPosition = stageResult
        ? (db
            .prepare("SELECT * FROM case_deadline_positions WHERE id = ?")
            .get(stageResult.positionId) as CaseDeadlinePosition | undefined)
        : currentPosition;
      insertStageEvent(db, {
        caseId: input.caseId,
        stageCode: stageResult?.currentStageCode ?? targetStageCode,
        title: targetNode?.stage_name ?? targetRule?.stage_name ?? targetStageCode,
        eventDate: input.document.documentDate || input.startDate,
        startDate: input.setAsCurrent ? input.startDate : null,
        dueDate: input.setAsCurrent ? (storedPosition?.final_due_date ?? null) : null,
        setAsCurrent: input.setAsCurrent,
        linkedFileIds: [documentId],
        notes: input.notes?.trim() || null,
      });

      return {
        caseId: input.caseId,
        documentId,
        positionId: stageResult?.positionId ?? null,
        currentStageCode:
          stageResult?.currentStageCode ?? currentPosition?.current_stage_code ?? targetStageCode,
      };
    },
  );

  return {
    advance(input: AdvanceLegalStageInput) {
      return advanceTransaction(input);
    },
    set(input: SetLegalStageInput) {
      return setTransaction(input);
    },
    attachDocument(input: AttachLegalDocumentInput) {
      return attachDocumentTransaction(input);
    },
  };
}

function validateInput(input: AdvanceLegalStageInput) {
  if (
    !input.caseId.trim() ||
    !input.expectedCurrentStageCode.trim() ||
    !input.targetStageCode.trim()
  ) {
    throw new Error("阶段推进参数不完整。");
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ||
    Number.isNaN(parseISO(input.startDate).getTime())
  ) {
    throw new Error("下一阶段起算日期格式不正确。");
  }
  if (input.expectedCurrentStageCode === input.targetStageCode) {
    throw new Error("下一阶段不能与当前阶段相同。");
  }
}

function validateSetInput(input: SetLegalStageInput) {
  if (!input.caseId.trim() || !input.targetStageCode.trim()) {
    throw new Error("阶段设置参数不完整。");
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ||
    Number.isNaN(parseISO(input.startDate).getTime())
  ) {
    throw new Error("阶段起算日期格式不正确。");
  }
}

function validateAttachDocumentInput(input: AttachLegalDocumentInput) {
  if (
    !input.caseId.trim() ||
    !input.targetStageCode.trim() ||
    !input.document.fileName.trim() ||
    !input.document.link.trim()
  ) {
    throw new Error("文件绑定参数不完整。");
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) ||
    Number.isNaN(parseISO(input.startDate).getTime())
  ) {
    throw new Error("文件对应日期格式不正确。");
  }
}

function findProcedureNode(db: SqliteDatabase, caseType: string, stageCode: string) {
  return db
    .prepare(
      `SELECT * FROM procedure_nodes
       WHERE case_type = ? AND stage_code = ? AND enabled = 1
       LIMIT 1`,
    )
    .get(caseType, stageCode) as ProcedureNode | undefined;
}

function findAnyProcedureNode(db: SqliteDatabase, stageCode: string) {
  return db
    .prepare("SELECT * FROM procedure_nodes WHERE stage_code = ? AND enabled = 1 LIMIT 1")
    .get(stageCode) as ProcedureNode | undefined;
}

function findDeadlineRuleById(db: SqliteDatabase, id: string) {
  return db.prepare("SELECT * FROM deadline_rules WHERE id = ? AND enabled = 1").get(id) as
    | DeadlineRule
    | undefined;
}

function findFirstRuleForStage(db: SqliteDatabase, caseType: string, stageCode: string) {
  return db
    .prepare(
      `SELECT * FROM deadline_rules
       WHERE case_type = ? AND enabled = 1
         AND (linked_stage_code = ? OR stage_code = ?)
       ORDER BY display_order ASC, created_at ASC
       LIMIT 1`,
    )
    .get(caseType, stageCode, stageCode) as DeadlineRule | undefined;
}

function resolveTargetRule(
  db: SqliteDatabase,
  caseType: string,
  stageCode: string,
  requestedRuleId?: string | null,
) {
  if (requestedRuleId) {
    const rule = findDeadlineRuleById(db, requestedRuleId);
    if (
      !rule ||
      rule.case_type !== caseType ||
      (rule.linked_stage_code || rule.stage_code) !== stageCode
    ) {
      throw new Error("所选期限规则不属于下一程序节点。");
    }
    return rule;
  }
  return findFirstRuleForStage(db, caseType, stageCode);
}

function resolveAllowedTargets(
  db: SqliteDatabase,
  caseType: string,
  node: ProcedureNode | undefined,
  rule: DeadlineRule | undefined,
) {
  const ruleTargets = parseStageCodes(rule?.next_stage_codes);
  if (ruleTargets.length > 0) {
    return ruleTargets.map((stageCode) => normalizeStageCode(db, caseType, stageCode));
  }
  if (!node) return [];
  const nextNode = db
    .prepare(
      `SELECT stage_code FROM procedure_nodes
       WHERE case_type = ? AND enabled = 1 AND order_index > ?
       ORDER BY order_index ASC
       LIMIT 1`,
    )
    .get(caseType, node.order_index) as Pick<ProcedureNode, "stage_code"> | undefined;
  return nextNode ? [nextNode.stage_code] : [];
}

function normalizeStageCode(db: SqliteDatabase, caseType: string, stageCode: string) {
  if (findProcedureNode(db, caseType, stageCode)) return stageCode;
  const rule = db
    .prepare(
      `SELECT linked_stage_code FROM deadline_rules
       WHERE case_type = ? AND enabled = 1 AND (stage_code = ? OR id = ?)
       LIMIT 1`,
    )
    .get(caseType, stageCode, stageCode) as Pick<DeadlineRule, "linked_stage_code"> | undefined;
  return rule?.linked_stage_code || stageCode;
}

function parseStageCodes(value: string | null | undefined) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return value
      .split(/[,，、]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
}

function calculateRuleDeadline(startDate: string, rule: DeadlineRule | undefined) {
  if (!rule?.duration_value || rule.duration_value <= 0 || rule.duration_unit === "configurable") {
    return {
      baseDueDate: null,
      finalDueDate: null,
      remainingDays: null,
      elapsedDays: null,
      totalDays: null,
      deadlineStatus: "not_started",
      warningLevel: "none",
    };
  }

  const start = parseISO(startDate);
  const due =
    rule.duration_unit === "month"
      ? addMonths(start, rule.duration_value)
      : rule.duration_unit === "year"
        ? addYears(start, rule.duration_value)
        : addDays(start, rule.duration_value);
  const today = parseISO(format(new Date(), "yyyy-MM-dd"));
  const remainingDays = differenceInCalendarDays(due, today);
  return {
    baseDueDate: format(due, "yyyy-MM-dd"),
    finalDueDate: format(due, "yyyy-MM-dd"),
    remainingDays,
    elapsedDays: Math.max(0, differenceInCalendarDays(today, start)),
    totalDays: differenceInCalendarDays(due, start),
    deadlineStatus:
      remainingDays < 0
        ? "overdue"
        : remainingDays === 0
          ? "due_today"
          : remainingDays <= 3
            ? "near_due"
            : "running",
    warningLevel:
      remainingDays < 0
        ? "overdue"
        : remainingDays <= 1
          ? "critical"
          : remainingDays <= 3
            ? "warning"
            : remainingDays <= 7
              ? "notice"
              : "none",
  };
}

function insertStageEvent(
  db: SqliteDatabase,
  event: {
    caseId: string;
    stageCode: string;
    title: string;
    eventDate: string;
    startDate: string | null;
    dueDate: string | null;
    setAsCurrent: boolean;
    linkedFileIds?: string[];
    notes: string | null;
  },
) {
  db.prepare(
    `INSERT INTO case_deadline_events (
      id, case_id, stage_code, event_title, event_date, start_date, due_date,
      linked_file_ids, set_as_current, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomUUID(),
    event.caseId,
    event.stageCode,
    event.title,
    event.eventDate,
    event.startDate,
    event.dueDate,
    JSON.stringify(event.linkedFileIds ?? []),
    event.setAsCurrent ? 1 : 0,
    event.notes,
  );
}
