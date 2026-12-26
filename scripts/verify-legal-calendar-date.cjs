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
function baseDatabase() {
  const db = new DatabaseSync(":memory:");
  for (const name of fs
    .readdirSync(path.join(root, "migrations"))
    .filter((n) => /^00(0\d|1\d|2[0-6])_.*\.sql$/.test(n))
    .sort())
    db.exec(fs.readFileSync(path.join(root, "migrations", name), "utf8"));
  return db;
}
async function main() {
  const { calculateLegalCalendarDate: calculate } = await load("src/shared/legal-calendar-date.ts");
  const { VERIFIED_DEADLINE_RULES: rules } = await load("src/shared/legal-deadline-catalog.ts");
  const natural = { holidayPolicy: "no-extension" };
  check("invalid dates and durations cannot roll over silently", () => {
    for (const date of [
      "",
      null,
      undefined,
      "2026-02-29",
      "1900-02-29",
      "2026-04-31",
      "2026-9-01",
      "2026-09-01T00:00:00Z",
      "0000-01-01",
      "10000-01-01",
      "2026-00-02",
    ])
      assert.equal(calculate(date, 1, "day").date, null, String(date));
    for (const value of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      assert.equal(calculate("2026-01-01", value, "month").date, null);
    for (const [date, unit] of [
      ["2026-01-01", "week"],
      ["9999-12-31", "day"],
      ["9999-12-31", "month"],
    ])
      assert.equal(calculate(date, 1, unit).date, null);
    assert.equal(calculate("2026-01-01", 1, "day", { holidayPolicy: "working-days" }).date, null);
  });
  check("exclude trigger once and preserve leap dates and early years", () => {
    for (const [start, value, want] of [
      ["2026-09-11", 10, "2026-09-21"],
      ["2026-09-11", 5, "2026-09-16"],
      ["2024-02-28", 1, "2024-02-29"],
      ["2000-02-28", 1, "2000-02-29"],
      ["1900-02-28", 1, "1900-03-01"],
      ["0099-12-31", 1, "0100-01-01"],
      ["2026-09-11", 0, "2026-09-11"],
    ])
      assert.equal(calculate(start, value, "day", natural).date, want);
  });
  check("calendar months and years are not fixed day counts", () => {
    for (const [start, value, unit, want] of [
      ["2026-03-01", 6, "month", "2026-09-01"],
      ["2026-01-31", 1, "month", "2026-02-28"],
      ["2024-02-29", 1, "year", "2025-02-28"],
      ["2026-04-30", 1, "month", "2026-05-30"],
    ])
      assert.equal(calculate(start, value, unit, natural).date, want);
  });
  check("court month-end correspondence and one-and-half-month total", () => {
    const options = { ...natural, monthEndPolicy: "preserve-end" };
    for (const [start, value, want] of [
      ["2026-04-30", 1, "2026-05-31"],
      ["2026-01-31", 1, "2026-02-28"],
      ["2024-02-29", 1, "2024-03-31"],
      ["2026-02-28", 1, "2026-03-31"],
      ["2026-04-29", 1, "2026-05-29"],
      ["2026-08-31", 6, "2027-02-28"],
    ])
      assert.equal(calculate(start, value, "month", options).date, want);
    const month = calculate("2026-04-30", 1, "month", options).naturalDate;
    assert.equal(calculate(month, 15, "day", natural).date, "2026-06-15");
    assert.notEqual(calculate("2026-04-30", 45, "day", natural).date, "2026-06-15");
  });
  check("only last day shifts; every 2026 holiday and compensatory weekend honored", () => {
    for (const [start, value, base, due] of [
      ["2025-12-31", 1, "2026-01-01", "2026-01-04"],
      ["2026-02-13", 10, "2026-02-23", "2026-02-24"],
      ["2026-04-03", 1, "2026-04-04", "2026-04-07"],
      ["2026-04-30", 1, "2026-05-01", "2026-05-06"],
      ["2026-06-18", 1, "2026-06-19", "2026-06-22"],
      ["2026-09-24", 1, "2026-09-25", "2026-09-28"],
      ["2026-09-30", 1, "2026-10-01", "2026-10-08"],
      ["2026-09-11", 1, "2026-09-12", "2026-09-14"],
      ["2026-01-03", 1, "2026-01-04", "2026-01-04"],
      ["2026-02-13", 1, "2026-02-14", "2026-02-14"],
      ["2026-02-27", 1, "2026-02-28", "2026-02-28"],
      ["2026-05-08", 1, "2026-05-09", "2026-05-09"],
      ["2026-09-19", 1, "2026-09-20", "2026-09-20"],
      ["2026-10-09", 1, "2026-10-10", "2026-10-10"],
    ]) {
      const result = calculate(start, value, "day", { holidayPolicy: "extend" });
      assert.equal(result.naturalDate, base);
      assert.equal(result.date, due);
    }
  });
  check("custody never extends; review and unknown years remain provisional", () => {
    assert.equal(calculate("2026-09-30", 1, "day", natural).date, "2026-10-01");
    const review = calculate("2026-09-30", 1, "day", { holidayPolicy: "review" });
    assert.equal(review.date, "2026-10-01");
    assert.match(review.notes.join(""), /须核对/);
    const unknown = calculate("2026-09-11", 1, "year", { holidayPolicy: "extend" });
    assert.equal(unknown.date, "2027-09-11");
    assert.match(unknown.notes.join(""), /2027.*尚未核验/);
    assert.equal(calculate("2026-09-30", 1, "day").date, "2026-10-01");
  });
  const migration = fs.readFileSync(
    path.join(root, "migrations/0027_verified_case_deadline_rules.sql"),
    "utf8",
  );
  check(
    "defaults distinguish real months, correct triggers and conditional extension totals",
    () => {
      const db = baseDatabase();
      db.exec(migration);
      const get = (id) => db.prepare("SELECT * FROM deadline_rules WHERE id=?").get(id);
      assert.equal(get("civil_first_instance_ordinary").duration_value, 6);
      assert.equal(get("civil_first_instance_ordinary").duration_unit, "month");
      assert.equal(get("civil_small_claim").duration_value, 2);
      assert.equal(get("criminal_judgment_appeal_period").duration_value, 10);
      assert.match(get("criminal_judgment_appeal_period").start_trigger, /实际接到/);
      assert.match(get("criminal_first_supplementary_investigation").start_trigger, /公安机关接到/);
      assert.equal(
        rules.criminal_first_instance_public_prosecution.latestOrdinaryDuration.value,
        3,
      );
      assert.equal(get("criminal_first_instance_public_prosecution").extension_value, null);
      assert.deepEqual(rules.criminal_summary_procedure.extendedTotalDuration, {
        months: 1,
        days: 15,
      });
      assert.equal(get("criminal_retrial").duration_value, 3);
      assert.equal(get("criminal_death_penalty_review").duration_unit, "configurable");
      for (const id of [
        "bankruptcy_claim_filing",
        "bankruptcy_reorganization_supervision",
        "bankruptcy_settlement",
        "bankruptcy_realization_distribution",
        "bankruptcy_meeting_notice",
      ]) {
        assert.equal(get(id).duration_value, null, id);
        assert.equal(get(id).duration_unit, "configurable", id);
        assert.equal(rules[id].requiresManualDate, true, id);
      }
      assert.deepEqual(rules.bankruptcy_claim_filing.periodRange, {
        minimum: { value: 30, unit: "day" },
        maximum: { value: 3, unit: "month" },
      });
      assert.equal(get("bankruptcy_reorganization_draft").duration_value, 6);
      assert.equal(get("bankruptcy_reorganization_draft").duration_unit, "month");
      assert.match(get("bankruptcy_first_creditors_meeting").start_trigger, /申报期限届满/);
      assert.equal(get("bankruptcy_declaration_service").duration_value, 5);
      assert.equal(get("bankruptcy_declaration_notice").duration_value, 10);
      assert.equal(get("criminal_detention_request_arrest_normal").enabled, 0);
      assert.equal(get("criminal_detention_request_arrest_major").enabled, 0);
      db.close();
    },
  );
  check("migration preserves custom rules and every user-edited seed field", () => {
    const db = baseDatabase();
    db.prepare(
      "UPDATE deadline_rules SET start_trigger=?, notes=?, duration_value=? WHERE id=?",
    ).run("用户确认起点", "私人备注", 12, "criminal_judgment_appeal_period");
    db.prepare("UPDATE deadline_rules SET extension_value=?, notes=? WHERE id=?").run(
      4,
      "人工延长配置",
      "criminal_first_instance_public_prosecution",
    );
    db.prepare(
      "INSERT INTO deadline_rules (id,case_type,stage_code,stage_name,start_trigger,duration_value,duration_unit,notes) VALUES (?,?,?,?,?,?,?,?)",
    ).run("custom_rule", "civil", "custom_rule", "自定义期限", "自定起点", 42, "day", "保留");
    const select = () =>
      db
        .prepare("SELECT * FROM deadline_rules WHERE id IN (?,?,?) ORDER BY id")
        .all(
          "criminal_judgment_appeal_period",
          "criminal_first_instance_public_prosecution",
          "custom_rule",
        );
    const before = select();
    db.exec(migration);
    assert.deepEqual(select(), before);
    const count = db.prepare("SELECT COUNT(*) AS n FROM deadline_rules").get().n;
    db.exec(migration);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM deadline_rules").get().n, count);
    db.close();
  });
  check("all verified metadata maps to database seeds and actual source links", () => {
    const db = baseDatabase();
    db.exec(migration);
    for (const [id, rule] of Object.entries(rules)) {
      assert.ok(db.prepare("SELECT id FROM deadline_rules WHERE id=?").get(id), id);
      assert.ok(rule.sourceUrls.length > 0, id);
      assert.ok(
        rule.sourceUrls.every((url) => url.startsWith("https://")),
        id,
      );
      assert.equal(rule.checkedAt, "2026-09-11", id);
      assert.ok(rule.startTrigger && rule.calculationNote, id);
    }
    assert.equal(Object.values(rules).filter((r) => r.caseType === "bankruptcy").length, 29);
    assert.equal(rules.detention_request_arrest_normal_3_days.holidayPolicy, "no-extension");
    assert.equal(rules.bankruptcy_administrator_end.holidayPolicy, "no-extension");
    assert.equal(Object.values(rules).filter((r) => r.caseType === "civil").length, 16);
    assert.deepEqual(rules.civil_execution_application.basicDuration, { value: 2, unit: "year" });
    assert.equal(rules.civil_execution_escalation_milestone.calendarRole, "eligibility_milestone");
    assert.equal(rules.civil_retrial_review.basicDuration.value, 3);
    assert.equal(rules.civil_retrial_application.basicDuration.value, 6);
    assert.match(rules.civil_case_filing_review.startTrigger, /补正/);
    db.close();
  });
  check("refreshed years drive extension while custody and unknown years stay unchanged", () => {
    const holidayCalendars = [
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
    ];
    const options = { holidayPolicy: "extend", holidayCalendars };
    assert.equal(calculate("2026-12-31", 1, "day", options).date, "2027-01-02");
    for (const holidayPolicy of ["no-extension", "review"])
      assert.equal(
        calculate("2026-12-31", 1, "day", { ...options, holidayPolicy }).date,
        "2027-01-01",
      );
    const unknown = calculate("2027-12-31", 1, "day", options);
    assert.equal(unknown.date, "2028-01-01");
    assert.match(unknown.notes.join(""), /尚未核验/);
    assert.equal(calculate("2026-09-19", 1, "day", { holidayPolicy: "extend" }).date, "2026-09-20");
    assert.equal(calculate("2026-09-24", 1, "day", { holidayPolicy: "extend" }).date, "2026-09-28");
  });
  console.log("PASS legal calendar: " + checks + " checks");
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
