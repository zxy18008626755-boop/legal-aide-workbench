const path = require("node:path");
const { pathToFileURL } = require("node:url");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const moduleUrl = pathToFileURL(path.resolve(__dirname, "../src/main/global-search.ts")).href;
  const { GLOBAL_SEARCH_TABLES, normalizeGlobalSearchQuery, searchGlobalRecords } = await import(
    moduleUrl
  );

  assert(
    normalizeGlobalSearchQuery("  张三   合同 ") === "张三 合同",
    "Whitespace should normalize.",
  );

  const source = createSource();
  const exact = searchGlobalRecords(source, "（2026）沪01民初100号", 40);
  assert(exact.results[0]?.id === "matter-exact", "An exact case number should rank first.");

  const multiTerm = searchGlobalRecords(source, "张三 合同", 40);
  assert(
    multiTerm.results.some((item) => item.id === "both-terms") &&
      !multiTerm.results.some((item) => item.id === "only-zhang"),
    "A record must satisfy every term, including terms held in different fields.",
  );

  const literal = searchGlobalRecords(source, "%_\\", 40);
  assert(
    literal.results.some((item) => item.id === "literal-record"),
    "Special characters should be matched literally.",
  );

  const allKinds = searchGlobalRecords(source, "共同测试词", 40);
  assert(GLOBAL_SEARCH_TABLES.length === 14, "Exactly 14 business tables should be searchable.");
  assert(
    new Set(allKinds.results.map((item) => item.kind)).size === 14,
    "All 14 kinds should return results.",
  );
  assert(
    allKinds.results.every((item) => item.score >= 0 && item.href),
    "Every result should include a score and destination.",
  );
  assert(allKinds.results.length <= 40, "The total limit should be enforced.");
  assert(maxCountByKind(allKinds.results) <= 5, "The per-kind limit should be enforced.");
  assert(allKinds.truncated, "Per-kind truncation should be reported.");

  const todoResult = allKinds.results.find((item) => item.kind === "todo");
  assert(
    todoResult?.href === "/todos?view=all&focus=todo-common",
    `Todo results should open the exact record in the all view, got ${todoResult?.href}.`,
  );
  const majorResult = allKinds.results.find((item) => item.kind === "major_event");
  assert(
    majorResult?.href === "/case-major-events?matterId=matter-linked&focus=major-event-common",
    "Major events should retain the matter and record ids.",
  );

  const calendarResult = allKinds.results.find((item) => item.kind === "calendar_event");
  assert(
    calendarResult?.href === "/schedule?date=2026-09-15&kind=event&focus=calendar-event-common" &&
      calendarResult.kindLabel === "日程",
    "Pending calendar events should open their date and event filter without showing completed items.",
  );
  assert(
    ["开庭", "2026-09-15", "09:30", "关联案件", "第一法庭"].every((value) =>
      calendarResult?.subtitle.includes(value),
    ),
    "Calendar results should describe the category, date, time, linked matter and location.",
  );

  for (const keyword of ["开庭", "第一法庭", "携带授权委托书", "关联案件", "2026-09-15", "09:30"]) {
    assert(
      searchGlobalRecords(source, keyword, 40).results.some(
        (item) => item.id === "calendar-event-common",
      ),
      `Calendar events should be searchable by ${keyword}.`,
    );
  }
  assert(
    searchGlobalRecords(source, "开庭 第一法庭 2026-09-15", 40).results.some(
      (item) => item.id === "calendar-event-common",
    ),
    "Calendar queries should combine category, location and date across fields.",
  );
  const completedEvent = searchGlobalRecords(source, "历史会议", 40).results.find(
    (item) => item.id === "calendar-event-completed",
  );
  assert(
    completedEvent?.href ===
      "/schedule?date=2026-08-26&kind=event&completed=true&focus=calendar-event-completed" &&
      completedEvent.subtitle.includes("已完成") &&
      completedEvent.matterId === null &&
      completedEvent.matterName === null,
    "Completed standalone events must remain searchable and open with their completion filter enabled.",
  );

  const statusTie = searchGlobalRecords(source, "同分待办", 40);
  assert(
    statusTie.results[0]?.id === "todo-active",
    "Actionable work should win only when text relevance ties.",
  );

  const relevance = searchGlobalRecords(source, "文本优先", 40);
  assert(
    relevance.results[0]?.id === "todo-exact-completed",
    "An exact title match should outrank a weaker active-record match.",
  );

  console.log("Global search core verified:");
  console.log("- all 14 business kinds are covered and internal tables are excluded");
  console.log(
    "- calendar metadata and completed events are searchable with exact date/filter destinations",
  );
  console.log("- exact, multi-term and literal special-character matching works");
  console.log("- text relevance outranks status, with deterministic caps and destinations");
}

function createSource() {
  const base = {
    created_at: "2026-07-01T00:00:00.000Z",
    updated_at: "2026-07-14T00:00:00.000Z",
  };
  const record = (id, values) => ({ ...base, id, ...values });

  return {
    matters: [
      record("matter-linked", {
        name: "关联案件",
        type: "破产",
        case_number: "（2026）沪01破1号",
        status: "进行中",
      }),
      record("matter-common", {
        name: "共同测试词 案件",
        type: "民事案件",
        case_number: "（2026）沪01民初99号",
        status: "进行中",
      }),
      record("matter-exact", {
        name: "合同纠纷案件",
        type: "民事案件",
        case_number: "（2026）沪01民初100号",
        status: "进行中",
      }),
    ],
    todos: [
      record("todo-common", {
        matter_id: "matter-linked",
        title: "共同测试词 待办",
        status: "待处理",
        priority: "中",
      }),
      ...Array.from({ length: 6 }, (_, index) =>
        record(`todo-extra-${index}`, {
          matter_id: "matter-linked",
          title: `共同测试词 额外待办 ${index}`,
          status: "待处理",
          priority: "中",
        }),
      ),
      record("both-terms", {
        matter_id: "matter-linked",
        title: "张三会见",
        next_action: "审查合同",
        status: "待处理",
        priority: "中",
      }),
      record("only-zhang", {
        matter_id: "matter-linked",
        title: "张三回访",
        next_action: "准备材料",
        status: "待处理",
        priority: "中",
      }),
      record("todo-active", {
        title: "同分待办",
        status: "待处理",
        priority: "中",
      }),
      record("todo-completed", {
        title: "同分待办",
        status: "已完成",
        priority: "中",
      }),
      record("todo-exact-completed", {
        title: "文本优先",
        status: "已完成",
        priority: "中",
      }),
      record("todo-weak-active", {
        title: "普通待办",
        next_action: "处理文本优先事项",
        status: "待处理",
        priority: "高",
      }),
    ],
    deadlines: [
      record("deadline-common", {
        matter_id: "matter-linked",
        matter_text: "共同测试词 申报期限",
        due_date: "2026-07-20",
        status: "待处理",
        risk: "中",
      }),
    ],
    documents: [
      record("document-common", {
        matter_id: "matter-linked",
        file_name: "共同测试词 文书.docx",
        document_number: "沪文1号",
        sent: false,
      }),
      record("literal-record", {
        matter_id: "matter-linked",
        file_name: "Literal %_\\ record",
        sent: false,
      }),
    ],
    claims: [
      record("claim-common", {
        matter_id: "matter-linked",
        creditor_name: "共同测试词 债权人",
        claimed_amount: 100,
        status: "待审查",
        risk_level: "中",
      }),
    ],
    assets: [
      record("asset-common", {
        matter_id: "matter-linked",
        asset_name: "共同测试词 房产",
        status: "待核查",
        risk_level: "中",
      }),
    ],
    notices: [
      record("notice-common", {
        matter_id: "matter-linked",
        notice_date: "2026-07-14",
        recipient: "共同测试词 接收人",
        delivery_status: "待发送",
        ai_generated: false,
      }),
    ],
    risks: [
      record("risk-common", {
        matter_id: "matter-linked",
        title: "共同测试词 风险",
        level: "高",
        status: "待评估",
      }),
    ],
    communications: [
      record("communication-common", {
        matter_id: "matter-linked",
        comm_date: "2026-07-14",
        subject: "共同测试词 沟通",
      }),
    ],
    agent_fees: [
      record("agent-fee-common", {
        matter_id: "matter-linked",
        fee_date: "2026-07-14",
        title: "共同测试词 代理费",
        fee: 1000,
      }),
    ],
    expenses: [
      record("expense-common", {
        matter_id: "matter-linked",
        expense_date: "2026-07-14",
        description: "共同测试词 差旅费",
        amount: 50,
        status: "待提交",
        reimbursable: true,
      }),
    ],
    work_logs: [
      record("work-log-common", {
        matter_id: "matter-linked",
        log_date: "2026-07-14",
        content: "共同测试词 工作日志",
        done: false,
        billable: false,
        out_of_scope: false,
      }),
    ],
    case_major_events: [
      record("major-event-common", {
        matter_id: "matter-linked",
        event_date: "2026-07-14",
        event_type: "程序节点",
        title: "共同测试词 重大事项",
        is_major: true,
      }),
    ],
    calendar_events: [
      record("calendar-event-common", {
        matter_id: "matter-linked",
        title: "共同测试词 庭审安排",
        category: "开庭",
        event_date: "2026-09-15",
        event_time: "09:30",
        location: "第一法庭",
        notes: "携带授权委托书",
        important: true,
        completed: false,
      }),
      record("calendar-event-completed", {
        matter_id: null,
        title: "历史会议",
        category: "会议",
        event_date: "2026-08-26",
        event_time: null,
        location: null,
        notes: null,
        important: false,
        completed: true,
      }),
    ],
  };
}

function maxCountByKind(results) {
  const counts = new Map();
  for (const result of results) counts.set(result.kind, (counts.get(result.kind) ?? 0) + 1);
  return Math.max(0, ...counts.values());
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
