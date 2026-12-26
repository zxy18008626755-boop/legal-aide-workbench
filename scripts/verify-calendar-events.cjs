const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");

let checks = 0;
function check(label, run) {
  run();
  checks += 1;
  console.log(`PASS ${label}`);
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const result = await build({
    stdin: {
      contents: `
        export { openDatabase } from "./src/db/connection";
        export { runMigrations } from "./src/db/migrate";
        export { createRepositories } from "./src/db/repositories";
        export { RESOURCE_TABLES, ORDER_BY } from "./src/shared/constants";
      `,
      sourcefile: "calendar-events-exports.ts",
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
  const filename = path.join(root, "calendar-events-exports.cjs");
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled._compile(result.outputFiles[0].text, filename);
  const { openDatabase, runMigrations, createRepositories, RESOURCE_TABLES, ORDER_BY } =
    compiled.exports;
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-calendar-events-"));
  const dbPath = path.join(tempDir, "calendar-events.sqlite");
  const migrationsDir = path.join(root, "migrations");
  let db = openDatabase(dbPath);

  try {
    // Build the actual preceding schema, then verify the new migration preserves existing work.
    db.exec(
      "CREATE TABLE schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    );
    const previous = fs
      .readdirSync(migrationsDir)
      .filter((name) => /^\d+_.+\.sql$/i.test(name) && name < "0025_calendar_events.sql")
      .sort();
    for (const migration of previous) {
      db.transaction(() => {
        db.exec(fs.readFileSync(path.join(migrationsDir, migration), "utf8"));
        db.prepare("INSERT INTO schema_migrations(version) VALUES (?)").run(migration);
      })();
    }
    db.prepare("INSERT INTO matters(id, name, type, status) VALUES (?, ?, ?, ?)").run(
      "existing-matter",
      "既有案件保留验证",
      "民事案件",
      "进行中",
    );
    db.prepare("INSERT INTO todos(id, title, status) VALUES (?, ?, ?)").run(
      "existing-todo",
      "既有任务保留验证",
      "待处理",
    );
    runMigrations(db, migrationsDir);
    let repositories = createRepositories(db);

    check(
      "migration upgrades the previous database without changing existing matters or tasks",
      () => {
        assert.equal(
          db
            .prepare("SELECT COUNT(*) AS count FROM schema_migrations WHERE version = ?")
            .get("0025_calendar_events.sql").count,
          1,
        );
        assert.equal(
          repositories.list("matters").find((row) => row.id === "existing-matter").name,
          "既有案件保留验证",
        );
        assert.equal(
          repositories.list("todos").find((row) => row.id === "existing-todo").title,
          "既有任务保留验证",
        );
        const migrationCount = db
          .prepare("SELECT COUNT(*) AS count FROM schema_migrations")
          .get().count;
        runMigrations(db, migrationsDir);
        assert.equal(
          db.prepare("SELECT COUNT(*) AS count FROM schema_migrations").get().count,
          migrationCount,
        );
        assert.equal(RESOURCE_TABLES.includes("calendar_events"), true);
        assert.deepEqual(ORDER_BY.calendar_events, { column: "event_date", ascending: true });
      },
    );

    const firstId = repositories.upsert("calendar_events", {
      title: "  合同纠纷开庭  ",
      event_date: "2026-09-11",
      event_time: "09:30",
      category: "开庭",
      matter_id: "existing-matter",
      location: "第一法庭",
      notes: "携带授权手续",
    });
    const find = (id) => repositories.list("calendar_events").find((row) => row.id === id);

    check(
      "generic resource CRUD creates UUID records with defaults and exact calendar date/time",
      () => {
        assert.match(
          firstId,
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        );
        const event = find(firstId);
        assert.equal(event.title, "合同纠纷开庭");
        assert.equal(event.event_date, "2026-09-11");
        assert.equal(event.event_time, "09:30");
        assert.equal(event.important, true);
        assert.equal(event.completed, false);
        assert.equal(event.matter_id, "existing-matter");
        assert.ok(event.created_at);
        assert.ok(event.updated_at);
      },
    );

    const secondId = repositories.upsert("calendar_events", {
      title: "无时间日程",
      event_date: "2024-02-29",
      event_time: "",
    });
    check(
      "optional fields remain nullable, category defaults and dates sort chronologically",
      () => {
        const event = find(secondId);
        assert.equal(event.event_time, null);
        assert.equal(event.category, "其他");
        assert.equal(event.location, null);
        assert.equal(event.notes, null);
        assert.equal(event.matter_id, null);
        assert.equal(repositories.list("calendar_events")[0].id, secondId);
      },
    );

    check("partial edits preserve existing details and normalize boolean 0/1 on reads", () => {
      repositories.upsert("calendar_events", { id: firstId, completed: 1, important: 0 });
      assert.equal(find(firstId).completed, true);
      assert.equal(find(firstId).important, false);
      assert.equal(find(firstId).title, "合同纠纷开庭");
      assert.equal(find(firstId).location, "第一法庭");
      repositories.upsert("calendar_events", {
        id: firstId,
        completed: false,
        important: true,
        event_time: "  ",
      });
      assert.equal(find(firstId).completed, false);
      assert.equal(find(firstId).important, true);
      assert.equal(find(firstId).event_time, null);
    });

    check(
      "required title/date and strict Gregorian date, time and category validation reject bad writes atomically",
      () => {
        for (const draft of [
          { event_date: "2026-09-11" },
          { title: "缺少日期" },
          { title: " ", event_date: "2026-09-11" },
          ...[
            "2026-02-29",
            "1900-02-29",
            "2026-04-31",
            "2026-09-11T00:00:00+08:00",
            "2026-9-11",
            "0000-01-01",
          ].map((event_date) => ({ title: "非法日期", event_date })),
          ...["24:00", "12:60", "9:30", "09:30:00"].map((event_time) => ({
            title: "非法时间",
            event_date: "2026-09-11",
            event_time,
          })),
          { title: "非法类别", event_date: "2026-09-11", category: "约谈" },
          { title: "非法布尔值", event_date: "2026-09-11", completed: "false" },
          { title: "非法布尔值", event_date: "2026-09-11", important: null },
        ])
          assert.throws(
            () => repositories.upsert("calendar_events", draft),
            undefined,
            JSON.stringify(draft),
          );
        const snapshot = find(firstId);
        assert.throws(() =>
          repositories.upsert("calendar_events", {
            id: firstId,
            title: "不应被保存",
            event_date: "2026-02-30",
          }),
        );
        assert.deepEqual(find(firstId), snapshot);
        assert.equal(repositories.list("calendar_events").length, 2);
      },
    );

    check(
      "SQLite constraints independently protect dates, time, category and boolean fields",
      () => {
        const insert = db.prepare(
          "INSERT INTO calendar_events(id, title, event_date, event_time, category, important, completed) VALUES (?, ?, ?, ?, ?, ?, ?)",
        );
        for (const values of [
          ["invalid-title", "", "2026-09-11", null, "其他", 1, 0],
          ["invalid-date", "测试", "2026-02-30", null, "其他", 1, 0],
          ["invalid-time", "测试", "2026-09-11", "24:00", "其他", 1, 0],
          ["invalid-category", "测试", "2026-09-11", null, "未知", 1, 0],
          ["invalid-boolean", "测试", "2026-09-11", null, "其他", 2, 0],
        ])
          assert.throws(() => insert.run(...values));
      },
    );

    check(
      "matter foreign key rejects unknown cases and preserves calendar events when a case is deleted",
      () => {
        assert.throws(() =>
          repositories.upsert("calendar_events", {
            title: "无效案件",
            event_date: "2026-09-11",
            matter_id: "not-found",
          }),
        );
        repositories.remove("matters", "existing-matter");
        assert.equal(find(firstId).matter_id, null);
        assert.equal(find(firstId).title, "合同纠纷开庭");
        assert.deepEqual(db.pragma("foreign_key_check"), []);
      },
    );

    check("calendar events persist after reopening the real database and can be removed", () => {
      db.close();
      db = openDatabase(dbPath);
      repositories = createRepositories(db);
      assert.equal(find(firstId).title, "合同纠纷开庭");
      repositories.remove("calendar_events", secondId);
      assert.equal(find(secondId), undefined);
      assert.equal(repositories.list("calendar_events").length, 1);
    });

    console.log(`CALENDAR_EVENTS_PASS=1 CHECKS=${checks}`);
  } finally {
    if (db.open) db.close();
    for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(`${dbPath}${suffix}`, { force: true });
    fs.rmdirSync(tempDir);
  }
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
