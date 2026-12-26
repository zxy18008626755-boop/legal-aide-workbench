const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-legal-stage-advance-smoke-"));
const runnerSourcePath = path.join(tempDir, "legal-stage-advance-smoke-runner.ts");
const runnerPath = path.join(tempDir, "legal-stage-advance-smoke.cjs");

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

    const projectRoot = ${JSON.stringify(projectRoot)};
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-stage-advance-smoke-"));
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const db = openDatabase(dbPath);

    try {
      runMigrations(db, path.join(projectRoot, "migrations"));
      const repositories = createRepositories(db);
      const matterId = repositories.upsert("matters", {
        name: "Stage Advance Smoke Matter",
        type: "刑事案件",
        client: "Smoke Client",
        stage: "刑事拘留",
        start_date: "2026-07-01",
        status: "active",
      });
      repositories.upsert("case_deadline_positions", {
        id: "smoke-position-current",
        case_id: matterId,
        case_type: "criminal",
        current_stage_code: "criminal_detention",
        deadline_rule_id: "detention_request_arrest_normal_3_days",
        start_date: "2026-07-10",
        base_due_date: "2026-07-13",
        final_due_date: "2026-07-13",
        remaining_days: -1,
        elapsed_days: 4,
        total_days: 3,
        deadline_status: "overdue",
        warning_level: "overdue",
        is_extended: false,
        is_suspended: false,
        next_stage_code: "request_arrest_by_public_security",
      });

      const beforeMissingAdvanceVersion = snapshotCase(repositories, matterId);
      expectThrows(
        () => repositories.advanceLegalStage({
          caseId: matterId,
          expectedCurrentStageCode: "criminal_detention",
          targetStageCode: "request_arrest_by_public_security",
          startDate: "2026-07-14",
        } as any),
        "An advance without the current position id should be rejected.",
      );
      assert(
        snapshotCase(repositories, matterId) === beforeMissingAdvanceVersion,
        "A missing advance version must not change any case data.",
      );

      const result = repositories.advanceLegalStage({
        caseId: matterId,
        expectedPositionId: "smoke-position-current",
        expectedCurrentStageCode: "criminal_detention",
        targetStageCode: "request_arrest_by_public_security",
        startDate: "2026-07-14",
      });

      assert(result.previousStageCode === "criminal_detention", "The previous stage should be returned.");
      assert(result.currentStageCode === "request_arrest_by_public_security", "The target stage should become current.");

      const matter = repositories.list("matters").find((item) => item.id === matterId);
      assert(matter?.stage === "公安机关提请批准逮捕", "The matter stage label should stay in sync.");
      assert(matter?.start_date === "2026-07-01", "Advancing a stage must not overwrite the matter start date.");

      const positions = repositories.list("case_deadline_positions").filter((item) => item.case_id === matterId);
      assert(positions.length === 2, "Advancing should create a new position and preserve prior stage history.");
      assert(positions[0]?.id === result.positionId, "The new stage position should be the current position.");
      assert(positions[0]?.current_stage_code === "request_arrest_by_public_security", "The new position should use the target stage.");

      const events = repositories.list("case_deadline_events").filter((item) => item.case_id === matterId);
      assert(events.some((item) => item.stage_code === "criminal_detention" && !item.set_as_current), "The prior stage completion should be recorded.");
      assert(events.some((item) => item.stage_code === "request_arrest_by_public_security" && item.set_as_current), "The target stage start should be recorded.");

      const beforeInvalid = snapshotCase(repositories, matterId);
      expectThrows(
        () => repositories.advanceLegalStage({
          caseId: matterId,
          expectedPositionId: result.positionId,
          expectedCurrentStageCode: "request_arrest_by_public_security",
          targetStageCode: "closed",
          startDate: "2026-07-15",
        }),
        "An unconfigured jump should be rejected.",
      );
      assert(snapshotCase(repositories, matterId) === beforeInvalid, "A rejected advance must not partially change any table.");

      const setResult = repositories.setLegalStage({
        caseId: matterId,
        expectedPositionId: result.positionId,
        expectedCurrentStageCode: "request_arrest_by_public_security",
        targetStageCode: "procuratorate_arrest_review",
        startDate: "2026-07-15",
        deadlineRuleId: "procuratorate_arrest_review",
        criminalMeasure: {
          measureType: "arrest",
          startDate: "2026-07-15",
        },
      });
      assert(setResult.currentStageCode === "procuratorate_arrest_review", "Manual stage correction should return the selected stage.");
      const correctedMatter = repositories.list("matters").find((item) => item.id === matterId);
      assert(correctedMatter?.stage === "检察院审查批准逮捕", "Manual stage correction should sync the matter stage label.");
      assert(correctedMatter?.start_date === "2026-07-01", "Manual stage correction must preserve the matter start date.");
      const correctedPosition = repositories.list("case_deadline_positions").find((item) => item.case_id === matterId);
      assert(correctedPosition?.current_stage_code === "procuratorate_arrest_review", "Manual stage correction should create the current position atomically.");
      assert(correctedPosition?.deadline_rule_id === "procuratorate_arrest_review", "Manual stage correction should keep the selected deadline rule.");
      const currentMeasure = repositories.list("criminal_measure_timeline").find((item) => item.case_id === matterId && item.current);
      assert(currentMeasure?.measure_type === "arrest", "Manual stage correction should update the criminal measure in the same transaction.");

      const secondAdvance = repositories.advanceLegalStage({
        caseId: matterId,
        expectedPositionId: correctedPosition?.id ?? null,
        expectedCurrentStageCode: "procuratorate_arrest_review",
        targetStageCode: "investigation_after_arrest",
        startDate: "2026-07-16",
        deadlineRuleId: "arrested_investigation_detention_normal",
      });
      assert(
        secondAdvance.currentStageCode === "investigation_after_arrest",
        "Rule aliases should normalize to procedure node codes on later advances.",
      );
      const secondPosition = repositories.list("case_deadline_positions").find((item) => item.case_id === matterId);
      assert(
        secondPosition?.current_stage_code === "investigation_after_arrest",
        "The stored current stage should always use the procedure node code.",
      );
      const correctedSameStage = repositories.setLegalStage({
        caseId: matterId,
        expectedPositionId: secondPosition?.id ?? null,
        expectedCurrentStageCode: "investigation_after_arrest",
        targetStageCode: "investigation_after_arrest",
        startDate: "2026-07-17",
        deadlineRuleId: "arrested_investigation_detention_normal",
        event: {
          title: "逮捕材料触发阶段修正",
          eventDate: "2026-07-17",
          linkedFileIds: ["smoke-file-id"],
          notes: "Smoke linked event",
        },
      });
      const linkedEvent = repositories
        .list("case_deadline_events")
        .find((item) => item.event_title === "逮捕材料触发阶段修正");
      assert(
        linkedEvent?.set_as_current && linkedEvent.linked_file_ids === '["smoke-file-id"]',
        "A document-triggered stage event should be saved in the same transaction.",
      );
      const beforeStaleCorrection = snapshotCase(repositories, matterId);
      expectThrows(
        () =>
          repositories.setLegalStage({
            caseId: matterId,
            expectedPositionId: secondPosition?.id ?? null,
            expectedCurrentStageCode: "investigation_after_arrest",
            targetStageCode: "investigation_after_arrest",
            startDate: "2026-07-18",
            deadlineRuleId: "arrested_investigation_detention_normal",
          }),
        "A stale same-stage correction should be rejected by position id.",
      );
      assert(
        snapshotCase(repositories, matterId) === beforeStaleCorrection,
        "A stale same-stage correction must not overwrite newer dates or rules.",
      );
      assert(correctedSameStage.positionId !== secondPosition?.id, "A successful correction should return the new current position id.");

      const changedTypeMatterId = repositories.upsert("matters", {
        name: "Changed Case Type Matter",
        type: "刑事案件",
        client: "Smoke Client",
        stage: "刑事拘留",
        start_date: "2026-07-01",
        status: "active",
      });
      const oldTypePositionId = repositories.upsert("case_deadline_positions", {
        case_id: changedTypeMatterId,
        case_type: "criminal",
        current_stage_code: "criminal_detention",
        deadline_rule_id: "detention_request_arrest_normal_3_days",
        start_date: "2026-07-10",
        deadline_status: "running",
        warning_level: "none",
        is_extended: false,
        is_suspended: false,
      });
      repositories.upsert("matters", { id: changedTypeMatterId, type: "民事案件" });
      repositories.setLegalStage({
        caseId: changedTypeMatterId,
        expectedPositionId: oldTypePositionId,
        expectedCurrentStageCode: "criminal_detention",
        targetStageCode: "civil_case_filing_review",
        startDate: "2026-07-19",
        deadlineRuleId: "civil_case_filing_review",
      });
      const changedTypePosition = repositories
        .list("case_deadline_positions")
        .find((item) => item.case_id === changedTypeMatterId);
      assert(
        changedTypePosition?.case_type === "civil" &&
          changedTypePosition.current_stage_code === "civil_case_filing_review",
        "Manual correction should follow the matter's updated case type instead of an old position type.",
      );

      const legacyMatterId = repositories.upsert("matters", {
        name: "Legacy Rule Code Matter",
        type: "刑事案件",
        client: "Smoke Client",
        stage: "逮捕后侦查羁押期限：一般",
        start_date: "2026-07-01",
        status: "active",
      });
      const legacyPositionId = repositories.upsert("case_deadline_positions", {
        case_id: legacyMatterId,
        case_type: "criminal",
        current_stage_code: "arrested_investigation_detention_normal",
        deadline_rule_id: "arrested_investigation_detention_normal",
        start_date: "2026-07-10",
        deadline_status: "running",
        warning_level: "none",
        is_extended: false,
        is_suspended: false,
      });
      const legacyAdvance = repositories.advanceLegalStage({
        caseId: legacyMatterId,
        expectedPositionId: legacyPositionId,
        expectedCurrentStageCode: "investigation_after_arrest",
        targetStageCode: "transfer_review_prosecution",
        startDate: "2026-07-20",
      });
      assert(
        legacyAdvance.previousStageCode === "investigation_after_arrest" &&
          legacyAdvance.currentStageCode === "transfer_review_prosecution",
        "Legacy positions containing a rule code should normalize and continue advancing.",
      );

      console.log("Legal stage advance smoke verified:");
      console.log("- next legal stage advanced atomically");
      console.log("- matter and deadline position stayed in sync");
      console.log("- stage history was preserved as events");
      console.log("- invalid jumps left the database unchanged");
      console.log("- manual stage corrections saved position, matter and measure atomically");
      console.log("- multi-step advances normalized deadline rule aliases to procedure nodes");
      console.log("- stale same-stage corrections were rejected by current position id");
      console.log("- manual corrections followed the matter's updated case type");
      console.log("- legacy rule-code positions continued through normalized procedure nodes");
    } finally {
      db.close();
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    function snapshotCase(repositories: ReturnType<typeof createRepositories>, matterId: string) {
      return JSON.stringify({
        matter: repositories.list("matters").find((item) => item.id === matterId),
        positions: repositories.list("case_deadline_positions").filter((item) => item.case_id === matterId),
        events: repositories.list("case_deadline_events").filter((item) => item.case_id === matterId),
      });
    }

    function expectThrows(callback: () => unknown, message: string) {
      try {
        callback();
      } catch {
        return;
      }
      throw new Error(message);
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) throw new Error(message);
    }
  `;
}
