const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-daily-maxim-service-"));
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
    import { fingerprintMaxim } from "../src/main/daily-maxim-core";
    import { verifyCandidateWithWikisource } from "../src/main/daily-maxim-sources";
    import type { DailyMaximDraft, DailyMaximRecord } from "../src/shared/types";

    module.exports = run();

    async function run() {
      let generationCalls = 0;
      const repository = createFakeRepository();
      const service = createDailyMaximService({
        repository,
        now: () => new Date(2026, 6, 16, 9, 0),
        generateCandidates: async () => {
          generationCalls += 1;
          return [{ text: "法不阿贵，绳不挠曲。", attribution: "《韩非子·有度》", source: "韩非子/有度" }];
        },
        verifyCandidate: async (candidate) => ({
          ...candidate,
          sourceUrl: "https://zh.wikisource.org/wiki/韩非子/有度",
        }),
      });

      const [first, concurrent] = await Promise.all([service.getToday(), service.getToday()]);
      assert(first.text === concurrent.text, "Concurrent callers must share one result.");
      assert(generationCalls === 1, "Concurrent callers triggered duplicate model requests.");
      assert((await service.getToday()).deliveryMode === "network", "In-process cache lost the verified delivery mode.");
      assert(generationCalls === 1, "Same-day cache called the model again.");

      const restartedService = createDailyMaximService({
        repository,
        now: () => new Date(2026, 6, 16, 10, 0),
        generateCandidates: async () => { throw new Error("stored date should not generate"); },
        verifyCandidate: async () => null,
      });
      assert((await restartedService.getToday()).deliveryMode === "cache", "Restarted service must read same-day storage as cache.");

      const fallbackService = createDailyMaximService({
        repository: createFakeRepository(),
        now: () => new Date(2026, 6, 17, 9, 0),
        generateCandidates: async () => { throw new Error("offline"); },
        verifyCandidate: async () => null,
      });
      const fallback = await fallbackService.getToday();
      assert(fallback.deliveryMode === "fallback" && fallback.text.length > 0, "Offline fallback failed.");

      let brokenGenerationCalls = 0;
      const storageFailureService = createDailyMaximService({
        repository: {
          getByDate() { throw new Error("read failed"); },
          listRecent() { throw new Error("history failed"); },
          save() { throw new Error("write failed"); },
        },
        now: () => new Date(2026, 6, 18, 9, 0),
        generateCandidates: async () => {
          brokenGenerationCalls += 1;
          throw new Error("offline");
        },
        verifyCandidate: async () => null,
      });
      const storageFailure = await storageFailureService.getToday();
      const volatileCache = await storageFailureService.getToday();
      assert(storageFailure.deliveryMode === "fallback", "Storage failure must still return a fallback.");
      assert(volatileCache.text === storageFailure.text, "Storage failure must keep a process-local daily cache.");
      assert(brokenGenerationCalls === 1, "Volatile daily cache retried generation.");

      let sourceCalls = 0;
      const verified = await verifyCandidateWithWikisource(
        { text: "法不阿贵，绳不挠曲。", attribution: "模型提供的署名不应被采用", source: "韩非子/有度" },
        (async (input) => {
          const url = new URL(String(input));
          assert(url.origin === "https://zh.wikisource.org", "Verifier escaped the HTTPS host allowlist.");
          assert(url.pathname === "/w/api.php", "Verifier escaped the API path allowlist.");
          sourceCalls += 1;
          const body = sourceCalls === 1
            ? { query: { search: [{ pageid: 1, title: "韩非子/有度" }] } }
            : { query: { pages: [{ revisions: [{ slots: { main: { content: "法不阿贵，绳不挠曲。" } } }] }] } };
          return new Response(JSON.stringify(body), { status: 200 });
        }) as typeof fetch,
      );
      assert(sourceCalls === 2, "Verifier should perform one search and one page-content request.");
      assert(verified?.attribution === "《韩非子·有度》", "Attribution must be canonicalized from Wikisource.");
      assert(verified?.sourceUrl === "https://zh.wikisource.org/wiki/%E9%9F%A9%E9%9D%9E%E5%AD%90/%E6%9C%89%E5%BA%A6", "Safe source URL is wrong.");

      let verificationFailureGenerations = 0;
      const verificationFailureService = createDailyMaximService({
        repository: createFakeRepository(),
        now: () => new Date(2026, 6, 19, 9, 0),
        generateCandidates: async () => {
          verificationFailureGenerations += 1;
          return [{ text: "无法核验的候选原文。", attribution: "未知", source: "未知" }];
        },
        verifyCandidate: async () => null,
      });
      const verificationFailure = await verificationFailureService.getToday();
      assert(verificationFailure.deliveryMode === "fallback", "Unverified candidates must fall back.");
      assert(verificationFailure.text !== "无法核验的候选原文。", "Unverified text reached the display DTO.");
      assert(verificationFailureGenerations === 2, "Verification failure must use only one generation retry.");

      const duplicateRepository = createFakeRepository();
      duplicateRepository.save({
        display_date: "2026-07-19",
        text: "法不阿贵，绳不挠曲。",
        attribution: "《韩非子·有度》",
        source_url: "https://zh.wikisource.org/wiki/%E9%9F%A9%E9%9D%9E%E5%AD%90/%E6%9C%89%E5%BA%A6",
        source_kind: "wikisource",
        verification_status: "verified",
        verified_at: "2026-07-19T01:00:00.000Z",
        text_fingerprint: fingerprintMaxim("法不阿贵，绳不挠曲。"),
        delivery_mode: "network",
      });
      let duplicateGenerations = 0;
      const duplicateService = createDailyMaximService({
        repository: duplicateRepository,
        now: () => new Date(2026, 6, 20, 9, 0),
        generateCandidates: async (recentTexts) => {
          duplicateGenerations += 1;
          return recentTexts?.length
            ? [{ text: "法者，治之端也。", attribution: "《荀子·君道》", source: "荀子/君道" }]
            : [{ text: "法不阿贵，绳不挠曲。", attribution: "《韩非子·有度》", source: "韩非子/有度" }];
        },
        verifyCandidate: async (candidate) => ({
          ...candidate,
          sourceUrl: \`https://zh.wikisource.org/wiki/\${candidate.source.split("/").map(encodeURIComponent).join("/")}\`,
        }),
      });
      const fresh = await duplicateService.getToday();
      assert(fresh.text === "法者，治之端也。", "Recent duplicate was not excluded.");
      assert(duplicateGenerations === 2, "Duplicate exclusion must use exactly one retry.");

      let timeoutAborted = false;
      await expectRejects(
        () => verifyCandidateWithWikisource(
          { text: "法不阿贵，绳不挠曲。", attribution: "《韩非子·有度》", source: "韩非子/有度" },
          ((_, init) => new Promise((_, reject) => {
            init?.signal?.addEventListener("abort", () => {
              timeoutAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            }, { once: true });
          })) as typeof fetch,
          5,
        ),
        "Wikisource timeout must reject",
      );
      assert(timeoutAborted, "Wikisource timeout did not abort the request.");

      await expectRejects(
        () => verifyCandidateWithWikisource(
          { text: "法不阿贵，绳不挠曲。", attribution: "《韩非子·有度》", source: "韩非子/有度" },
          (async () => new Response("x".repeat(512 * 1024 + 1), { status: 200 })) as typeof fetch,
          50,
        ),
        "Oversized Wikisource response must reject",
      );

      console.log("Daily maxim service contract passed.");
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
          const stamp = "2026-07-16T01:00:00.000Z";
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

    async function expectRejects(run: () => Promise<unknown>, message: string) {
      try {
        await run();
      } catch {
        return;
      }
      throw new Error(message);
    }
  `;
}
