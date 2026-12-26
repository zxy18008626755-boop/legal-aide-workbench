const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-backup-state-smoke-"));
const runnerSourcePath = path.join(tempDir, "backup-state-smoke-runner.ts");
const runnerPath = path.join(tempDir, "backup-state-smoke.cjs");

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});

async function main() {
  try {
    fs.writeFileSync(runnerSourcePath, createRunnerSource());
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["better-sqlite3"],
      logLevel: "silent",
    });

    await require(runnerPath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function createRunnerSource() {
  return `
    import assert from "node:assert/strict";
    import fs from "node:fs";
    import path from "node:path";
    import BetterSqlite3 from "better-sqlite3";
    import { createBackupStateService } from "../src/main/backup-state-service";
    import type { BackupManifest, BackupResult } from "../src/shared/types";

    module.exports = verifyBackupState();

    async function verifyBackupState() {
      const tempRoot = fs.mkdtempSync(path.join(__dirname, "test-data-"));
      const dataRoot = path.join(tempRoot, "data-root");
      const receiptPath = path.join(dataRoot, "backup-state", "latest-success.json");

      try {
        const result = await createValidBackup(tempRoot, "first", "2026-07-18T08:00:00.000Z");
        const state = createBackupStateService(dataRoot);
        assert.deepEqual(await state.readStatus(), { state: "never" });
        console.log("PASS never");

        await state.remember(result);
        const afterRestart = createBackupStateService(dataRoot);
        assert.deepEqual(await afterRestart.readStatus(), { state: "available", result });
        assert.equal(await afterRestart.resolveRevealableManifest(result.backupPath), path.join(result.backupPath, "backup-manifest.json"));
        console.log("PASS restart persistence");

        const contractFailures: string[] = [];
        await state.remember({ ...result, runtimeExtra: "must-not-be-persisted" });
        const projectedReceipt = JSON.parse(await fs.promises.readFile(receiptPath, "utf8"));
        if (Object.hasOwn(projectedReceipt, "runtimeExtra")) {
          contractFailures.push("remember() persisted a runtime extra property");
        }

        await writeReceipt(receiptPath, {
          formatVersion: 1,
          ...result,
          plantedExtra: "must-not-be-returned",
        });
        const projectedStatus = await afterRestart.readStatus();
        if (
          projectedStatus.state === "available" &&
          Object.hasOwn(projectedStatus.result, "plantedExtra")
        ) {
          contractFailures.push("readStatus() returned a planted receipt property");
        }

        await state.remember(result);
        const fullResultResolver = (afterRestart as any).resolveVerifiedResultManifest;
        if (typeof fullResultResolver !== "function") {
          contractFailures.push("resolveVerifiedResultManifest() is missing");
        } else {
          const expectedManifestPath = path.join(result.backupPath, "backup-manifest.json");
          assert.equal(
            await fullResultResolver.call(afterRestart, result),
            expectedManifestPath,
          );
          const originalManifest = await fs.promises.readFile(expectedManifestPath, "utf8");
          const alteredManifest = JSON.parse(originalManifest);
          alteredManifest.archive.totalBytes += 1;
          await fs.promises.writeFile(expectedManifestPath, JSON.stringify(alteredManifest), "utf8");
          assert.equal(await fullResultResolver.call(afterRestart, result), null);
          await fs.promises.writeFile(expectedManifestPath, originalManifest, "utf8");
        }

        assert.deepEqual(
          contractFailures,
          [],
          "Backup state contract failures:\\n" + contractFailures.join("\\n"),
        );
        console.log("PASS exact projection and full-result resolution");

        const legacyFile = path.join(result.backupPath, "files", "a.txt");
        await fs.promises.unlink(legacyFile);
        assert.deepEqual(await afterRestart.readStatus(), {
          state: "invalid",
          message: "备份归档的文件数量或总大小与清单不符。",
          result,
        });
        console.log("PASS detects missing archived files in older backups");

        await fs.promises.rm(result.backupPath, { recursive: true });
        assert.equal((await afterRestart.readStatus()).state, "missing");
        console.log("PASS missing");

        const validReceipt = { formatVersion: 1, ...result };
        await writeReceipt(receiptPath, { formatVersion: 99 });
        assert.equal((await afterRestart.readStatus()).state, "invalid");
        await writeReceipt(receiptPath, { ...validReceipt, backupPath: "relative/path" });
        assert.equal((await afterRestart.readStatus()).state, "invalid");
        await writeReceipt(receiptPath, { ...validReceipt, totalBytes: Number.NaN });
        assert.equal((await afterRestart.readStatus()).state, "invalid");
        console.log("PASS invalid receipt");

        await createValidBackup(tempRoot, "first", result.createdAt);
        const firstManifestPath = path.join(result.backupPath, "backup-manifest.json");
        const alteredManifest = JSON.parse(await fs.promises.readFile(firstManifestPath, "utf8"));
        alteredManifest.archive.totalBytes += 1;
        await fs.promises.writeFile(firstManifestPath, JSON.stringify(alteredManifest), "utf8");
        await writeReceipt(receiptPath, validReceipt);
        assert.equal((await afterRestart.readStatus()).state, "invalid");
        console.log("PASS invalid manifest");

        const second = await createValidBackup(tempRoot, "second", "2026-07-18T09:00:00.000Z", true);
        await state.remember(second);
        assert.deepEqual(await afterRestart.readStatus(), { state: "available", result: second });
        assert.equal(await afterRestart.resolveRevealableManifest(result.backupPath), null);
        assert.equal(await afterRestart.resolveRevealableManifest(second.backupPath), path.join(second.backupPath, "backup-manifest.json"));
        console.log("PASS replacement");

        const archivePath = path.join(second.backupPath, "files");
        const expectedFile = path.join(archivePath, "nested", "b.txt");
        const movedFile = path.join(archivePath, "moved.txt");
        await fs.promises.rename(expectedFile, movedFile);
        assert.deepEqual(await afterRestart.readStatus(), {
          state: "invalid",
          message: "备份缺少归档文件 files/nested/b.txt。",
          result: second,
        });
        assert.equal(await afterRestart.resolveRevealableManifest(second.backupPath), null);
        assert.equal(await afterRestart.resolveVerifiedResultManifest(second), null);
        await fs.promises.rename(movedFile, expectedFile);
        console.log("PASS reports a missing archive path even when its size and file count match");

        const databasePath = path.join(second.backupPath, "legal-aide.sqlite");
        const database = await fs.promises.readFile(databasePath);
        await fs.promises.unlink(databasePath);
        assert.deepEqual(await afterRestart.readStatus(), {
          state: "invalid",
          message: "备份缺少数据库文件 legal-aide.sqlite。",
          result: second,
        });
        assert.equal(fs.existsSync(databasePath), false);
        await fs.promises.writeFile(databasePath, Buffer.alloc(database.length));
        assert.deepEqual(await afterRestart.readStatus(), {
          state: "invalid",
          message: "备份数据库无法打开或未通过完整性检查。",
          result: second,
        });
        await fs.promises.writeFile(databasePath, database);
        assert.deepEqual(await afterRestart.readStatus(), { state: "available", result: second });
        assert.deepEqual(await fs.promises.readFile(databasePath), database);
        console.log("PASS missing and unreadable snapshots are detected; repaired backup is readable");

        const failingState = createBackupStateService(dataRoot, {
          writeReceipt: async () => {
            throw new Error("forced receipt write failure");
          },
        });
        await assert.rejects(() => failingState.remember(second), /forced receipt write failure/);
        assert.equal(fs.statSync(second.backupPath).isDirectory(), true);
        console.log("PASS failure preservation");
      } finally {
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    }

    async function createValidBackup(
      tempRoot: string,
      name: string,
      createdAt: string,
      includeFileSizes = false,
    ): Promise<BackupResult> {
      const backupPath = path.join(tempRoot, "backups", name);
      const archivePath = path.join(backupPath, "files");
      await fs.promises.mkdir(path.join(archivePath, "nested"), { recursive: true });
      await fs.promises.writeFile(path.join(archivePath, "a.txt"), "alpha");
      await fs.promises.writeFile(path.join(archivePath, "nested", "b.txt"), "beta");
      const databasePath = path.join(backupPath, "legal-aide.sqlite");
      const db = new BetterSqlite3(databasePath);
      try {
        db.exec("CREATE TABLE sample (id INTEGER PRIMARY KEY)");
      } finally {
        db.close();
      }
      const databaseBytes = (await fs.promises.stat(databasePath)).size;
      const archiveFileCount = 2;
      const archiveBytes = 9;
      const totalBytes = databaseBytes + archiveBytes;
      const manifest: BackupManifest = {
        formatVersion: 1,
        createdAt,
        appVersion: "test-version",
        database: { fileName: "legal-aide.sqlite", size: databaseBytes, quickCheck: "ok" },
        archive: {
          directory: "files",
          fileCount: archiveFileCount,
          totalBytes: archiveBytes,
          ...(includeFileSizes ? { fileSizes: { "a.txt": 5, "nested/b.txt": 4 } } : {}),
        },
        totalBytes,
      };
      await fs.promises.writeFile(path.join(backupPath, "backup-manifest.json"), JSON.stringify(manifest), "utf8");
      return { backupPath, createdAt, databaseBytes, archiveFileCount, archiveBytes, totalBytes };
    }

    async function writeReceipt(filePath: string, receipt: unknown) {
      await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
      await fs.promises.writeFile(filePath, JSON.stringify(receipt), "utf8");
    }
  `;
}
