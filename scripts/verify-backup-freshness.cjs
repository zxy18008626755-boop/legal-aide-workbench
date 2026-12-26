const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-backup-freshness-"));
const runnerSourcePath = path.join(tempDir, "backup-freshness-runner.ts");
const runnerPath = path.join(tempDir, "backup-freshness-runner.cjs");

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
      logLevel: "silent",
    });
    await require(runnerPath);
    console.log("Backup freshness verifier passed.");
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function createRunnerSource() {
  return `
    import assert from "node:assert/strict";
    import { getBackupFreshness } from "../src/components/system-health/backup-freshness";

    const now = new Date("2026-07-18T12:00:00.000Z");
    const atDaysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

    assert.deepEqual(getBackupFreshness("2026-07-19T12:00:00.000Z", now), {
      tone: "success",
      label: "备份状态正常",
    });
    assert.deepEqual(getBackupFreshness(atDaysAgo(7), now), {
      tone: "success",
      label: "备份状态正常",
    });
    assert.deepEqual(getBackupFreshness(atDaysAgo(8), now), {
      tone: "warning",
      label: "建议近期重新备份",
    });
    assert.deepEqual(getBackupFreshness(atDaysAgo(30), now), {
      tone: "warning",
      label: "建议近期重新备份",
    });
    assert.deepEqual(getBackupFreshness(atDaysAgo(31), now), {
      tone: "danger",
      label: "较长时间未备份",
    });
  `;
}
