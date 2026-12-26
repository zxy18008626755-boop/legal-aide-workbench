const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-backup-smoke-"));
const runnerSourcePath = path.join(tempDir, "backup-smoke-runner.ts");
const runnerPath = path.join(tempDir, "backup-smoke.cjs");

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

    const verification = require(runnerPath);
    await verification;
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function createAliasPlugin() {
  return {
    name: "legal-aide-path-alias",
    setup(esbuild) {
      esbuild.onResolve({ filter: /^@\// }, (args) => {
        const relativePath = args.path.slice(2);
        const absolutePath = path.join(root, "src", relativePath);
        for (const candidate of [`${absolutePath}.ts`, `${absolutePath}.tsx`, absolutePath]) {
          if (fs.existsSync(candidate)) return { path: candidate };
        }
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
    import { createFullBackup } from "../src/main/backup-service";

    module.exports = verifyBackup();

    async function verifyBackup() {
      const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-backup-smoke-"));
      const dataRoot = path.join(tempRoot, "source-data");
      const destinationRoot = path.join(tempRoot, "backups");
      const emptyDataRoot = path.join(tempRoot, "empty-source-data");
      const emptyDestinationRoot = path.join(tempRoot, "empty-backups");
      const fixedNow = new Date("2026-07-14T06:30:00.000Z");
      fs.mkdirSync(dataRoot, { recursive: true });
      fs.mkdirSync(destinationRoot, { recursive: true });
      fs.mkdirSync(emptyDataRoot, { recursive: true });
      fs.mkdirSync(emptyDestinationRoot, { recursive: true });

      const db = openDatabase(path.join(dataRoot, "legal-aide.sqlite"));
      const emptyDb = openDatabase(path.join(emptyDataRoot, "legal-aide.sqlite"));

      try {
        db.exec("CREATE TABLE sample (id TEXT PRIMARY KEY, value TEXT NOT NULL)");
        db.prepare("INSERT INTO sample VALUES (?, ?)").run("sample-1", "kept");
        emptyDb.exec("CREATE TABLE sample (id TEXT PRIMARY KEY, value TEXT NOT NULL)");

        const nestedRoot = path.join(dataRoot, "files", "2026-07-14", "nested");
        fs.mkdirSync(nestedRoot, { recursive: true });
        fs.writeFileSync(path.join(dataRoot, "files", "2026-07-14", "a.txt"), "alpha");
        fs.writeFileSync(path.join(nestedRoot, "b.txt"), "beta");

        const result = await createFullBackup({
          db,
          dataRoot,
          destinationRoot,
          appVersion: "test-version",
          now: fixedNow,
        });

        assert(fs.existsSync(result.backupPath), "Completed backup directory should exist.");
        assert(!path.basename(result.backupPath).includes(".partial-"), "Completed backup must not look partial.");
        assertSnapshotReadable(result.backupPath);
        assertArchivedFiles(result.backupPath);
        assertManifest(result.backupPath, result, dataRoot);
        assertRecoveryInstructions(result.backupPath);

        const second = await createFullBackup({
          db,
          dataRoot,
          destinationRoot,
          appVersion: "test-version",
          now: fixedNow,
        });
        assert(second.backupPath !== result.backupPath, "A same-time backup must not overwrite an existing backup.");
        assert(fs.existsSync(result.backupPath), "The first backup should remain after a naming collision.");

        const empty = await createFullBackup({
          db: emptyDb,
          dataRoot: emptyDataRoot,
          destinationRoot: emptyDestinationRoot,
          appVersion: "test-version",
          now: fixedNow,
        });
        const emptyManifest = JSON.parse(fs.readFileSync(path.join(empty.backupPath, "backup-manifest.json"), "utf8"));
        assert(fs.statSync(path.join(empty.backupPath, "files")).isDirectory(), "A missing source archive should produce an empty files directory.");
        assert(emptyManifest.archive.fileCount === 0, "An empty archive should report zero files.");
        assert(emptyManifest.archive.totalBytes === 0, "An empty archive should report zero bytes.");

        const beforeFailure = fs.readdirSync(destinationRoot).sort();
        let failureMessage = "";
        try {
          await createFullBackup({
            db,
            dataRoot,
            destinationRoot,
            appVersion: "test-version",
            now: fixedNow,
            copyArchive: async () => {
              throw new Error("forced copy failure");
            },
          });
        } catch (error) {
          failureMessage = error instanceof Error ? error.message : String(error);
        }
        assert(failureMessage.includes("forced copy failure"), "The injected copy failure should be reported.");
        const afterFailure = fs.readdirSync(destinationRoot).sort();
        assert(JSON.stringify(afterFailure) === JSON.stringify(beforeFailure), "A failed backup must not leave a final or partial directory.");
        assert(db.prepare("SELECT value FROM sample WHERE id = ?").get("sample-1").value === "kept", "Backup creation must not change source data.");

        console.log("Full backup smoke verified:");
        console.log("- SQLite snapshot opened and retained source records");
        console.log("- nested archived files retained content, count, and size");
        console.log("- manifest and recovery instructions were complete");
        console.log("- same-time backups did not overwrite existing backups");
        console.log("- missing source archive produced a valid empty archive");
        console.log("- injected failure left no final or partial backup");
      } finally {
        db.close();
        emptyDb.close();
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    }

    function assertSnapshotReadable(backupPath: string) {
      const snapshot = openDatabase(path.join(backupPath, "legal-aide.sqlite"));
      try {
        const row = snapshot.prepare("SELECT value FROM sample WHERE id = ?").get("sample-1") as { value: string };
        assert(row.value === "kept", "The backup database should contain the source record.");
        assert(snapshot.pragma("quick_check", { simple: true }) === "ok", "The backup database should pass quick_check.");
      } finally {
        snapshot.close();
      }
    }

    function assertArchivedFiles(backupPath: string) {
      assert(fs.readFileSync(path.join(backupPath, "files", "2026-07-14", "a.txt"), "utf8") === "alpha", "First archived file content should match.");
      assert(fs.readFileSync(path.join(backupPath, "files", "2026-07-14", "nested", "b.txt"), "utf8") === "beta", "Nested archived file content should match.");
    }

    function assertManifest(
      backupPath: string,
      result: { archiveFileCount: number; archiveBytes: number; totalBytes: number },
      sourceDataRoot: string,
    ) {
      const manifest = JSON.parse(fs.readFileSync(path.join(backupPath, "backup-manifest.json"), "utf8"));
      assert(manifest.formatVersion === 1, "Manifest format version should be 1.");
      assert(manifest.createdAt === "2026-07-14T06:30:00.000Z", "Manifest should use the requested creation time.");
      assert(manifest.appVersion === "test-version", "Manifest should include the app version.");
      assert(manifest.database.fileName === "legal-aide.sqlite", "Manifest should name the snapshot database.");
      assert(manifest.database.quickCheck === "ok", "Manifest should record a successful quick_check.");
      assert(manifest.archive.directory === "files", "Manifest should name the archive directory.");
      assert(manifest.archive.fileCount === 2 && result.archiveFileCount === 2, "Manifest and result should report two archived files.");
      assert(manifest.archive.totalBytes === 9 && result.archiveBytes === 9, "Manifest and result should report nine archived bytes.");
      assert(manifest.archive.fileSizes["2026-07-14/a.txt"] === 5, "Manifest should list the relative archive path and byte count.");
      assert(manifest.archive.fileSizes["2026-07-14/nested/b.txt"] === 4, "Manifest should include nested entries by their relative path.");
      assert(manifest.totalBytes === manifest.database.size + 9, "Manifest total should equal database and archive bytes.");
      assert(result.totalBytes === manifest.totalBytes, "Result total should match the manifest total.");
      assert(!JSON.stringify(manifest).includes(sourceDataRoot), "Manifest must not expose the absolute source path.");
    }

    function assertRecoveryInstructions(backupPath: string) {
      const text = fs.readFileSync(path.join(backupPath, "恢复说明.txt"), "utf8");
      assert(text.includes("完整备份"), "Recovery instructions should explain the backup type.");
      assert(text.includes("关闭应用"), "Recovery instructions should require closing the app.");
      assert(text.includes("当前版本尚未提供一键恢复"), "Recovery instructions should state the restore boundary.");
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) throw new Error(message);
    }
  `;
}
