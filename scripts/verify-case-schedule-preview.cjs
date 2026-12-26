const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { DatabaseSync } = require("node:sqlite");
const { build } = require("esbuild");
const root = path.resolve(__dirname, "..");
let checks = 0;
function check(label, run) {
  run();
  checks++;
  console.log("PASS " + label);
}
async function load(relative) {
  const filename = path.join(root, relative);
  const result = await build({
    entryPoints: [filename],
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
  return compiled.exports;
}
const stamps = { created_at: "2026-01-06T00:00:00Z", updated_at: "2026-01-06T00:00:00Z" };
const basePlan = (patch = {}) => ({
  id: "matter:stage:civil",
  sourceKey: "stage:civil",
  sourceKind: "stage",
  matterId: "matter",
  matterName: "测试案件",
  caseType: "civil",
  stageCode: "civil",
  stageName: "普通程序",
  rule: null,
  startDate: "2026-01-06",
  calculatedDueDate: "2026-07-06",
  dueDate: "2026-07-06",
  estimatedNextStageDate: "2026-07-07",
  nextStageDate: "2026-07-07",
  nextStageName: "原默认程序（待确认）",
  nextStageOptions: [{ code: "next", name: "原默认程序" }],
  legalBasis: "原始核验依据",
  sourceUrls: ["https://example.invalid/original-source"],
  calculationNote: "原始估算说明",
  issues: [],
  dateOrigin: "law",
  requiresReview: false,
  completed: false,
  suspended: false,
  adjustment: null,
  ...patch,
});
const emptyDraft = (patch = {}) => ({
  due_date: "",
  next_stage_date: "",
  next_stage_name: "",
  reason: "",
  completed: false,
  ...patch,
});
const row = (plan, patch = {}) => ({
  id: "adjustment",
  matter_id: plan.matterId,
  source_key: plan.sourceKey,
  due_date: null,
  next_stage_date: null,
  next_stage_name: null,
  reason: null,
  completed: false,
  ...stamps,
  ...patch,
});
async function main() {
  const { applyCaseScheduleAdjustment: apply, previewCaseScheduleAdjustment: preview } = await load(
    "src/renderer/services/case-schedule-preview.ts",
  );
  check("unadjusted baseline is retained without mutating inputs or legal computation", () => {
    const base = basePlan();
    const before = JSON.stringify(base);
    const result = apply(base, null);
    assert.ok(result.adjustmentBase);
    assert.equal(result.adjustment, null);
    assert.equal(result.calculatedDueDate, base.calculatedDueDate);
    const changed = preview(result, emptyDraft({ due_date: "2026-08-10" }));
    assert.equal(changed.plan.dueDate, "2026-08-10");
    assert.equal(changed.plan.calculatedDueDate, "2026-07-06");
    assert.equal(changed.plan.legalBasis, base.legalBasis);
    assert.deepEqual(changed.plan.sourceUrls, base.sourceUrls);
    assert.equal(JSON.stringify(base), before);
    assert.equal(changed.plan.adjustmentBase.dueDate, "2026-07-06");
  });
  check("manual deadline moves eligible automatic next day in the same preview", () => {
    const result = preview(basePlan(), emptyDraft({ due_date: "2026-08-10" }));
    assert.equal(result.available, true);
    assert.equal(result.valid, true);
    assert.equal(result.plan.nextStageDate, "2026-08-11");
    assert.equal(result.automaticNextStageDate, "2026-08-11");
    assert.equal(result.dueDateSourceLabel, "手工指定");
    assert.equal(result.nextStageDateSourceLabel, "随期限联动");
    assert.ok(
      result.changes.some((text) => text.includes("2026-07-06") && text.includes("2026-08-10")),
    );
  });
  check(
    "manual next date stays fixed while eligible automatic reference follows the deadline",
    () => {
      const base = basePlan();
      const result = preview(
        base,
        emptyDraft({
          due_date: "2026-08-10",
          next_stage_date: "2026-08-20",
          next_stage_name: "人工庭前会议",
        }),
      );
      assert.equal(result.plan.nextStageDate, "2026-08-20");
      assert.equal(result.plan.estimatedNextStageDate, "2026-08-11");
      assert.equal(result.plan.nextStageName, "人工庭前会议");
      assert.equal(result.automaticNextStageName, base.nextStageName);
      assert.equal(result.nextStageDateSourceLabel, "手工指定预计日期");
      assert.equal(result.nextStageNameSourceLabel, "手工填写");
    },
  );
  check("clearing overrides restores original deadline, next date and default name", () => {
    const base = basePlan();
    const saved = apply(
      base,
      row(base, {
        due_date: "2026-08-10",
        next_stage_date: "2026-08-20",
        next_stage_name: "旧人工阶段",
        completed: true,
      }),
    );
    const result = preview(saved, emptyDraft());
    assert.equal(result.plan.dueDate, "2026-07-06");
    assert.equal(result.plan.nextStageDate, "2026-07-07");
    assert.equal(result.plan.nextStageName, base.nextStageName);
    assert.equal(result.automaticNextStageName, base.nextStageName);
    assert.notEqual(result.automaticNextStageName, saved.nextStageName);
    assert.equal(result.plan.completed, false);
    assert.equal(result.dueDateSourceLabel, "规则估算");
    assert.ok(result.changes.some((text) => text.includes("恢复原默认名称")));
    assert.equal(apply(saved, null).nextStageName, base.nextStageName);
  });
  check("missing triggers and configurable schedules do not gain automatic progression", () => {
    for (const patch of [
      { startDate: null, calculatedDueDate: null, dueDate: null, dateOrigin: "missing" },
      {
        calculatedDueDate: null,
        dueDate: null,
        dateOrigin: "missing",
        rule: { duration_unit: "configurable" },
      },
    ]) {
      const base = basePlan({ ...patch, estimatedNextStageDate: null, nextStageDate: null });
      const result = preview(base, emptyDraft({ due_date: "2026-08-10" }));
      assert.equal(result.plan.dueDate, "2026-08-10");
      assert.equal(result.plan.calculatedDueDate, null);
      assert.equal(result.plan.nextStageDate, null);
      assert.equal(result.nextStageDateSourceLabel, "待安排");
      const explicit = preview(base, emptyDraft({ next_stage_date: "2026-08-20" }));
      assert.equal(explicit.plan.nextStageDate, "2026-08-20");
      assert.equal(explicit.plan.estimatedNextStageDate, null);
    }
  });
  check(
    "suspension and withheld progression remain withheld except for explicit user dates",
    () => {
      for (const suspended of [true, false]) {
        const base = basePlan({
          suspended,
          estimatedNextStageDate: null,
          nextStageDate: null,
          issues: ["原始程序限制"],
          requiresReview: true,
        });
        const result = preview(base, emptyDraft({ due_date: "2026-08-10" }));
        assert.equal(result.plan.nextStageDate, null);
        assert.equal(result.plan.suspended, suspended);
        assert.equal(
          preview(base, emptyDraft({ next_stage_date: "2026-08-20" })).plan.nextStageDate,
          "2026-08-20",
        );
      }
    },
  );
  check(
    "clearing a criminal-measure override restores its registered end rather than the legal cap",
    () => {
      const base = basePlan({
        sourceKind: "measure",
        caseType: "criminal",
        stageCode: "bail_pending_trial",
        calculatedDueDate: "2027-01-06",
        dueDate: "2026-10-10",
        dateOrigin: "manual",
        estimatedNextStageDate: null,
        nextStageDate: null,
        nextStageName: "核查解除或变更强制措施",
      });
      const saved = apply(base, row(base, { due_date: "2026-11-10" }));
      const result = preview(saved, emptyDraft());
      assert.equal(result.plan.dueDate, "2026-10-10");
      assert.equal(result.plan.calculatedDueDate, "2027-01-06");
      assert.equal(result.plan.nextStageDate, null);
      assert.equal(result.dueDateSourceLabel, "已登记日期");
      assert.ok(result.changes.includes("清空手工期限，恢复已登记日期。"));
    },
  );
  check("registered-event baseline preserves existing next date on reason-only changes", () => {
    // The shared type permits this source; the current builder does not yet emit it.
    const base = basePlan({
      sourceKind: "registered-event",
      calculatedDueDate: null,
      dueDate: "2026-08-10",
      dateOrigin: "manual",
      estimatedNextStageDate: null,
      nextStageDate: "2026-08-20",
      nextStageName: "已登记复核会议",
    });
    const result = preview(base, emptyDraft({ reason: "补充备注" }));
    assert.equal(result.plan.dueDate, "2026-08-10");
    assert.equal(result.plan.nextStageDate, "2026-08-20");
    assert.equal(result.nextStageDateSourceLabel, "已登记日期");
    assert.equal(result.dueDateSourceLabel, "已登记日期");
    assert.deepEqual(result.changes, ["调整说明已更新。"]);
  });
  check("original completion cannot be undone by clearing only a manual completion flag", () => {
    const base = basePlan({ completed: true });
    const saved = apply(base, row(base, { completed: true }));
    const result = preview(saved, emptyDraft({ completed: false }));
    assert.equal(result.plan.completed, true);
    assert.ok(result.changes.some((text) => text.includes("案件原状态已完成")));
  });
  check(
    "overflow clears only automatic next reference and restoring still recovers its baseline",
    () => {
      const base = basePlan();
      const saved = apply(base, row(base, { due_date: "9999-12-31" }));
      assert.equal(saved.estimatedNextStageDate, null);
      assert.equal(saved.nextStageDate, null);
      const restored = preview(saved, emptyDraft());
      assert.equal(restored.plan.nextStageDate, "2026-07-07");
    },
  );
  check("invalid inputs are visibly invalid and cannot alter the legal calculation", () => {
    const base = basePlan();
    for (const draft of [
      emptyDraft({ due_date: "2026-02-30" }),
      emptyDraft({ next_stage_date: "2026-9-1" }),
      emptyDraft({ due_date: " 2026-08-10" }),
      emptyDraft({ next_stage_name: "字".repeat(201) }),
      emptyDraft({ reason: "字".repeat(4001) }),
    ]) {
      const result = preview(base, draft);
      assert.equal(result.available, true);
      assert.equal(result.valid, false);
      assert.ok(result.errors.length);
      assert.equal(result.plan.calculatedDueDate, base.calculatedDueDate);
    }
  });
  check("legacy adjusted plans without snapshots are unavailable rather than guessed", () => {
    const legacy = basePlan({
      dueDate: "2026-10-10",
      nextStageName: "已覆盖名称",
      dateOrigin: "manual",
    });
    legacy.adjustment = row(legacy, { due_date: "2026-10-10", next_stage_name: "已覆盖名称" });
    const result = preview(legacy, emptyDraft());
    assert.equal(result.available, false);
    assert.equal(result.valid, false);
    assert.equal(result.plan, legacy);
    assert.equal(result.automaticNextStageName, null);
    assert.match(result.errors.join(""), /原始值/);
    assert.throws(() => apply(legacy, null), /无法准确预览/);
  });
  check("snapshot survives serialization and old adjustment warnings do not accumulate", () => {
    const base = basePlan();
    const saved = apply(
      base,
      row(base, { due_date: "2025-01-01", next_stage_name: "旧名称", reason: "旧说明" }),
    );
    assert.ok(saved.issues.some((text) => text.includes("早于")));
    const result = preview(
      JSON.parse(JSON.stringify(saved)),
      emptyDraft({ due_date: "2026-08-10", reason: "新说明" }),
    );
    assert.ok(!result.plan.issues.some((text) => text.includes("早于")));
    assert.ok(!result.plan.calculationNote.includes("旧说明"));
    assert.equal(result.automaticNextStageName, base.nextStageName);
    assert.throws(() => apply(base, row(base, { source_key: "other-stage" })), /不匹配/);
  });
  const { buildCaseSchedulePlans } = await load("src/renderer/services/case-schedule-service.ts");
  check("preview equals saved engine output using real migrated rule data", () => {
    const db = new DatabaseSync(":memory:");
    for (const name of fs
      .readdirSync(path.join(root, "migrations"))
      .filter((name) => /^\d+.*\.sql$/.test(name))
      .sort())
      db.exec(fs.readFileSync(path.join(root, "migrations", name), "utf8"));
    const rules = db
      .prepare("SELECT * FROM deadline_rules")
      .all()
      .map((rule) => ({
        ...rule,
        enabled: !!rule.enabled,
        can_extend: !!rule.can_extend,
        can_suspend: !!rule.can_suspend,
        can_deduct: !!rule.can_deduct,
        restart_deadline_after_completed: !!rule.restart_deadline_after_completed,
      }));
    const seed = rules.find((rule) => rule.id === "civil_first_instance_ordinary");
    const input = {
      matters: [
        {
          id: "matter",
          name: "真实规则预览",
          type: "民事案件",
          stage: "一审普通程序",
          start_date: "2026-01-06",
          status: "进行中",
          ...stamps,
        },
      ],
      rules,
      procedureNodes: [],
      positions: [
        {
          id: "p",
          case_id: "matter",
          case_type: "civil",
          current_stage_code: seed.stage_code,
          deadline_rule_id: seed.id,
          start_date: "2026-01-06",
          is_extended: false,
          is_suspended: false,
          deadline_status: "running",
          ...stamps,
        },
      ],
      events: [],
      suspensions: [],
      extensions: [],
      criminalMeasures: [],
      adjustments: [],
      currentDate: "2026-05-01",
    };
    const original = buildCaseSchedulePlans(input)[0];
    assert.ok(original.adjustmentBase, "engine must retain the common adjustment baseline");
    for (const draft of [
      emptyDraft(),
      emptyDraft({ due_date: "2026-08-10" }),
      emptyDraft({
        due_date: "2026-08-10",
        next_stage_date: "2026-08-20",
        next_stage_name: "庭前会议",
        reason: "法院通知",
        completed: true,
      }),
    ]) {
      const result = preview(original, draft);
      const saved = buildCaseSchedulePlans({ ...input, adjustments: [result.plan.adjustment] })[0];
      assert.deepEqual(result.plan, saved);
      const restored = preview(saved, emptyDraft());
      assert.deepEqual(
        restored.plan,
        buildCaseSchedulePlans({ ...input, adjustments: [restored.plan.adjustment] })[0],
      );
    }
    db.close();
  });
  console.log("CASE_SCHEDULE_PREVIEW_PASS=1 checks=" + checks);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
