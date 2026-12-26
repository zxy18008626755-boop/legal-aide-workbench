const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-intake-workflow-smoke-"));
const runnerSourcePath = path.join(tempDir, "intake-workflow-smoke-runner.ts");
const runnerPath = path.join(tempDir, "intake-workflow-smoke.cjs");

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

    await require(runnerPath);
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
    import { throws } from "node:assert/strict";
    import fs from "node:fs";
    import { randomUUID } from "node:crypto";
    import path from "node:path";
    import { openDatabase } from "../src/db/connection";
    import { runMigrations } from "../src/db/migrate";
    import { createRepositories } from "../src/db/repositories";
    import { analyzeTaskIntake } from "../src/lib/ai-intake";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const tempRoot = path.join(__dirname, "data");
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const db = openDatabase(dbPath);

    module.exports = main();

    async function main() {
      try {
        runMigrations(db, path.join(projectRoot, "migrations"));
        const repositories = createRepositories(db);

        const existingMatterId = repositories.upsert("matters", {
          name: "Existing Intake Matter",
          type: "criminal",
          client: "Smoke Client",
          start_date: "2026-07-07",
          status: "active",
        });

        const existingDraft = await analyzeTaskIntake({
          data: {
            currentDate: "2026-07-07",
            selectedMatterId: existingMatterId,
            matters: [
              {
                id: existingMatterId,
                name: "Existing Intake Matter",
                type: "criminal",
                client: "Smoke Client",
                case_number: null,
                opponent: null,
                stage: null,
              },
            ],
            text: "Tomorrow contact client for materials; 7/10 submit review memo.",
          },
        });

        const existingResult = repositories.saveIntakeDraft({
          submissionId: randomUUID(),
          draft: existingDraft,
          selectedMatterId: existingMatterId,
        });

        assert(existingResult.matterId === existingMatterId, "Existing matter workflow should keep the selected matter id.");
        assert(existingResult.createdMatterId === null, "Existing matter workflow should not create a duplicate matter.");
        assert(existingResult.tasksCreated === existingDraft.tasks.length, "Every intake task should be saved.");
        assert(
          existingResult.deadlinesCreated === existingDraft.deadlines.filter((item) => item.due_date).length,
          "Only dated intake deadlines should be saved.",
        );

        const existingTodos = repositories
          .list("todos")
          .filter((todo) => todo.matter_id === existingMatterId);
        assert(existingTodos.length === existingDraft.tasks.length, "Saved todos should be linked to the existing matter.");
        assert(
          existingTodos.every((todo) => todo.status && todo.priority && todo.next_action !== undefined),
          "Saved todos should preserve operational fields.",
        );

        const expresslySelectedMatterId = repositories.upsert("matters", {
          name: "Explicitly Selected Matter",
          type: "criminal",
          status: "active",
        });
        const override = repositories.saveIntakeDraft({
          submissionId: randomUUID(),
          draft: existingDraft,
          selectedMatterId: expresslySelectedMatterId,
        });
        assert(override.matterId === expresslySelectedMatterId, "An explicitly selected case must win over the inferred case.");
        assert(
          repositories.list("todos").filter((todo) => todo.matter_id === existingMatterId).length === existingTodos.length,
          "A conflicting inferred case must not receive the new tasks.",
        );
        assert(
          repositories.list("todos").filter((todo) => todo.matter_id === expresslySelectedMatterId).length === override.tasksCreated,
          "All tasks must be saved under the explicitly selected case.",
        );

        const newDraft = await analyzeTaskIntake({
          data: {
            currentDate: "2026-07-07",
            selectedMatterId: null,
            matters: [],
            text: "New case intake: file preservation application by 2026-07-12; call court by 2026-07-13.",
          },
        });

        newDraft.deadlines.push({ ...newDraft.deadlines[0], due_date: null });
        const submission = {
          submissionId: randomUUID(),
          draft: newDraft,
          selectedMatterId: null,
        };

        const snapshotCounts = () => (["matters", "todos", "deadlines"] as const)
          .map((table) => repositories.list(table).length)
          .join(",");
        const beforeFailure = snapshotCounts();
        db.exec("CREATE TEMP TRIGGER fail_final_intake_deadline BEFORE INSERT ON deadlines " +
          "WHEN NEW.due_date = '2026-07-13' BEGIN SELECT RAISE(ABORT, 'intake write failed'); END");
        throws(() => repositories.saveIntakeDraft(submission), /intake write failed/,
          "The final deadline insert should fail after earlier writes.");
        assert(snapshotCounts() === beforeFailure, "A failed final deadline insert must roll back the entire draft.");
        db.exec("DROP TRIGGER fail_final_intake_deadline");

        const newResult = repositories.saveIntakeDraft(submission);

        assert(newResult.createdMatterId && newResult.matterId === newResult.createdMatterId, "New matter workflow should create and use a matter id.");
        const createdMatter = repositories.list("matters").find((matter) => matter.id === newResult.matterId);
        assert(createdMatter?.name === newDraft.case_match.new_matter.name, "Created matter should use the draft name.");

        const newTodos = repositories.list("todos").filter((todo) => todo.matter_id === newResult.matterId);
        assert(newTodos.length === newDraft.tasks.length, "New matter todos should be persisted.");

        const newDeadlines = repositories.list("deadlines").filter((deadline) => deadline.matter_id === newResult.matterId);
        assert(newDeadlines.length === newDraft.deadlines.filter((item) => item.due_date).length, "New matter deadlines should be persisted.");
        assert(newDeadlines.every((deadline) => deadline.confirmed === false), "AI-created deadlines should remain unconfirmed.");

        const afterRetry = snapshotCounts();
        repositories.upsert("todos", { id: newTodos[0].id, title: "Edited after save" });
        const replay = repositories.saveIntakeDraft(submission);
        assert(JSON.stringify(replay) === JSON.stringify(newResult), "A replay after commit should return the original result.");
        assert(snapshotCounts() === afterRetry, "Replaying a committed draft must not duplicate records.");
        assert(repositories.list("todos").some((todo) => todo.id === newTodos[0].id && todo.title === "Edited after save"), "Replaying should preserve later edits.");

        console.log("AI intake workflow smoke verified:");
        console.log("- existing matter intake persisted without duplicate matter");
        console.log("- the selected case took precedence over a conflicting match");
        console.log("- new matter intake created a matter and linked records");
        console.log("- todos and deadlines round-tripped through repositories");
        console.log("- a failed final deadline insert rolled back every write and could be retried");
        console.log("- replay after commit returned the original result without changing records");
      } finally {
        db.close();
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
