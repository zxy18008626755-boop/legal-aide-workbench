const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-data-integrity-smoke-"));
const runnerSourcePath = path.join(tempDir, "data-integrity-smoke-runner.ts");
const runnerPath = path.join(tempDir, "data-integrity-smoke.cjs");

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
    import os from "node:os";
    import path from "node:path";
    import { openDatabase } from "../src/db/connection";
    import { runMigrations } from "../src/db/migrate";
    import { createRepositories } from "../src/db/repositories";
    import { FileStore } from "../src/main/file-store";
    import { makeLocalFileLink } from "../src/main/file-store";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-data-integrity-smoke-"));
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const dataRoot = path.join(tempRoot, "data");
    const db = openDatabase(dbPath);

    try {
      runMigrations(db, path.join(projectRoot, "migrations"));
      const repositories = createRepositories(db);
      const fileStore = new FileStore(dataRoot);

      assertMatterForeignKeys(db);

      const matterId = repositories.upsert("matters", {
        name: "Data Integrity Smoke Matter",
        type: "other",
        client: "Integrity Client",
        start_date: "2026-07-08",
        status: "active",
      });

      const setNullTables = [
        ["work_logs", { log_date: "2026-07-08", content: "Integrity work log" }],
        ["deadlines", { matter_text: "Integrity deadline", due_date: "2026-07-09", status: "active", risk: "medium", confirmed: false }],
        ["todos", { title: "Integrity todo", priority: "medium", status: "active" }],
        ["documents", { file_name: "integrity.txt", file_type: "txt", sent: false, link: "" }],
        ["risks", { title: "Integrity risk", level: "medium", status: "active" }],
        ["communications", { comm_date: "2026-07-08", subject: "Integrity communication" }],
        ["expenses", { expense_date: "2026-07-08", description: "Integrity expense", amount: 1, reimbursable: true, status: "active" }],
        ["agent_fees", { fee_date: "2026-07-08", title: "Integrity fee", fee: 100 }],
        ["claims", { creditor_name: "Integrity creditor", claimed_amount: 100, status: "active", risk_level: "medium" }],
        ["assets", { asset_name: "Integrity asset", status: "active", risk_level: "medium" }],
        ["notices", { notice_date: "2026-07-08", recipient: "Integrity recipient", delivery_status: "active", ai_generated: false }],
      ] as const;

      for (const [table, record] of setNullTables) {
        repositories.upsert(table, { matter_id: matterId, ...record });
      }

      const cascadeTables = [
        ["case_deadline_positions", { case_id: matterId, case_type: "civil", current_stage_code: "smoke-stage", start_date: "2026-07-08", deadline_status: "active", warning_level: "none" }],
        ["case_deadline_events", { case_id: matterId, stage_code: "smoke-stage", event_title: "Smoke event", event_date: "2026-07-08" }],
        ["case_deadline_suspensions", { case_id: matterId, start_date: "2026-07-08", end_date: "2026-07-09", reason: "Smoke suspension" }],
        ["case_deadline_extensions", { case_id: matterId, extended_value: 1, extended_unit: "day", approval_status: "pending" }],
        ["case_major_events", { matter_id: matterId, event_date: "2026-07-08", title: "Smoke major event", event_type: "smoke", impact_level: "medium" }],
      ] as const;

      for (const [table, record] of cascadeTables) {
        repositories.upsert(table, record);
      }

      const stored = fileStore.importFromBuffer("integrity.txt", Buffer.from("integrity file", "utf8"));
      const asset = repositories.fileAssets.create({
        original_name: stored.originalName,
        stored_name: stored.storedName,
        relative_path: stored.relativePath,
        mime_type: stored.mimeType,
        extension: stored.extension,
        size: stored.size,
      });
      assert(fs.existsSync(fileStore.resolve(makeLocalFileLink(asset.relative_path))), "File asset metadata should resolve to an existing stored file.");

      repositories.remove("matters", matterId);
      assert(!repositories.list("matters").some((matter) => matter.id === matterId), "Matter should be removed.");

      for (const [table] of setNullTables) {
        const rows = repositories.list(table);
        assert(rows.length > 0, \`\${table} row should remain after matter deletion.\`);
        assert(rows.every((row: { matter_id?: unknown }) => row.matter_id === null), \`\${table}.matter_id should be set to null after matter deletion.\`);
      }

      for (const [table] of cascadeTables) {
        const rows = repositories.list(table);
        assert(rows.length === 0, \`\${table} rows should cascade delete with the matter.\`);
      }

      console.log("Data integrity smoke verified:");
      console.log("- matter foreign keys expose explicit delete actions");
      console.log("- SET NULL tables clear matter_id after matter deletion");
      console.log("- CASCADE tables delete rows after matter deletion");
      console.log("- file asset metadata resolves to an existing archived file");
    } finally {
      db.close();
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    function assertMatterForeignKeys(database: ReturnType<typeof openDatabase>) {
      const expected = new Map<string, "SET NULL" | "CASCADE">([
        ["work_logs", "SET NULL"],
        ["deadlines", "SET NULL"],
        ["todos", "SET NULL"],
        ["documents", "SET NULL"],
        ["risks", "SET NULL"],
        ["communications", "SET NULL"],
        ["expenses", "SET NULL"],
        ["agent_fees", "SET NULL"],
        ["claims", "SET NULL"],
        ["assets", "SET NULL"],
        ["notices", "SET NULL"],
        ["case_deadline_positions", "CASCADE"],
        ["case_deadline_events", "CASCADE"],
        ["case_deadline_suspensions", "CASCADE"],
        ["case_deadline_extensions", "CASCADE"],
        ["case_major_events", "CASCADE"],
      ]);

      for (const [table, onDelete] of expected) {
        const rows = database.prepare(\`PRAGMA foreign_key_list(\${table})\`).all() as Array<{
          table: string;
          from: string;
          to: string;
          on_delete: string;
        }>;
        const match = rows.find((row) => row.table === "matters" && ["matter_id", "case_id"].includes(row.from) && row.to === "id");
        assert(match, \`\${table} should have a matter foreign key.\`);
        assert(match.on_delete.toUpperCase() === onDelete, \`\${table} should use ON DELETE \${onDelete}, got \${match.on_delete}.\`);
      }
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
