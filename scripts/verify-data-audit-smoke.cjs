const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-data-audit-smoke-"));
const runnerSourcePath = path.join(tempDir, "data-audit-smoke-runner.ts");
const runnerPath = path.join(tempDir, "data-audit-smoke.cjs");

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
        const withTsxExtension = `${absolutePath}.tsx`;
        if (fs.existsSync(withExtension)) return { path: withExtension };
        if (fs.existsSync(withTsxExtension)) return { path: withTsxExtension };
        return { path: absolutePath };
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
    import { FileStore, makeLocalFileLink } from "../src/main/file-store";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const { auditDatabase, formatAuditReport } = require(path.join(projectRoot, "scripts", "audit-local-data.cjs"));

    const dirtyRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-data-audit-dirty-"));
    const cleanRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-data-audit-clean-"));

    try {
      const dirtyReport = createDirtyReport(dirtyRoot);
      assertIssue(dirtyReport, "orphan_matter_reference");
      assertIssue(dirtyReport, "missing_file_asset");
      assertIssue(dirtyReport, "unsafe_file_asset_path");
      assertIssue(dirtyReport, "missing_local_file_link");
      assertIssue(dirtyReport, "unsafe_local_file_link");
      const markdownReport = formatAuditReport(dirtyReport, "markdown");
      assert(markdownReport.includes("# Local Data Audit Report"), "Markdown report should include a title.");
      assert(markdownReport.includes("| Type | Count |"), "Markdown report should summarize issue counts.");
      assert(markdownReport.includes("orphan_matter_reference"), "Markdown report should include issue types.");
      assert(markdownReport.includes("Recommended next action"), "Markdown report should include remediation guidance.");

      const cleanReport = createCleanReport(cleanRoot);
      assert(cleanReport.issueCount === 0, \`Clean database should have no audit issues, got \${cleanReport.issueCount}.\`);
      assert(
        formatAuditReport(cleanReport, "markdown").includes("No audit issues found."),
        "Clean markdown report should state that no issues were found.",
      );

      console.log("Data audit smoke verified:");
      console.log("- orphan matter references were detected");
      console.log("- missing and unsafe archived file paths were detected");
      console.log("- markdown audit reports include summaries and remediation guidance");
      console.log("- clean archived file metadata passed without issues");
    } finally {
      fs.rmSync(dirtyRoot, { recursive: true, force: true });
      fs.rmSync(cleanRoot, { recursive: true, force: true });
    }

    function createDirtyReport(tempRoot: string) {
      const dbPath = path.join(tempRoot, "dirty.sqlite");
      const dataRoot = path.join(tempRoot, "data");
      fs.mkdirSync(path.join(dataRoot, "files"), { recursive: true });

      const db = openDatabase(dbPath);
      try {
        runMigrations(db, path.join(projectRoot, "migrations"));
        db.pragma("foreign_keys = OFF");

        db.prepare(
          "INSERT INTO todos (id, matter_id, title, priority, status) VALUES (?, ?, ?, ?, ?)",
        ).run("todo-orphan", "missing-matter", "Orphan todo", "medium", "active");

        db.prepare(
          "INSERT INTO file_assets (id, original_name, stored_name, relative_path, mime_type, extension, size) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).run("asset-missing", "missing.txt", "missing.txt", "files/missing.txt", "text/plain", "txt", 7);
        db.prepare(
          "INSERT INTO file_assets (id, original_name, stored_name, relative_path, mime_type, extension, size) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).run("asset-unsafe", "escape.txt", "escape.txt", "../escape.txt", "text/plain", "txt", 7);

        db.prepare(
          "INSERT INTO documents (id, matter_id, file_name, link, sent) VALUES (?, ?, ?, ?, ?)",
        ).run("doc-missing-link", null, "Missing link", "local-file:files/missing-link.txt", 0);
        db.prepare(
          "INSERT INTO documents (id, matter_id, file_name, link, sent) VALUES (?, ?, ?, ?, ?)",
        ).run("doc-unsafe-link", null, "Unsafe link", "local-file:../escape-link.txt", 0);

        db.pragma("foreign_keys = ON");
      } finally {
        db.close();
      }

      return auditDatabase({ dbPath, dataRoot });
    }

    function createCleanReport(tempRoot: string) {
      const dbPath = path.join(tempRoot, "clean.sqlite");
      const dataRoot = path.join(tempRoot, "data");
      const db = openDatabase(dbPath);
      try {
        runMigrations(db, path.join(projectRoot, "migrations"));
        const fileStore = new FileStore(dataRoot);
        const stored = fileStore.importFromBuffer("clean.txt", Buffer.from("clean file", "utf8"));

        db.prepare(
          "INSERT INTO matters (id, name, type, client, start_date, status) VALUES (?, ?, ?, ?, ?, ?)",
        ).run("matter-clean", "Clean Audit Matter", "other", "Clean Client", "2026-07-08", "active");
        db.prepare(
          "INSERT INTO file_assets (id, original_name, stored_name, relative_path, mime_type, extension, size) VALUES (?, ?, ?, ?, ?, ?, ?)",
        ).run(
          "asset-clean",
          stored.originalName,
          stored.storedName,
          stored.relativePath,
          stored.mimeType,
          stored.extension,
          stored.size,
        );
        db.prepare(
          "INSERT INTO documents (id, matter_id, file_name, link, sent) VALUES (?, ?, ?, ?, ?)",
        ).run("doc-clean", "matter-clean", "Clean file", makeLocalFileLink(stored.relativePath), 0);
      } finally {
        db.close();
      }

      return auditDatabase({ dbPath, dataRoot });
    }

    function assertIssue(report: { issues: Array<{ type: string }> }, type: string) {
      assert(report.issues.some((issue) => issue.type === type), \`Expected audit issue type: \${type}.\`);
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
