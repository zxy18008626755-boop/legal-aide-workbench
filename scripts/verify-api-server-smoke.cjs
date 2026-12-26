const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-api-server-smoke-"));
const runnerSourcePath = path.join(tempDir, "api-server-smoke-runner.ts");
const runnerPath = path.join(tempDir, "api-server-smoke.cjs");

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
    import { createApiServer } from "../src/main/api-server";
    import { FileStore } from "../src/main/file-store";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const apiToken = "api-server-smoke-token";
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-api-server-smoke-"));
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const dataRoot = path.join(tempRoot, "data");
    const db = openDatabase(dbPath);
    let server: Awaited<ReturnType<typeof createApiServer>> | null = null;

    main().catch((error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    });

    async function main() {
    try {
      runMigrations(db, path.join(projectRoot, "migrations"));
      const repositories = createRepositories(db);
      const fileStore = new FileStore(dataRoot);
      let dailyMaximCalls = 0;
      const dailyMaximService = {
        async getToday() {
          dailyMaximCalls += 1;
          return {
            date: "2026-07-16",
            text: "法不阿贵，绳不挠曲。",
            attribution: "《韩非子·有度》",
            sourceUrl: "https://zh.wikisource.org/wiki/韩非子/有度",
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

      const unauthorized = await fetchJson("/api/resources/matters");
      assert(unauthorized.status === 401, "Missing API token should be rejected.");

      const badToken = await fetchJson("/api/resources/matters", { token: "bad-token" });
      assert(badToken.status === 401, "Invalid API token should be rejected.");

      const unauthorizedSearch = await fetchJson("/api/search?q=Smoke");
      assert(unauthorizedSearch.status === 401, "Search should require the local API token.");

      const unauthorizedMaxim = await fetchJson("/api/daily-maxim");
      assert(unauthorizedMaxim.status === 401, "Daily maxim must require the local token.");
      const maxim = await fetchJson("/api/daily-maxim", { token: apiToken });
      assert(maxim.ok && maxim.data?.verificationStatus === "verified", "Daily maxim API failed.");
      assert(dailyMaximCalls === 1, "Daily maxim API called the service unexpectedly.");

      const tooShortSearch = await fetchJson("/api/search?q=a", { token: apiToken });
      assert(tooShortSearch.status === 400, "A one-character search should be rejected.");

      const cors = await fetchRaw("/api/resources/matters", {
        method: "OPTIONS",
        headers: {
          Origin: "http://localhost:5173",
          "Access-Control-Request-Method": "GET",
        },
      });
      assert(cors.status === 204, "CORS preflight should return 204.");
      assert(
        cors.headers.get("access-control-allow-origin") === "http://localhost:5173",
        "CORS should only echo allowed local origins.",
      );

      const matter = await fetchJson("/api/resources/matters", {
        method: "POST",
        token: apiToken,
        body: {
          name: "API Smoke Matter",
          type: "other",
          client: "Smoke Client",
          start_date: "2026-07-07",
          status: "active",
        },
      });
      assert(matter.ok, "Matter create request should succeed.");
      assert(typeof matter.data === "string" && matter.data.length > 0, "Matter create should return an id.");
      const matterId = matter.data;

      const matters = await fetchJson("/api/resources/matters", { token: apiToken });
      assert(matters.ok && Array.isArray(matters.data), "Matter list request should succeed.");
      assert(
        matters.data.some((item: { id?: unknown; name?: unknown }) => item.id === matterId && item.name === "API Smoke Matter"),
        "Created matter should be returned by the API.",
      );

      const searchDocument = await fetchJson("/api/resources/documents", {
        method: "POST",
        token: apiToken,
        body: {
          matter_id: matterId,
          file_name: "Literal %_ search document",
          sent: false,
        },
      });
      assert(searchDocument.ok, "Search fixture document should be created.");

      const search = await fetchJson("/api/search?q=Smoke%20Client", { token: apiToken });
      assert(search.ok, "Authenticated search should succeed.");
      assert(search.data?.query === "Smoke Client", "Search should return the normalized query.");
      assert(
        search.data?.results?.some(
          (item: { id?: unknown; kind?: unknown }) => item.id === matterId && item.kind === "matter",
        ),
        "Matter fields should be searchable through the API.",
      );

      const literalSearch = await fetchJson(
        "/api/search?q=" + encodeURIComponent("%_"),
        { token: apiToken },
      );
      assert(literalSearch.ok, "Literal special-character search should succeed.");
      assert(
        literalSearch.data?.results?.some(
          (item: { id?: unknown; kind?: unknown }) =>
            item.id === searchDocument.data && item.kind === "document",
        ),
        "Percent and underscore should be matched as ordinary text.",
      );

      const fileText = "hello api smoke";
      const imported = await fetchJson("/api/files/import", {
        method: "POST",
        token: apiToken,
        body: {
          name: "smoke.txt",
          type: "text/plain",
          dataBase64: Buffer.from(fileText, "utf8").toString("base64"),
        },
      });
      assert(imported.ok, "File import request should succeed.");
      assert(imported.data?.link?.startsWith("local-file:"), "Imported file should return a local-file link.");
      assert(
        typeof imported.data?.relativePath === "string" && imported.data.relativePath.startsWith("files/"),
        "Imported file should stay under the files root.",
      );

      const fileContent = await fetchRaw(
        \`/api/files/content?link=\${encodeURIComponent(imported.data.link)}&apiToken=\${encodeURIComponent(apiToken)}\`,
      );
      assert(fileContent.status === 200, "File content request should succeed with a query token.");
      assert(await fileContent.text() === fileText, "File content should round-trip through the API.");

      const traversal = await fetchRaw(
        \`/api/files/content?link=\${encodeURIComponent("local-file:../outside.txt")}&apiToken=\${encodeURIComponent(apiToken)}\`,
      );
      assert(!traversal.ok, "Path traversal file links should be rejected.");

      const auditJson = await fetchJson("/api/diagnostics/data-audit", { token: apiToken });
      assert(auditJson.ok, "Data audit JSON request should succeed.");
      assert(auditJson.data?.issueCount === 0, "Clean API smoke data should have no audit issues.");
      assert(Array.isArray(auditJson.data?.issues), "Data audit JSON should include an issues array.");

      const auditMarkdown = await fetchRaw("/api/diagnostics/data-audit?format=markdown", {
        token: apiToken,
      });
      assert(auditMarkdown.status === 200, "Data audit markdown request should succeed.");
      assert(
        auditMarkdown.headers.get("content-type")?.includes("text/markdown"),
        "Data audit markdown response should use a markdown content type.",
      );
      const auditMarkdownText = await auditMarkdown.text();
      assert(
        auditMarkdownText.includes("# Local Data Audit Report") &&
          auditMarkdownText.includes("No audit issues found."),
        "Data audit markdown should include the report title and clean status.",
      );

      const removed = await fetchJson(\`/api/resources/matters/\${encodeURIComponent(matterId)}\`, {
        method: "DELETE",
        token: apiToken,
      });
      assert(removed.ok, "Matter delete request should succeed.");
      const afterDelete = await fetchJson("/api/resources/matters", { token: apiToken });
      assert(
        afterDelete.ok && !afterDelete.data.some((item: { id?: unknown }) => item.id === matterId),
        "Deleted matter should no longer be listed by the API.",
      );

      console.log("API server smoke verified:");
      console.log("- token auth enforced");
      console.log("- local CORS preflight accepted");
      console.log("- resources CRUD round-tripped");
      console.log("- authenticated read-only search validated and returned normalized results");
      console.log("- file import/content round-tripped");
      console.log("- path traversal rejected");
      console.log("- data audit diagnostics returned JSON and markdown");
    } finally {
      if (server) {
        await server.close();
      }
      db.close();
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    }

    function fetchRaw(
      pathname: string,
      options: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {},
    ) {
      const headers: Record<string, string> = { ...(options.headers ?? {}) };
      let body: string | undefined;
      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.body);
      }
      if (options.token) {
        headers["X-Legal-Aide-Api-Token"] = options.token;
      }
      return fetch(\`\${server?.url}\${pathname}\`, {
        method: options.method ?? "GET",
        headers,
        body,
      });
    }

    async function fetchJson(
      pathname: string,
      options: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {},
    ) {
      const response = await fetchRaw(pathname, options);
      const text = await response.text();
      const data = text ? JSON.parse(text) : null;
      return { status: response.status, ok: response.ok, data };
    }

    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) {
        throw new Error(message);
      }
    }
  `;
}
