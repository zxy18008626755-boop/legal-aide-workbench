const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
let checks = 0;
function check(label, run) {
  run();
  checks += 1;
  console.log(`PASS ${label}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  const bundle = await build({
    stdin: {
      contents:
        'export { buildHomeActionDesk, HOME_ACTION_LIMITS } from "./src/lib/home-action-desk"; export { buildScheduleEntries, isScheduleDate } from "./src/renderer/services/work-schedule-service"; export { isDeadlineAttention, selectDeadlineAttention } from "./src/renderer/services/deadline-attention-service";',
      resolveDir: root,
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
  });
  const compiled = new Module(__filename, module);
  compiled.filename = __filename;
  compiled.paths = module.paths;
  compiled._compile(bundle.outputFiles[0].text, __filename);
  const {
    buildHomeActionDesk,
    HOME_ACTION_LIMITS,
    buildScheduleEntries,
    isDeadlineAttention,
    selectDeadlineAttention,
  } = compiled.exports;
  const validateSearch = loadScheduleSearchValidator(compiled.exports.isScheduleDate);
  check(
    "actual attention route validation fixes kind and excludes completed while preserving exact focus",
    () => {
      const search = validateSearch({
        view: "attention",
        kind: "todo",
        completed: true,
        plan: "plan +&/?",
        focus: "event +&",
        date: "2027-01-05",
        matter: "matter",
        q: "期限",
      });
      assert.equal(search.view, "attention");
      assert.equal(search.kind, "deadline");
      assert.equal(search.completed, undefined);
      assert.equal(search.plan, "plan +&/?");
      assert.equal(search.focus, "event +&");
      assert.equal(search.date, "2027-01-05");
      assert.equal(search.matter, "matter");
      assert.equal(search.q, "期限");
      const legacy = validateSearch({
        view: "overdue",
        kind: "todo",
        completed: true,
        date: "2026-02-30",
      });
      assert.equal(legacy.view, "overdue");
      assert.equal(legacy.kind, "todo");
      assert.equal(legacy.completed, true);
      assert.equal(legacy.date, undefined);
    },
  );
  const today = "2026-12-29";
  const deadline = (id, date, patch = {}) => ({
    id,
    matter_id: "matter",
    matter_text: `手动 ${id}`,
    due_date: date,
    status: "待处理",
    confirmed: false,
    pinned_to_home: false,
    updated_at: "2026-12-20T08:00:00.000Z",
    ...patch,
  });
  const plan = (id, dueDate, patch = {}) => ({
    id,
    matterId: "matter",
    matterName: "测试案件",
    stageName: `阶段 ${id}`,
    caseType: "civil",
    dueDate,
    nextStageDate: null,
    nextStageName: "二审",
    startDate: "2026-11-01",
    legalBasis: "",
    adjustment: null,
    issues: [],
    requiresReview: true,
    completed: false,
    suspended: false,
    dateOrigin: "law",
    ...patch,
  });
  const claim = (id, date, patch = {}) => ({
    id,
    matter_id: "matter",
    creditor_name: `债权人 ${id}`,
    review_due_date: date,
    status: "待审查",
    ...patch,
  });
  const notice = (id, date) => ({
    id,
    matter_id: "matter",
    recipient: `收件人 ${id}`,
    deadline_date: date,
    notice_type: "通知",
    delivery_status: "待跟进",
  });
  const matters = [{ id: "matter", name: "测试案件" }];
  const empty = { matters, todos: [], deadlines: [], risks: [], today };
  const makeEntries = (input) =>
    buildScheduleEntries({ matters, todos: [], deadlines: [], ...input });
  const directEntry = (id, date, patch = {}) => ({
    id: `case:${id}:due`,
    recordId: id,
    title: id,
    kind: "deadline",
    date,
    matterId: "matter",
    matterName: "测试案件",
    responsible: null,
    completed: false,
    status: "规则估算",
    priority: null,
    confirmed: null,
    detail: null,
    to: "/schedule",
    search: { plan: id, ...(date ? { date } : {}) },
    planId: id,
    estimated: true,
    ...patch,
  });

  check(
    "one strict criterion includes overdue, today, day 7 and future pins across year boundaries",
    () => {
      const candidate = { kind: "deadline", completed: false, date: "2020-01-01" };
      for (const date of ["2020-01-01", today, "2027-01-05"])
        assert.equal(isDeadlineAttention({ ...candidate, date }, today), true);
      assert.equal(isDeadlineAttention({ ...candidate, date: "2027-01-06" }, today), false);
      assert.equal(
        isDeadlineAttention({ ...candidate, date: "2027-04-01", pinnedToHome: true }, today),
        true,
      );
      for (const date of ["2026-12-29T12:00:00Z", "2026-02-30", "2026-2-03", "", "0000-01-01"]) {
        assert.equal(isDeadlineAttention({ ...candidate, date, pinnedToHome: true }, today), false);
      }
      assert.equal(isDeadlineAttention(candidate, "invalid"), false);
      assert.equal(isDeadlineAttention({ ...candidate, date: "0099-01-05" }, "0098-12-29"), true);
    },
  );

  check("completed, suspended, forecasts and non-deadline sources never enter attention", () => {
    const candidate = directEntry("excluded", "2026-12-01");
    for (const patch of [
      { completed: true },
      { suspended: true },
      { category: "阶段预计" },
      { kind: "todo" },
      { kind: "event" },
      { kind: "follow-up" },
    ]) {
      assert.equal(
        isDeadlineAttention({ ...candidate, pinnedToHome: true, ...patch }, today),
        false,
      );
    }
    assert.equal(isDeadlineAttention({ ...candidate, date: null }, today), true);
    assert.equal(
      isDeadlineAttention(
        { ...candidate, date: null, planId: undefined, pinnedToHome: true },
        today,
      ),
      false,
    );
    assert.equal(isDeadlineAttention({ ...candidate, date: "invalid" }, today), false);
  });

  check(
    "home and selector use identical date arithmetic even for four-digit years below 100",
    () => {
      const earlyToday = "0098-12-29";
      const raw = [deadline("early-manual", "0099-01-05")];
      const scheduleEntries = makeEntries({
        deadlines: raw,
        casePlans: [plan("early-case", "0099-01-05")],
      });
      const result = buildHomeActionDesk({
        ...empty,
        today: earlyToday,
        deadlines: raw,
        scheduleEntries,
      });
      assert.equal(result.summary.deadlineAttention, 2);
      assert.equal(
        result.summary.deadlineAttention,
        selectDeadlineAttention(scheduleEntries, earlyToday).length,
      );
      assert(result.deadlines.every((item) => item.reason === "7 日内到期"));
    },
  );
  check("an open deadline is actionable on its reminder date without changing its due date", () => {
    const dueDate = "2027-01-20";
    const raw = [deadline("custom-reminder", dueDate, { remind_date: today })];
    const scheduleEntries = makeEntries({ deadlines: raw });
    const [reminder, due] = scheduleEntries;
    assert.equal(reminder.id, "deadline:custom-reminder:reminder");
    assert.equal(reminder.date, today);
    assert.equal(reminder.category, "期限提醒");
    assert.equal(reminder.reminderForDate, dueDate);
    assert.deepEqual(reminder.search, { focus: "custom-reminder" });
    assert.equal(reminder.to, "/deadlines");
    assert.equal(due.id, "deadline:custom-reminder:due");
    assert.equal(due.date, dueDate);

    const before = "2026-12-28";
    assert.deepEqual(selectDeadlineAttention(scheduleEntries, before), []);
    assert.equal(
      buildHomeActionDesk({ ...empty, today: before, deadlines: raw, scheduleEntries }).summary
        .deadlineAttention,
      0,
    );
    for (const currentDate of [today, "2026-12-30", "2027-01-15"]) {
      assert.deepEqual(selectDeadlineAttention(scheduleEntries, currentDate), [due]);
      const result = buildHomeActionDesk({
        ...empty,
        today: currentDate,
        deadlines: raw,
        scheduleEntries,
      });
      assert.equal(result.summary.deadlineAttention, 1);
      assert.equal(result.deadlines[0].reason, "提醒日期已到");
      assert.equal(result.deadlines[0].date, dueDate);
      assert.equal(result.deadlines[0].href, "/deadlines?focus=custom-reminder");
    }
    const onDeadline = buildHomeActionDesk({
      ...empty,
      today: dueDate,
      deadlines: raw,
      scheduleEntries,
    });
    assert.equal(onDeadline.deadlines[0].reason, "今日到期");
    const afterDeadline = buildHomeActionDesk({
      ...empty,
      today: "2027-01-21",
      deadlines: raw,
      scheduleEntries,
    });
    assert.equal(afterDeadline.deadlines[0].reason, "已逾期 1 天");
  });

  check("aligned, invalid and completed reminders do not add calendar rows", () => {
    const dueDate = "2027-01-20";
    const raw = [
      deadline("aligned-reminder", dueDate, { remind_date: dueDate }),
      deadline("invalid-reminder", dueDate, { remind_date: "2026-02-30" }),
      deadline("finished-reminder", dueDate, { remind_date: today, status: "已完成" }),
      deadline("bad-due", "invalid", { remind_date: today }),
    ];
    const scheduleEntries = makeEntries({ deadlines: raw });
    assert.equal(scheduleEntries.length, raw.length);
    assert(scheduleEntries.every((entry) => !entry.reminderForDate));
    assert.deepEqual(selectDeadlineAttention(scheduleEntries, today), []);
    assert.equal(
      buildHomeActionDesk({ ...empty, deadlines: raw, scheduleEntries }).summary.deadlineAttention,
      0,
    );
  });

  const deadlines = [
    deadline("shared", "2027-01-02"),
    deadline("pinned-future", "2027-03-01", { pinned_to_home: true }),
    deadline("timestamp", "2026-12-20T12:00:00Z", { pinned_to_home: true }),
    deadline("done", "2026-12-01", { status: "已完成", pinned_to_home: true }),
  ];
  const casePlans = [
    plan("shared", "2026-12-20", { nextStageDate: "2026-12-21" }),
    plan("day-7", "2027-01-05"),
    plan("day-8", "2027-01-06"),
    plan("manual", today, { dateOrigin: "manual" }),
    plan("undated", null, { dateOrigin: "missing" }),
    plan("suspended", "2026-12-01", { suspended: true }),
    plan("completed", "2026-12-01", { completed: true }),
  ];
  const entries = makeEntries({
    deadlines,
    casePlans,
    claims: [claim("shared", today), claim("claim-completed", "2026-12-01", { status: "已确认" })],
    notices: [notice("shared", "2026-12-30"), notice("notice-invalid", "invalid")],
  });
  const duplicateEntries = [...entries, entries.find((entry) => entry.id === "case:shared:due")];
  const attention = selectDeadlineAttention(duplicateEntries, today);
  const model = buildHomeActionDesk({ ...empty, deadlines, scheduleEntries: duplicateEntries });

  check(
    "manual, case, claim and notice deadlines share eligibility without colliding record IDs",
    () => {
      for (const id of [
        "deadline:shared:due",
        "case:shared:due",
        "claim:shared:review",
        "notice:shared:deadline",
      ]) {
        assert(
          attention.some((entry) => entry.id === id),
          id,
        );
      }
      assert.equal(attention.length, 8);
      assert.equal(attention.filter((entry) => entry.id === "case:shared:due").length, 1);
      assert.equal(attention[0].id, "deadline:pinned-future:due");
      assert.equal(attention.at(-1).id, "case:undated:due");
      assert.equal(
        entries.find((entry) => entry.id === "deadline:pinned-future:due").pinnedToHome,
        true,
      );
      assert.equal(model.summary.deadlineAttention, attention.length);
      assert.equal(model.deadlines.length, HOME_ACTION_LIMITS.deadlines);
      assert.deepEqual(
        model.deadlines.map((item) => item.id),
        ["pinned-future", "case:shared:due"],
      );
      assert.equal(model.deadlines[0].href, "/deadlines?focus=pinned-future");
    },
  );

  check(
    "estimated overdue wording and origin remain distinct from recorded manual adjustments",
    () => {
      const estimated = model.deadlines[1];
      assert.equal(estimated.reason, "已过估算期限 9 天");
      assert.equal(estimated.estimated, true);
      assert.equal(estimated.dateOriginLabel, "规则估算");
      assert.equal(estimated.sourceLabel, "案件期限");
      assert.equal(estimated.href, "/schedule?plan=shared&date=2026-12-20");
      const manualEntries = makeEntries({
        casePlans: [plan("manual-adjusted", "2026-12-28", { dateOrigin: "manual" })],
      });
      const manualItem = buildHomeActionDesk({ ...empty, scheduleEntries: manualEntries })
        .deadlines[0];
      assert.equal(manualItem.estimated, false);
      assert.equal(manualItem.reason, "已逾期 1 天");
      assert.equal(manualItem.dateOriginLabel, "人工调整");
      assert.equal(manualItem.sourceLabel, "案件期限");
      const upcoming = buildHomeActionDesk({
        ...empty,
        scheduleEntries: makeEntries({ casePlans: [plan("upcoming", "2027-01-01")] }),
      }).deadlines[0];
      assert.equal(upcoming.estimated, true);
      assert.equal(upcoming.reason, "7 日内到期");
    },
  );

  check(
    "undated plans are attention needing confirmation, ordered after dated urgent entries",
    () => {
      const subset = [directEntry("missing", null), directEntry("today", today)];
      const result = buildHomeActionDesk({ ...empty, scheduleEntries: subset });
      assert.deepEqual(
        result.deadlines.map((item) => item.id),
        ["case:today:due", "case:missing:due"],
      );
      assert.equal(result.deadlines[1].date, null);
      assert.equal(result.deadlines[1].reasonCode, "deadline_unconfirmed");
      assert.equal(result.deadlines[1].reason, "期限待确认");
      assert.equal(result.deadlines[1].href, "/schedule?plan=missing");
      assert(!result.deadlines[1].reason.includes("逾期"));
    },
  );

  check("each new source preserves the complete original destination and encoded search", () => {
    const special = directEntry("plan +&/?", today, {
      search: { plan: "plan +&/?", date: today, matterId: "matter +&" },
    });
    const item = buildHomeActionDesk({ ...empty, scheduleEntries: [special] }).deadlines[0];
    assert.equal(
      item.href,
      "/schedule?plan=plan%20%2B%26%2F%3F&date=2026-12-29&matterId=matter%20%2B%26",
    );
    for (const [to, entry, source] of [
      ["/claims", entries.find((value) => value.id === "claim:shared:review"), "债权审查"],
      ["/notices", entries.find((value) => value.id === "notice:shared:deadline"), "通知期限"],
    ]) {
      const candidate = buildHomeActionDesk({ ...empty, scheduleEntries: [entry] }).deadlines[0];
      assert.equal(candidate.href, `${to}?focus=shared`);
      assert.equal(candidate.sourceLabel, source);
    }
  });

  check(
    "manual pins preserve priority, legacy IDs, date/update ordering and no duplicate copy",
    () => {
      const raw = [
        deadline("pin-old", "2027-02-01", {
          pinned_to_home: true,
          updated_at: "2026-12-01T00:00:00Z",
        }),
        deadline("pin-new", "2027-02-01", {
          pinned_to_home: true,
          updated_at: "2026-12-02T00:00:00Z",
        }),
        deadline("automatic", "2026-12-01"),
      ];
      const scheduleEntries = makeEntries({ deadlines: raw });
      const result = buildHomeActionDesk({
        ...empty,
        deadlines: raw,
        scheduleEntries: [...scheduleEntries, scheduleEntries[0]],
      });
      assert.deepEqual(
        result.deadlines.map((item) => item.id),
        ["pin-new", "pin-old"],
      );
      assert.equal(result.summary.deadlineAttention, 3);
      assert.equal(
        result.summary.deadlineAttention,
        selectDeadlineAttention(scheduleEntries, today).length,
      );
      assert.equal(result.deadlines[0].reason, "手动置顶");
    },
  );

  check(
    "manual timestamps are excluded identically from home summary and full attention list",
    () => {
      const raw = [deadline("invalid-timestamp", `${today}T12:00:00Z`, { pinned_to_home: true })];
      const scheduleEntries = makeEntries({ deadlines: raw });
      assert.equal(
        buildHomeActionDesk({ ...empty, deadlines: raw, scheduleEntries }).summary
          .deadlineAttention,
        0,
      );
      assert.equal(selectDeadlineAttention(scheduleEntries, today).length, 0);
    },
  );

  check("todo and risk selection and 4/2/2 preview caps remain unchanged", () => {
    const todos = Array.from({ length: 5 }, (_, index) => ({
      id: `todo-${index}`,
      matter_id: "matter",
      title: `待办 ${index}`,
      priority: "高",
      due_date: "2026-12-28",
      status: "待处理",
      updated_at: "2026-12-01T00:00:00Z",
    }));
    const risks = Array.from({ length: 3 }, (_, index) => ({
      id: `risk-${index}`,
      matter_id: "matter",
      title: `风险 ${index}`,
      level: "高",
      status: "跟踪中",
      updated_at: "2026-12-01T00:00:00Z",
    }));
    const result = buildHomeActionDesk({
      ...empty,
      todos,
      risks,
      deadlines,
      scheduleEntries: entries,
    });
    assert.equal(result.todos.length, 4);
    assert.equal(result.deadlines.length, 2);
    assert.equal(result.risks.length, 2);
    assert.equal(result.summary.overdueTodos, 5);
    assert.equal(result.summary.unresolvedHighRisks, 3);
    assert.equal(result.summary.deadlineAttention, 8);
  });
  console.log(`Deadline attention verified: ${checks} checks passed.`);
}

function loadScheduleSearchValidator(isScheduleDate) {
  const filename = path.join(root, "src/routes/_authenticated/schedule.tsx");
  const source = ts.createSourceFile(
    filename,
    fs.readFileSync(filename, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let initializer;
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === "validateSearch")
      initializer = node.initializer;
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert(initializer, "Actual schedule route validator is missing");
  const javascript = ts.transpileModule(`module.exports = ${initializer.getText(source)};`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context = { module: { exports: null }, isScheduleDate };
  vm.runInNewContext(javascript, context, { filename, timeout: 1000 });
  return context.module.exports;
}
