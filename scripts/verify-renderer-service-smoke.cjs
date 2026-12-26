const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-renderer-service-smoke-"));
const runnerSourcePath = path.join(tempDir, "renderer-service-smoke-runner.ts");
const runnerPath = path.join(tempDir, "renderer-service-smoke.cjs");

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
    import { randomUUID } from "node:crypto";
    import os from "node:os";
    import path from "node:path";
    import { openDatabase } from "../src/db/connection";
    import { runMigrations } from "../src/db/migrate";
    import { createRepositories } from "../src/db/repositories";
    import { createApiServer } from "../src/main/api-server";
    import { FileStore } from "../src/main/file-store";
    import { analyzeTaskIntakeLocally, saveIntakeDraft } from "../src/renderer/services/ai-intake-service";
    import { getDataAuditMarkdown, runDataAudit } from "../src/renderer/services/diagnostics-service";
    import { getDailyMaxim } from "../src/renderer/services/daily-maxim-service";
    import { getApiBaseUrl, getApiToken, requestJson, withApiToken } from "../src/renderer/services/api-client";
    import { searchGlobalRecordsRequest } from "../src/renderer/services/global-search-service";
    import { discardImportedFile, isLocalFileLink } from "../src/renderer/services/file-service";
    import { getAvailableNextStageCodes, getDeadlineRulesForNode } from "../src/renderer/services/legal-deadline-service";
    import { advanceLegalStage, attachLegalDocument, setLegalStage } from "../src/renderer/services/legal-stage-workflow-service";
    import { listResources, removeResource, upsertResource } from "../src/renderer/services/resource-service";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const apiToken = "renderer-service-smoke-token";
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-renderer-service-smoke-"));
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const dataRoot = path.join(tempRoot, "data");
    const db = openDatabase(dbPath);
    let server: Awaited<ReturnType<typeof createApiServer>> | null = null;

    installBrowserGlobals();

    main().catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });

    async function main() {
      try {
        runMigrations(db, path.join(projectRoot, "migrations"));
        const repositories = createRepositories(db);
        const fileStore = new FileStore(dataRoot);
        const dailyMaximService = {
          async getToday() {
            return {
              date: "2026-07-16",
              text: "法不阿贵，绳不挠曲。",
              attribution: "《韩非子·有度》",
              sourceUrl: "https://zh.wikisource.org/wiki/%E9%9F%A9%E9%9D%9E%E5%AD%90/%E6%9C%89%E5%BA%A6",
              verificationStatus: "verified" as const,
              deliveryMode: "network" as const,
              verifiedAt: "2026-07-16T08:00:00.000Z",
            };
          },
        };
        server = await createApiServer(repositories, fileStore, apiToken, {
          diagnostics: { dbPath, dataRoot },
          dailyMaximService,
        });

        window.location.search = \`?apiBaseUrl=\${encodeURIComponent(server.url)}&apiToken=\${encodeURIComponent(apiToken)}\`;
        assert(getApiBaseUrl() === server.url, "Renderer API base URL should bootstrap from the injected query string.");
        assert(getApiToken() === apiToken, "Renderer API token should bootstrap from the injected query string.");
        window.location.search = "";

        const maxim = await getDailyMaxim();
        assert(
          maxim.date === "2026-07-16" && maxim.text.includes("法不阿贵"),
          "Renderer daily maxim service failed.",
        );

        window.localStorage.setItem("legalAideApiToken", "bad-token");
        await expectRejects(
          () => listResources("matters"),
          "Renderer resource service should reject when its stored token is invalid.",
        );
        window.localStorage.setItem("legalAideApiToken", apiToken);

        const matterId = await upsertResource("matters", {
          name: "Renderer Service Smoke Matter",
          type: "other",
          client: "Renderer Client",
          start_date: "2026-07-08",
          status: "active",
        });
        assert(typeof matterId === "string" && matterId.length > 0, "Renderer upsertResource should return a matter id.");

        const matters = await listResources("matters");
        assert(
          matters.some((matter) => matter.id === matterId && matter.name === "Renderer Service Smoke Matter"),
          "Renderer listResources should read back the created matter.",
        );

        const draft = await analyzeTaskIntakeLocally({
          text: "2026-12-10 提交测试材料",
          currentDate: "2026-12-01",
          selectedMatterId: matterId,
          matters,
        });
        const submission = { submissionId: randomUUID(), draft, selectedMatterId: matterId };
        const saved = await saveIntakeDraft(submission);
        const replay = await saveIntakeDraft(submission);
        assert(saved.matterId === matterId && saved.createdMatterId === null,
          "Intake save should link to the selected matter.");
        assert(JSON.stringify(replay) === JSON.stringify(saved),
          "A retry should receive the same successful intake result.");
        const savedTodos = (await listResources("todos")).filter((todo) => todo.matter_id === matterId);
        const savedDeadlines = (await listResources("deadlines")).filter((deadline) => deadline.matter_id === matterId);
        assert(savedTodos.length === 1 && savedDeadlines.length === 1 && !savedDeadlines[0].confirmed,
          "Renderer intake save should persist one todo and one unconfirmed deadline even after a retry.");

        const globalSearch = await searchGlobalRecordsRequest("Renderer Client");
        assert(
          globalSearch.query === "Renderer Client" &&
            globalSearch.results.some((item) => item.kind === "matter" && item.id === matterId),
          "Renderer global search service should encode the query and return typed results.",
        );

        const legalMatterId = await upsertResource("matters", {
          name: "Renderer Legal Stage Matter",
          type: "刑事案件",
          client: "Renderer Client",
          stage: "刑事拘留",
          start_date: "2026-07-01",
          status: "active",
        });
        const legalPositionId = await upsertResource("case_deadline_positions", {
          case_id: legalMatterId,
          case_type: "criminal",
          current_stage_code: "criminal_detention",
          deadline_rule_id: "detention_request_arrest_normal_3_days",
          start_date: "2026-07-10",
          deadline_status: "running",
          warning_level: "none",
          is_extended: false,
          is_suspended: false,
          next_stage_code: "request_arrest_by_public_security",
        });
        const advanceResult = await advanceLegalStage({
          caseId: legalMatterId,
          expectedPositionId: legalPositionId,
          expectedCurrentStageCode: "criminal_detention",
          targetStageCode: "request_arrest_by_public_security",
          startDate: "2026-07-14",
        });
        assert(
          advanceResult.currentStageCode === "request_arrest_by_public_security",
          "Renderer workflow service should return the advanced legal stage.",
        );
        const advancedMatters = await listResources("matters");
        const advancedPositions = await listResources("case_deadline_positions");
        const advancedEvents = await listResources("case_deadline_events");
        assert(
          advancedMatters.find((item) => item.id === legalMatterId)?.stage === "公安机关提请批准逮捕",
          "Renderer workflow should keep the matter stage in sync.",
        );
        assert(
          advancedPositions.find((item) => item.case_id === legalMatterId)?.current_stage_code ===
            "request_arrest_by_public_security",
          "Renderer workflow should expose the new current deadline position.",
        );
        assert(
          advancedEvents.filter((item) => item.case_id === legalMatterId).length === 2,
          "Renderer workflow should expose both stage transition events.",
        );
        const setResult = await setLegalStage({
          caseId: legalMatterId,
          expectedPositionId: advanceResult.positionId,
          expectedCurrentStageCode: "request_arrest_by_public_security",
          targetStageCode: "procuratorate_arrest_review",
          startDate: "2026-07-15",
          deadlineRuleId: "procuratorate_arrest_review",
        });
        assert(
          setResult.currentStageCode === "procuratorate_arrest_review",
          "Renderer workflow service should support atomic manual stage corrections.",
        );

        const imported = await requestJson("/api/files/import", {
          method: "POST",
          body: JSON.stringify({
            name: "renderer-service.txt",
            type: "text/plain",
            dataBase64: Buffer.from("hello renderer service", "utf8").toString("base64"),
          }),
        });
        assert(isLocalFileLink(imported.link), "Renderer file helpers should recognize imported local-file links.");
        const contentUrl = withApiToken(\`\${server.url}/api/files/content?link=\${encodeURIComponent(imported.link)}\`);
        const contentUrlObject = new URL(contentUrl);
        assert(contentUrlObject.searchParams.get("apiToken") === apiToken, "withApiToken should append the stored API token.");
        const fileResponse = await fetch(contentUrl);
        assert(fileResponse.ok, "Renderer file content URL should be accepted by the API server.");
        assert(await fileResponse.text() === "hello renderer service", "Renderer file content URL should round-trip file text.");
        await discardImportedFile(imported);
        const discardedAssets = repositories.fileAssets.findById(imported.id);
        assert(!discardedAssets, "Discarding an unfinished import should remove its metadata.");
        assert(!fs.existsSync(path.join(dataRoot, imported.relativePath)), "Discarding an unfinished import should remove the archived file.");

        const attachedFile = await requestJson("/api/files/import", {
          method: "POST",
          body: JSON.stringify({
            name: "attached-stage-file.txt",
            type: "text/plain",
            dataBase64: Buffer.from("attached", "utf8").toString("base64"),
          }),
        });
        const documentsBeforeWrongTypeAttach = await listResources("documents");
        await expectRejects(
          () => attachLegalDocument({
            caseId: legalMatterId,
            expectedPositionId: setResult.positionId,
            expectedCurrentStageCode: "procuratorate_arrest_review",
            targetStageCode: "civil_case_filing_review",
            startDate: "2026-07-15",
            deadlineRuleId: "civil_case_filing_review",
            setAsCurrent: false,
            document: {
              fileName: attachedFile.name,
              link: attachedFile.link,
            },
          }),
          "A file must not bind to a node from another case type.",
        );
        assert(
          (await listResources("documents")).length === documentsBeforeWrongTypeAttach.length,
          "A rejected cross-case-type binding must not leave a document record.",
        );
        const attached = await attachLegalDocument({
          caseId: legalMatterId,
          expectedPositionId: setResult.positionId,
          expectedCurrentStageCode: "procuratorate_arrest_review",
          targetStageCode: "procuratorate_arrest_review",
          startDate: "2026-07-15",
          deadlineRuleId: "procuratorate_arrest_review",
          setAsCurrent: false,
          document: {
            fileName: attachedFile.name,
            fileType: attachedFile.type,
            category: "court_document",
            documentDate: "2026-07-15",
            link: attachedFile.link,
            linkedTimelineNodeId: "procuratorate_arrest_review",
          },
        });
        assert(
          (await listResources("documents")).some((document) => document.id === attached.documentId),
          "Attaching a legal document should commit its document record.",
        );
        await expectRejects(
          () => discardImportedFile(attachedFile),
          "A committed document file must be protected from uncertain-response cleanup.",
        );
        assert(
          fs.existsSync(path.join(dataRoot, attachedFile.relativePath)),
          "A committed document file should remain archived.",
        );

        const availableTargets = getAvailableNextStageCodes(
          ["usable", "disabled", "wrong_case"],
          "criminal",
          [
            { stage_code: "usable", case_type: "criminal", enabled: true },
            { stage_code: "disabled", case_type: "criminal", enabled: false },
            { stage_code: "wrong_case", case_type: "civil", enabled: true },
          ] as any,
          [],
        );
        assert(
          availableTargets.length === 1 && availableTargets[0] === "usable",
          "Advance choices should hide disabled nodes and nodes from another case type.",
        );
        const typedRules = getDeadlineRulesForNode(
          [
            { id: "criminal-rule", stage_code: "shared", linked_stage_code: "shared", case_type: "criminal", enabled: true },
            { id: "civil-rule", stage_code: "shared", linked_stage_code: "shared", case_type: "civil", enabled: true },
          ] as any,
          "shared",
          "criminal",
        );
        assert(
          typedRules.length === 1 && typedRules[0].id === "criminal-rule",
          "The deadline rule selector should only show rules for the current case type.",
        );

        const auditReport = await runDataAudit();
        assert(auditReport.issueCount === 0, "Renderer diagnostics service should return a clean audit report.");
        assert(Array.isArray(auditReport.issues), "Renderer diagnostics service should expose issue details.");
        assert(typeof auditReport.checkedAt === "string" && auditReport.checkedAt.length > 0, "Renderer diagnostics service should expose audit timestamp.");

        const auditMarkdown = await getDataAuditMarkdown();
        assert(auditMarkdown.includes("# Local Data Audit Report"), "Renderer diagnostics markdown should include the audit title.");
        assert(auditMarkdown.includes("No audit issues found."), "Renderer diagnostics markdown should include the clean audit status.");

        await removeResource("matters", matterId);
        const afterDelete = await listResources("matters");
        assert(!afterDelete.some((matter) => matter.id === matterId), "Renderer removeResource should remove the matter.");

        console.log("Renderer service smoke verified:");
        console.log("- API query bootstrap stored base URL and token");
        console.log("- resource service enforced API token auth");
        console.log("- resources CRUD round-tripped through renderer services");
        console.log("- AI intake persisted via one local request and a replay did not duplicate rows");
        console.log("- global search service returned normalized local results");
        console.log("- legal stage workflow advanced through the authenticated API");
        console.log("- file import and tokenized content URL round-tripped");
        console.log("- diagnostics service returned data audit JSON and markdown");
      } finally {
        if (server) {
          await server.close();
        }
        db.close();
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    }

    function installBrowserGlobals() {
      const storage = new Map<string, string>();
      globalThis.window = {
        location: {
          href: "http://localhost/renderer",
          search: "",
        },
        localStorage: {
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => {
            storage.set(key, String(value));
          },
          removeItem: (key: string) => {
            storage.delete(key);
          },
          clear: () => {
            storage.clear();
          },
        },
      } as typeof window;
    }

    async function expectRejects(callback: () => Promise<unknown>, message: string) {
      try {
        await callback();
      } catch {
        return;
      }
      throw new Error(message);
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
