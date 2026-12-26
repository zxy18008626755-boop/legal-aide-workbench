const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-repository-smoke-"));
const runnerSourcePath = path.join(tempDir, "repository-smoke-runner.ts");
const runnerPath = path.join(tempDir, "repository-smoke.cjs");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  try {
    fs.writeFileSync(runnerSourcePath, createRunnerSource(root));
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["better-sqlite3"],
      plugins: [createAliasPlugin()],
      logLevel: "silent",
    });

    require(runnerPath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function createAliasPlugin() {
  return {
    name: "legal-aide-path-alias",
    setup(build) {
      build.onResolve({ filter: /^@\// }, (args) => {
        const relativePath = args.path.slice(2);
        const absolutePath = path.join(root, "src", relativePath);
        const withExtension = `${absolutePath}.ts`;
        return { path: fs.existsSync(withExtension) ? withExtension : absolutePath };
      });
    },
  };
}

function createRunnerSource(projectRoot) {
  return `
    import fs from "node:fs";
    import { throws } from "node:assert/strict";
    import os from "node:os";
    import path from "node:path";
    import { openDatabase } from "../src/db/connection";
    import { runMigrations } from "../src/db/migrate";
    import { createRepositories } from "../src/db/repositories";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const dbPath = path.join(os.tmpdir(), \`legal-aide-repository-smoke-\${Date.now()}-\${process.pid}.sqlite\`);
    const db = openDatabase(dbPath);

    try {
      runMigrations(db, path.join(projectRoot, "migrations"));
      const repositories = createRepositories(db);

      const matterId = repositories.upsert("matters", {
        name: "Repository Smoke Matter",
        type: "其他",
        client: "Smoke Client",
        start_date: "2026-07-07",
        status: "进行中",
      });
      assert(matterId, "Matter upsert should return an id.");
      assert(
        repositories.list("matters").some((matter) => matter.id === matterId && matter.name === "Repository Smoke Matter"),
        "Matter should be readable after upsert.",
      );

      const todoId = repositories.upsert("todos", {
        matter_id: matterId,
        title: "Repository smoke todo",
        priority: "高",
        due_date: "2026-07-08",
        status: "待处理",
      });
      repositories.upsert("todos", {
        id: todoId,
        matter_id: matterId,
        title: "Repository smoke todo updated",
        priority: "中",
        due_date: "2026-07-09",
        status: "进行中",
      });
      const todo = repositories.list("todos").find((item) => item.id === todoId);
      assert(todo?.title === "Repository smoke todo updated", "Todo update should be readable.");
      assert(todo?.due_date === "2026-07-09", "Todo due_date should round-trip.");

      const marker = "关联任务ID：" + todoId;
      const unrelatedId = repositories.upsert("work_logs", { content: marker + "-other" });
      db.exec("CREATE TEMP TRIGGER fail_log BEFORE INSERT ON work_logs BEGIN SELECT RAISE(ABORT, 'log failed'); END");
      throws(() => repositories.completeTodo(todoId), /log failed/);
      throws(() => repositories.saveCompletedTodo({ id: todoId, title: "Rejected edit" }), /log failed/);
      throws(() => repositories.saveCompletedTodo({ title: "Rejected new task" }), /log failed/);
      db.exec("DROP TRIGGER fail_log");
      const rolledBack = repositories.list("todos");
      assert(
        rolledBack.length === 1 && rolledBack[0].title === todo.title &&
          rolledBack[0].status === todo.status && !rolledBack[0].completed_at,
        "A rejected work log must roll back the task, including form edits.",
      );

      const saved = repositories.saveCompletedTodo({ id: todoId, title: "Edited task", responsible: "Editor" });
      assert(saved === todoId, "Completing an edited task must keep its ID.");
      const completion = repositories.list("todos").find((item) => item.id === todoId);
      assert(completion?.status === "已完成" && completion.completed_at, "Completion must record its time.");
      const log = repositories.list("work_logs").find((item) => item.id !== unrelatedId);
      assert(
        log?.content.includes("Edited task") && log.handler === "Editor" && log.matter_id === matterId,
        "A new log must reflect the saved form and ignore partial ID matches.",
      );
      repositories.upsert("work_logs", { id: log.id, content: "Manual edit", output: "备注；" + marker });
      repositories.completeTodo(todoId);
      repositories.saveCompletedTodo({ id: todoId, completed_at: null, matter_id: null });
      const preserved = repositories.list("work_logs").find((item) => item.id === log.id);
      assert(
        repositories.list("work_logs").length === 2 && preserved?.content === "Manual edit" &&
          preserved.matter_id === null && repositories.list("todos")[0].completed_at === completion.completed_at,
        "Retry must preserve completion time and manual edits, and a matter change must follow the task.",
      );
      const newCompleted = repositories.saveCompletedTodo({ title: "Already done" });
      assert(
        newCompleted && repositories.list("work_logs").some((item) => item.content.includes(newCompleted)),
        "A task created as completed needs a matching log.",
      );
      const localEarlyMorning = new Date(2026, 6, 9, 1, 30).toISOString();
      const historical = repositories.upsert("todos", {
        title: "Missing log", status: "已完成", completed_at: localEarlyMorning,
      });
      repositories.completeTodo(historical);
      assert(
        repositories.list("work_logs").find((item) => item.content.includes(historical))?.log_date === "2026-07-09",
        "A missing log must use the local calendar day of the original completion.",
      );
      assert(
        repositories.completeTodo("missing") === null &&
          repositories.saveCompletedTodo({ id: "missing", title: "Deleted" }) === null &&
          !repositories.list("todos").some((item) => item.id === "missing"),
        "A deleted task must not be recreated by completion.",
      );

      const firstId = repositories.upsert("deadlines", {
        matter_id: matterId,
        matter_text: "Repository smoke deadline",
        days: 7,
        due_date: "2026-07-14",
        remind_date: "2026-07-13",
        status: "待处理",
        risk: "高",
        confirmed: true,
      });
      const deadline = repositories.list("deadlines").find((item) => item.id === firstId);
      assert(deadline?.days === 7, "Deadline numeric columns should round-trip as numbers.");
      assert(deadline?.confirmed === true, "Deadline boolean columns should round-trip as booleans.");
      assert(deadline?.pinned_to_home === false, "New deadlines must default to unpinned.");

      const secondId = repositories.upsert("deadlines", {
        matter_id: matterId,
        matter_text: "Repository smoke second deadline",
        due_date: "2026-07-15",
        status: "待处理",
        risk: "中",
      });
      const thirdId = repositories.upsert("deadlines", {
        matter_id: matterId,
        matter_text: "Repository smoke third deadline",
        due_date: "2026-07-16",
        status: "待处理",
        risk: "低",
      });
      assert(new Set([firstId, secondId, thirdId]).size === 3, "Deadline fixtures must have distinct ids.");

      repositories.upsert("deadlines", { id: firstId, pinned_to_home: true });
      repositories.upsert("deadlines", { id: secondId, pinned_to_home: true });
      repositories.upsert("deadlines", {
        id: firstId,
        matter_text: "Repository smoke first deadline updated",
      });
      const updatedPinned = repositories.list("deadlines").find((item) => item.id === firstId);
      assert(updatedPinned?.pinned_to_home === true, "Partial update must preserve the existing pin.");
      assert(
        updatedPinned?.matter_text === "Repository smoke first deadline updated",
        "Updating the current pinned row must not count it as a third pin.",
      );

      let limitError = "";
      try {
        repositories.upsert("deadlines", {
          id: thirdId,
          matter_text: "This edit must roll back",
          pinned_to_home: true,
        });
      } catch (error) {
        limitError = error instanceof Error ? error.message : String(error);
      }
      assert(
        limitError === "首页最多置顶 2 条，请先取消一条已有置顶。",
        "Third pin must be rejected with the approved message.",
      );
      assert(
        repositories.list("deadlines").find((item) => item.id === thirdId)?.matter_text ===
          "Repository smoke third deadline",
        "Rejected pin must roll back every field in the same write.",
      );

      repositories.upsert("deadlines", { id: firstId, status: "已完成" });
      const completed = repositories.list("deadlines").find((item) => item.id === firstId);
      assert(completed?.pinned_to_home === false, "Completing a deadline must clear its pin.");

      repositories.upsert("deadlines", { id: firstId, status: "待处理" });
      assert(
        repositories.list("deadlines").find((item) => item.id === firstId)?.pinned_to_home === false,
        "Restoring a completed deadline must not restore its old pin.",
      );

      repositories.upsert("deadlines", { id: firstId, pinned_to_home: true });
      const openPinCountBeforeDelete = repositories
        .list("deadlines")
        .filter((item) => item.pinned_to_home && item.status !== "已完成").length;
      assert(openPinCountBeforeDelete === 2, "Two open pins must exist before deleting one.");

      repositories.remove("deadlines", secondId);
      const openPinCountAfterDelete = repositories
        .list("deadlines")
        .filter((item) => item.pinned_to_home && item.status !== "已完成").length;
      assert(openPinCountAfterDelete === 1, "Deleting a pinned deadline must reduce open pins by one.");

      repositories.upsert("deadlines", { id: thirdId, pinned_to_home: true });
      assert(
        repositories.list("deadlines").find((item) => item.id === thirdId)?.pinned_to_home === true,
        "Deleting a pinned deadline must free a slot for another pin.",
      );
      assert(
        repositories.list("deadlines").filter((item) => item.pinned_to_home && item.status !== "已完成").length === 2,
        "Pinning after deletion must restore the open-pin count to two.",
      );

      const documentId = repositories.upsert("documents", {
        matter_id: matterId,
        file_name: "smoke.pdf",
        file_type: "pdf",
        doc_date: "2026-07-07",
        sent: true,
        link: "local-file:files/2026-07-07/smoke.pdf",
      });
      const document = repositories.list("documents").find((item) => item.id === documentId);
      assert(document?.sent === true, "Document boolean columns should round-trip as booleans.");

      const asset = repositories.fileAssets.create({
        original_name: "smoke.pdf",
        stored_name: "smoke.pdf",
        relative_path: "files/2026-07-07/smoke.pdf",
        mime_type: "application/pdf",
        extension: "pdf",
        size: 123,
      });
      assert(repositories.fileAssets.findById(asset.id)?.relative_path === asset.relative_path, "File asset should be readable by id.");

      assert(repositories.dailyMaxims.getByDate("2026-07-16") === null, "Unknown maxim dates should return null.");
      const firstMaxim = repositories.dailyMaxims.save({
        display_date: "2026-07-16",
        text: "法不阿贵，绳不挠曲。",
        attribution: "《韩非子·有度》",
        source_url: "https://zh.wikisource.org/wiki/韩非子/有度",
        source_kind: "wikisource",
        verification_status: "verified",
        verified_at: "2026-07-16T08:00:00.000Z",
        text_fingerprint: "fingerprint-1",
        delivery_mode: "network",
      });
      assert(firstMaxim.display_date === "2026-07-16", "Saved maxim date is wrong.");
      assert(repositories.dailyMaxims.getByDate("2026-07-16")?.text === firstMaxim.text, "Saved maxim was not readable.");

      repositories.dailyMaxims.save({
        ...firstMaxim,
        id: undefined,
        text: "同日更新不应新增第二行。",
        text_fingerprint: "fingerprint-2",
      });
      assert(repositories.dailyMaxims.listRecent(10).length === 1, "Maxim display date must be unique.");
      assert(
        repositories.dailyMaxims.getByDate("2026-07-16")?.text === "同日更新不应新增第二行。",
        "Maxim date upsert failed.",
      );

      repositories.remove("todos", todoId);
      assert(!repositories.list("todos").some((item) => item.id === todoId), "Todo should be removed.");

      console.log("Repository smoke verified:");
      console.log("- migrations applied");
      console.log("- matters/todos/deadlines/documents round-tripped");
      console.log("- task completion, rollback, retries, edited logs, local dates and missing tasks verified");
      console.log("- deadline pin limit, rollback, completion clearing, and restore-without-repin verified");
      console.log("- file_assets create/find round-tripped");
      console.log("- daily_maxims date upsert and recent-list round-tripped");
    } finally {
      db.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        fs.rmSync(\`\${dbPath}\${suffix}\`, { force: true });
      }
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
