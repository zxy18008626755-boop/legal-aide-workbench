const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");

async function main() {
  const root = fs.realpathSync(path.resolve(__dirname, ".."));
  const bundle = await build({
    stdin: {
      contents:
        'export { openDatabase } from "./src/db/connection"; export { runMigrations } from "./src/db/migrate"; export { createRepositories } from "./src/db/repositories"; export { RESOURCE_TABLES } from "./src/shared/constants";',
      sourcefile: "case-schedule-adjustments-exports.ts",
      resolveDir: root,
      loader: "ts",
    },
    absWorkingDir: root,
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    external: ["better-sqlite3"],
    write: false,
    logLevel: "silent",
  });
  const filename = path.join(root, "case-schedule-adjustments-exports.cjs");
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled._compile(bundle.outputFiles[0].text, filename);
  const { openDatabase, runMigrations, createRepositories, RESOURCE_TABLES } = compiled.exports;
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-case-schedule-adjustments-"));
  const createdTempPath = fs.realpathSync(tempDir);
  const dbPath = path.join(tempDir, "adjustments.sqlite");
  const migrationsDir = path.join(root, "migrations");
  const checks = [];
  let db;
  const check = (label, run) => {
    run();
    checks.push(label);
    console.log("PASS " + label);
  };
  try {
    db = openDatabase(dbPath);
    db.exec(
      "CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    );
    for (const name of fs
      .readdirSync(migrationsDir)
      .filter((name) => /^\d+_.+\.sql$/i.test(name) && name < "0026_")
      .sort()) {
      db.transaction(() => {
        db.exec(fs.readFileSync(path.join(migrationsDir, name), "utf8"));
        db.prepare("INSERT INTO schema_migrations(version) VALUES (?)").run(name);
      })();
    }
    db.prepare("INSERT INTO matters(id,name,type,status) VALUES (?,?,?,?)").run(
      "case-a",
      "甲案",
      "民事案件",
      "进行中",
    );
    db.prepare("INSERT INTO matters(id,name,type,status) VALUES (?,?,?,?)").run(
      "case-b",
      "乙案",
      "刑事案件",
      "进行中",
    );
    db.prepare("INSERT INTO todos(id,title,status) VALUES (?,?,?)").run(
      "old-todo",
      "既有任务",
      "待处理",
    );
    runMigrations(db, migrationsDir);
    let repositories = createRepositories(db);
    const list = () => repositories.list("case_schedule_adjustments");
    const find = (id) => list().find((row) => row.id === id);
    const save = (draft) => repositories.upsert("case_schedule_adjustments", draft);
    check("0025 upgrade preserves existing data and applies 0026/0027 once", () => {
      for (const version of [
        "0026_case_schedule_adjustments.sql",
        "0027_verified_case_deadline_rules.sql",
      ])
        assert.equal(
          db.prepare("SELECT COUNT(*) AS n FROM schema_migrations WHERE version = ?").get(version)
            .n,
          1,
        );
      assert.equal(repositories.list("matters").find((row) => row.id === "case-a").name, "甲案");
      assert.equal(
        repositories.list("todos").find((row) => row.id === "old-todo").title,
        "既有任务",
      );
      const before = db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get().n;
      runMigrations(db, migrationsDir);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get().n, before);
      assert.ok(RESOURCE_TABLES.includes("case_schedule_adjustments"));
    });
    const id = save({
      matter_id: "case-a",
      source_key: "stage:position-a:civil_first_instance:2026-09-01",
      due_date: " 2027-03-01 ",
      next_stage_date: "2027-03-02",
      next_stage_name: "  裁判后跟进  ",
      reason: "  核对通知  ",
    });
    check("create generates UUID, normalizes fields and exposes boolean defaults", () => {
      assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      assert.equal(find(id).due_date, "2027-03-01");
      assert.equal(find(id).next_stage_name, "裁判后跟进");
      assert.equal(find(id).reason, "核对通知");
      assert.equal(find(id).completed, false);
      assert.ok(find(id).created_at && find(id).updated_at);
    });
    check("partial writes by id preserve dates, identity and other fields", () => {
      save({ id, completed: 1, reason: "仅更新办理状态" });
      assert.equal(find(id).completed, true);
      assert.equal(find(id).due_date, "2027-03-01");
      assert.equal(find(id).next_stage_date, "2027-03-02");
      assert.equal(find(id).next_stage_name, "裁判后跟进");
      save({ id, completed: 0 });
      assert.equal(find(id).completed, false);
    });
    check("scope upsert updates one record and preserves omitted columns", () => {
      const result = save({
        matter_id: "case-a",
        source_key: find(id).source_key,
        reason: "重复保存同一阶段",
      });
      assert.equal(result, id);
      assert.equal(list().length, 1);
      assert.equal(find(id).due_date, "2027-03-01");
      assert.equal(find(id).next_stage_date, "2027-03-02");
      assert.equal(find(id).reason, "重复保存同一阶段");
    });
    check("scope is isolated across both matter and stage identity", () => {
      save({
        id: "other-case",
        matter_id: "case-b",
        source_key: find(id).source_key,
        due_date: "2026-12-01",
      });
      save({
        id: "other-stage",
        matter_id: "case-a",
        source_key: "stage:position-next:appeal:2027-03-10",
        due_date: "2027-03-25",
      });
      assert.equal(list().length, 3);
      assert.equal(find(id).due_date, "2027-03-01");
      assert.equal(find("other-case").due_date, "2026-12-01");
      assert.equal(find("other-stage").due_date, "2027-03-25");
      assert.throws(() =>
        save({ id: "duplicate-id", matter_id: "case-a", source_key: find(id).source_key }),
      );
    });
    check("identity and foreign-key violations are rejected atomically", () => {
      for (const draft of [
        { id, matter_id: "case-b" },
        { id, source_key: "different" },
        { matter_id: "missing-case", source_key: "stage" },
        { matter_id: "", source_key: "stage" },
        { matter_id: "case-a", source_key: "  " },
        { matter_id: "case-a", source_key: "x".repeat(501) },
        { id, completed: 2 },
        { id, reason: "x".repeat(4001) },
        { id, next_stage_name: "x".repeat(201) },
      ]) {
        const before = JSON.stringify(list());
        assert.throws(() => save(draft), JSON.stringify(draft).slice(0, 100));
        assert.equal(JSON.stringify(list()), before);
      }
    });
    check("strict Gregorian date validation rejects malformed dates on both fields", () => {
      for (const field of ["due_date", "next_stage_date"])
        for (const value of [
          "2026-02-29",
          "2026-04-31",
          "2026-9-11",
          "2026-09-11T00:00:00Z",
          "0000-01-01",
          "10000-01-01",
          "2026-13-01",
          "invalid",
          20260911,
        ]) {
          const before = JSON.stringify(list());
          assert.throws(() => save({ id, [field]: value }), field + ": " + value);
          assert.equal(JSON.stringify(list()), before);
        }
      save({ id, due_date: "2024-02-29", next_stage_date: "9999-12-31" });
      assert.equal(find(id).due_date, "2024-02-29");
      save({ id, due_date: "  ", next_stage_date: null });
      assert.equal(find(id).due_date, null);
      assert.equal(find(id).next_stage_date, null);
    });
    check(
      "migration enforces date, scope, completed and matter constraints below repository",
      () => {
        for (const [field, value] of [
          ["due_date", "2026-02-29"],
          ["next_stage_date", "2026-04-31"],
          ["due_date", "0000-01-01"],
          ["completed", 2],
          ["source_key", " "],
        ]) {
          const sql = {
            due_date: "UPDATE case_schedule_adjustments SET due_date = ? WHERE id = ?",
            next_stage_date:
              "UPDATE case_schedule_adjustments SET next_stage_date = ? WHERE id = ?",
            completed: "UPDATE case_schedule_adjustments SET completed = ? WHERE id = ?",
            source_key: "UPDATE case_schedule_adjustments SET source_key = ? WHERE id = ?",
          }[field];
          assert.throws(() => db.prepare(sql).run(value, id));
        }
        assert.throws(() =>
          db
            .prepare(
              "INSERT INTO case_schedule_adjustments(id,matter_id,source_key) VALUES (?,?,?)",
            )
            .run("sql-duplicate", "case-a", find(id).source_key),
        );
        assert.throws(() =>
          db
            .prepare(
              "INSERT INTO case_schedule_adjustments(id,matter_id,source_key) VALUES (?,?,?)",
            )
            .run("sql-orphan", "missing", "stage"),
        );
      },
    );
    const beforeRestart = JSON.stringify(list());
    db.close();
    db = openDatabase(dbPath);
    runMigrations(db, migrationsDir);
    repositories = createRepositories(db);
    check("date adjustments survive closing and reopening the physical database", () => {
      assert.equal(JSON.stringify(list()), beforeRestart);
      assert.equal(find(id).completed, false);
    });
    check("removing an adjustment restores only its own scope; deleting a matter cascades", () => {
      repositories.remove("case_schedule_adjustments", id);
      assert.equal(find(id), undefined);
      assert.ok(find("other-stage"));
      assert.ok(find("other-case"));
      repositories.remove("matters", "case-a");
      assert.equal(find("other-stage"), undefined);
      assert.ok(find("other-case"));
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    });
    const evidenceDir = path.join(root, ".superpowers", "sdd", "2026-09-11-case-calendar");
    fs.mkdirSync(evidenceDir, { recursive: true });
    fs.writeFileSync(
      path.join(evidenceDir, "case-schedule-adjustments-verification.json"),
      JSON.stringify({ passed: true, checkedAt: new Date().toISOString(), checks }, null, 2) + "\n",
    );
    console.log(`CASE_SCHEDULE_ADJUSTMENTS_PASS=1 CHECKS=${checks.length}`);
  } finally {
    if (db?.open) db.close();
    const resolvedTarget = fs.realpathSync(tempDir);
    if (
      resolvedTarget !== createdTempPath ||
      path.dirname(resolvedTarget) !== root ||
      !path.basename(resolvedTarget).startsWith(".tmp-case-schedule-adjustments-") ||
      fs.lstatSync(tempDir).isSymbolicLink()
    )
      throw new Error("Refusing unexpected temporary path cleanup: " + tempDir);
    fs.rmSync(resolvedTarget, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
