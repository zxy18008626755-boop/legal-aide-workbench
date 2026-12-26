import type { Repositories } from "../db/repositories/index.ts";
import type {
  GlobalSearchKind,
  GlobalSearchResponse,
  GlobalSearchResult,
  ResourceRow,
} from "../shared/types.ts";

export const GLOBAL_SEARCH_TABLES = [
  "matters",
  "todos",
  "deadlines",
  "documents",
  "claims",
  "assets",
  "notices",
  "risks",
  "communications",
  "agent_fees",
  "expenses",
  "work_logs",
  "case_major_events",
  "calendar_events",
] as const;

export type GlobalSearchTable = (typeof GLOBAL_SEARCH_TABLES)[number];
export type GlobalSearchSource = {
  [K in GlobalSearchTable]: ResourceRow<K>[];
};

type SearchCandidate = Omit<GlobalSearchResult, "score" | "snippet"> & {
  primaryFields: string[];
  supportingFields: string[];
  statusText: string;
};

const KIND_LABELS: Record<GlobalSearchKind, string> = {
  matter: "案件",
  todo: "待办",
  deadline: "期限",
  document: "文书",
  claim: "债权",
  asset: "资产",
  notice: "通知",
  risk: "风险",
  communication: "沟通",
  agent_fee: "代理费",
  expense: "报销费用",
  work_log: "工作日志",
  major_event: "重大事项",
  calendar_event: "日程",
};

export function normalizeGlobalSearchQuery(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function loadGlobalSearchSource(repositories: Repositories): GlobalSearchSource {
  return Object.fromEntries(
    GLOBAL_SEARCH_TABLES.map((table) => [table, repositories.list(table)]),
  ) as GlobalSearchSource;
}

export function searchGlobalRecords(
  source: GlobalSearchSource,
  rawQuery: string,
  requestedLimit = 40,
): GlobalSearchResponse {
  const query = normalizeGlobalSearchQuery(rawQuery);
  if (!query) return { query, results: [], truncated: false };

  const normalizedQuery = normalizeForMatch(query);
  const terms = normalizedQuery.split(" ").filter(Boolean);
  const candidates = collectCandidates(source);
  const matches = candidates
    .map((candidate) => scoreCandidate(candidate, normalizedQuery, terms))
    .filter((result): result is GlobalSearchResult => result !== null)
    .sort(compareResults);

  const limit = clampLimit(requestedLimit);
  const counts = new Map<GlobalSearchKind, number>();
  const results: GlobalSearchResult[] = [];
  for (const match of matches) {
    if (results.length >= limit) break;
    const count = counts.get(match.kind) ?? 0;
    if (count >= 5) continue;
    counts.set(match.kind, count + 1);
    results.push(match);
  }

  return { query, results, truncated: matches.length > results.length };
}

function collectCandidates(source: GlobalSearchSource) {
  const candidates: SearchCandidate[] = [];
  const matterNames = new Map(source.matters.map((matter) => [matter.id, matter.name]));
  const matterName = (id: string | null | undefined) => (id ? (matterNames.get(id) ?? null) : null);

  for (const matter of source.matters) {
    candidates.push(
      candidate({
        id: matter.id,
        kind: "matter",
        title: matter.name,
        subtitle: joinText(matter.type, matter.case_number, matter.status),
        primaryFields: textList(matter.name, matter.case_number, matter.client, matter.opponent),
        supportingFields: textList(
          matter.authority,
          matter.owner,
          matter.assistants,
          matter.stage,
          matter.notes,
        ),
        matterId: matter.id,
        matterName: matter.name,
        href: buildHref("/case-overview", { matterId: matter.id }),
        statusText: joinText(matter.status),
        updatedAt: matter.updated_at,
      }),
    );
  }

  for (const todo of source.todos) {
    const linkedMatter = matterName(todo.matter_id);
    candidates.push(
      candidate({
        id: todo.id,
        kind: "todo",
        title: todo.title,
        subtitle: joinText(linkedMatter, todo.status, todo.due_date),
        primaryFields: textList(todo.title, todo.responsible, todo.collaborator, linkedMatter),
        supportingFields: textList(todo.source, todo.blocker, todo.next_action),
        matterId: todo.matter_id,
        matterName: linkedMatter,
        href: buildHref("/todos", { view: "all", focus: todo.id }),
        statusText: joinText(todo.status, todo.priority),
        updatedAt: todo.updated_at,
      }),
    );
  }

  for (const deadline of source.deadlines) {
    const linkedMatter = matterName(deadline.matter_id);
    candidates.push(
      candidate({
        id: deadline.id,
        kind: "deadline",
        title: deadline.matter_text,
        subtitle: joinText(linkedMatter, deadline.status, deadline.due_date),
        primaryFields: textList(deadline.matter_text, deadline.responsible, linkedMatter),
        supportingFields: textList(deadline.basis, deadline.ref_doc),
        matterId: deadline.matter_id,
        matterName: linkedMatter,
        href: buildHref("/deadlines", { focus: deadline.id }),
        statusText: joinText(deadline.status, deadline.risk),
        updatedAt: deadline.updated_at,
      }),
    );
  }

  for (const document of source.documents) {
    const linkedMatter = matterName(document.matter_id);
    candidates.push(
      candidate({
        id: document.id,
        kind: "document",
        title: document.file_name,
        subtitle: joinText(linkedMatter, document.document_number, document.doc_date),
        primaryFields: textList(
          document.file_name,
          document.document_number,
          document.author,
          linkedMatter,
        ),
        supportingFields: textList(
          document.file_type,
          document.category,
          document.reviser,
          document.issued_by,
          document.sent_to,
          document.tags,
          document.notes,
        ),
        matterId: document.matter_id,
        matterName: linkedMatter,
        href: buildHref("/documents", { focus: document.id }),
        statusText: document.sent ? "已发送" : "未发送",
        updatedAt: document.updated_at,
      }),
    );
  }

  for (const claim of source.claims) {
    const linkedMatter = matterName(claim.matter_id);
    candidates.push(
      candidate({
        id: claim.id,
        kind: "claim",
        title: claim.creditor_name,
        subtitle: joinText(linkedMatter, claim.status, claim.review_due_date),
        primaryFields: textList(claim.creditor_name, claim.reviewer, linkedMatter),
        supportingFields: textList(
          claim.claim_type,
          claim.evidence_status,
          claim.objection,
          claim.notes,
        ),
        matterId: claim.matter_id,
        matterName: linkedMatter,
        href: buildHref("/claims", { focus: claim.id }),
        statusText: joinText(claim.status, claim.risk_level),
        updatedAt: claim.updated_at,
      }),
    );
  }

  for (const asset of source.assets) {
    const linkedMatter = matterName(asset.matter_id);
    candidates.push(
      candidate({
        id: asset.id,
        kind: "asset",
        title: asset.asset_name,
        subtitle: joinText(linkedMatter, asset.status, asset.location),
        primaryFields: textList(asset.asset_name, asset.owner, linkedMatter),
        supportingFields: textList(
          asset.asset_type,
          asset.location,
          asset.control_status,
          asset.disposal_plan,
          asset.notes,
        ),
        matterId: asset.matter_id,
        matterName: linkedMatter,
        href: buildHref("/assets", { focus: asset.id }),
        statusText: joinText(asset.status, asset.risk_level),
        updatedAt: asset.updated_at,
      }),
    );
  }

  for (const notice of source.notices) {
    const linkedMatter = matterName(notice.matter_id);
    candidates.push(
      candidate({
        id: notice.id,
        kind: "notice",
        title: notice.recipient,
        subtitle: joinText(linkedMatter, notice.notice_type, notice.delivery_status),
        primaryFields: textList(notice.recipient, notice.notice_type, linkedMatter),
        supportingFields: textList(notice.channel, notice.content, notice.follow_up),
        matterId: notice.matter_id,
        matterName: linkedMatter,
        href: buildHref("/notices", { focus: notice.id }),
        statusText: joinText(notice.delivery_status, notice.deadline_date),
        updatedAt: notice.updated_at,
      }),
    );
  }

  for (const risk of source.risks) {
    const linkedMatter = matterName(risk.matter_id);
    candidates.push(
      candidate({
        id: risk.id,
        kind: "risk",
        title: risk.title,
        subtitle: joinText(linkedMatter, risk.level, risk.status),
        primaryFields: textList(risk.title, risk.responsible, linkedMatter),
        supportingFields: textList(risk.description, risk.mitigation, risk.impact, risk.notes),
        matterId: risk.matter_id,
        matterName: linkedMatter,
        href: buildHref("/risks", { focus: risk.id }),
        statusText: joinText(risk.status, risk.level),
        updatedAt: risk.updated_at,
      }),
    );
  }

  for (const communication of source.communications) {
    const linkedMatter = matterName(communication.matter_id);
    candidates.push(
      candidate({
        id: communication.id,
        kind: "communication",
        title: communication.subject,
        subtitle: joinText(linkedMatter, communication.counterparty, communication.comm_date),
        primaryFields: textList(
          communication.subject,
          communication.counterparty,
          communication.participants,
          linkedMatter,
        ),
        supportingFields: textList(
          communication.channel,
          communication.summary,
          communication.follow_up,
        ),
        matterId: communication.matter_id,
        matterName: linkedMatter,
        href: buildHref("/communications", { focus: communication.id }),
        statusText: joinText(communication.follow_up),
        updatedAt: communication.updated_at,
      }),
    );
  }

  for (const fee of source.agent_fees) {
    const linkedMatter = matterName(fee.matter_id);
    candidates.push(
      candidate({
        id: fee.id,
        kind: "agent_fee",
        title: fee.title,
        subtitle: joinText(linkedMatter, fee.fee_date, fee.payment_received ? "已收款" : "未收款"),
        primaryFields: textList(fee.title, linkedMatter),
        supportingFields: textList(fee.note),
        matterId: fee.matter_id,
        matterName: linkedMatter,
        href: buildHref("/agent-fees", { focus: fee.id }),
        statusText: joinText(
          fee.payment_received ? "已收款" : "未收款",
          fee.finance_applied ? "已申请" : "未申请",
        ),
        updatedAt: fee.updated_at,
      }),
    );
  }

  for (const expense of source.expenses) {
    const linkedMatter = matterName(expense.matter_id);
    candidates.push(
      candidate({
        id: expense.id,
        kind: "expense",
        title: expense.description,
        subtitle: joinText(linkedMatter, expense.category, expense.status),
        primaryFields: textList(expense.description, expense.payer, linkedMatter),
        supportingFields: textList(expense.category, expense.payment_method, expense.notes),
        matterId: expense.matter_id,
        matterName: linkedMatter,
        href: buildHref("/expenses", { focus: expense.id }),
        statusText: joinText(expense.status),
        updatedAt: expense.updated_at,
      }),
    );
  }

  for (const log of source.work_logs) {
    const linkedMatter = matterName(log.matter_id);
    candidates.push(
      candidate({
        id: log.id,
        kind: "work_log",
        title: log.content,
        subtitle: joinText(linkedMatter, log.handler, log.log_date),
        primaryFields: textList(log.content, log.handler, log.participants, linkedMatter),
        supportingFields: textList(log.work_type, log.output, log.next_step),
        matterId: log.matter_id,
        matterName: linkedMatter,
        href: buildHref("/worklogs", { focus: log.id }),
        statusText: log.done ? "已完成" : "未完成",
        updatedAt: log.updated_at,
      }),
    );
  }

  for (const event of source.case_major_events) {
    const linkedMatter = matterName(event.matter_id);
    candidates.push(
      candidate({
        id: event.id,
        kind: "major_event",
        title: event.title,
        subtitle: joinText(linkedMatter, event.event_type, event.event_date),
        primaryFields: textList(event.title, event.related_party, linkedMatter),
        supportingFields: textList(event.content, event.next_action, event.notes),
        matterId: event.matter_id,
        matterName: linkedMatter,
        href: buildHref("/case-major-events", {
          matterId: event.matter_id,
          focus: event.id,
        }),
        statusText: event.is_major ? "重大事项" : "普通事项",
        updatedAt: event.updated_at,
      }),
    );
  }

  for (const event of source.calendar_events) {
    const linkedMatter = matterName(event.matter_id);
    candidates.push(
      candidate({
        id: event.id,
        kind: "calendar_event",
        title: event.title,
        subtitle: joinText(
          event.category,
          event.event_date,
          event.event_time,
          event.completed ? "已完成" : null,
          linkedMatter,
          event.location,
        ),
        primaryFields: textList(event.title, event.category, linkedMatter),
        supportingFields: textList(event.location, event.notes, event.event_date, event.event_time),
        matterId: event.matter_id,
        matterName: linkedMatter,
        href: buildHref("/schedule", {
          date: event.event_date,
          kind: "event",
          ...(event.completed ? { completed: "true" } : {}),
          focus: event.id,
        }),
        statusText: event.completed ? "已完成" : "未完成",
        updatedAt: event.updated_at,
      }),
    );
  }

  return candidates;
}

function candidate(
  input: Omit<SearchCandidate, "kindLabel"> & { kind: GlobalSearchKind },
): SearchCandidate {
  return { ...input, kindLabel: KIND_LABELS[input.kind] };
}

function scoreCandidate(
  candidateValue: SearchCandidate,
  normalizedQuery: string,
  terms: string[],
): GlobalSearchResult | null {
  const primary = candidateValue.primaryFields.map(normalizeForMatch);
  const supporting = candidateValue.supportingFields.map(normalizeForMatch);
  const allFields = [...primary, ...supporting];
  if (!terms.every((term) => allFields.some((field) => field.includes(term)))) return null;

  let textScore: number;
  if (primary.some((field) => field === normalizedQuery)) textScore = 1000;
  else if (primary.some((field) => field.startsWith(normalizedQuery))) textScore = 700;
  else {
    textScore = Math.round(
      terms.reduce(
        (total, term) => total + (primary.some((field) => field.includes(term)) ? 500 : 250),
        0,
      ) / terms.length,
    );
  }

  return {
    id: candidateValue.id,
    kind: candidateValue.kind,
    kindLabel: candidateValue.kindLabel,
    title: candidateValue.title,
    subtitle: candidateValue.subtitle,
    snippet: buildSnippet(candidateValue, terms),
    matterId: candidateValue.matterId,
    matterName: candidateValue.matterName,
    href: candidateValue.href,
    score: textScore + statusBonus(candidateValue.statusText),
    updatedAt: candidateValue.updatedAt,
  };
}

function buildSnippet(candidateValue: SearchCandidate, terms: string[]) {
  const fields = [...candidateValue.supportingFields, ...candidateValue.primaryFields];
  const source =
    fields.find((field) => terms.some((term) => normalizeForMatch(field).includes(term))) ??
    candidateValue.title;
  if (source.length <= 140) return source;

  const normalized = normalizeForMatch(source);
  const firstIndex = Math.min(
    ...terms.map((term) => normalized.indexOf(term)).filter((index) => index >= 0),
  );
  const start = Number.isFinite(firstIndex) ? Math.max(0, firstIndex - 40) : 0;
  const excerpt = source.slice(start, start + 140);
  return `${start > 0 ? "…" : ""}${excerpt}${start + 140 < source.length ? "…" : ""}`;
}

function statusBonus(value: string) {
  const normalized = normalizeForMatch(value);
  if (includesAny(normalized, ["已完成", "已归档", "已结案", "completed", "archived"])) {
    return 0;
  }
  if (includesAny(normalized, ["逾期", "高风险", "高", "overdue", "critical"])) return 40;
  if (
    includesAny(normalized, [
      "待处理",
      "进行中",
      "待评估",
      "待审查",
      "待发送",
      "未完成",
      "active",
      "pending",
    ])
  ) {
    return 20;
  }
  return 10;
}

function compareResults(left: GlobalSearchResult, right: GlobalSearchResult) {
  if (left.score !== right.score) return right.score - left.score;
  const updated = right.updatedAt.localeCompare(left.updatedAt);
  if (updated !== 0) return updated;
  const kind = left.kind.localeCompare(right.kind);
  return kind !== 0 ? kind : left.id.localeCompare(right.id);
}

function buildHref(path: string, params: Record<string, string>) {
  return `${path}?${new URLSearchParams(params).toString()}`;
}

function textList(...values: Array<string | null | undefined>) {
  return values.map((value) => value?.trim() ?? "").filter(Boolean);
}

function joinText(...values: Array<string | null | undefined>) {
  return textList(...values).join(" · ");
}

function normalizeForMatch(value: string) {
  return normalizeGlobalSearchQuery(value).toLocaleLowerCase("zh-CN");
}

function includesAny(value: string, needles: string[]) {
  return needles.some((needle) => value.includes(needle));
}

function clampLimit(value: number) {
  if (!Number.isFinite(value)) return 40;
  return Math.min(60, Math.max(1, Math.trunc(value)));
}
