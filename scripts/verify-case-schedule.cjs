const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");
let checks = 0;
function check(label, run) {
  run();
  checks++;
  console.log(`PASS ${label}`);
}
async function main() {
  const filename = path.resolve(__dirname, "../src/renderer/services/case-schedule-service.ts");
  const result = await build({
    stdin: {
      contents:
        'export * from "./src/renderer/services/case-schedule-service"; export { VERIFIED_DEADLINE_RULES } from "./src/shared/legal-deadline-catalog"; export { buildLegalDeadlineOverview, buildTimelineItems } from "./src/renderer/services/legal-deadline-service";',
      resolveDir: path.resolve(__dirname, ".."),
      sourcefile: "case-schedule-verification.ts",
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
  });
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled._compile(result.outputFiles[0].text, filename);
  const {
    buildCaseSchedulePlans,
    buildLegalDeadlineOverview,
    buildTimelineItems,
    VERIFIED_DEADLINE_RULES,
  } = compiled.exports;
  const base = { created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
  const matter = (id, patch = {}) => ({
    ...base,
    id,
    name: id,
    type: "民事",
    stage: "民事一审普通程序",
    start_date: "2026-01-06",
    status: "进行中",
    ...patch,
  });
  const rule = (id, patch = {}) => ({
    ...base,
    id,
    case_type: "civil",
    linked_stage_code: id,
    stage_code: id,
    stage_name: id === "civil_first_instance_ordinary" ? "民事一审普通程序" : "后续审理",
    start_trigger: "人民法院立案之日",
    start_trigger_description: null,
    duration_value: 6,
    duration_unit: "month",
    can_extend: true,
    extension_value: 6,
    extension_unit: "month",
    next_stage_codes: '["civil_next"]',
    legal_basis: "民事诉讼法第一百五十二条",
    enabled: true,
    display_order: 0,
    ...VERIFIED_DEADLINE_RULES[id]?.seedSignature,
    ...patch,
  });
  const civil = rule("civil_first_instance_ordinary");
  const criminal = rule("review_prosecution_normal", {
    case_type: "criminal",
    linked_stage_code: "review_prosecution",
    duration_value: 1,
    next_stage_codes: '["public_prosecution","non_prosecution"]',
  });
  const bankruptcy = rule("bankruptcy_reorganization_draft", {
    case_type: "bankruptcy",
    duration_value: 6,
    next_stage_codes: '["bankruptcy_next"]',
  });
  const rules = [
    civil,
    rule("civil_next"),
    criminal,
    bankruptcy,
    rule("bankruptcy_next", { case_type: "bankruptcy" }),
  ];
  const position = (id, caseId = "civil", patch = {}) => ({
    ...base,
    id,
    case_id: caseId,
    case_type: "civil",
    current_stage_code: civil.stage_code,
    deadline_rule_id: civil.id,
    start_date: "2026-01-06",
    deadline_status: "running",
    is_extended: false,
    is_suspended: false,
    ...patch,
  });
  const event = (id, patch = {}) => ({
    ...base,
    id,
    case_id: "civil",
    stage_code: civil.stage_code,
    event_title: "历史阶段已完成",
    event_date: "2025-01-01",
    start_date: "2025-01-01",
    set_as_current: true,
    ...patch,
  });
  const extension = (id, patch = {}) => ({
    ...base,
    id,
    case_id: "civil",
    position_id: "p",
    extended_value: 1,
    extended_unit: "month",
    approval_status: "approved",
    ...patch,
  });
  const adjustment = (sourceKey, patch = {}) => ({
    ...base,
    id: "a",
    matter_id: "civil",
    source_key: sourceKey,
    due_date: null,
    next_stage_date: null,
    next_stage_name: null,
    reason: null,
    completed: false,
    ...patch,
  });
  const measure = (id, patch = {}) => ({
    ...base,
    id,
    case_id: "criminal",
    measure_type: "bail_pending_trial",
    start_date: "2026-01-06",
    end_date: null,
    current: true,
    ...patch,
  });
  const run = (patch = {}) =>
    buildCaseSchedulePlans({
      matters: [matter("civil")],
      rules,
      procedureNodes: [],
      positions: [position("p")],
      events: [],
      suspensions: [],
      extensions: [],
      criminalMeasures: [],
      adjustments: [],
      currentDate: "2026-05-01",
      ...patch,
    });

  check("refreshed holidays recompute automatic plans and preserve manual dates", () => {
    // Synthetic future fixture tests mechanics, not a published holiday prediction.
    const input = {
      positions: [position("p", "civil", { start_date: "2026-07-01" })],
      holidayCalendars: [
        {
          year: 2027,
          papers: ["https://www.gov.cn/fixture.htm"],
          source: "online",
          updatedAt: "2026-09-11T00:00:00Z",
          days: [
            { date: "2027-01-01", name: "测试假期", isOffDay: true },
            { date: "2027-01-02", name: "测试调休", isOffDay: false },
          ],
        },
      ],
    };
    const auto = run(input)[0];
    assert.equal(auto.calculatedDueDate, "2027-01-02");
    assert.equal(auto.dueDate, "2027-01-02");
    assert.equal(auto.nextStageDate, "2027-01-03");
    const manual = run({
      ...input,
      adjustments: [
        adjustment(auto.sourceKey, { due_date: "2027-01-05", next_stage_date: "2027-01-07" }),
      ],
    })[0];
    assert.equal(manual.calculatedDueDate, "2027-01-02");
    assert.equal(manual.dueDate, "2027-01-05");
    assert.equal(manual.nextStageDate, "2027-01-07");
  });

  check("civil criminal bankruptcy deadlines remain separate from next-stage estimates", () => {
    const plans = run({
      matters: [
        matter("civil"),
        matter("criminal", { type: "刑事" }),
        matter("bankruptcy", { type: "破产" }),
      ],
      positions: [
        position("p"),
        position("pc", "criminal", {
          case_type: "criminal",
          current_stage_code: "review_prosecution",
          deadline_rule_id: criminal.id,
        }),
        position("pb", "bankruptcy", {
          case_type: "bankruptcy",
          current_stage_code: bankruptcy.stage_code,
          deadline_rule_id: bankruptcy.id,
        }),
      ],
    });
    assert.equal(plans.length, 3);
    assert.deepEqual(
      plans.map((p) => p.caseType),
      ["civil", "criminal", "bankruptcy"],
    );
    assert.equal(plans[0].dueDate, "2026-07-06");
    assert.equal(plans[0].nextStageDate, "2026-07-07");
    assert.equal(plans[1].dueDate, "2026-02-06");
    assert.equal(plans[1].nextStageOptions.length, 2);
    assert.match(plans[1].nextStageName, /待确认/);
    assert.equal(plans[2].dueDate, "2026-07-06");
    assert.ok(plans[0].sourceUrls.length);
    assert.match(plans[0].calculationNote, /起算依据/);
    assert.match(plans[0].calculationNote, /仅按当前期限届满次日/);
  });
  check("latest position wins and exact ties preserve repository order", () => {
    const plans = run({
      positions: [
        position("old", "civil", { updated_at: "2025-01-01" }),
        position("first"),
        position("second"),
      ],
    });
    assert.equal(plans.length, 1);
    assert.match(plans[0].sourceKey, /^position:first:/);
  });
  check("cross-type or stage-mismatched saved rule is never applied", () => {
    const plan = run({ positions: [position("p", "civil", { deadline_rule_id: criminal.id })] })[0];
    assert.equal(plan.rule.id, civil.id);
    assert.match(plan.issues.join(" "), /不匹配/);
    const unknown = run({
      positions: [
        position("p", "civil", {
          deadline_rule_id: criminal.id,
          current_stage_code: "unknown_stage",
        }),
      ],
    })[0];
    assert.equal(unknown.rule, null);
    assert.equal(unknown.dueDate, null);
  });
  check("multiple unselected procedures do not invent one applicable period", () => {
    const plan = run({
      matters: [matter("criminal", { type: "刑事" })],
      rules: [
        ...rules,
        rule("alternative", {
          case_type: "criminal",
          linked_stage_code: "review_prosecution",
          duration_value: 3,
        }),
      ],
      positions: [
        position("pc", "criminal", {
          case_type: "criminal",
          current_stage_code: "review_prosecution",
          deadline_rule_id: null,
        }),
      ],
    })[0];
    assert.equal(plan.dueDate, null);
    assert.match(plan.issues.join(" "), /多个期限规则/);
  });
  check("missing actual trigger and configurable period stay editable without dates", () => {
    const missing = run({ positions: [position("p", "civil", { start_date: "" })] })[0];
    assert.equal(missing.startDate, null);
    assert.equal(missing.dueDate, null);
    assert.equal(missing.dateOrigin, "missing");
    const configured = run({
      rules: [rule(civil.id, { duration_unit: "configurable", duration_value: null })],
    })[0];
    assert.equal(configured.dueDate, null);
    assert.equal(configured.nextStageDate, null);
  });
  check("case start fallback discloses assumption and unmatched stage does not get a rule", () => {
    const plan = run({ positions: [] })[0];
    assert.equal(plan.dueDate, "2026-07-06");
    assert.match(plan.issues.join(" "), /暂以案件开始日期/);
    const unknown = run({ positions: [], matters: [matter("civil", { stage: "未知阶段" })] });
    assert.equal(unknown.length, 1);
    assert.equal(unknown[0].dueDate, null);
  });
  check(
    "historical current flags and completion titles do not establish current or completed state",
    () => {
      const plans = run({ events: [event("old"), event("other", { stage_code: "civil_next" })] });
      assert.equal(plans.length, 1);
      assert.equal(plans[0].startDate, "2026-01-06");
      assert.equal(plans[0].completed, false);
      const actual = run({
        positions: [position("p", "civil", { start_date: "" })],
        events: [
          event("actual", {
            start_date: "2026-02-06",
            event_date: "2026-03-01",
            set_as_current: false,
          }),
        ],
      })[0];
      assert.equal(actual.startDate, "2026-02-06");
      assert.equal(actual.completed, false);
    },
  );
  check("extensions require explicit approval and current-position linkage", () => {
    assert.equal(run({ extensions: [extension("yes")] })[0].dueDate, "2026-08-06");
    for (const approval_status of [null, "", "pending", "未批准", "不同意", "not approved"]) {
      const plan = run({
        extensions: [extension("no", { approval_status })],
        positions: [position("p", "civil", { is_extended: true })],
      })[0];
      assert.equal(plan.dueDate, "2026-07-06");
      assert.equal(plan.requiresReview, true);
    }
    for (const position_id of ["old", null])
      assert.equal(
        run({ extensions: [extension("old", { position_id })] })[0].dueDate,
        "2026-07-06",
      );
  });
  check("suspension and unverified deductions never predict normal next-stage completion", () => {
    for (const patch of [
      { positions: [position("p", "civil", { is_suspended: true })] },
      { matters: [matter("civil", { status: "暂停" })] },
    ]) {
      const plan = run(patch)[0];
      assert.equal(plan.suspended, true);
      assert.equal(plan.completed, false);
      assert.equal(plan.dueDate, "2026-07-06");
      assert.equal(plan.nextStageDate, null);
    }
    const plan = run({
      suspensions: [
        {
          ...base,
          id: "s",
          case_id: "civil",
          position_id: "p",
          start_date: "2026-02-01",
          end_date: "2026-02-15",
          reason: "鉴定",
        },
      ],
    })[0];
    assert.equal(plan.dueDate, "2026-07-06");
    assert.equal(plan.nextStageDate, null);
    assert.match(plan.issues.join(" "), /是否依法扣除/);
  });
  check("manual date and next-stage overrides preserve the legal estimate", () => {
    const key = run()[0].sourceKey;
    const plan = run({
      adjustments: [
        adjustment(key, {
          due_date: "2026-08-10",
          next_stage_date: "2026-08-15",
          next_stage_name: "庭前会议",
          reason: "法院通知",
        }),
      ],
    })[0];
    assert.equal(plan.calculatedDueDate, "2026-07-06");
    assert.equal(plan.dueDate, "2026-08-10");
    assert.equal(plan.nextStageDate, "2026-08-15");
    assert.equal(plan.nextStageName, "庭前会议");
    assert.equal(plan.dateOrigin, "manual");
    const missing = run({
      positions: [position("p", "civil", { start_date: "" })],
      adjustments: [adjustment(key, { due_date: "2026-09-18" })],
    })[0];
    assert.equal(missing.dueDate, "2026-09-18");
    assert.equal(missing.calculatedDueDate, null);
  });
  check("new stage or position cannot inherit old manual dates or completion", () => {
    const original = run()[0];
    const saved = adjustment(original.sourceKey, { completed: true, due_date: "2026-08-10" });
    assert.equal(run({ adjustments: [saved] })[0].completed, true);
    for (const target of [
      position("new"),
      position("p", "civil", { current_stage_code: "civil_next", deadline_rule_id: "civil_next" }),
    ]) {
      const plan = run({ positions: [target], adjustments: [saved] })[0];
      assert.equal(plan.adjustment, null);
      assert.equal(plan.completed, false);
      assert.notEqual(plan.id, original.id);
    }
  });
  check("closed and archived matters are completed regardless of old adjustment false", () => {
    for (const status of ["已结案", "归档", "archived", "closed"])
      assert.equal(run({ matters: [matter("civil", { status })] })[0].completed, true);
  });
  check("parallel current measures use separate caps and registered end dates", () => {
    const plans = run({
      matters: [matter("criminal", { type: "刑事" })],
      positions: [
        position("pc", "criminal", {
          case_type: "criminal",
          current_stage_code: "review_prosecution",
          deadline_rule_id: criminal.id,
        }),
      ],
      criminalMeasures: [
        measure("bail", { end_date: "2026-10-10" }),
        measure("inactive", { current: false }),
        measure("arrest", { measure_type: "arrest" }),
        measure("missing", { start_date: null }),
      ],
    });
    assert.equal(plans.length, 2);
    const cap = plans.find((p) => p.sourceKind === "measure");
    assert.equal(cap.calculatedDueDate, "2027-01-06");
    assert.equal(cap.dueDate, "2026-10-10");
    assert.equal(cap.dateOrigin, "manual");
    assert.equal(cap.nextStageDate, null);
    assert.ok(cap.sourceUrls.length);
  });
  check("residential six-month cap deduplicates same current procedural obligation", () => {
    const cap = rule("residential_surveillance", {
      case_type: "criminal",
      stage_name: "监视居住期限",
      duration_value: 6,
      next_stage_codes: "[]",
    });
    const plans = run({
      matters: [matter("criminal", { type: "刑事" })],
      rules: [cap],
      positions: [
        position("pm", "criminal", {
          case_type: "criminal",
          current_stage_code: cap.stage_code,
          deadline_rule_id: cap.id,
        }),
      ],
      criminalMeasures: [measure("residence", { measure_type: "residential_surveillance" })],
    });
    assert.equal(plans.length, 1);
    assert.equal(plans[0].sourceKind, "measure");
    assert.equal(plans[0].dueDate, "2026-07-06");
  });
  check("unknown next-stage codes never become visible names", () => {
    const plan = run({ rules: [rule(civil.id, { next_stage_codes: '["unknown_code"]' })] })[0];
    assert.deepEqual(plan.nextStageOptions, []);
    assert.equal(plan.nextStageDate, null);
    assert.doesNotMatch(plan.nextStageName, /unknown_code/);
  });
  check("invalid manual dates never roll into another calendar date", () => {
    const plan = run({
      adjustments: [
        adjustment(run()[0].sourceKey, { due_date: "2026-02-30", next_stage_date: "2026-9-1" }),
      ],
    })[0];
    assert.equal(plan.dueDate, "2026-07-06");
    assert.equal(plan.nextStageDate, "2026-07-07");
    assert.match(plan.issues.join(" "), /手动截止日期无效/);
  });
  check("calendar-month arithmetic is preserved across February and leap years", () => {
    const cap = rule("bail_pending_trial", { case_type: "criminal", duration_value: 12 });
    const plans = run({
      matters: [matter("criminal", { type: "刑事", stage: null })],
      positions: [],
      rules: [cap],
      criminalMeasures: [measure("leap", { start_date: "2024-02-29" })],
    });
    assert.equal(plans[0].dueDate, "2025-02-28");
  });
  check(
    "manual due-only changes update existing next-stage estimate without inventing configurable progression",
    () => {
      const key = run()[0].sourceKey;
      const plan = run({ adjustments: [adjustment(key, { due_date: "2026-08-10" })] })[0];
      assert.equal(plan.calculatedDueDate, "2026-07-06");
      assert.equal(plan.estimatedNextStageDate, "2026-08-11");
      assert.equal(plan.nextStageDate, "2026-08-11");
      const configured = run({
        rules: [rule(civil.id, { duration_unit: "configurable", duration_value: null })],
        adjustments: [adjustment(key, { due_date: "2026-08-10" })],
      })[0];
      assert.equal(configured.dueDate, "2026-08-10");
      assert.equal(configured.nextStageDate, null);
    },
  );
  check("approved months accumulate from original trigger without February month-end drift", () => {
    const summary = rule("civil_first_instance_summary");
    const plan = run({
      rules: [summary],
      positions: [
        position("p", "civil", {
          current_stage_code: summary.stage_code,
          deadline_rule_id: summary.id,
          start_date: "2025-11-30",
        }),
      ],
      extensions: [extension("extra")],
    })[0];
    assert.equal(plan.dueDate, "2026-03-30");
  });
  function legacyViews(plan) {
    const input = {
      matter: matter("civil"),
      rules,
      positions: [position("p")],
      position: position("p"),
      events: [],
      suspensions: [],
      extensions: [],
      suggestions: [],
      criminalMeasures: [],
      currentDate: "2026-05-01",
      currentPlan: plan,
    };
    return {
      overview: buildLegalDeadlineOverview(input),
      current: buildTimelineItems(input).find((item) => item.isCurrent),
    };
  }
  check("current plan manual due date replaces old estimates in overview and timeline", () => {
    const plan = run({
      adjustments: [adjustment(run()[0].sourceKey, { due_date: "2026-08-10" })],
    })[0];
    const { overview, current } = legacyViews(plan);
    assert.equal(overview.calculation.finalDueDate, "2026-08-10");
    assert.equal(overview.calculation.baseDueDate, "2026-07-06");
    assert.equal(current.dueDate, "2026-08-10");
    assert.equal(current.remainingDays, 101);
  });
  check("suspended and completed current plan states agree across overview and timeline", () => {
    for (const [patch, status] of [
      [{ positions: [position("p", "civil", { is_suspended: true })] }, "suspended"],
      [{ matters: [matter("civil", { status: "已结案" })] }, "completed"],
    ]) {
      const { overview, current } = legacyViews(run(patch)[0]);
      assert.equal(overview.calculation.deadlineStatus, status);
      assert.equal(current.status, status);
      assert.equal(overview.calculation.warningLevel, "none");
      assert.equal(current.warningLevel, "none");
    }
  });
  check("an undated current plan clears legacy guessed dates in both views", () => {
    const plan = run({ positions: [position("p", "civil", { start_date: "" })] })[0];
    const { overview, current } = legacyViews(plan);
    assert.equal(overview.calculation.finalDueDate, null);
    assert.equal(overview.calculation.remainingDays, null);
    assert.equal(current.dueDate, null);
    assert.equal(current.startDate, null);
    assert.equal(current.status, "not_started");
  });
  function runSelected(ruleRow, startDate, extras = []) {
    return run({
      matters: [matter("civil", { type: ruleRow.case_type })],
      rules: [ruleRow, ...rules.filter((item) => item.id !== ruleRow.id)],
      positions: [
        position("p", "civil", {
          case_type: ruleRow.case_type,
          current_stage_code: ruleRow.linked_stage_code || ruleRow.stage_code,
          deadline_rule_id: ruleRow.id,
          start_date: startDate,
        }),
      ],
      extensions: extras,
    })[0];
  }
  check("legacy project stage labels retain date estimates or manual planning entry points", () => {
    const civilPlan = run({
      matters: [matter("civil", { stage: "一审普通程序" })],
      positions: [],
    })[0];
    assert.equal(civilPlan.rule.id, civil.id);
    assert.equal(civilPlan.dueDate, "2026-07-06");
    for (const [label, id, dated] of [
      ["通知公告", "bankruptcy_acceptance_publication", true],
      ["债权申报", "bankruptcy_claim_filing", false],
      ["重整计划草案", "bankruptcy_reorganization_draft", true],
    ]) {
      const plans = run({
        matters: [matter("bankruptcy", { type: "破产", stage: label })],
        positions: [],
        rules: [rule(id)],
      });
      assert.equal(plans.length, 1, label);
      assert.equal(plans[0].rule.id, id, label);
      assert.equal(!!plans[0].dueDate, dated, label);
    }
    const broad = run({
      matters: [matter("civil", { stage: "判决/裁定送达" })],
      positions: [],
      rules: [rule("civil_appeal_period_judgment"), rule("civil_appeal_period_ruling")],
    })[0];
    assert.equal(broad.rule, null);
    assert.equal(broad.dueDate, null);
    assert.equal(run({ matters: [matter("civil", { stage: null })], positions: [] }).length, 0);
  });
  check(
    "ordinary criminal trial uses three-month latest period and separately explains two-month target",
    () => {
      const ordinary = rule("criminal_first_instance_public_prosecution");
      const plan = runSelected(ordinary, "2026-01-06");
      assert.equal(plan.dueDate, "2026-04-06");
      assert.match(plan.calculationNote, /2026-03-06/);
      assert.equal(
        runSelected(ordinary, "2026-01-06", [extension("approved", { extended_value: 3 })]).dueDate,
        "2026-07-06",
      );
    },
  );
  check("approved extensions beyond verified total periods require manual confirmation", () => {
    for (const [id, startDate, amount, unit, baseDate, maximum] of [
      ["criminal_summary_procedure", "2026-04-30", 40, "day", "2026-05-20", "2026-06-15"],
      ["civil_small_claim", "2026-01-06", 6, "month", "2026-03-06", "2026-04-06"],
      [
        "criminal_first_instance_public_prosecution",
        "2026-01-06",
        4,
        "month",
        "2026-04-06",
        "2026-07-06",
      ],
    ]) {
      const plan = runSelected(rule(id), startDate, [
        extension("excess", { extended_value: amount, extended_unit: unit }),
      ]);
      assert.equal(plan.dueDate, baseDate, id);
      assert.equal(plan.nextStageDate, null, id);
      assert.ok(
        plan.issues.some((issue) => issue.includes(maximum)),
        id,
      );
    }
  });
  check(
    "customized seeded rule keeps its own trigger and basis without inherited holiday policy",
    () => {
      const custom = rule(civil.id, {
        duration_value: 10,
        duration_unit: "day",
        start_trigger: "业务事件发生日",
        legal_basis: "自定义文书",
        start_trigger_description: "以双方确认的记录为准",
      });
      const plan = runSelected(custom, "2026-04-30");
      assert.equal(plan.dueDate, "2026-05-10");
      assert.equal(plan.legalBasis, "自定义文书");
      assert.match(plan.calculationNote, /业务事件发生日/);
      assert.match(plan.calculationNote, /原始规则核验参考/);
      assert.match(plan.issues.join(" "), /自定义/);
    },
  );
  check(
    "current plans missing from legacy procedure nodes still produce one accurate current item",
    () => {
      for (const kind of ["measure", "bankruptcy"]) {
        const criminalCase = kind === "measure";
        const caseId = criminalCase ? "criminal" : "bankruptcy";
        const caseType = criminalCase ? "criminal" : "bankruptcy";
        const selectedRule = rule(
          criminalCase ? "bail_pending_trial" : "bankruptcy_reorganization_draft",
        );
        const currentPosition = position("missing-node-position", caseId, {
          case_type: caseType,
          current_stage_code: selectedRule.linked_stage_code || selectedRule.stage_code,
          deadline_rule_id: selectedRule.id,
          is_suspended: !criminalCase,
        });
        const input = {
          matters: [matter(caseId, { type: caseType })],
          rules: [selectedRule],
          positions: [currentPosition],
          procedureNodes: [
            {
              ...base,
              id: "legacy-node",
              case_type: caseType,
              stage_code: "legacy_other_stage",
              stage_name: "旧程序节点",
              stage_group: "既有程序",
              order_index: 1,
              node_type: "procedure_node",
              description: null,
              enabled: true,
            },
          ],
          criminalMeasures: criminalCase ? [measure("active-bail")] : [],
        };
        const originalPlans = run(input);
        assert.equal(originalPlans.length, 1, kind);
        assert.equal(originalPlans[0].sourceKind, criminalCase ? "measure" : "stage", kind);
        const plan = run({
          ...input,
          adjustments: [
            adjustment(originalPlans[0].sourceKey, {
              matter_id: caseId,
              due_date: "2026-09-14",
              reason: "已核对实际法律文书",
            }),
          ],
        })[0];
        const items = buildTimelineItems({
          matter: input.matters[0],
          rules: input.rules,
          procedureNodes: input.procedureNodes,
          position: currentPosition,
          currentPlan: plan,
          currentDate: "2026-09-11",
        });
        const current = items.filter((item) => item.isCurrent);
        assert.equal(current.length, 1, kind);
        assert.equal(current[0].stageCode, plan.stageCode, kind);
        assert.equal(current[0].dueDate, "2026-09-14", kind);
        assert.equal(current[0].startDate, plan.startDate, kind);
        assert.equal(current[0].status, criminalCase ? "near_due" : "suspended", kind);
        assert.equal(current[0].legalBasis, plan.legalBasis, kind);
        assert.deepEqual(
          current[0].nextStageCodes,
          plan.nextStageOptions.map((option) => option.code),
          kind,
        );
      }
    },
  );
  check(
    "bankruptcy publication preserves its limit without inventing a claim-filing deadline",
    () => {
      const publication = rule("bankruptcy_acceptance_publication", {
        next_stage_codes: '["bankruptcy_claim_filing"]',
      });
      const filing = rule("bankruptcy_claim_filing");
      const patch = {
        matters: [
          matter("bankruptcy", { type: "破产", stage: "通知公告", start_date: "2026-04-30" }),
        ],
        rules: [publication, filing],
        positions: [
          position("publication", "bankruptcy", {
            case_type: "bankruptcy",
            current_stage_code: publication.stage_code,
            deadline_rule_id: publication.id,
            start_date: "2026-04-30",
          }),
        ],
      };
      const automatic = run(patch)[0];
      assert.equal(automatic.calculatedDueDate, "2026-05-25");
      assert.equal(automatic.dueDate, "2026-05-25");
      assert.deepEqual(automatic.nextStageOptions, [
        { code: filing.stage_code, name: "债权申报阶段" },
      ]);
      assert.equal(automatic.nextStageName, "债权申报阶段（待确认）");
      assert.equal(automatic.estimatedNextStageDate, null);
      assert.equal(automatic.nextStageDate, null);
      assert.equal(automatic.adjustmentBase.estimatedNextStageDate, null);
      assert.match(automatic.calculationNote, /实际公告日期.*法院指定期限/);
      assert.equal(filing.stage_name, "债权申报截止");
      const dueOnly = run({
        ...patch,
        adjustments: [
          adjustment(automatic.sourceKey, { matter_id: "bankruptcy", due_date: "2026-05-28" }),
        ],
      })[0];
      assert.equal(dueOnly.dueDate, "2026-05-28");
      assert.equal(dueOnly.calculatedDueDate, "2026-05-25");
      assert.equal(dueOnly.nextStageDate, null);
      const manual = run({
        ...patch,
        adjustments: [
          adjustment(automatic.sourceKey, {
            matter_id: "bankruptcy",
            next_stage_date: "2026-05-15",
            reason: "按实际公告安排申报",
          }),
        ],
      })[0];
      assert.equal(manual.nextStageDate, "2026-05-15");
      assert.equal(manual.estimatedNextStageDate, null);
      assert.equal(manual.dueDate, "2026-05-25");
      assert.equal(manual.nextStageName, "债权申报阶段（待确认）");
      const currentFiling = run({
        ...patch,
        matters: [
          matter("bankruptcy", { type: "破产", stage: "债权申报", start_date: "2026-05-15" }),
        ],
        positions: [
          position("filing", "bankruptcy", {
            case_type: "bankruptcy",
            current_stage_code: filing.stage_code,
            deadline_rule_id: filing.id,
            start_date: "2026-05-15",
          }),
        ],
      })[0];
      assert.equal(currentFiling.stageName, "债权申报截止");
      assert.equal(currentFiling.calculatedDueDate, null);
      assert.equal(currentFiling.dueDate, null);
      // Other bankruptcy edges keep their existing generic planning behavior.
      const other = rule("bankruptcy_acceptance_service", {
        next_stage_codes: '["bankruptcy_acceptance_publication"]',
      });
      const otherPlan = run({
        ...patch,
        rules: [other, publication, filing],
        positions: [
          position("service", "bankruptcy", {
            case_type: "bankruptcy",
            current_stage_code: other.stage_code,
            deadline_rule_id: other.id,
            start_date: "2026-04-30",
          }),
        ],
      })[0];
      assert.ok(otherPlan.estimatedNextStageDate);
    },
  );
  check("calculation never mutates input arrays or stored rows", () => {
    const input = {
      matters: [matter("civil")],
      positions: [position("p")],
      rules,
      events: [event("e")],
    };
    const before = JSON.stringify(input);
    run(input);
    assert.equal(JSON.stringify(input), before);
  });
  console.log(`CASE_SCHEDULE_PASS=1 checks=${checks}`);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
