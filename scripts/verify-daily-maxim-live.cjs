const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-daily-maxim-live-"));
const runnerSourcePath = path.join(tempDir, "runner.ts");
const runnerPath = path.join(tempDir, "runner.cjs");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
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
    setup(context) {
      context.onResolve({ filter: /^@\// }, (args) => {
        const absolutePath = path.join(root, "src", args.path.slice(2));
        for (const candidate of [`${absolutePath}.ts`, `${absolutePath}.tsx`, absolutePath]) {
          if (fs.existsSync(candidate)) return { path: candidate };
        }
        return { path: absolutePath };
      });
    },
  };
}

function createRunnerSource() {
  return `
    import { createDailyMaximService } from "../src/main/daily-maxim-service";
    import { generateDailyMaximCandidates, verifyCandidateWithWikisource } from "../src/main/daily-maxim-sources";
    import type { DailyMaximDraft, DailyMaximRecord } from "../src/shared/types";

    module.exports = run();

    async function run() {
      const repository = createFakeRepository();
      let generationAttempts = 0;
      let candidateCount = 0;
      let verificationAttempts = 0;
      let verifiedCount = 0;
      let generationError = "";
      const service = createDailyMaximService({
        repository,
        generateCandidates: async (recentTexts) => {
          generationAttempts += 1;
          try {
            const candidates = await generateDailyMaximCandidates(recentTexts);
            candidateCount += candidates.length;
            return candidates;
          } catch (error) {
            generationError = error instanceof Error ? error.message : "unknown model error";
            throw error;
          }
        },
        verifyCandidate: async (candidate) => {
          verificationAttempts += 1;
          const verified = await verifyCandidateWithWikisource(candidate);
          if (verified) verifiedCount += 1;
          return verified;
        },
      });

      const first = await service.getToday();
      if (first.deliveryMode !== "network" || first.verificationStatus !== "verified") {
        throw new Error(
          "Live daily maxim did not reach a verified network result: " +
            JSON.stringify({ generationAttempts, candidateCount, verificationAttempts, verifiedCount, generationError }),
        );
      }
      const source = new URL(first.sourceUrl || "");
      assert(source.protocol === "https:" && source.hostname === "zh.wikisource.org" && source.pathname.startsWith("/wiki/"), "Live source URL escaped the allowlist.");
      const sameProcess = await service.getToday();
      assert(sameProcess.text === first.text, "Same-process same-day maxim changed.");

      const restarted = createDailyMaximService({
        repository,
        generateCandidates: async () => { throw new Error("restart should use stored date"); },
        verifyCandidate: async () => null,
      });
      const cached = await restarted.getToday();
      assert(cached.deliveryMode === "cache" && cached.text === first.text, "Restart cache did not preserve today's maxim.");

      console.log("Live daily maxim verified:");
      console.log("- " + first.text + " " + first.attribution);
      console.log("- source: " + first.sourceUrl);
      console.log("- same-day process and restart caches preserved the quote");
    }

    function createFakeRepository() {
      const rows: DailyMaximRecord[] = [];
      return {
        getByDate(date: string) {
          return rows.find((row) => row.display_date === date) ?? null;
        },
        listRecent(limit = 370) {
          return rows.slice().sort((a, b) => b.display_date.localeCompare(a.display_date)).slice(0, limit);
        },
        save(draft: DailyMaximDraft) {
          const stamp = new Date().toISOString();
          const row: DailyMaximRecord = {
            ...draft,
            id: draft.id ?? \`maxim-\${rows.length + 1}\`,
            created_at: stamp,
            updated_at: stamp,
          };
          const index = rows.findIndex((item) => item.display_date === row.display_date);
          if (index >= 0) rows[index] = row;
          else rows.push(row);
          return row;
        },
      };
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) throw new Error(message);
    }
  `;
}
