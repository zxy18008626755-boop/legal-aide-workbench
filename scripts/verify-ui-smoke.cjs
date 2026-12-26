const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const electronPath = require("electron");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const rendererIndex = path.join(root, "out", "renderer", "index.html");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-ui-smoke-"));
const runnerSourcePath = path.join(tempDir, "ui-smoke-runner.ts");
const runnerPath = path.join(tempDir, "ui-smoke.cjs");
const globalSearchOnly = process.argv.includes("--global-search-only");
const brandOnly = process.argv.includes("--brand-only");
const homeActionDeskOnly = process.argv.includes("--home-action-desk-only");
const captureHomeActionDesk = process.argv.includes("--capture-home-action-desk");
const captureDeadlineHomePinning = process.argv.includes("--capture-deadline-home-pinning");
const captureResourcePageRecovery = process.argv.includes("--capture-resource-page-recovery");
const caseContextHashOnly = process.argv.includes("--case-context-hash-only");
const resourcePageRecoveryOnly = process.argv.includes("--resource-page-recovery-only");
const resourceTableFocusOnly = process.argv.includes("--resource-table-focus-only");
const captureResourceTableFocus = process.argv.includes("--capture-resource-table-focus");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  try {
    if (!fs.existsSync(rendererIndex)) {
      throw new Error("Missing out/renderer/index.html. Run npm run build before verify:ui-smoke.");
    }

    fs.writeFileSync(
      runnerSourcePath,
      createRunnerSource(
        root,
        globalSearchOnly,
        brandOnly,
        homeActionDeskOnly,
        captureHomeActionDesk,
        captureDeadlineHomePinning,
        captureResourcePageRecovery,
        caseContextHashOnly,
        resourcePageRecoveryOnly,
        resourceTableFocusOnly,
        captureResourceTableFocus,
      ),
    );
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["better-sqlite3", "electron"],
      plugins: [createAliasPlugin()],
      logLevel: "silent",
    });

    const result = spawnSync(electronPath, [runnerPath], {
      cwd: root,
      env: {
        ...process.env,
        ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
      },
      encoding: "utf8",
      stdio: "pipe",
    });

    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`Electron UI smoke failed with status ${result.status}.`);
    }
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

function createRunnerSource(
  projectRoot,
  globalSearchOnly,
  brandOnly,
  homeActionDeskOnly,
  captureHomeActionDesk,
  captureDeadlineHomePinning,
  captureResourcePageRecovery,
  caseContextHashOnly,
  resourcePageRecoveryOnly,
  resourceTableFocusOnly,
  captureResourceTableFocus,
) {
  return `
    import fs from "node:fs";
    import os from "node:os";
    import path from "node:path";
    import http from "node:http";
    import { app, BrowserWindow, Menu, type MenuItem } from "electron";
    import { openDatabase } from "../src/db/connection";
    import { runMigrations } from "../src/db/migrate";
    import { createRepositories } from "../src/db/repositories";
    import { createApiServer } from "../src/main/api-server";
    import { FileStore } from "../src/main/file-store";
    import { scheduleToday } from "../src/renderer/services/work-schedule-service";

    const projectRoot = ${JSON.stringify(projectRoot)};
    const draftsOnly = ${JSON.stringify(process.argv.includes("--drafts-only"))};
    const globalSearchOnly = ${JSON.stringify(globalSearchOnly)};
    const brandOnly = ${JSON.stringify(brandOnly)};
    const homeActionDeskOnly = ${JSON.stringify(homeActionDeskOnly)};
    const captureHomeActionDesk = ${JSON.stringify(captureHomeActionDesk)};
    const captureDeadlineHomePinning = ${JSON.stringify(captureDeadlineHomePinning)};
    const captureResourcePageRecovery = ${JSON.stringify(captureResourcePageRecovery)};
    const caseContextHashOnly = ${JSON.stringify(caseContextHashOnly)};
    const resourcePageRecoveryOnly = ${JSON.stringify(resourcePageRecoveryOnly)};
    const resourceTableFocusOnly = ${JSON.stringify(resourceTableFocusOnly)};
    const captureResourceTableFocus = ${JSON.stringify(captureResourceTableFocus)};
    const visualEvidenceDir = path.join(
      projectRoot,
      ".superpowers",
      "sdd",
      "2026-08-09-homepage-action-desk",
    );
    const deadlineEvidenceDir = path.join(
      projectRoot,
      ".superpowers",
      "sdd",
      "2026-08-12-deadline-home-pinning",
      "evidence",
    );
    const resourceRecoveryEvidenceDir = path.join(
      projectRoot,
      ".superpowers",
      "sdd",
      "2026-08-13-resource-page-error-recovery",
      "evidence",
    );
    const resourceTableFocusEvidenceDir = path.join(
      projectRoot,
      ".superpowers",
      "sdd",
      "2026-08-13-resource-table-focus",
      "evidence",
    );
    const apiToken = "ui-smoke-token";
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "legal-aide-ui-smoke-"));
    const dbPath = path.join(tempRoot, "smoke.sqlite");
    const dataRoot = path.join(tempRoot, "data");
    let apiServer: Awaited<ReturnType<typeof createApiServer>> | null = null;
    let staticServer: Awaited<ReturnType<typeof createStaticServer>> | null = null;
    let db: ReturnType<typeof openDatabase> | null = null;
    let cleanupPromise: Promise<void> | null = null;
    let cleanupDeadlineHomePinFixtures: (() => void) | null = null;
    const pageErrors: string[] = [];

    main().catch(async (error) => {
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exitCode = 1;
      await cleanup(1);
    });

    async function main() {
      app.commandLine.appendSwitch("disable-gpu");
      await app.whenReady();

      db = openDatabase(dbPath);
      runMigrations(db, path.join(projectRoot, "migrations"));
      const repositories = createRepositories(db);
      const fileStore = new FileStore(dataRoot);
      const seeded = seedData(repositories);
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
      apiServer = await createApiServer(repositories, fileStore, apiToken, {
        diagnostics: { dbPath, dataRoot },
        dailyMaximService,
      });
      if (resourceTableFocusOnly) {
        await assertResourceTableFocus(apiServer.url, repositories);
        await cleanup(0);
        console.log("Resource table focused view UI smoke verified.");
        return;
      }
      if (resourcePageRecoveryOnly) {
        await assertResourcePageRecovery(apiServer.url, repositories);
        await cleanup(0);
        console.log("Resource page recovery UI smoke verified.");
        return;
      }
      if (draftsOnly) {
        staticServer = await createStaticServer(path.join(projectRoot, "out", "renderer"));
        const window = new BrowserWindow({ width: 1280, height: 820, show: false });
        const url = new URL(staticServer.url);
        url.searchParams.set("apiBaseUrl", apiServer.url);
        url.searchParams.set("apiToken", apiToken);
        await window.loadURL(url.toString());
        await waitForText(window, "UI Smoke Matter");
        await assertResourceDraftProtection(window, url.toString(), repositories);
        await assertTodoDraftAndCompletion(window, url.toString(), repositories, seeded.actionMatterId);
        window.destroy();
        await cleanup(0);
        console.log("Draft protection and task completion passed.");
        return;
      }
      const fileProtocolWindow = await assertFileProtocolEntry(
        apiServer.url,
        seeded,
        caseContextHashOnly,
      );
      if (caseContextHashOnly) {
        fileProtocolWindow.destroy();
        await cleanup(0);
        console.log("File/hash case context UI smoke verified:");
        console.log("- changing the selected case updated only the hash route query");
        console.log("- outer API settings and other hash parameters were preserved");
        console.log("- page headers, sidebar and workspace links stayed inside hash routing");
        console.log("- the changed case remained selected after a real Electron reload");
        return;
      }
      await assertResourcePageRecovery(apiServer.url, repositories);
      await assertResourceTableFocus(apiServer.url, repositories);
      staticServer = await createStaticServer(path.join(projectRoot, "out", "renderer"));

      const window = new BrowserWindow({
        width: 1280,
        height: 820,
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });

      window.webContents.on("console-message", (_event, level, message) => {
        if (level >= 2) {
          pageErrors.push(message);
        }
      });
      window.webContents.on("render-process-gone", (_event, details) => {
        pageErrors.push(\`render process gone: \${details.reason}\`);
      });

      const rendererUrl = new URL(staticServer.url);
      rendererUrl.searchParams.set("apiBaseUrl", apiServer.url);
      rendererUrl.searchParams.set("apiToken", apiToken);
      await window.loadURL(rendererUrl.toString());
      fileProtocolWindow.destroy();

      await waitForText(window, "UI Smoke Matter");
      await assertText(window, "知识");
      await assertLocalStorage(window, apiServer.url, apiToken);
      if (!homeActionDeskOnly) {
        await assertBrandIdentity(window);
        await assertHiddenMenuAndEditingShortcuts(window);
      }
      if (brandOnly) {
        await assertNoBlankRoot(window);
        if (pageErrors.length > 0) {
          throw new Error(\`Renderer emitted errors: \${pageErrors.join(" | ")}\`);
        }
        window.destroy();
        await cleanup(0);
        console.log("Brand UI smoke verified:");
        console.log("- window title used GuiXu brand settings");
        console.log("- visible brand name and subtitle rendered");
        console.log("- current seal icon loaded successfully");
        return;
      }
      if (globalSearchOnly) {
        await assertGlobalSearchWorkflow(window, rendererUrl.toString(), seeded);
        await assertNoBlankRoot(window);
        if (pageErrors.length > 0) {
          throw new Error(\`Renderer emitted errors: \${pageErrors.join(" | ")}\`);
        }
        window.destroy();
        await cleanup(0);
        console.log("Global search UI smoke verified:");
        console.log("- Ctrl+K opened the real search dialog");
        console.log("- exact matter, completed todo, major event and completed calendar records opened");
        console.log("- a missing query rendered the explicit empty state");
        return;
      }
      await assertHomeActionDesk(window, rendererUrl.toString());
      await assertHomeSummaryDrillDown(window, rendererUrl.toString());
      await assertDailyMaximSlip(window);
      if (captureHomeActionDesk) {
        await captureHomeActionDeskEvidence(window);
      }
      await assertHomeActionDeskResponsive(window);
      await assertHomeFocusedActions(window, rendererUrl.toString(), seeded);
      await assertQuickEntryMenu(window, rendererUrl.toString());
      await assertRecentMatterContinuation(
        window,
        rendererUrl.toString(),
        repositories,
        seeded,
      );
      await assertDeadlineHomePinning(window, repositories, seeded.actionMatterId);
      await assertCustomDeadlineReminder(window, rendererUrl.toString(), repositories, seeded.actionMatterId);
      if (homeActionDeskOnly) {
        await assertNoBlankRoot(window);
        if (pageErrors.length > 0) {
          throw new Error(\`Renderer emitted errors: \${pageErrors.join(" | ")}\`);
        }
        window.destroy();
        await cleanup(0);
        console.log("Homepage action desk UI smoke verified:");
        console.log("- the deadline summary matched its full list while preview rows stayed capped at 4/2/2");
        console.log("- overdue todos and unresolved high risks opened only their counted records");
        console.log("- an early reminder appeared in the home count, attention list and calendar on its reminder date");
        console.log("- desktop 58/42 and narrow single-column layouts stayed within row boundaries");
        console.log("- todo, deadline, and risk actions opened the exact edit dialogs");
        console.log("- the Radix portal menu passed keyboard and all four new-record flows");
        console.log("- recent matters preserved order and malformed storage fell back to projects");
        console.log("- deadline card and table controls pinned two records with exact success feedback");
        console.log("- a third pin was rejected without state drift and survived reload");
        console.log("- pinned homepage focus was consumed, then unpinning restored automatic fill");
        console.log("- completion cleared the pin and the completed control sent no mutation");
        console.log("- deadline pin controls stayed 44x44 without overflow at 1280px and 430px");
        return;
      }
      await assertTodoLedger(window, rendererUrl.toString());
      await assertResourceDraftProtection(window, rendererUrl.toString(), repositories);
      await assertTodoDraftAndCompletion(window, rendererUrl.toString(), repositories, seeded.actionMatterId);
      await assertLegalStageAdvance(window, rendererUrl.toString(), seeded.legalMatterId);
      await assertCaseContextContinuity(window, rendererUrl.toString(), seeded);
      await assertGlobalSearchWorkflow(window, rendererUrl.toString(), seeded);
      await navigateToAi(window);
      await waitForText(window, "DeepSeek");
      await assertText(window, "AI");
      await assertIntakeSave(window, repositories);
      await installBackupBridge(window);
      await navigateToSystemHealth(window);
      await waitForText(window, "数据体检");
      await waitForText(window, "No audit issues found.");
      await waitForText(window, "本地数据看起来正常");
      await assertBackupStatusScenarios(window);
      await assertNoBlankRoot(window);
      if (pageErrors.length > 0) {
        throw new Error(\`Renderer emitted errors: \${pageErrors.join(" | ")}\`);
      }

      window.destroy();
      await cleanup(0);
      console.log("UI smoke verified:");
      console.log("- production renderer loaded in Electron");
      console.log("- file-protocol entry opened the dashboard and preserved task navigation on reload");
      console.log("- application menu stayed hidden while standard edit roles and Select All remained available");
      console.log("- API settings were injected into localStorage");
      console.log("- action desk rendered seeded API data");
      console.log("- compact shell kept one utility bar, a desktop rail, and no horizontal overflow");
      console.log("- action desk rendered the daily maxim and 4/2/2 actions; the deadline count matched its full list");
      console.log("- overdue todos and unresolved high risks opened only their counted records");
      console.log("- an early reminder appeared in the home count, attention list and calendar on its reminder date");
      console.log("- action desk and task ledger kept the intended desktop and mobile layout");
      console.log("- three focused actions opened the exact edit dialogs and consumed focus");
      console.log("- resource and task sheets kept edited input and required confirmation before discard");
      console.log("- repeated save clicks issued one request; failed save kept the resource draft for retry");
      console.log("- task completion persisted its work log through the desktop task menu");
      console.log("- Radix quick entry passed keyboard checks and opened four new-record sheets");
        console.log("- recent matters preserved visit order and malformed storage fell back safely");
        console.log("- deadline home pinning passed card, table, limit, reload, focus, completion, and geometry checks");
        console.log("- legal deadline timeline advanced to the next stage from its confirmation dialog");
      console.log("- selected case context survived cross-page navigation and refresh");
      console.log("- important-event timelines preserve civil, criminal and bankruptcy case context");
      console.log("- global search opened the exact matter, completed todo, major event and completed calendar event");
      console.log("- global search showed an explicit empty state for a missing record");
      console.log("- AI intake renewed review after changes and saved only the shown draft and case");
      console.log("- system health page rendered data audit status");
      console.log("- system health persistent backup status scenarios rendered");
    }

    async function assertHiddenMenuAndEditingShortcuts(window: BrowserWindow) {
      const applicationMenu = Menu.getApplicationMenu();
      if (!applicationMenu) {
        throw new Error("Electron application menu was removed.");
      }
      if (process.platform === "win32" || process.platform === "linux") {
        if (!window.autoHideMenuBar) {
          throw new Error("Electron menu bar is not configured to auto-hide.");
        }
        if (window.isMenuBarVisible()) {
          throw new Error("Electron menu bar is visible before the user presses Alt.");
        }
      }

      const roles = collectMenuRoles(applicationMenu.items);
      for (const expectedRole of ["copy", "paste", "selectAll"]) {
        if (!roles.has(expectedRole.toLowerCase())) {
          throw new Error(\`Electron application menu lost the \${expectedRole} role.\`);
        }
      }

      const prepared = await window.webContents.executeJavaScript(\`
        (() => {
          const input = document.createElement("textarea");
          input.setAttribute("data-ui-smoke-shortcut-input", "true");
          input.style.position = "fixed";
          input.style.left = "-10000px";
          input.value = "standard editing shortcut";
          document.body.append(input);
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
          return document.activeElement === input;
        })()
      \`);
      if (!prepared) throw new Error("Shortcut smoke input could not receive focus.");

      try {
        const modifier = process.platform === "darwin" ? "meta" : "control";
        window.webContents.sendInputEvent({
          type: "keyDown",
          keyCode: "A",
          modifiers: [modifier],
        });
        window.webContents.sendInputEvent({
          type: "keyUp",
          keyCode: "A",
          modifiers: [modifier],
        });
        await waitForCondition(
          window,
          \`(() => {
            const input = document.querySelector('[data-ui-smoke-shortcut-input]');
            return input instanceof HTMLTextAreaElement &&
              input.selectionStart === 0 &&
              input.selectionEnd === input.value.length;
          })()\`,
          "standard Select All shortcut to select the isolated text",
        );
      } finally {
        await window.webContents.executeJavaScript(\`
          document.querySelector('[data-ui-smoke-shortcut-input]')?.remove()
        \`);
      }
    }

    function collectMenuRoles(items: MenuItem[]) {
      const roles = new Set<string>();
      const visit = (entries: MenuItem[]) => {
        for (const item of entries) {
          if (item.role) roles.add(item.role.toLowerCase());
          if (item.submenu) visit(item.submenu.items);
        }
      };
      visit(items);
      return roles;
    }

    type DashboardEntry =
      | string
      | {
          filePath: string;
          query: Record<string, string>;
        };

    async function loadDashboard(window: BrowserWindow, dashboardEntry: DashboardEntry) {
      if (typeof dashboardEntry === "string") {
        await window.loadURL(dashboardEntry);
        return;
      }
      await window.loadFile(dashboardEntry.filePath, { query: dashboardEntry.query });
    }

    async function assertResourceTableFocus(
      apiBaseUrl: string,
      repositories: ReturnType<typeof createRepositories>,
    ): Promise<void> {
      const agentFeeId = "ui-resource-table-focus-agent-fee";
      const documentId = "ui-resource-table-focus-document";
      let focusWindow: BrowserWindow | null = null;
      let csvHookInstalled = false;
      try {
        assertResourceTableFocusCleanupFailureOrdering();
        repositories.upsert("agent_fees", {
        id: agentFeeId,
        matter_id: null,
        fee_date: "2026-08-13",
        title: "UI Focus Agent Fee",
        fee: 120000,
        prepaid_management_fee: 0,
        prepaid_by_user: false,
        prepaid_management_fee_payer: "none",
        tax_reserve_rate: 0.1,
        source_fee_rate: 0,
        enable_source_share: false,
        source_share_rate: 0.5,
        finance_applied: true,
        payment_received: true,
        distribution_mode: "fixed_income",
        fee_items_json: JSON.stringify([]),
        note: "",
      });
        repositories.upsert("documents", {
        id: documentId,
        matter_id: null,
        file_name: "UI Focus Document",
        file_type: "测试文书",
        author: "UI Smoke",
        doc_date: "2026-08-13",
        version: "v1",
        sent: false,
        notes: "resource table focus fixture",
      });

        focusWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });
        await focusWindow.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
          query: { apiBaseUrl, apiToken },
        });
        await focusWindow.webContents.executeJavaScript(
          "localStorage.removeItem('legal-aide:resource-table-view:v1:agent_fees');" +
            "localStorage.removeItem('legal-aide:resource-table-view:v1:documents');",
        );

        const expectedFocusHeaders = [
          "日期",
          "所属项目 / 案件",
          "代理费事项",
          "代理费总额",
          "实际现金到账",
          "我能到手",
          "到账确认",
          "操作",
        ];
        const expectedFullHeaders = [
          "日期",
          "所属项目 / 案件",
          "代理费事项",
          "代理费总额",
          "实际现金到账",
          "目标 / 补留个税",
          "合作方分成",
          "账上留下",
          "我能到手",
          "应转出",
          "测算方式",
          "管理费垫付方",
          "财务申请",
          "到账确认",
          "备注",
          "操作",
        ];
        const expectedDocumentCsvHeaders = [
          "所属项目/案件",
          "文件名称",
          "文件类型",
          "起草人",
          "修改人",
          "形成日期",
          "当前版本",
          "发送对象",
          "文件路径/链接",
          "是否已发送",
          "备注",
        ];

        await navigateResourceHash(focusWindow, "/agent-fees");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Agent Fee");
        const focusState = await readResourceTableDesktopState(
          focusWindow,
          expectedFocusHeaders,
          "focus",
          "UI Focus Agent Fee",
        );
        assertResourceTableChecks(focusState, "agent-fee focus desktop");
        if (captureResourceTableFocus) {
          await captureResourceTableFocusEvidence(
            focusWindow,
            "resource-table-focus-1280.png",
            1280,
            820,
          );
        }

        await setResourceSearch(focusWindow, "UI Focus Agent Fee");
        await setResourceFilter(focusWindow, "财务申请", "已申请领款");
        await waitForResourceCount(focusWindow, 1, "UI Focus Agent Fee");
        await clickResourceTableView(focusWindow, "full");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Agent Fee");
        const fullState = await readResourceTableDesktopState(
          focusWindow,
          expectedFullHeaders,
          "full",
          "UI Focus Agent Fee",
          "UI Focus Agent Fee",
          1,
          "财务申请",
          "已申请领款",
        );
        assertResourceTableChecks(fullState, "agent-fee full desktop");
        const scrollState = await focusWindow.webContents.executeJavaScript(
          "(async () => {" +
            "const scroller = document.querySelector('[data-resource-table-scroll]');" +
            "if (!(scroller instanceof HTMLElement)) return { scrollLeft: 0, noPageOverflow: false };" +
            "scroller.scrollLeft = scroller.scrollWidth;" +
            "await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));" +
            "return { scrollLeft: scroller.scrollLeft, noPageOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 };" +
            "})()",
        );
        if (!(scrollState.scrollLeft > 0) || !scrollState.noPageOverflow) {
          throw new Error("Agent-fee full table scrolling failed: " + JSON.stringify(scrollState));
        }
        if (captureResourceTableFocus) {
          await captureResourceTableFocusEvidence(
            focusWindow,
            "resource-table-full-1280.png",
            1280,
            820,
          );
        }

        await clickResourceTableView(focusWindow, "focus");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Agent Fee");
        const focusReturnState = await readResourceTableDesktopState(
          focusWindow,
          expectedFocusHeaders,
          "focus",
          "UI Focus Agent Fee",
          "UI Focus Agent Fee",
          1,
          "财务申请",
          "已申请领款",
        );
        assertResourceTableChecks(focusReturnState, "agent-fee focus return desktop");
        await clickResourceTableView(focusWindow, "full");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Agent Fee");

        await reloadResourceWindow(focusWindow);
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Agent Fee");
        const persisted = await focusWindow.webContents.executeJavaScript(
          "({ preference: localStorage.getItem('legal-aide:resource-table-view:v1:agent_fees'), mode: document.querySelector('table[data-resource-table-mode]')?.dataset.resourceTableMode })",
        );
        if (persisted.preference !== "full" || persisted.mode !== "full") {
          throw new Error("Agent-fee full preference did not survive reload: " + JSON.stringify(persisted));
        }

        await navigateResourceHash(focusWindow, "/documents");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Document");
        const isolated = await focusWindow.webContents.executeJavaScript(
          "document.querySelector('table[data-resource-table-mode]')?.dataset.resourceTableMode === 'focus'",
        );
        if (!isolated) throw new Error("Document table did not preserve per-table focus isolation.");

        await installResourceTableCsvHook(focusWindow);
        csvHookInstalled = true;
        await clickResourceCsvExport(focusWindow);
        const focusCsv = await readResourceCsvDownload(focusWindow, 0);
        await clickResourceTableView(focusWindow, "full");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Document");
        await clickResourceCsvExport(focusWindow);
        const fullCsv = await readResourceCsvDownload(focusWindow, 1);
        const expectedCsvFirstLine = expectedDocumentCsvHeaders.join(",");
        const focusCsvFirstLine = firstCsvLine(focusCsv);
        const fullCsvFirstLine = firstCsvLine(fullCsv);
        if (
          focusCsvFirstLine !== expectedCsvFirstLine ||
          fullCsvFirstLine !== expectedCsvFirstLine ||
          focusCsvFirstLine !== fullCsvFirstLine
        ) {
          throw new Error(
            "Document CSV headers changed with table mode: " +
              JSON.stringify({ expectedCsvFirstLine, focusCsvFirstLine, fullCsvFirstLine }),
          );
        }

        await clickResourceTableView(focusWindow, "focus");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Document");
        await openResourceEdit(focusWindow, "UI Focus Document", "编辑文书成果", "UI Focus Document");
        await closeResourceSheet(focusWindow);
        await clickResourceTableView(focusWindow, "full");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Document");
        await openResourceEdit(focusWindow, "UI Focus Document", "编辑文书成果", "UI Focus Document");
        await closeResourceSheet(focusWindow);

        await navigateResourceHash(focusWindow, "/agent-fees");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Agent Fee");
        await clickResourceTableView(focusWindow, "focus");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Agent Fee");
        await openResourceEdit(focusWindow, "UI Focus Agent Fee", "编辑代理费", "UI Focus Agent Fee");
        await closeResourceSheet(focusWindow);
        await clickResourceTableView(focusWindow, "full");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Agent Fee");
        await deleteResourceRow(focusWindow, "UI Focus Agent Fee");
        await waitForCondition(
          focusWindow,
          "![...document.querySelectorAll('tr')].some((row) => row.textContent?.includes('UI Focus Agent Fee'))",
          "agent-fee fixture deletion",
        );
        if (repositories.list("agent_fees").some((record) => record.id === agentFeeId)) {
          throw new Error("Agent-fee fixture remained in repository after real delete action.");
        }

        await navigateResourceHash(focusWindow, "/documents");
        await waitForResourceTableMode(focusWindow, "full", "UI Focus Document");
        await clickResourceTableView(focusWindow, "focus");
        await waitForResourceTableMode(focusWindow, "focus", "UI Focus Document");
        focusWindow.setSize(430, 900);
        await focusWindow.webContents.executeJavaScript(
          "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
        );
        await delay(350);
        const narrowState = await readResourceTableNarrowState(focusWindow);
        if (!Object.values(narrowState.checks).every(Boolean)) {
          throw new Error("Document focus table failed 430px geometry: " + JSON.stringify(narrowState));
        }
        if (captureResourceTableFocus) {
          await captureResourceTableFocusEvidence(
            focusWindow,
            "resource-table-focus-430.png",
            430,
            900,
          );
        }
        console.log("- resource table focus scenario passed headers, search/filter/count continuity, persistence, CSV, row actions, and 1280/430 geometry");
        if (captureResourceTableFocus) {
          console.log("- resource table focus evidence retained exact native capture dimensions");
        }
      } finally {
        try {
          if (focusWindow && !focusWindow.isDestroyed()) {
            try {
              if (csvHookInstalled) {
                await focusWindow.webContents.executeJavaScript(
                  "window.__restoreResourceTableCsv?.()",
                  true,
                );
              }
            } finally {
              focusWindow.destroy();
            }
          }
        } finally {
          cleanupResourceTableFocusFixtures(repositories, agentFeeId, documentId);
        }
      }
    }

    function cleanupResourceTableFocusFixtures(
      repositories: ReturnType<typeof createRepositories>,
      agentFeeId: string,
      documentId: string,
      logResult = true,
    ) {
      const cleanupErrors: unknown[] = [];
      let remainingAgentFees: number | null = null;
      let remainingDocuments: number | null = null;
      try {
        try {
          repositories.remove("agent_fees", agentFeeId);
        } catch (error) {
          cleanupErrors.push(error);
        }
      } finally {
        try {
          repositories.remove("documents", documentId);
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
      try {
        try {
          remainingAgentFees = repositories
            .list("agent_fees")
            .filter((record) => record.id === agentFeeId).length;
        } catch (error) {
          cleanupErrors.push(error);
        }
      } finally {
        try {
          remainingDocuments = repositories
            .list("documents")
            .filter((record) => record.id === documentId).length;
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
      if (logResult) {
        console.log(
          "- resource table focus fixture cleanup agent_fees=" +
            String(remainingAgentFees) +
            " documents=" +
            String(remainingDocuments),
        );
      }
      if (
        cleanupErrors.length > 0 ||
        remainingAgentFees !== 0 ||
        remainingDocuments !== 0
      ) {
        throw new AggregateError(
          cleanupErrors,
          "Resource table focus fixture cleanup failed: " +
            JSON.stringify({ remainingAgentFees, remainingDocuments }),
        );
      }
    }

    function assertResourceTableFocusCleanupFailureOrdering() {
      const expectedCalls = [
        "remove:agent_fees",
        "remove:documents",
        "list:agent_fees",
        "list:documents",
      ];
      for (const failingOperation of expectedCalls) {
        const calls: string[] = [];
        const fakeRepositories = {
          remove(table: string, _id: string) {
            const operation = "remove:" + table;
            calls.push(operation);
            if (operation === failingOperation) {
              throw new Error("injected " + operation);
            }
          },
          list(table: string) {
            const operation = "list:" + table;
            calls.push(operation);
            if (operation === failingOperation) {
              throw new Error("injected " + operation);
            }
            return [];
          },
        } as unknown as ReturnType<typeof createRepositories>;
        let cleanupError: unknown = null;
        try {
          cleanupResourceTableFocusFixtures(
            fakeRepositories,
            "cleanup-agent-fee",
            "cleanup-document",
            false,
          );
        } catch (error) {
          cleanupError = error;
        }
        if (
          !(cleanupError instanceof AggregateError) ||
          JSON.stringify(calls) !== JSON.stringify(expectedCalls)
        ) {
          throw new Error(
            "Resource table focus cleanup helper skipped an operation after injected failure: " +
              JSON.stringify({
                failingOperation,
                calls,
                cleanupError: String(cleanupError),
              }),
          );
        }
      }
      console.log(
        "- resource table focus cleanup helper attempted both removes and lists across all four injected failures",
      );
    }

    async function waitForResourceTableMode(
      window: BrowserWindow,
      mode: "focus" | "full",
      rowText: string,
    ) {
      await waitForCondition(
        window,
        "(() => { const table = document.querySelector('table[data-resource-table-mode]'); return table?.dataset.resourceTableMode === " +
          JSON.stringify(mode) +
          " && table.textContent?.includes(" +
          JSON.stringify(rowText) +
          "); })()",
        rowText + " table mode " + mode,
      );
    }

    async function readResourceTableDesktopState(
      window: BrowserWindow,
      expectedHeaders: string[],
      mode: "focus" | "full",
      rowText: string,
      expectedSearch = "",
      expectedCount?: number,
      expectedFilterLabel = "",
      expectedFilterValue = "",
    ) {
      return window.webContents.executeJavaScript(
        "(() => {" +
          "const table = document.querySelector('table[data-resource-table-mode]');" +
          "const scroller = document.querySelector('[data-resource-table-scroll]');" +
          "const focusButton = document.querySelector('[data-resource-table-view-option=\\\"focus\\\"]');" +
          "const fullButton = document.querySelector('[data-resource-table-view-option=\\\"full\\\"]');" +
          "const headers = [...(table?.querySelectorAll('thead th') ?? [])].map((item) => item.textContent?.trim() ?? '');" +
          "const operation = table?.querySelector('thead th:last-child');" +
          "const focusRect = focusButton?.getBoundingClientRect();" +
          "const fullRect = fullButton?.getBoundingClientRect();" +
          "const operationRect = operation?.getBoundingClientRect();" +
          "const search = document.querySelector('input[placeholder=\\\"搜索代理费事项、项目 / 案件、备注\\\"]');" +
          "const filter = document.querySelector('[role=\\\"combobox\\\"][aria-label=\\\"' + " +
          JSON.stringify(expectedFilterLabel) +
          " + '\\\"]');" +
          "const count = [...document.querySelectorAll('div')].find((item) => item.textContent?.trim() === " +
          JSON.stringify(expectedCount === undefined ? "" : "共 " + expectedCount + " 条") +
          ");" +
          "const checks = {" +
          "mode: table?.dataset.resourceTableMode === " +
          JSON.stringify(mode) +
          "," +
          "headersExact: JSON.stringify(headers) === JSON.stringify(" +
          JSON.stringify(expectedHeaders) +
          ")," +
          "row: table?.textContent?.includes(" +
          JSON.stringify(rowText) +
          ") ?? false," +
          "noInternalOverflow: " +
          JSON.stringify(mode === "focus") +
          " ? Boolean(scroller && scroller.scrollWidth <= scroller.clientWidth + 1) : true," +
          "noPageOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1," +
          "focusPressed: focusButton?.getAttribute('aria-pressed') === " +
          JSON.stringify(String(mode === "focus")) +
          "," +
          "fullPressed: fullButton?.getAttribute('aria-pressed') === " +
          JSON.stringify(String(mode === "full")) +
          "," +
          "controlsAtLeast44: (focusRect?.height ?? 0) >= 44 && (fullRect?.height ?? 0) >= 44," +
          "operationVisible: (operationRect?.right ?? Infinity) <= innerWidth," +
          "searchContinuity: " +
          JSON.stringify(expectedSearch === "") +
          " || (search instanceof HTMLInputElement && search.value === " +
          JSON.stringify(expectedSearch) +
          ")," +
          "countContinuity: " +
          JSON.stringify(expectedCount === undefined) +
          " || count !== undefined," +
          "filterContinuity: " +
          JSON.stringify(expectedFilterLabel === "") +
          " || (filter instanceof HTMLElement && filter.textContent?.trim() === " +
          JSON.stringify(expectedFilterValue) +
          ")" +
          "};" +
          "return { checks, headers, mode: table?.dataset.resourceTableMode ?? null, scrollWidth: scroller?.scrollWidth ?? null, clientWidth: scroller?.clientWidth ?? null, pageScrollWidth: document.documentElement.scrollWidth, pageClientWidth: document.documentElement.clientWidth, focusRect, fullRect, operationRect };" +
          "})()",
      );
    }

    function assertResourceTableChecks(
      state: { checks: Record<string, boolean> },
      context: string,
    ) {
      const failed = Object.entries(state.checks)
        .filter(([, passed]) => !passed)
        .map(([name]) => name);
      if (failed.length > 0) {
        throw new Error(
          context + " checks failed (" + failed.join(", ") + "): " + JSON.stringify(state),
        );
      }
    }

    async function setResourceSearch(window: BrowserWindow, value: string) {
      const changed = await window.webContents.executeJavaScript(
        "(() => {" +
          "const input = document.querySelector('input[placeholder=\\\"搜索代理费事项、项目 / 案件、备注\\\"]');" +
          "if (!(input instanceof HTMLInputElement)) return false;" +
          "const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;" +
          "setter?.call(input, " +
          JSON.stringify(value) +
          ");" +
          "input.dispatchEvent(new Event('input', { bubbles: true }));" +
          "return true;" +
          "})()",
      );
      if (!changed) throw new Error("Agent-fee search input was missing.");
    }

    async function setResourceFilter(
      window: BrowserWindow,
      label: string,
      value: string,
    ) {
      const opened = await window.webContents.executeJavaScript(
        "(() => {" +
          "const trigger = document.querySelector('[role=\\\"combobox\\\"][aria-label=\\\"' + " +
          JSON.stringify(label) +
          " + '\\\"]');" +
          "if (!(trigger instanceof HTMLButtonElement)) return false;" +
          "trigger.click();" +
          "return true;" +
          "})()",
      );
      if (!opened) throw new Error("Resource filter trigger was missing: " + label);
      await waitForCondition(
        window,
        "[...document.querySelectorAll('[role=\\\"option\\\"]')].some((option) => option.textContent?.trim() === " +
          JSON.stringify(value) +
          ")",
        "resource filter option " + value,
      );
      const selected = await window.webContents.executeJavaScript(
        "(() => {" +
          "const option = [...document.querySelectorAll('[role=\\\"option\\\"]')].find((item) => item.textContent?.trim() === " +
          JSON.stringify(value) +
          ");" +
          "if (!(option instanceof HTMLElement)) return false;" +
          "option.click();" +
          "return true;" +
          "})()",
      );
      if (!selected) throw new Error("Resource filter option was missing: " + value);
      await waitForCondition(
        window,
        "document.querySelector('[role=\\\"combobox\\\"][aria-label=\\\"' + " +
          JSON.stringify(label) +
          " + '\\\"]')?.textContent?.trim() === " +
          JSON.stringify(value),
        "resource filter value " + value,
      );
    }

    async function waitForResourceCount(window: BrowserWindow, count: number, rowText: string) {
      await waitForCondition(
        window,
        "(() => { const table = document.querySelector('table[data-resource-table-mode]'); return table?.querySelectorAll('tbody tr').length === " +
          JSON.stringify(count) +
          " && table.textContent?.includes(" +
          JSON.stringify(rowText) +
          ") && [...document.querySelectorAll('div')].some((item) => item.textContent?.trim() === " +
          JSON.stringify("共 " + count + " 条") +
          "); })()",
        "resource search count " + count,
      );
    }

    async function clickResourceTableView(window: BrowserWindow, mode: "focus" | "full") {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const button = document.querySelector('[data-resource-table-view-option=\\\"" +
          mode +
          "\\\"]'); if (!(button instanceof HTMLButtonElement)) return false; button.click(); return true; })()",
      );
      if (!clicked) throw new Error("Resource table " + mode + " control was missing.");
    }

    async function reloadResourceWindow(window: BrowserWindow) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Timed out reloading resource file window.")), 12000);
        window.webContents.once("did-finish-load", () => {
          clearTimeout(timer);
          resolve();
        });
        window.webContents.once("did-fail-load", (_event, code, description) => {
          clearTimeout(timer);
          reject(new Error("Resource file window reload failed " + code + ": " + description));
        });
        window.webContents.reload();
      });
    }

    async function installResourceTableCsvHook(window: BrowserWindow) {
      const installed = await window.webContents.executeJavaScript(
        "(() => {" +
          "const originalCreateObjectURL = URL.createObjectURL.bind(URL);" +
          "const originalRevokeObjectURL = URL.revokeObjectURL.bind(URL);" +
          "const originalAnchorClick = HTMLAnchorElement.prototype.click;" +
          "const blobs = new Map();" +
          "const downloads = [];" +
          "URL.createObjectURL = (blob) => { const url = originalCreateObjectURL(blob); if (blob instanceof Blob) blobs.set(url, blob); return url; };" +
          "URL.revokeObjectURL = (url) => { blobs.delete(String(url)); return originalRevokeObjectURL(url); };" +
          "HTMLAnchorElement.prototype.click = function () {" +
          "if (!this.download) return originalAnchorClick.call(this);" +
          "const blob = blobs.get(this.href);" +
          "const entry = { filename: this.download, text: null, error: null };" +
          "downloads.push(entry);" +
          "if (!(blob instanceof Blob)) { entry.error = 'download blob missing'; return; }" +
          "blob.text().then((text) => { entry.text = text; }, (error) => { entry.error = String(error); });" +
          "};" +
          "window.__resourceTableCsvDownloads = downloads;" +
          "window.__restoreResourceTableCsv = () => { URL.createObjectURL = originalCreateObjectURL; URL.revokeObjectURL = originalRevokeObjectURL; HTMLAnchorElement.prototype.click = originalAnchorClick; delete window.__restoreResourceTableCsv; };" +
          "return true;" +
          "})()",
      );
      if (!installed) throw new Error("Resource table CSV interception hook did not install.");
    }

    async function clickResourceCsvExport(window: BrowserWindow) {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const button = [...document.querySelectorAll('button')].find((item) => item.textContent?.includes('导出 CSV')); if (!(button instanceof HTMLButtonElement) || button.disabled) return false; button.click(); return true; })()",
      );
      if (!clicked) throw new Error("Resource CSV export button was unavailable.");
    }

    async function readResourceCsvDownload(window: BrowserWindow, index: number) {
      await waitForCondition(
        window,
        "window.__resourceTableCsvDownloads?.length > " +
          JSON.stringify(index) +
          " && typeof window.__resourceTableCsvDownloads[" +
          JSON.stringify(index) +
          "].text === 'string'",
        "resource CSV Blob text " + index,
      );
      const entry = await window.webContents.executeJavaScript(
        "window.__resourceTableCsvDownloads[" + JSON.stringify(index) + "]",
      );
      if (entry.error || typeof entry.text !== "string") {
        throw new Error("Resource CSV Blob interception failed: " + JSON.stringify(entry));
      }
      return entry.text as string;
    }

    function firstCsvLine(csv: string) {
      return csv.replace(/^\ufeff/, "").split(/\\r?\\n/, 1)[0];
    }

    async function openResourceEdit(
      window: BrowserWindow,
      rowText: string,
      title: string,
      inputValue: string,
    ) {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const row = [...document.querySelectorAll('tr')].find((item) => item.textContent?.includes(" +
          JSON.stringify(rowText) +
          ")); const edit = row?.querySelector('button[aria-label=\\\"编辑\\\"]'); if (!(edit instanceof HTMLButtonElement)) return false; edit.click(); return true; })()",
      );
      if (!clicked) throw new Error("Edit action was missing for " + rowText + ".");
      await waitForCondition(
        window,
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); return dialog?.textContent?.includes(" +
          JSON.stringify(title) +
          ") && [...(dialog?.querySelectorAll('input') ?? [])].some((input) => input.value === " +
          JSON.stringify(inputValue) +
          "); })()",
        rowText + " edit sheet",
      );
    }

    async function deleteResourceRow(window: BrowserWindow, rowText: string) {
      const opened = await window.webContents.executeJavaScript(
        "(() => { const row = [...document.querySelectorAll('tr')].find((item) => item.textContent?.includes(" +
          JSON.stringify(rowText) +
          ")); const button = row?.querySelector('button[aria-label=\\\"删除\\\"]'); if (!(button instanceof HTMLButtonElement)) return false; button.click(); return true; })()",
      );
      if (!opened) throw new Error("Delete action was missing for " + rowText + ".");
      await waitForCondition(
        window,
        "document.querySelector('[role=\\\"alertdialog\\\"]')?.textContent?.includes('确认删除这条记录？') ?? false",
        rowText + " delete confirmation",
      );
      const confirmed = await window.webContents.executeJavaScript(
        "(() => { const dialog = document.querySelector('[role=\\\"alertdialog\\\"]'); const button = [...(dialog?.querySelectorAll('button') ?? [])].find((item) => item.textContent?.trim() === '删除'); if (!(button instanceof HTMLButtonElement)) return false; button.click(); return true; })()",
      );
      if (!confirmed) throw new Error("Delete confirmation control was missing for " + rowText + ".");
    }

    async function readResourceTableNarrowState(window: BrowserWindow) {
      return window.webContents.executeJavaScript(
        "(() => {" +
          "const focus = document.querySelector('[data-resource-table-view-option=\\\"focus\\\"]');" +
          "const full = document.querySelector('[data-resource-table-view-option=\\\"full\\\"]');" +
          "const group = document.querySelector('[data-resource-table-view-toggle]');" +
          "const tableScroller = document.querySelector('[data-resource-table-scroll]');" +
          "const focusRect = focus?.getBoundingClientRect();" +
          "const fullRect = full?.getBoundingClientRect();" +
          "const groupRect = group?.getBoundingClientRect();" +
          "const tableScrollerRect = tableScroller?.getBoundingClientRect();" +
          "const checks = {" +
          "noPageOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1," +
          "toggleVisible: Boolean(focusRect && fullRect && focusRect.left >= 0 && fullRect.right <= innerWidth)," +
          "controlsAtLeast44: (focusRect?.height ?? 0) >= 44 && (fullRect?.height ?? 0) >= 44," +
          "groupContained: Boolean(groupRect && groupRect.left >= 0 && groupRect.right <= innerWidth)," +
          "tableContained: Boolean(tableScrollerRect && tableScrollerRect.left >= 0 && tableScrollerRect.right <= innerWidth)" +
          "};" +
          "return { checks, innerWidth, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, focusRect, fullRect, groupRect, tableScrollerRect };" +
          "})()",
      );
    }

    async function captureResourceTableFocusEvidence(
      window: BrowserWindow,
      filename: string,
      width: number,
      height: number,
    ) {
      fs.mkdirSync(resourceTableFocusEvidenceDir, { recursive: true });
      window.setSize(width, height);
      await window.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      await delay(350);
      await waitForCondition(
        window,
        "document.querySelector('[data-sonner-toast]') === null",
        "resource table evidence toast dismissal " + filename,
      );
      if (filename === "resource-table-full-1280.png") {
        const cleanScrollLeft = await window.webContents.executeJavaScript(
          "(async () => {" +
            "const scroller = document.querySelector('[data-resource-table-scroll]');" +
            "if (!(scroller instanceof HTMLElement)) return null;" +
            "scroller.style.scrollBehavior = 'auto';" +
            "scroller.style.overflowAnchor = 'none';" +
            "scroller.scrollTo({ left: 0, behavior: 'instant' });" +
            "await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));" +
            "return scroller.scrollLeft;" +
            "})()",
        );
        if (cleanScrollLeft !== 0) {
          throw new Error(
            "Resource table full evidence did not reach the clean left scroll boundary: " +
              JSON.stringify(cleanScrollLeft),
          );
        }
      }
      await window.webContents.executeJavaScript(
        "(() => { const scroller = document.querySelector('[data-resource-table-scroll]'); scroller?.scrollIntoView({ block: 'center', inline: 'nearest' }); return true; })()",
      );
      await window.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      window.webContents.invalidate();
      await delay(120);
      if (filename === "resource-table-full-1280.png") {
        const stableScrollLeft = await window.webContents.executeJavaScript(
          "document.querySelector('[data-resource-table-scroll]')?.scrollLeft ?? null",
        );
        if (stableScrollLeft !== 0) {
          throw new Error(
            "Resource table full evidence left boundary did not remain stable: " +
              JSON.stringify(stableScrollLeft),
          );
        }
      }
      const capture = await window.webContents.capturePage();
      const nativeSize = capture.getSize();
      const [contentWidth, contentHeight] = window.getContentSize();
      const devicePixelRatio = await window.webContents.executeJavaScript(
        "window.devicePixelRatio",
      );
      const expectedNativeSize = {
        width: Math.round(contentWidth * devicePixelRatio),
        height: Math.round(contentHeight * devicePixelRatio),
      };
      if (
        Math.abs(nativeSize.width - expectedNativeSize.width) > 1 ||
        Math.abs(nativeSize.height - expectedNativeSize.height) > 1
      ) {
        throw new Error(
          "Resource table focus native capture size mismatch for " +
            filename +
            ": " +
            JSON.stringify({ nativeSize, expectedNativeSize, devicePixelRatio }),
        );
      }
      const image = capture.resize({ width, height, quality: "best" });
      const evidencePath = path.join(resourceTableFocusEvidenceDir, filename);
      fs.writeFileSync(evidencePath, image.toPNG());
      const size = image.getSize();
      if (size.width !== width || size.height !== height) {
        throw new Error(
          "Resource table focus capture size mismatch for " +
            filename +
            ": " +
            JSON.stringify(size),
        );
      }
      console.log(
        "- captured resource table focus evidence " +
          filename +
          " native=" +
          nativeSize.width +
          "x" +
          nativeSize.height +
          " output=" +
          size.width +
          "x" +
          size.height,
      );
    }

    async function assertResourcePageRecovery(
      apiBaseUrl: string,
      repositories: ReturnType<typeof createRepositories>,
    ) {
      const documentId = "ui-resource-recovery-document";
      repositories.upsert("documents", {
        id: documentId,
        matter_id: null,
        file_name: "UI Recovery Document",
        file_type: "测试文书",
        author: "UI Smoke",
        doc_date: "2026-08-13",
        version: "v1",
        sent: false,
        notes: "resource recovery fixture",
      });
      const recoveryWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        show: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });
      try {
        await recoveryWindow.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
          query: { apiBaseUrl, apiToken },
        });
        await installResourceListFault(recoveryWindow);
        await runResourceRecoveryAssertions(recoveryWindow, apiBaseUrl, documentId);
      } finally {
        if (!recoveryWindow.isDestroyed()) {
          await recoveryWindow.webContents
            .executeJavaScript("window.__restoreResourcePageFetch?.()", true)
            .catch(() => undefined);
          recoveryWindow.destroy();
        }
        repositories.remove("documents", documentId);
        const remaining = repositories
          .list("documents")
          .filter((record) => record.id === documentId).length;
        console.log("- resource recovery fixture cleanup removed " + (1 - remaining) + " record");
        if (remaining !== 0) {
          throw new Error("Resource recovery fixture cleanup left " + remaining + " record.");
        }
      }
    }

    async function installResourceListFault(window: BrowserWindow) {
      const installed = await window.webContents.executeJavaScript(
        "(() => {" +
          "const originalFetch = window.fetch.bind(window);" +
          "window.__resourcePageFault = { table: '', active: false, calls: 0, delayMs: 0 };" +
          "window.__restoreResourcePageFetch = () => { window.fetch = originalFetch; };" +
          "window.fetch = async (input, init) => {" +
          "const request = input instanceof Request ? input : new Request(input, init);" +
          "const fault = window.__resourcePageFault;" +
          "const path = new URL(request.url).pathname;" +
          "const matches = request.method === 'GET' && path === '/api/resources/' + encodeURIComponent(fault.table);" +
          "if (matches) {" +
          "fault.calls += 1;" +
          "if (fault.active) throw new TypeError('UI smoke injected resource list failure');" +
          "if (fault.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, fault.delayMs));" +
          "}" +
          "return originalFetch(input, init);" +
          "};" +
          "return true;" +
          "})()",
      );
      if (!installed) throw new Error("Resource list fault wrapper did not install.");
    }

    async function runResourceRecoveryAssertions(
      window: BrowserWindow,
      apiBaseUrl: string,
      documentId: string,
    ) {
      await setResourceListFault(window, "documents", true, 0, true);
      await navigateResourceHash(
        window,
        "/documents?focus=" + encodeURIComponent(documentId),
      );
      await waitForCondition(
        window,
        "document.querySelector('[data-resource-load-error]') !== null",
        "resource initial load error after automatic retries",
        16000,
      );
      const documentFailure = await readInitialResourceErrorState(window, apiBaseUrl, "focus", documentId);
      assertInitialResourceErrorState(documentFailure, "documents focus");
      if (documentFailure.faultCalls < 2) {
        throw new Error(
          "Documents failure did not survive React Query automatic retries: " +
            JSON.stringify(documentFailure),
        );
      }
      console.log("- initial documents failure stayed distinct from empty data after " + documentFailure.faultCalls + " GET attempts");
      console.log("- focus and outer file/Hash API settings remained intact during failure");
      if (captureResourcePageRecovery) {
        await captureResourceRecoveryEvidence(
          window,
          "resource-error-1280.png",
          1280,
          820,
        );
        window.setSize(430, 900);
        await delay(350);
        const narrowInitialState = await readInitialResourceErrorGeometry(window);
        if (!Object.values(narrowInitialState.checks).every(Boolean)) {
          throw new Error(
            "Resource initial error failed 430px geometry: " +
              JSON.stringify(narrowInitialState),
          );
        }
        await captureResourceRecoveryEvidence(window, "resource-error-430.png", 430, 900);
        window.setSize(1280, 820);
        await delay(350);
      }

      await setResourceListFault(window, "documents", false, 250, false);
      const documentRetryCalls = await clickResourceRetryOnceWhileDisabled(window);
      await waitForCondition(
        window,
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const params = new URLSearchParams(location.hash.split('?')[1] ?? ''); return dialog?.textContent?.includes('编辑文书成果') && [...dialog.querySelectorAll('input')].some((input) => input.value === 'UI Recovery Document') && [...dialog.querySelectorAll('input')].some((input) => input.value === 'UI Smoke') && !params.has('focus') && document.querySelector('[data-resource-load-error]') === null; })()",
        "documents retry to open focused edit sheet",
      );
      await assertResourceFaultCallDelta(window, documentRetryCalls, 1, "documents retry");
      console.log("- one deduplicated manual retry recovered documents and consumed focus only after success");
      await closeResourceSheet(window);

      await setResourceListFault(window, "notices", true, 0, true);
      await navigateResourceHash(window, "/notices?new=1");
      await waitForCondition(
        window,
        "document.querySelector('[data-resource-load-error]') !== null",
        "notices initial load error after automatic retries",
        16000,
      );
      const noticeFailure = await readInitialResourceErrorState(window, apiBaseUrl, "new", "1");
      assertInitialResourceErrorState(noticeFailure, "notices new");
      if (noticeFailure.dialogPresent || noticeFailure.faultCalls < 2) {
        throw new Error(
          "Notices failure opened a sheet or skipped automatic retries: " +
            JSON.stringify(noticeFailure),
        );
      }
      await setResourceListFault(window, "notices", false, 250, false);
      const noticeRetryCalls = await clickResourceRetryOnceWhileDisabled(window);
      await waitForCondition(
        window,
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const params = new URLSearchParams(location.hash.split('?')[1] ?? ''); return dialog?.textContent?.includes('新增通知') && !params.has('new') && document.querySelector('[data-resource-load-error]') === null; })()",
        "notices retry to open new sheet",
      );
      await assertResourceFaultCallDelta(window, noticeRetryCalls, 1, "notices retry");
      await closeResourceSheet(window);
      await waitForCondition(
        window,
        "document.querySelector('[role=\\\"dialog\\\"]') === null && document.body.innerText.includes('暂无数据') && document.querySelector('[data-resource-load-error]') === null",
        "notices successful empty state after closing new sheet",
      );
      console.log("- new=1 survived failure, opened an empty sheet only after [] succeeded, then showed the true empty state");

      await setResourceListFault(window, "documents", true, 0, true);
      await navigateResourceHash(window, "/documents");
      await waitForCondition(
        window,
        "document.body.innerText.includes('UI Recovery Document') && document.querySelector('input[placeholder=\\\"搜索文件名、类型、起草人、发送对象\\\"]') !== null",
        "cached documents row before failed refresh",
      );
      await setDocumentRecoveryControls(window);
      await waitForCondition(
        window,
        "document.querySelector('[data-resource-stale-warning]') !== null",
        "documents stale-data warning after automatic retries",
        16000,
      );
      const staleState = await readStaleResourceState(window);
      if (!Object.values(staleState.checks).every(Boolean)) {
        throw new Error("Stale documents behavior was incomplete: " + JSON.stringify(staleState));
      }
      if (captureResourcePageRecovery) {
        await captureResourceRecoveryEvidence(
          window,
          "resource-stale-1280.png",
          1280,
          820,
        );
      }
      window.setSize(430, 900);
      await delay(350);
      const narrowState = await readResourceWarningGeometry(window);
      if (!Object.values(narrowState.checks).every(Boolean)) {
        throw new Error("Resource warning failed 430px geometry: " + JSON.stringify(narrowState));
      }
      console.log("- stale refresh failure preserved the seeded row, edit control, search, and filter without exposing the injected error");
      console.log("- stale warning retry stayed visible, at least 44px high, and overflow-free at 430px");

      await setResourceListFault(window, "documents", false, 250, false);
      const staleRetryCalls = await clickResourceRetryOnceWhileDisabled(window);
      await waitForCondition(
        window,
        "document.querySelector('[data-resource-stale-warning]') === null && document.body.innerText.includes('UI Recovery Document')",
        "stale documents retry to recover",
      );
      await assertResourceFaultCallDelta(window, staleRetryCalls, 1, "stale documents retry");
      console.log("- stale retry cleared the warning without hiding the cached row");
    }

    async function setResourceListFault(
      window: BrowserWindow,
      table: string,
      active: boolean,
      delayMs: number,
      resetCalls: boolean,
    ) {
      const state = await window.webContents.executeJavaScript(
        "(() => { const fault = window.__resourcePageFault; if (!fault) return null; fault.table = " +
          JSON.stringify(table) +
          "; fault.active = " +
          JSON.stringify(active) +
          "; fault.delayMs = " +
          JSON.stringify(delayMs) +
          "; if (" +
          JSON.stringify(resetCalls) +
          ") fault.calls = 0; return { ...fault }; })()",
      );
      if (!state || state.table !== table || state.active !== active || state.delayMs !== delayMs) {
        throw new Error("Could not configure resource list fault: " + JSON.stringify(state));
      }
      return state;
    }

    async function navigateResourceHash(window: BrowserWindow, route: string) {
      await window.webContents.executeJavaScript("location.hash = " + JSON.stringify("#" + route));
      const expectedPath = route.split("?")[0];
      await waitForCondition(
        window,
        "location.hash.startsWith(" + JSON.stringify("#" + expectedPath) + ")",
        "resource hash route " + expectedPath,
      );
    }

    async function readInitialResourceErrorState(
      window: BrowserWindow,
      apiBaseUrl: string,
      routeParameter: string,
      routeValue: string,
    ) {
      return window.webContents.executeJavaScript(
        "(() => {" +
          "const panel = document.querySelector('[data-resource-load-error]');" +
          "const retry = panel?.querySelector('[data-resource-retry]');" +
          "const buttons = [...document.querySelectorAll('button')];" +
          "const routeParams = new URLSearchParams(location.hash.split('?')[1] ?? '');" +
          "const url = new URL(location.href);" +
          "return {" +
          "href: location.href," +
          "hash: location.hash," +
          "title: [...(panel?.querySelectorAll('div') ?? [])].some((item) => item.textContent?.trim() === '数据暂时无法加载')," +
          "copy: panel?.textContent?.includes('当前记录没有成功读取，请重新加载后再继续操作。') ?? false," +
          "retryText: retry?.textContent?.trim() ?? ''," +
          "rawError: document.body.innerText.includes('UI smoke injected resource list failure')," +
          "zeroCount: document.body.innerText.includes('共 0 条')," +
          "emptyRow: document.body.innerText.includes('暂无数据')," +
          "tablePresent: document.querySelector('table') !== null," +
          "toolbarPresent: document.querySelector('input[placeholder]') !== null," +
          "exportDisabled: buttons.find((button) => button.textContent?.includes('导出 CSV'))?.disabled === true," +
          "newDisabled: buttons.find((button) => button.textContent?.includes('新增'))?.disabled === true," +
          "routeIntent: routeParams.get(" + JSON.stringify(routeParameter) + ") === " + JSON.stringify(routeValue) + "," +
          "apiBaseUrl: url.searchParams.get('apiBaseUrl') === " + JSON.stringify(apiBaseUrl) + "," +
          "apiToken: url.searchParams.get('apiToken') === " + JSON.stringify(apiToken) + "," +
          "dialogPresent: document.querySelector('[role=\\\"dialog\\\"]') !== null," +
          "faultCalls: window.__resourcePageFault?.calls ?? -1" +
          "};" +
          "})()",
      );
    }

    function assertInitialResourceErrorState(state: Record<string, unknown>, context: string) {
      const expectedTrue = [
        "title",
        "copy",
        "exportDisabled",
        "newDisabled",
        "routeIntent",
        "apiBaseUrl",
        "apiToken",
      ];
      const expectedFalse = ["rawError", "zeroCount", "emptyRow", "tablePresent", "toolbarPresent"];
      const failed = [
        ...expectedTrue.filter((key) => state[key] !== true),
        ...expectedFalse.filter((key) => state[key] !== false),
      ];
      if (state.retryText !== "重新加载") failed.push("retryText");
      if (failed.length > 0) {
        throw new Error(
          context + " initial error checks failed (" + failed.join(", ") + "): " + JSON.stringify(state),
        );
      }
    }

    async function clickResourceRetryOnceWhileDisabled(window: BrowserWindow) {
      const before = await window.webContents.executeJavaScript(
        "window.__resourcePageFault?.calls ?? -1",
      );
      const observed = await window.webContents.executeJavaScript(
        "(async () => {" +
          "const initial = document.querySelector('[data-resource-retry]');" +
          "if (!(initial instanceof HTMLButtonElement) || initial.disabled) return { clicked: false, disabled: false, loading: false };" +
          "initial.click();" +
          "const startedAt = performance.now();" +
          "let current = initial;" +
          "const samples = [];" +
          "while (performance.now() - startedAt < 220) {" +
          "await new Promise((resolve) => setTimeout(resolve, 10));" +
          "current = document.querySelector('[data-resource-retry]');" +
          "samples.push({ at: Math.round(performance.now() - startedAt), disabled: current instanceof HTMLButtonElement ? current.disabled : null, text: current?.textContent?.trim() ?? null, calls: window.__resourcePageFault?.calls ?? null });" +
          "if (current instanceof HTMLButtonElement && current.disabled) break;" +
          "}" +
          "const disabled = current instanceof HTMLButtonElement && current.disabled;" +
          "const unmounted = current === null;" +
          "const loading = current?.textContent?.trim() === '正在加载';" +
          "if (current instanceof HTMLButtonElement) current.click();" +
          "return { clicked: true, disabled, unmounted, loading, samples };" +
          "})()",
      );
      if (!observed?.clicked || !observed.disabled || !observed.loading || observed.unmounted) {
        throw new Error(
          "Resource retry did not stay mounted in its disabled loading state during the 250ms GET: " +
            JSON.stringify(observed),
        );
      }
      return before;
    }

    async function assertResourceFaultCallDelta(
      window: BrowserWindow,
      before: number,
      expectedDelta: number,
      context: string,
    ) {
      const after = await window.webContents.executeJavaScript(
        "window.__resourcePageFault?.calls ?? -1",
      );
      if (after - before !== expectedDelta) {
        throw new Error(
          context + " expected " + expectedDelta + " GET but observed " + (after - before) + ".",
        );
      }
    }

    async function closeResourceSheet(window: BrowserWindow) {
      const closed = await window.webContents.executeJavaScript(
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const close = [...(dialog?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === 'Close'); if (!(close instanceof HTMLButtonElement)) return false; close.click(); return true; })()",
      );
      if (!closed) throw new Error("Resource sheet close button was missing.");
      await waitForCondition(
        window,
        "document.querySelector('[role=\\\"dialog\\\"]') === null",
        "resource sheet to close",
      );
    }

    async function setDocumentRecoveryControls(window: BrowserWindow) {
      const typed = await window.webContents.executeJavaScript(
        "(() => { const input = document.querySelector('input[placeholder=\\\"搜索文件名、类型、起草人、发送对象\\\"]'); if (!(input instanceof HTMLInputElement)) return false; const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set; setter?.call(input, 'UI Recovery'); input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()",
      );
      if (!typed) throw new Error("Documents search control was missing.");
      const opened = await window.webContents.executeJavaScript(
        "(() => { const trigger = [...document.querySelectorAll('[role=\\\"combobox\\\"]')].find((item) => !item.closest('[role=\\\"dialog\\\"]') && item.textContent?.includes('全部')); if (!(trigger instanceof HTMLElement)) return false; trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'mouse' })); return true; })()",
      );
      if (!opened) throw new Error("Documents sent-status filter was missing.");
      await waitForCondition(
        window,
        "[...document.querySelectorAll('[role=\\\"option\\\"]')].some((item) => item.textContent?.trim() === '未发送')",
        "documents filter options",
      );
      const selected = await window.webContents.executeJavaScript(
        "(() => { const option = [...document.querySelectorAll('[role=\\\"option\\\"]')].find((item) => item.textContent?.trim() === '未发送'); if (!(option instanceof HTMLElement)) return false; option.click(); return true; })()",
      );
      if (!selected) throw new Error("Documents 未发送 filter option was missing.");
      await waitForCondition(
        window,
        "[...document.querySelectorAll('[role=\\\"combobox\\\"]')].some((item) => !item.closest('[role=\\\"dialog\\\"]') && item.textContent?.includes('未发送'))",
        "documents sent-status filter selection",
      );
    }

    async function readStaleResourceState(window: BrowserWindow) {
      return window.webContents.executeJavaScript(
        "(() => {" +
          "const warning = document.querySelector('[data-resource-stale-warning]');" +
          "const row = [...document.querySelectorAll('tr')].find((item) => item.textContent?.includes('UI Recovery Document'));" +
          "const edit = row?.querySelector('button[aria-label=\\\"编辑\\\"]');" +
          "const search = document.querySelector('input[placeholder=\\\"搜索文件名、类型、起草人、发送对象\\\"]');" +
          "const filter = [...document.querySelectorAll('[role=\\\"combobox\\\"]')].find((item) => !item.closest('[role=\\\"dialog\\\"]') && item.textContent?.includes('未发送'));" +
          "const checks = {" +
          "warning: warning !== null," +
          "copy: warning?.textContent?.includes('刷新失败，当前展示上次成功加载的数据。') ?? false," +
          "retry: warning?.querySelector('[data-resource-retry]')?.textContent?.trim() === '重新加载'," +
          "safe: !warning?.textContent?.includes('UI smoke injected resource list failure')," +
          "row: row !== undefined," +
          "edit: edit instanceof HTMLButtonElement && !edit.disabled," +
          "search: search instanceof HTMLInputElement && search.value === 'UI Recovery'," +
          "filter: filter !== undefined" +
          "};" +
          "return { checks, warningText: warning?.textContent?.trim() ?? '', searchValue: search instanceof HTMLInputElement ? search.value : null };" +
          "})()",
      );
    }

    async function readResourceWarningGeometry(window: BrowserWindow) {
      return window.webContents.executeJavaScript(
        "(() => { const button = document.querySelector('[data-resource-stale-warning] [data-resource-retry]'); const rect = button?.getBoundingClientRect(); const checks = { noOverflow: document.documentElement.scrollWidth === document.documentElement.clientWidth, button: button instanceof HTMLButtonElement, height: (rect?.height ?? 0) >= 44, visible: Boolean(rect && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight) }; return { checks, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, innerWidth, innerHeight, rect: rect ? { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height } : null }; })()",
      );
    }

    async function readInitialResourceErrorGeometry(window: BrowserWindow) {
      return window.webContents.executeJavaScript(
        "(() => { const panel = document.querySelector('[data-resource-load-error]'); const message = panel?.firstElementChild; const button = panel?.querySelector('[data-resource-retry]'); const panelRect = panel?.getBoundingClientRect(); const messageRect = message?.getBoundingClientRect(); const buttonRect = button?.getBoundingClientRect(); const checks = { noOverflow: document.documentElement.scrollWidth === document.documentElement.clientWidth, panel: panelRect !== undefined && panelRect.left >= 0 && panelRect.right <= innerWidth, singleColumn: Boolean(messageRect && buttonRect && buttonRect.top >= messageRect.bottom), button: button instanceof HTMLButtonElement, height: (buttonRect?.height ?? 0) >= 44, visible: Boolean(buttonRect && buttonRect.left >= 0 && buttonRect.top >= 0 && buttonRect.right <= innerWidth && buttonRect.bottom <= innerHeight) }; return { checks, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, innerWidth, innerHeight, panelRect: panelRect ? { left: panelRect.left, top: panelRect.top, right: panelRect.right, bottom: panelRect.bottom, width: panelRect.width, height: panelRect.height } : null, messageRect: messageRect ? { left: messageRect.left, top: messageRect.top, right: messageRect.right, bottom: messageRect.bottom, width: messageRect.width, height: messageRect.height } : null, buttonRect: buttonRect ? { left: buttonRect.left, top: buttonRect.top, right: buttonRect.right, bottom: buttonRect.bottom, width: buttonRect.width, height: buttonRect.height } : null }; })()",
      );
    }

    async function captureResourceRecoveryEvidence(
      window: BrowserWindow,
      filename: string,
      width: number,
      height: number,
    ) {
      fs.mkdirSync(resourceRecoveryEvidenceDir, { recursive: true });
      window.setSize(width - 1, height);
      await waitForCondition(
        window,
        "document.documentElement.clientWidth <= " + JSON.stringify(width - 1),
        "resource recovery paint nudge " + filename,
      );
      window.setSize(width, height);
      await waitForCondition(
        window,
        (width <= 430
          ? "document.documentElement.clientWidth <= 430"
          : "document.documentElement.clientWidth >= 1024") +
          " && document.documentElement.scrollWidth === document.documentElement.clientWidth",
        "resource recovery evidence viewport " + filename,
      );
      await window.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      window.webContents.invalidate();
      await delay(120);
      const capture = await window.webContents.capturePage();
      const image = capture.resize({ width, height, quality: "best" });
      const evidencePath = path.join(resourceRecoveryEvidenceDir, filename);
      fs.writeFileSync(evidencePath, image.toPNG());
      const nativeSize = window.getSize();
      const size = image.getSize();
      if (
        Math.abs(nativeSize[0] - width) > 2 ||
        Math.abs(nativeSize[1] - height) > 2 ||
        size.width !== width ||
        size.height !== height
      ) {
        throw new Error(
          "Resource recovery capture size mismatch for " +
            filename +
            ": " +
            JSON.stringify({ nativeSize, size }),
        );
      }
      console.log("- captured resource recovery evidence " + filename);
    }

    async function assertFileProtocolEntry(
      apiBaseUrl: string,
      seeded: {
        actionTodoId: string;
        actionDeadlineId: string;
        actionRiskId: string;
        legalMatterId: string;
        secondMatterId: string;
      },
      caseContextHashOnly: boolean,
    ) {
      const fileWindow = new BrowserWindow({
        width: 1280,
        height: 820,
        show: false,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: false,
        },
      });
      try {
        const dashboardEntry: DashboardEntry = {
          filePath: path.join(projectRoot, "out", "renderer", "index.html"),
          query: { apiBaseUrl, apiToken },
        };
        await loadDashboard(fileWindow, dashboardEntry);
        if (caseContextHashOnly) {
          await assertFileHashCaseSelection(
            fileWindow,
            apiBaseUrl,
            seeded.legalMatterId,
            seeded.secondMatterId,
          );
          return fileWindow;
        }
        await waitForCondition(
          fileWindow,
          "document.querySelector('[data-home-action-grid]') !== null",
          "file-protocol action-desk entry",
        );
        const protocolFailures: string[] = [];
        try {
          await assertHomeFocusedActions(fileWindow, dashboardEntry, seeded);
        } catch (error) {
          protocolFailures.push(
            "focus: " + (error instanceof Error ? error.message : String(error)),
          );
        }
        try {
          await assertQuickEntryMenu(fileWindow, dashboardEntry);
        } catch (error) {
          protocolFailures.push(
            "new: " + (error instanceof Error ? error.message : String(error)),
          );
        }
        if (protocolFailures.length > 0) {
          throw new Error("File/hash action routes failed:\\n" + protocolFailures.join("\\n"));
        }
        await loadDashboard(fileWindow, dashboardEntry);
        await waitForCondition(
          fileWindow,
          "document.querySelector('[data-home-action-grid]') !== null",
          "file-protocol action desk before task navigation",
        );
        const navigated = await fileWindow.webContents.executeJavaScript(
          "(() => { const section = document.querySelector('[data-home-action-section=\\\"todos\\\"]'); const link = [...(section?.querySelectorAll('a') ?? [])].find((item) => item.textContent?.includes('查看全部') && item.getAttribute('href')?.includes('/todos?view=all')); if (!link) return false; link.click(); return true; })()",
        );
        if (!navigated) throw new Error("File-protocol 查看全部待办 link was missing.");
        await waitForCondition(
          fileWindow,
          "document.querySelector('[data-task-ledger]') !== null && location.hash.includes('/todos')",
          "file-protocol task navigation",
        );
        await fileWindow.webContents.reload();
        await waitForCondition(
          fileWindow,
          "document.querySelector('[data-task-ledger]') !== null && location.hash.includes('/todos')",
          "file-protocol task reload",
        );
        return fileWindow;
      } catch (error) {
        fileWindow.destroy();
        throw error;
      }
    }

    async function assertFileHashCaseSelection(
      window: BrowserWindow,
      apiBaseUrl: string,
      initialMatterId: string,
      changedMatterId: string,
    ) {
      const initialHash =
        "/case-overview?matterId=" + encodeURIComponent(initialMatterId) + "&tab=evidence";
      await window.webContents.executeJavaScript(
        "location.hash = " + JSON.stringify(initialHash),
      );
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        initialMatterId,
        "/case-overview",
        "evidence",
        "initial file/hash case context",
      );

      const changed = await window.webContents.executeJavaScript(\`
        (() => {
          const selector = document.querySelector('[data-case-context-select]');
          if (!(selector instanceof HTMLSelectElement)) return false;
          selector.value = \${JSON.stringify(changedMatterId)};
          selector.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        })()
      \`);
      if (!changed) throw new Error("File/hash case selector was not rendered.");
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        changedMatterId,
        "/case-overview",
        "evidence",
        "changed file/hash case context",
      );

      await assertFileHashCaseNavigation(window, apiBaseUrl, changedMatterId);
    }

    async function assertFileHashCaseNavigation(
      window: BrowserWindow,
      apiBaseUrl: string,
      expectedMatterId: string,
    ) {
      await assertAndClickFileHashCaseRouteLink(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-timeline",
        "overview header file/hash case navigation",
      );
      await assertAndClickFileHashCaseRouteLink(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-overview",
        "timeline header return file/hash case navigation",
      );

      const sidebarLinkState = await window.webContents.executeJavaScript(\`
        (() => {
          const link = [...document.querySelectorAll("a")].find((item) =>
            item.textContent?.includes("阶段时间轴")
          );
          const href = link?.getAttribute("href") ?? "";
          const routeHref = href.includes("#") ? href.slice(href.indexOf("#") + 1) : href;
          return {
            href,
            matterId: new URL(routeHref, "http://local.invalid").searchParams.get("matterId"),
          };
        })()
      \`);
      if (sidebarLinkState.matterId !== expectedMatterId) {
        throw new Error(
          \`AppSidebar lost the selected matter in file/hash mode: \${JSON.stringify(sidebarLinkState)}\`,
        );
      }
      const clickedSidebar = await window.webContents.executeJavaScript(\`
        (() => {
          const link = [...document.querySelectorAll("a")].find((item) =>
            item.textContent?.includes("阶段时间轴")
          );
          if (!(link instanceof HTMLAnchorElement)) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clickedSidebar) throw new Error("AppSidebar case timeline link was not rendered.");
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-timeline",
        null,
        "AppSidebar file/hash case navigation",
      );

      await assertAndClickFileHashCaseRouteLink(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-files",
        "timeline header files file/hash case navigation",
      );
      await assertAndClickFileHashCaseRouteLink(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-timeline",
        "files header return file/hash case navigation",
      );

      const workspaceLinkState = await window.webContents.executeJavaScript(\`
        (() => {
          const link = document.querySelector('[data-case-context-link="/case-files"]');
          const href = link?.getAttribute("href") ?? "";
          const routeHref = href.includes("#") ? href.slice(href.indexOf("#") + 1) : href;
          return {
            href,
            matterId: new URL(routeHref, "http://local.invalid").searchParams.get("matterId"),
          };
        })()
      \`);
      if (workspaceLinkState.matterId !== expectedMatterId) {
        throw new Error(
          \`CaseWorkspaceNav lost the selected matter in file/hash mode: \${JSON.stringify(workspaceLinkState)}\`,
        );
      }
      const clickedWorkspace = await window.webContents.executeJavaScript(\`
        (() => {
          const link = document.querySelector('[data-case-context-link="/case-files"]');
          if (!(link instanceof HTMLAnchorElement)) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clickedWorkspace) throw new Error("Case workspace files link was not rendered.");
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-files",
        null,
        "case workspace file/hash navigation",
      );

      window.webContents.reload();
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        expectedMatterId,
        "/case-files",
        null,
        "reloaded file/hash case context",
      );
    }

    async function assertAndClickFileHashCaseRouteLink(
      window: BrowserWindow,
      apiBaseUrl: string,
      expectedMatterId: string,
      expectedPath: string,
      description: string,
    ) {
      const selector =
        '[data-case-route-link="' + expectedPath.replaceAll('"', '\\"') + '"]';
      const linkState = await window.webContents.executeJavaScript(\`
        (() => {
          const link = document.querySelector(\${JSON.stringify(selector)});
          const href = link?.getAttribute("href") ?? "";
          const routeHref = href.includes("#") ? href.slice(href.indexOf("#") + 1) : href;
          return {
            exists: link instanceof HTMLAnchorElement,
            href,
            matterId: new URL(routeHref, "http://local.invalid").searchParams.get("matterId"),
          };
        })()
      \`);
      if (!linkState.exists || linkState.matterId !== expectedMatterId) {
        throw new Error(\`\${description} link was not router-safe: \${JSON.stringify(linkState)}\`);
      }
      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const link = document.querySelector(\${JSON.stringify(selector)});
          if (!(link instanceof HTMLAnchorElement)) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clicked) throw new Error(\`\${description} link was not rendered.\`);
      await assertFileHashCaseState(
        window,
        apiBaseUrl,
        expectedMatterId,
        expectedPath,
        null,
        description,
      );
    }

    async function assertFileHashCaseState(
      window: BrowserWindow,
      apiBaseUrl: string,
      expectedMatterId: string,
      expectedPath: string,
      expectedTab: string | null,
      description: string,
    ) {
      const stateExpression = \`
          (() => {
            const url = new URL(location.href);
            const hashRoute = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
            const searchIndex = hashRoute.indexOf("?");
            const routePath = searchIndex === -1 ? hashRoute : hashRoute.slice(0, searchIndex);
            const routeParams = new URLSearchParams(
              searchIndex === -1 ? "" : hashRoute.slice(searchIndex + 1),
            );
            const selector = document.querySelector('[data-case-context-select]');
            const nav = document.querySelector('[data-case-workspace-nav]');
            const checks = {
              protocol: url.protocol === "file:",
              apiBaseUrl:
                url.searchParams.get("apiBaseUrl") === \${JSON.stringify(apiBaseUrl)},
              apiToken: url.searchParams.get("apiToken") === \${JSON.stringify(apiToken)},
              outerMatterId: !url.searchParams.has("matterId"),
              routePath: routePath === \${JSON.stringify(expectedPath)},
              routeMatterId:
                routeParams.get("matterId") === \${JSON.stringify(expectedMatterId)},
              routeTab:
                \${JSON.stringify(expectedTab)} === null
                  ? !routeParams.has("tab")
                  : routeParams.get("tab") === \${JSON.stringify(expectedTab)},
              selector: selector?.value === \${JSON.stringify(expectedMatterId)},
              nav:
                nav?.getAttribute("data-case-context-id") ===
                \${JSON.stringify(expectedMatterId)},
            };
            return {
              ok: Object.values(checks).every(Boolean),
              checks,
              expected: {
                apiBaseUrl: \${JSON.stringify(apiBaseUrl)},
                apiToken: \${JSON.stringify(apiToken)},
                matterId: \${JSON.stringify(expectedMatterId)},
                path: \${JSON.stringify(expectedPath)},
                tab: \${JSON.stringify(expectedTab)},
              },
              actual: {
                apiBaseUrl: url.searchParams.get("apiBaseUrl"),
                apiToken: url.searchParams.get("apiToken"),
                outerMatterId: url.searchParams.get("matterId"),
                matterId: routeParams.get("matterId"),
                path: routePath,
                tab: routeParams.get("tab"),
                selector: selector?.value ?? null,
                nav: nav?.getAttribute("data-case-context-id") ?? null,
              },
            };
          })()
        \`;
      try {
        await waitForCondition(window, \`(\${stateExpression}).ok\`, description);
      } catch (error) {
        const state = await window.webContents.executeJavaScript(stateExpression);
        throw new Error(
          \`\${error instanceof Error ? error.message : String(error)} Case checks: \${JSON.stringify(state)}\`,
        );
      }
    }

    function isoDay(offset: number) {
      const date = new Date(scheduleToday() + "T12:00:00Z");
      date.setUTCDate(date.getUTCDate() + offset);
      return date.toISOString().slice(0, 10);
    }

    function seedData(repositories: ReturnType<typeof createRepositories>) {
      const matterId = repositories.upsert("matters", {
        name: "UI Smoke Matter",
        type: "other",
        client: "UI Client",
        start_date: "2026-07-08",
        status: "active",
      });
      const actionTodoIds = [
        repositories.upsert("todos", {
          id: "ui-action-todo-1",
          matter_id: matterId,
          title: "UI Action Todo 1",
          priority: "高",
          due_date: isoDay(-6),
          status: "待处理",
        }),
      ];
      for (let index = 2; index <= 6; index += 1) {
        actionTodoIds.push(
          repositories.upsert("todos", {
            id: "ui-action-todo-" + index,
            matter_id: matterId,
            title: "UI Action Todo " + index,
            priority: "高",
            due_date: isoDay(index - 7),
            status: "待处理",
          }),
        );
      }
      const blockedTodoId = repositories.upsert("todos", {
        id: "ui-action-blocked-future",
        matter_id: matterId,
        title: "UI Action Blocked Future Follow-up",
        priority: "高",
        due_date: null,
        status: "阻塞中",
        blocker: "等待外部材料",
        next_follow_up_at: isoDay(2),
      });
      const shelvedTodoId = repositories.upsert("todos", {
        matter_id: matterId,
        title: "UI Shelved Todo",
        due_date: isoDay(-3),
        status: "已搁置",
      });
      const actionDeadlineIds = [
        repositories.upsert("deadlines", {
          id: "ui-action-deadline-1",
          matter_id: matterId,
          matter_text: "UI Action Deadline 1",
          due_date: isoDay(-4),
          status: "待处理",
          risk: "高",
          confirmed: false,
        }),
      ];
      for (let index = 2; index <= 4; index += 1) {
        actionDeadlineIds.push(
          repositories.upsert("deadlines", {
            id: "ui-action-deadline-" + index,
            matter_id: matterId,
            matter_text: "UI Action Deadline " + index,
            due_date: isoDay(index - 5),
            status: "待处理",
            risk: "高",
            confirmed: false,
          }),
        );
      }
      const actionRiskIds = [];
      for (let index = 1; index <= 4; index += 1) {
        actionRiskIds.push(
          repositories.upsert("risks", {
            id: "ui-action-risk-" + index,
            matter_id: matterId,
            title: "UI Action Risk " + index,
            description: "UI action desk high-risk fixture " + index,
            level: "高",
            status: "待评估",
            identified_date: isoDay(-1),
          }),
        );
      }
      for (const risk of [
        { title: "UI Resolved High Risk", level: "高", status: "已化解" },
        { title: "UI Mitigated High Risk", level: "高", status: "已缓解" },
        { title: "UI Open Medium Risk", level: "中", status: "处置中" },
      ]) {
        repositories.upsert("risks", { ...risk, matter_id: matterId, identified_date: isoDay(0) });
      }
      const legalMatterId = repositories.upsert("matters", {
        name: "UI Legal Stage Matter",
        type: "刑事案件",
        client: "UI Legal Client",
        stage: "刑事拘留",
        start_date: isoDay(0),
        status: "active",
      });
      repositories.upsert("case_deadline_positions", {
        case_id: legalMatterId,
        case_type: "criminal",
        current_stage_code: "criminal_detention",
        deadline_rule_id: "detention_request_arrest_normal_3_days",
        start_date: isoDay(0),
        deadline_status: "active",
        warning_level: "normal",
        is_extended: false,
        is_suspended: false,
        next_stage_code: "request_arrest_by_public_security",
      });
      const secondMatterId = repositories.upsert("matters", {
        name: "UI Context Second Matter",
        type: "民事案件",
        client: "UI Context Client",
        case_number: "UI-GLOBAL-CASE-20260714",
        stage: "民事立案审查",
        start_date: isoDay(0),
        status: "active",
      });
      const bankruptcyMatterId = repositories.upsert("matters", {
        name: "UI Bankruptcy Context Matter",
        type: "破产",
        client: "UI Bankruptcy Client",
        stage: "接管",
        start_date: isoDay(0),
        status: "active",
      });
      const completedTodoId = repositories.upsert("todos", {
        matter_id: secondMatterId,
        title: "UI Global Completed Todo 20260714",
        priority: "中",
        due_date: "2026-07-12",
        status: "已完成",
        completed_at: "2026-07-12 10:00:00",
      });
      const majorEventId = repositories.upsert("case_major_events", {
        matter_id: bankruptcyMatterId,
        event_date: "2026-07-13",
        event_type: "other",
        title: "UI Global Major Event 20260714",
        content: "Unique global search regression fixture",
        is_major: true,
      });
      const calendarEventId = repositories.upsert("calendar_events", {
        matter_id: secondMatterId,
        event_date: "2026-07-14",
        category: "会议",
        title: "UI Global Completed Calendar Event",
        completed: true,
      });
      return {
        actionMatterId: matterId,
        legalMatterId,
        secondMatterId,
        bankruptcyMatterId,
        completedTodoId,
        majorEventId,
        calendarEventId,
        actionTodoId: actionTodoIds[0],
        actionDeadlineId: actionDeadlineIds[0],
        actionRiskId: actionRiskIds[0],
        removableActionIds: [
          ...actionTodoIds.map((id) => ({ table: "todos" as const, id })),
          { table: "todos" as const, id: blockedTodoId },
          { table: "todos" as const, id: shelvedTodoId },
          ...actionDeadlineIds.map((id) => ({ table: "deadlines" as const, id })),
          ...actionRiskIds.map((id) => ({ table: "risks" as const, id })),
        ],
      };
    }

    async function assertCaseContextContinuity(
      window: BrowserWindow,
      dashboardUrl: string,
      seeded: {
        legalMatterId: string;
        secondMatterId: string;
        bankruptcyMatterId: string;
      },
    ) {
      const overviewUrl = new URL(
        \`/case-overview?matterId=\${encodeURIComponent(seeded.secondMatterId)}\`,
        dashboardUrl,
      );
      await window.loadURL(overviewUrl.toString());
      await assertCurrentCaseContext(window, "/case-overview", seeded.secondMatterId);
      await waitForText(window, "UI Context Second Matter");

      await clickCaseContextLink(window, "/case-timeline");
      await assertCurrentCaseContext(window, "/case-timeline", seeded.secondMatterId);

      window.webContents.reload();
      await assertCurrentCaseContext(window, "/case-timeline", seeded.secondMatterId);

      await clickCaseContextLink(window, "/case-files");
      await assertCurrentCaseContext(window, "/case-files", seeded.secondMatterId);

      await clickCaseContextLink(window, "/case-overview");
      await assertCurrentCaseContext(window, "/case-overview", seeded.secondMatterId);

      await window.loadURL(
        new URL(
          \`/case-major-events?matterId=\${encodeURIComponent(seeded.legalMatterId)}\`,
          dashboardUrl,
        ).toString(),
      );
      await assertCurrentCaseContext(window, "/case-major-events", seeded.legalMatterId);
      await waitForText(window, "案件重要事项时间轴");

      await window.loadURL(
        new URL(
          \`/case-major-events?matterId=\${encodeURIComponent(seeded.bankruptcyMatterId)}\`,
          dashboardUrl,
        ).toString(),
      );
      await waitForText(window, "UI Bankruptcy Context Matter");
      await assertCurrentCaseContext(
        window,
        "/case-major-events",
        seeded.bankruptcyMatterId,
      );
    }

    async function assertGlobalSearchWorkflow(
      window: BrowserWindow,
      dashboardUrl: string,
      seeded: {
        secondMatterId: string;
        bankruptcyMatterId: string;
        completedTodoId: string;
        majorEventId: string;
        calendarEventId: string;
      },
    ) {
      await window.loadURL(dashboardUrl);
      await waitForCondition(
        window,
        "document.querySelector('[data-dashboard=\\\"home\\\"]') !== null",
        "homepage before global search",
      );

      await openGlobalSearch(window, true);
      await enterGlobalSearchQuery(window, "UI-GLOBAL-CASE-20260714");
      await chooseGlobalSearchResult(window, "matter", seeded.secondMatterId);
      await waitForCondition(
        window,
        \`
          location.pathname === "/case-overview" &&
          new URLSearchParams(location.search).get("matterId") ===
            \${JSON.stringify(seeded.secondMatterId)}
        \`,
        "global search to open the exact matter",
      );

      await openGlobalSearch(window);
      await enterGlobalSearchQuery(window, "UI Global Completed Todo 20260714");
      await chooseGlobalSearchResult(window, "todo", seeded.completedTodoId);
      await waitForCondition(
        window,
        \`
          (() => {
            const params = new URLSearchParams(location.search);
            const dialog = document.querySelector('[role="dialog"]');
            return location.pathname === "/todos" &&
              params.get("view") === "all" &&
              !params.has("focus") &&
              Boolean(dialog?.querySelector('input[value="UI Global Completed Todo 20260714"]'));
          })()
        \`,
        "global search to open the exact completed todo",
      );
      await closeOpenDialog(window);

      await openGlobalSearch(window);
      await enterGlobalSearchQuery(window, "UI Global Major Event 20260714");
      await chooseGlobalSearchResult(window, "major_event", seeded.majorEventId);
      await waitForCondition(
        window,
        \`
          (() => {
            const params = new URLSearchParams(location.search);
            const dialog = document.querySelector('[role="dialog"]');
            return location.pathname === "/case-major-events" &&
              params.get("matterId") === \${JSON.stringify(seeded.bankruptcyMatterId)} &&
              !params.has("focus") &&
              Boolean(dialog?.querySelector('input[value="UI Global Major Event 20260714"]'));
          })()
        \`,
        "global search to open the exact major event",
      );
      await closeOpenDialog(window);

      await openGlobalSearch(window);
      await enterGlobalSearchQuery(window, "UI Global Completed Calendar Event");
      await chooseGlobalSearchResult(window, "calendar_event", seeded.calendarEventId);
      await waitForCondition(
        window,
        \`
          (() => {
            const params = new URLSearchParams(location.search);
            const title = document.querySelector('[data-calendar-event-field="title"]');
            return location.pathname === "/schedule" &&
              params.get("date") === "2026-07-14" &&
              params.get("kind") === "event" &&
              params.get("completed") === "true" &&
              !params.has("focus") &&
              title?.value === "UI Global Completed Calendar Event";
          })()
        \`,
        "global search to open the completed calendar event with its date and filters",
      );
      await closeOpenDialog(window);

      await openGlobalSearch(window);
      await enterGlobalSearchQuery(window, "UI Global Missing Record 20260714");
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-global-search-empty]'))\`,
        "global search to show its empty state",
      );
      await closeOpenDialog(window);
    }

    async function openGlobalSearch(window: BrowserWindow, useShortcut = false) {
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-global-search-trigger]'))\`,
        "global search trigger to render",
      );
      if (useShortcut) {
        await delay(100);
        await window.webContents.executeJavaScript(\`
          window.dispatchEvent(new KeyboardEvent("keydown", {
            key: "k",
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
          }))
        \`);
      } else {
        await window.webContents.executeJavaScript(\`
          document.querySelector('[data-global-search-trigger]')?.click()
        \`);
      }
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-global-search-dialog]'))\`,
        "Ctrl+K to open global search",
      );
    }

    async function enterGlobalSearchQuery(window: BrowserWindow, query: string) {
      const focused = await window.webContents.executeJavaScript(\`
        (() => {
          const input = document.querySelector('[data-global-search-input]');
          if (!(input instanceof HTMLInputElement)) return false;
          input.focus();
          return true;
        })()
      \`);
      if (!focused) throw new Error("Global search input was not rendered.");
      window.webContents.insertText(query);
      await waitForCondition(
        window,
        \`document.querySelector('[data-global-search-input]')?.value === \${JSON.stringify(query)}\`,
        \`global search input to contain \${query}\`,
      );
    }

    async function chooseGlobalSearchResult(
      window: BrowserWindow,
      kind: string,
      id: string,
    ) {
      const condition = \`
        [...document.querySelectorAll('[data-global-search-result]')].some((item) =>
          item.getAttribute('data-global-search-kind') === \${JSON.stringify(kind)} &&
          item.getAttribute('data-global-search-id') === \${JSON.stringify(id)}
        )
      \`;
      await waitForCondition(window, condition, \`global search result \${kind}:\${id}\`);
      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const item = [...document.querySelectorAll('[data-global-search-result]')].find((candidate) =>
            candidate.getAttribute('data-global-search-kind') === \${JSON.stringify(kind)} &&
            candidate.getAttribute('data-global-search-id') === \${JSON.stringify(id)}
          );
          if (!(item instanceof HTMLElement)) return false;
          item.click();
          return true;
        })()
      \`);
      if (!clicked) throw new Error(\`Global search result could not be clicked: \${kind}:\${id}.\`);
    }

    async function closeOpenDialog(window: BrowserWindow) {
      await window.webContents.executeJavaScript(\`
        document.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }))
      \`);
      await waitForCondition(
        window,
        \`!document.querySelector('[role="dialog"]')\`,
        "the open dialog to close",
      );
    }

    async function clickCaseContextLink(window: BrowserWindow, path: string) {
      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const link = document.querySelector(
            '[data-case-context-link="\${path}"]',
          );
          if (!link) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clicked) throw new Error(\`Case context link was missing: \${path}.\`);
    }

    async function assertCurrentCaseContext(
      window: BrowserWindow,
      expectedPath: string,
      expectedMatterId: string,
    ) {
      await waitForCondition(
        window,
        \`
          (() => {
            const selector = document.querySelector('[data-case-context-select]');
            const nav = document.querySelector('[data-case-workspace-nav]');
            return location.pathname === \${JSON.stringify(expectedPath)} &&
              new URLSearchParams(location.search).get("matterId") ===
                \${JSON.stringify(expectedMatterId)} &&
              selector?.value === \${JSON.stringify(expectedMatterId)} &&
              nav?.getAttribute("data-case-context-id") ===
                \${JSON.stringify(expectedMatterId)};
          })()
        \`,
        \`case context \${expectedMatterId} on \${expectedPath}\`,
      );
    }

    async function assertCompactShell(window: BrowserWindow, requestedWidth: number) {
      const state = await window.webContents.executeJavaScript(\`
        (() => {
          const rail = document.querySelector('[data-app-rail]');
          const utility = document.querySelector('[data-app-utility-bar]');
          return {
            shell: document.querySelector('[data-app-shell="compact"]') !== null,
            utility: utility !== null,
            railVisible: rail ? getComputedStyle(rail).display !== 'none' : false,
            viewportWidth: document.documentElement.clientWidth,
            scrollWidth: document.documentElement.scrollWidth,
            repeatedSubtitle: document.body.innerText.includes(
              '案件推进、卷宗归档、期限管理与费用测算',
            ),
          };
        })()
      \`);
      if (
        !state.shell ||
        !state.utility ||
        state.scrollWidth > state.viewportWidth + 1 ||
        state.repeatedSubtitle
      ) {
        throw new Error(
          \`Compact shell failed at requested width \${requestedWidth}: \${JSON.stringify(state)}\`,
        );
      }
      if (requestedWidth >= 768 && !state.railVisible) {
        throw new Error(\`Desktop compact rail was hidden: \${JSON.stringify(state)}\`);
      }
    }

    async function assertHomeActionDesk(window: BrowserWindow, dashboardUrl: string) {
      await waitForCondition(
        window,
        "document.querySelector('[data-home-action-grid]') !== null",
        "homepage action desk to render",
      );
      const state = await window.webContents.executeJavaScript(
        "(() => ({" +
          "home: Boolean(document.querySelector('[data-dashboard=\\\"home\\\"]'))," +
          "maxim: Boolean(document.querySelector('[data-daily-maxim-slip]'))," +
          "summary: Boolean(document.querySelector('[data-home-summary]'))," +
          "summaryValues: [...document.querySelectorAll('[data-home-summary] strong')].map((item) => item.textContent?.trim())," +
          "grid: Boolean(document.querySelector('[data-home-action-grid]'))," +
          "todos: document.querySelectorAll('[data-home-action-kind=\\\"todo\\\"]').length," +
          "deadlines: document.querySelectorAll('[data-home-action-kind=\\\"deadline\\\"]').length," +
          "risks: document.querySelectorAll('[data-home-action-kind=\\\"risk\\\"]').length," +
          "reasons: document.querySelectorAll('[data-home-action-reason]').length," +
          "oldMetrics: document.querySelectorAll('[data-dashboard-metric]').length," +
          "oldPriorities: document.querySelectorAll('[data-priority-group]').length," +
          "quickTriggers: document.querySelectorAll('[data-home-quick-entry-trigger]').length" +
        "}))()",
      );
      if (
        !state.home ||
        !state.maxim ||
        !state.summary ||
        !state.grid ||
        state.quickTriggers !== 1 ||
        state.todos !== 4 ||
        state.deadlines !== 2 ||
        state.risks !== 2 ||
        state.reasons !== 8 ||
        state.oldMetrics !== 0 ||
        state.oldPriorities !== 0 ||
        state.summaryValues[0] !== "6" ||
        state.summaryValues[2] !== "4"
      ) {
        throw new Error("Homepage action desk hierarchy failed: " + JSON.stringify(state));
      }

      const entries = await openDeadlineAttention(window);
      if (
        String(entries.length) !== state.summaryValues[1] ||
        ![1, 2, 3, 4].every((index) => entries.includes("deadline:ui-action-deadline-" + index + ":due")) ||
        !entries.some((id) => id.startsWith("case:") && id.endsWith(":due"))
      ) {
        throw new Error("Homepage deadline count did not match the complete manual and case deadline list: " +
          JSON.stringify({ summary: state.summaryValues[1], entries }));
      }
      await window.loadURL(dashboardUrl);
      await waitForCondition(window, "Boolean(document.querySelector('[data-home-action-grid]'))", "home after deadline list");
    }

    async function openDeadlineAttention(window: BrowserWindow): Promise<string[]> {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const link = [...document.querySelectorAll('[data-home-summary] a')].find((item) => " +
          "new URL(item.href).searchParams.get('view') === 'attention'); " +
          "if (!link) return false; link.click(); return true; })()",
      );
      if (!clicked) throw new Error("Homepage deadline attention link is missing.");
      await waitForCondition(
        window,
        "location.pathname === '/schedule' && new URLSearchParams(location.search).get('view') === 'attention' " +
          "&& Boolean(document.querySelector('[data-schedule-agenda]'))",
        "complete deadline attention list",
      );
      return window.webContents.executeJavaScript(
        "[...document.querySelectorAll('[data-schedule-agenda] [data-schedule-item]')].map((item) => item.dataset.scheduleItem)",
      );
    }

    async function assertHomeSummaryDrillDown(window: BrowserWindow, dashboardUrl: string) {
      for (const scenario of [
        {
          label: "逾期待办",
          path: "/todos",
          search: "view=overdue",
          active: '[data-todo-view="overdue"][data-state="active"]',
          rows: "[data-task-ledger-row]",
          titles: Array.from({ length: 6 }, (_, index) => "UI Action Todo " + (index + 1)),
        },
        {
          label: "未化解高风险",
          path: "/risks",
          search: "scope=unresolved-high",
          active: '[data-risk-scope="unresolved-high"]',
          rows: "[data-risk-list] article",
          titles: Array.from({ length: 4 }, (_, index) => "UI Action Risk " + (index + 1)),
        },
      ]) {
        const label = JSON.stringify(scenario.label);
        const summary = "(() => [...document.querySelectorAll('[data-home-summary] a')]" +
          ".find((item) => item.querySelector('span')?.textContent === " + label + "))()";
        await waitForCondition(window, summary + "?.querySelector('strong')?.textContent === " +
          JSON.stringify(String(scenario.titles.length)), scenario.label + " count");
        await window.webContents.executeJavaScript(summary + "?.click()");
        const routeReady =
          "location.pathname === " + JSON.stringify(scenario.path) +
          " && location.search.includes(" + JSON.stringify(scenario.search) + ")" +
          " && Boolean(document.querySelector(" + JSON.stringify(scenario.active) + "))" +
          " && Boolean(document.querySelector(" + JSON.stringify(scenario.rows) + "))";
        const assertExactRows = async () => {
          await waitForCondition(window, routeReady, scenario.label + " drill-down");
          const rows = await window.webContents.executeJavaScript(
            "[...document.querySelectorAll(" + JSON.stringify(scenario.rows) + ")].map((row) => row.textContent)",
          );
          if (
            rows.length !== scenario.titles.length ||
            scenario.titles.some((title) => !rows.some((row: string) => row.includes(title)))
          ) {
            throw new Error(scenario.label + " did not display its exact counted rows: " + JSON.stringify(rows));
          }
        };
        await assertExactRows();
        window.webContents.reload();
        await assertExactRows();
        await window.loadURL(dashboardUrl);
      }
      await waitForCondition(window, "Boolean(document.querySelector('[data-home-action-grid]'))", "home after summary drill-down");
    }

    async function assertCustomDeadlineReminder(
      window: BrowserWindow,
      dashboardUrl: string,
      repositories: ReturnType<typeof createRepositories>,
      matterId: string,
    ) {
      const id = "ui-deadline-early-reminder";
      const reminderDate = isoDay(0);
      const dueDate = isoDay(20);
      const homeCount = async () => {
        await window.loadURL(dashboardUrl);
        await waitForCondition(window, "Boolean(document.querySelector('[data-home-action-grid]'))", "reminder home count");
        return window.webContents.executeJavaScript(
          "Number(document.querySelectorAll('[data-home-summary] strong')[1]?.textContent)",
        );
      };
      const before = await homeCount();
      repositories.upsert("deadlines", {
        id,
        matter_id: matterId,
        matter_text: "UI Custom Deadline Reminder",
        due_date: dueDate,
        remind_date: reminderDate,
        status: "待处理",
      });
      try {
        const after = await homeCount();
        const entries = await openDeadlineAttention(window);
        const dueId = "deadline:" + id + ":due";
        if (after !== before + 1 || entries.length !== after || entries.filter((entry) => entry === dueId).length !== 1) {
          throw new Error("Early deadline reminder did not contribute exactly once: " + JSON.stringify({ before, after, entries }));
        }
        const visibleDate = await window.webContents.executeJavaScript(
          "document.querySelector(" + JSON.stringify('[data-schedule-item="' + dueId + '"]') + ")?.textContent",
        );
        if (!visibleDate?.includes(dueDate)) {
          throw new Error("Deadline attention did not keep the actual due date: " + visibleDate);
        }
        const dayUrl = new URL("/schedule", dashboardUrl);
        dayUrl.searchParams.set("date", reminderDate);
        await window.loadURL(dayUrl.toString());
        const reminderSelector = '[data-schedule-agenda] [data-schedule-item="deadline:' + id + ':reminder"]';
        await waitForCondition(
          window,
          "document.querySelector(" + JSON.stringify(reminderSelector) + ")?.textContent.includes('期限提醒') === true",
          "deadline reminder to be labelled in its calendar day",
        );
      } finally {
        repositories.remove("deadlines", id);
      }
    }

    async function assertDailyMaximSlip(window: BrowserWindow) {
      await waitForCondition(
        window,
        "document.querySelector('[data-daily-maxim-slip]')?.getAttribute('data-maxim-mode') === 'network'",
        "verified daily maxim slip",
      );
      const maxim = await window.webContents.executeJavaScript(
        "(() => {" +
          "const slip = document.querySelector('[data-daily-maxim-slip]');" +
          "const plate = slip?.closest('[data-home-calendar-dateplate]');" +
          "const rect = slip?.getBoundingClientRect(), bounds = plate?.getBoundingClientRect();" +
          "return {" +
            "text: slip?.textContent || ''," +
            "mode: slip?.getAttribute('data-maxim-mode')," +
            "layout: slip?.getAttribute('data-maxim-layout')," +
            "count: document.querySelectorAll('[data-daily-maxim-slip]').length," +
            "inside: !!(rect && bounds && rect.left >= bounds.left && rect.right <= bounds.right && rect.top >= bounds.top && rect.bottom <= bounds.bottom)," +
            "height: slip?.getBoundingClientRect().height || 0," +
          "};" +
        "})()",
      );
      if (maxim.text.trim().length < 6 || maxim.height < 40 || maxim.layout !== "calendar" || maxim.count !== 1 || !maxim.inside) {
        throw new Error("Daily maxim slip failed: " + JSON.stringify(maxim));
      }
    }

    async function captureHomeActionDeskEvidence(window: BrowserWindow) {
      fs.mkdirSync(visualEvidenceDir, { recursive: true });

      window.setContentSize(1280, 820);
      await waitForCondition(
        window,
        "Math.abs(document.documentElement.clientWidth - 1280) <= 2 && Math.abs(document.documentElement.clientHeight - 820) <= 2 && document.querySelector('[data-home-action-grid]') !== null",
        "desktop action-desk viewport for visual capture",
      );
      await delay(120);
      const desktopCapture = await window.webContents.capturePage();
      const desktopImage = desktopCapture.resize({ width: 1280, height: 820, quality: "best" });
      const desktopPath = path.join(visualEvidenceDir, "task-5-desktop.png");
      fs.writeFileSync(desktopPath, desktopImage.toPNG());
      const desktopSize = desktopImage.getSize();
      if (desktopSize.width !== 1280 || Math.abs(desktopSize.height - 820) > 2) {
        throw new Error("Desktop visual evidence size failed: " + JSON.stringify(desktopSize));
      }

      await openHomeQuickEntryMenu(window, "visual-evidence");
      await delay(500);
      const menuVisualState = await window.webContents.executeJavaScript(
        "(() => { const menu = document.querySelector('[data-home-quick-entry-menu]'); const item = document.querySelector('[data-home-quick-entry-item]'); const trigger = document.querySelector('[data-home-quick-entry-trigger]'); if (!menu || !item || !trigger) return null; const menuStyle = getComputedStyle(menu); const itemStyle = getComputedStyle(item); const menuRect = menu.getBoundingClientRect(); const triggerRect = trigger.getBoundingClientRect(); return { menuOpacity: menuStyle.opacity, menuColor: menuStyle.color, menuBackground: menuStyle.backgroundColor, menuZIndex: menuStyle.zIndex, itemOpacity: itemStyle.opacity, itemColor: itemStyle.color, menuRect: { left: Math.round(menuRect.left), top: Math.round(menuRect.top), right: Math.round(menuRect.right), bottom: Math.round(menuRect.bottom) }, triggerRect: { left: Math.round(triggerRect.left), top: Math.round(triggerRect.top), right: Math.round(triggerRect.right), bottom: Math.round(triggerRect.bottom) } }; })()",
      );
      console.log("Homepage quick-entry visual state: " + JSON.stringify(menuVisualState));
      await window.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      window.webContents.invalidate();
      await delay(200);
      const menuCapture = await window.webContents.capturePage();
      const menuImage = menuCapture.resize({ width: 1280, height: 820, quality: "best" });
      const menuPath = path.join(visualEvidenceDir, "task-5-quick-menu-open.png");
      fs.writeFileSync(menuPath, menuImage.toPNG());
      const menuPhysicalPath = path.join(
        visualEvidenceDir,
        "task-5-quick-menu-open-physical.png",
      );
      fs.writeFileSync(menuPhysicalPath, menuCapture.toPNG());
      sendKeyboardKey(window, "Escape");
      await waitForCondition(
        window,
        "!document.querySelector('[data-home-quick-entry-menu]')",
        "visual-evidence quick-entry menu to close",
      );

      window.setContentSize(430, 900);
      await waitForCondition(
        window,
        "document.documentElement.clientWidth >= 400 && document.documentElement.clientWidth <= 430 && Math.abs(document.documentElement.clientHeight - 900) <= 2 && document.querySelector('[data-home-action-grid]') !== null",
        "narrow action-desk viewport for visual capture",
      );
      await delay(120);
      const mobileCapture = await window.webContents.capturePage();
      const mobileImage = mobileCapture.resize({ width: 430, height: 900, quality: "best" });
      const mobilePath = path.join(visualEvidenceDir, "task-5-mobile.png");
      fs.writeFileSync(mobilePath, mobileImage.toPNG());
      const mobileSize = mobileImage.getSize();
      if (mobileSize.width !== 430 || mobileSize.height !== 900) {
        throw new Error("Mobile visual evidence size failed: " + JSON.stringify(mobileSize));
      }

      const scrolled = await window.webContents.executeJavaScript(
        "(() => { const target = document.querySelector('[data-home-action-section=deadlines]'); if (!target) return false; target.scrollIntoView({ block: 'start' }); return true; })()",
      );
      if (!scrolled) throw new Error("Mobile lower visual evidence target was missing.");
      await delay(300);
      const mobileLowerCapture = await window.webContents.capturePage();
      const mobileLowerImage = mobileLowerCapture.resize({
        width: 430,
        height: 900,
        quality: "best",
      });
      const mobileLowerPath = path.join(visualEvidenceDir, "task-5-mobile-lower.png");
      fs.writeFileSync(mobileLowerPath, mobileLowerImage.toPNG());
      await window.webContents.executeJavaScript("window.scrollTo({ top: 0, behavior: 'instant' })");

      console.log("Homepage action-desk visual evidence captured:");
      console.log("- " + desktopPath + " (" + desktopSize.width + "x" + desktopSize.height + ")");
      console.log("- " + menuPath + " (" + menuImage.getSize().width + "x" + menuImage.getSize().height + ")");
      console.log("- " + menuPhysicalPath + " (" + menuCapture.getSize().width + "x" + menuCapture.getSize().height + ")");
      console.log("- " + mobilePath + " (" + mobileSize.width + "x" + mobileSize.height + ")");
      console.log("- " + mobileLowerPath + " (" + mobileLowerImage.getSize().width + "x" + mobileLowerImage.getSize().height + ")");
    }

    async function assertHomeActionDeskResponsive(window: BrowserWindow) {
      window.setSize(1280, 820);
      await waitForCondition(
        window,
        "document.documentElement.clientWidth >= 1024",
        "desktop viewport after native resize",
      );
      let nativeSize = window.getSize();
      if (Math.abs(nativeSize[0] - 1280) > 2 || Math.abs(nativeSize[1] - 820) > 2) {
        throw new Error("Native desktop resize failed: " + nativeSize.join("x"));
      }
      await assertCompactShell(window, 1280);
      const desktop = await window.webContents.executeJavaScript(
        "(() => {" +
          "const todos = document.querySelector('[data-home-action-section=\\\"todos\\\"]');" +
          "const deadlines = document.querySelector('[data-home-action-section=\\\"deadlines\\\"]');" +
          "const right = deadlines?.parentElement;" +
          "const todoRect = todos?.getBoundingClientRect();" +
          "const rightRect = right?.getBoundingClientRect();" +
          "return {" +
            "todoLeft: todoRect?.left ?? -1," +
            "rightLeft: rightRect?.left ?? -1," +
            "todoTop: todoRect?.top ?? -1," +
            "rightTop: rightRect?.top ?? -1," +
            "todoWidth: todoRect?.width ?? 0," +
            "rightWidth: rightRect?.width ?? 0," +
            "viewportWidth: document.documentElement.clientWidth," +
            "scrollWidth: document.documentElement.scrollWidth" +
          "};" +
        "})()",
      );
      const desktopRatio = desktop.todoWidth / (desktop.todoWidth + desktop.rightWidth);
      if (
        desktop.todoLeft < 0 ||
        desktop.rightLeft - desktop.todoLeft < 10 ||
        Math.abs(desktop.todoTop - desktop.rightTop) > 1 ||
        desktopRatio < 0.54 ||
        desktopRatio > 0.62 ||
        desktop.scrollWidth > desktop.viewportWidth + 1
      ) {
        throw new Error(
          "Homepage desktop layout failed: " +
            JSON.stringify({ ...desktop, todoZoneRatio: desktopRatio }),
        );
      }

      window.setSize(430, 900);
      await waitForCondition(
        window,
        "document.documentElement.clientWidth <= 430",
        "narrow viewport after native resize",
      );
      nativeSize = window.getSize();
      if (Math.abs(nativeSize[0] - 430) > 2 || Math.abs(nativeSize[1] - 900) > 2) {
        throw new Error("Native narrow resize failed: " + nativeSize.join("x"));
      }
      await assertCompactShell(window, 430);
      const narrow = await window.webContents.executeJavaScript(
        "(() => {" +
          "const sections = [...document.querySelectorAll('[data-home-action-section]')];" +
          "const rows = [...document.querySelectorAll('[data-home-action-kind]')];" +
          "const inside = (rect, rowRect) => rect && rect.left >= rowRect.left - 1 && rect.right <= rowRect.right + 1 && rect.top >= rowRect.top - 1 && rect.bottom <= rowRect.bottom + 1;" +
          "return {" +
            "sectionKinds: sections.map((item) => item.getAttribute('data-home-action-section'))," +
            "sectionLefts: sections.map((item) => Math.round(item.getBoundingClientRect().left))," +
            "viewportWidth: document.documentElement.clientWidth," +
            "scrollWidth: document.documentElement.scrollWidth," +
            "rows: rows.map((row) => {" +
              "const rowRect = row.getBoundingClientRect();" +
              "const title = row.querySelector('[data-home-action-title]');" +
              "const matter = row.querySelector('[data-home-action-matter]');" +
              "const date = row.querySelector('[data-home-action-date]');" +
              "const reason = row.querySelector('[data-home-action-reason]');" +
              "return {" +
                "id: row.getAttribute('data-home-action-id')," +
                "titleInside: inside(title?.getBoundingClientRect(), rowRect)," +
                "matterInside: inside(matter?.getBoundingClientRect(), rowRect)," +
                "dateInside: inside(date?.getBoundingClientRect(), rowRect)," +
                "reasonInside: inside(reason?.getBoundingClientRect(), rowRect)," +
                "reasonWhiteSpace: reason ? getComputedStyle(reason).whiteSpace : 'missing'" +
              "};" +
            "})" +
          "};" +
        "})()",
      );
      const singleLeftEdge = new Set(narrow.sectionLefts).size === 1;
      const rowsStayInside = narrow.rows.every(
        (row) =>
          row.titleInside &&
          row.matterInside &&
          row.dateInside &&
          row.reasonInside &&
          ["normal", "pre-wrap", "pre-line", "break-spaces"].includes(row.reasonWhiteSpace),
      );
      if (
        narrow.sectionKinds.join(",") !== "todos,deadlines,risks" ||
        !singleLeftEdge ||
        narrow.scrollWidth > narrow.viewportWidth + 1 ||
        narrow.rows.length !== 8 ||
        !rowsStayInside
      ) {
        throw new Error("Homepage narrow layout failed: " + JSON.stringify(narrow));
      }

      window.setSize(1280, 820);
      await waitForCondition(
        window,
        "document.documentElement.clientWidth >= 1024",
        "restored desktop viewport",
      );
    }

    async function assertTodoLedger(
      window: BrowserWindow,
      dashboardUrl: string,
    ) {
      const ledgerUrl = new URL("/todos?view=all&sort=due_asc", dashboardUrl);
      await window.loadURL(ledgerUrl.toString());
      await waitForCondition(
        window,
        "document.querySelector('[data-task-ledger]') !== null && document.querySelectorAll('[data-task-ledger-row]').length > 0",
        "task ledger rows",
      );
      await waitForText(window, "任务清单");
      const ledger = await window.webContents.executeJavaScript(\`
        (() => ({
          table: Boolean(document.querySelector('[data-task-ledger]')),
          rows: document.querySelectorAll('[data-task-ledger-row]').length,
          viewportWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          search: location.search,
        }))()
      \`);
      if (
        !ledger.table ||
        ledger.rows < 1 ||
        !ledger.search.includes("view=all") ||
        !ledger.search.includes("sort=due_asc") ||
        ledger.scrollWidth > ledger.viewportWidth + 1
      ) {
        throw new Error(\`Task ledger failed: \${JSON.stringify(ledger)}\`);
      }

      const invalidViewUrl = new URL("/todos?view=invalid", dashboardUrl).toString();
      await window.loadURL(invalidViewUrl);
      await waitForCondition(
        window,
        "(() => { const activeTab = document.querySelector('[role=\\\"tab\\\"][data-state=\\\"active\\\"]'); return location.pathname === '/todos' && activeTab?.textContent?.includes('待办'); })()",
        "invalid todo view to fall back to pending",
      );

      await window.loadURL(dashboardUrl);
      await waitForCondition(
        window,
        "document.querySelector('[data-dashboard=\\\"home\\\"]') !== null",
        "homepage after task-ledger verification",
      );
    }

    function selectElement(selector: string) {
      return "document.querySelector(" + JSON.stringify(selector) + ")";
    }

    function findSheetField(sheet: string, label: string) {
      return "(() => { const labels = " + selectElement(sheet) + "?.querySelectorAll('label');" +
        "return [...(labels ?? [])].find((item) => item.textContent.trim() === " + JSON.stringify(label) +
        ")?.parentElement.querySelector('input, textarea'); })()";
    }

    async function enterSheetField(window: BrowserWindow, field: string, value: string) {
      await waitForCondition(window, "Boolean(" + field + ")", "editable draft field");
      await window.webContents.executeJavaScript(field + ".focus()");
      window.webContents.insertText(value);
      await waitForCondition(window, field + "?.value === " + JSON.stringify(value), "draft text to render");
    }

    async function keepUnsavedDraft(window: BrowserWindow, scope: string, field: string, text: string) {
      const dialog = selectElement("[data-" + scope + "-unsaved-dialog]");
      const keep = selectElement("[data-" + scope + "-unsaved-continue]");
      window.webContents.focus();
      await waitForTwoRendererFrames(window);
      await window.webContents.executeJavaScript(field + ".focus()");
      sendKeyboardKey(window, "Escape");
      await waitForCondition(window, "Boolean(" + dialog + ") && document.activeElement === " + keep,
        scope + " discard prompt to focus 保留编辑");
      await window.webContents.executeJavaScript(keep + ".click()");
      await waitForCondition(
        window,
        "!" + dialog + " && " + field + "?.value === " + JSON.stringify(text) +
          " && document.activeElement === " + field,
        scope + " draft text and field focus to be preserved",
      );
    }

    async function discardDraftViaCancel(window: BrowserWindow, sheet: string, scope: string) {
      const cancel = "(() => [...(" + selectElement(sheet) +
        "?.querySelectorAll('button') ?? [])].find((item) => item.textContent.trim() === '取消'))()";
      await window.webContents.executeJavaScript(cancel + "?.click()");
      const discard = selectElement("[data-" + scope + "-unsaved-discard]");
      await waitForCondition(window, "Boolean(" + discard + ")", scope + " discard choice");
      await window.webContents.executeJavaScript(discard + ".click()");
      await waitForCondition(window, "!" + selectElement(sheet), scope + " sheet to close after discard");
    }

    async function assertResourceDraftProtection(
      window: BrowserWindow,
      dashboardUrl: string,
      repositories: ReturnType<typeof createRepositories>,
    ) {
      const title = "UI Resource Draft Retry";
      const sheet = "[data-resource-form]";
      const titleField = findSheetField(sheet, "风险事项");
      const save = selectElement("[data-resource-form-save]");
      await window.loadURL(new URL("/risks?new=1", dashboardUrl).toString());
      await enterSheetField(window, titleField, title);
      await keepUnsavedDraft(window, "resource-form", titleField, title);

      await window.webContents.executeJavaScript(
        "(() => { const nativeFetch = window.fetch; const probe = { count: 0, nativeFetch, release: null };" +
        "window.__uiSmokeRiskSave = probe; window.fetch = (input, init) => {" +
        "const path = new URL(input instanceof Request ? input.url : input, location.href).pathname;" +
        "if (path !== '/api/resources/risks' || init?.method !== 'POST') return nativeFetch(input, init);" +
        "probe.count += 1; return new Promise((resolve) => { probe.release = resolve; }); }; })()",
      );
      await window.webContents.executeJavaScript("(() => { const save = " + save + "; save.click(); save.click(); })()");
      await waitForCondition(
        window,
        save + "?.disabled === true && window.__uiSmokeRiskSave.count === 1 && Boolean(window.__uiSmokeRiskSave.release)",
        "one risk save in flight with its control disabled",
      );
      sendKeyboardKey(window, "Escape");
      if (!(await window.webContents.executeJavaScript(
        "Boolean(" + selectElement(sheet) + ") && !" + selectElement("[data-resource-form-unsaved-dialog]"),
      ))) {
        throw new Error("An in-flight save exposed a destructive close action.");
      }
      await window.webContents.executeJavaScript(
        "(() => { const probe = window.__uiSmokeRiskSave; window.fetch = probe.nativeFetch;" +
        "probe.release(new Response(JSON.stringify({ error: { message: '模拟保存中断' } }), { status: 503 })); })()",
      );
      await waitForExactToast(window, "模拟保存中断");
      await waitForCondition(
        window,
        save + "?.disabled === false && " + titleField + "?.value === " + JSON.stringify(title),
        "risk draft after failed save",
      );
      await window.webContents.executeJavaScript(save + ".click()");
      await waitForCondition(window, "!" + selectElement(sheet), "risk sheet to close after successful retry");
      const saved = repositories.list("risks").filter((risk) => risk.title === title);
      if (saved.length !== 1) throw new Error("Retry did not produce exactly one risk record.");
      repositories.remove("risks", saved[0].id);
    }

    async function assertTodoDraftAndCompletion(
      window: BrowserWindow,
      dashboardUrl: string,
      repositories: ReturnType<typeof createRepositories>,
      matterId: string,
    ) {
      const editSheet = "[data-todo-edit-sheet]";
      const unsavedTitle = "UI Discarded Task Draft";
      const titleField = findSheetField(editSheet, "待办事项");
      await window.loadURL(new URL("/todos?view=all&new=1", dashboardUrl).toString());
      await enterSheetField(window, titleField, unsavedTitle);
      await keepUnsavedDraft(window, "todo-edit", titleField, unsavedTitle);
      await discardDraftViaCancel(window, editSheet, "todo-edit");
      if (repositories.list("todos").some((todo) => todo.title === unsavedTitle)) {
        throw new Error("Discarding a draft unexpectedly saved it.");
      }

      const formTitle = "UI Completed From Draft";
      await window.loadURL(new URL("/todos?view=all&new=1", dashboardUrl).toString());
      await enterSheetField(window, titleField, formTitle);
      await selectSheetStatus(window, "已完成");
      await window.webContents.executeJavaScript(selectElement("[data-todo-edit-save]") + ".click()");
      await waitForCondition(window, "!" + selectElement(editSheet), "completed draft to save");
      const fromForm = repositories.list("todos").find((item) => item.title === formTitle);
      if (fromForm?.status !== "已完成" || !fromForm.completed_at) {
        throw new Error("Saving a completed draft did not record its completion time.");
      }
      const formLogs = repositories.list("work_logs").filter((log) =>
        log.content?.includes("关联任务ID：" + fromForm.id));
      if (formLogs.length !== 1 || !formLogs[0].content?.includes(formTitle)) {
        throw new Error("Saving a completed draft did not generate exactly one linked log.");
      }
      repositories.remove("work_logs", formLogs[0].id);
      repositories.remove("todos", fromForm.id);

      const title = "UI Task Completion Fixture";
      const todoId = repositories.upsert("todos", { title, matter_id: matterId, status: "待处理" });
      const marker = "关联任务ID：" + todoId;
      try {
        await window.loadURL(new URL("/todos?view=all", dashboardUrl).toString());
        const row = "(() => [...document.querySelectorAll('[data-task-ledger-row]')]" +
          ".find((item) => item.textContent.includes(" + JSON.stringify(title) + ")))()";
        const menu = async (label: string) => {
          const trigger = row + "?.querySelector('[aria-label=任务操作]')";
          await waitForCondition(window, "Boolean(" + trigger + ")", "fixture task actions");
          window.webContents.focus();
          await window.webContents.executeJavaScript(trigger + ".focus()");
          sendKeyboardKey(window, "Enter");
          const item = "(() => [...document.querySelectorAll('[role=menuitem]')]" +
            ".find((entry) => entry.textContent.trim() === " + JSON.stringify(label) + "))()";
          await waitForCondition(window, "Boolean(" + item + ")", label + " task action");
          await window.webContents.executeJavaScript(item + ".click()");
        };
        await menu("标记阻塞");
        const blockSheet = "[data-todo-block-sheet]";
        const blocker = findSheetField(blockSheet, "阻塞原因");
        const reason = "UI Unsaved Block Reason";
        await enterSheetField(window, blocker, reason);
        await keepUnsavedDraft(window, "todo-block", blocker, reason);
        await discardDraftViaCancel(window, blockSheet, "todo-block");
        if (repositories.list("todos").find((todo) => todo.id === todoId)?.blocker) {
          throw new Error("Discarded blocking information changed the stored task.");
        }

        await menu("完成");
        await waitForExactToast(window, "任务已完成");
        await waitForCondition(window, row + "?.textContent.includes('已完成') === true", "completed task to refresh");
        const todo = repositories.list("todos").find((item) => item.id === todoId);
        const logs = repositories.list("work_logs").filter((log) => log.content?.includes(marker));
        if (todo?.status !== "已完成" || logs.length !== 1 || logs[0].matter_id !== matterId) {
          throw new Error("Completing a task did not save it with its single linked work log.");
        }
      } finally {
        for (const log of repositories.list("work_logs").filter((item) => item.content?.includes(marker))) {
          repositories.remove("work_logs", log.id);
        }
        repositories.remove("todos", todoId);
      }
    }

    async function navigateToAi(window: BrowserWindow) {
      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const link = [...document.querySelectorAll("a")].find((item) => item.getAttribute("href") === "/ai");
          if (!link) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clicked) {
        throw new Error("AI navigation link was not rendered.");
      }
    }

    async function assertIntakeSave(
      window: BrowserWindow,
      repositories: ReturnType<typeof createRepositories>,
    ) {
      const title = "提交界面验收材料";
      const oldTitle = "提交上一版验收材料";
      const due = isoDay(20);
      const names = { initial: "UI Smoke Matter", selected: "UI Context Second Matter" };
      const matter = repositories.list("matters").find((item) => item.name === names.selected);
      if (!matter) throw new Error("Intake fixture matter is missing.");
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const tab = [...document.querySelectorAll('[role=tab]')].find((item) => item.textContent.trim() === '智能录入'); " +
          "if (!tab) return false; tab.focus(); return true; })()",
      );
      if (!clicked) throw new Error("AI intake tab is missing.");
      sendKeyboardKey(window, "Enter");
      await waitForCondition(
        window,
        "Boolean(document.querySelector('[data-intake-input]'))",
        "local intake input",
      );

      const button = (label: string) =>
        "[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === " +
        JSON.stringify(label) +
        ")";
      const localAnalyze = button("本地备用拆解");
      const save = button("一键添加到任务和时限");
      const setText = async (taskTitle: string) => {
        await window.webContents.executeJavaScript(
          "(() => { const input = document.querySelector('[data-intake-input]'); input.focus(); input.select(); })()",
        );
        window.webContents.insertText(names.initial + " " + due + " 前" + taskTitle);
      };
      const analyze = async (expectedName: string) => {
        await window.webContents.executeJavaScript(localAnalyze + "?.click()");
        await waitForCondition(
          window,
          save + "?.disabled === false && document.querySelector('[data-intake-destination]')?.textContent.includes(" +
            JSON.stringify(expectedName) + ")",
          "reviewed intake destination " + expectedName,
        );
      };
      const assertReviewRequired = (reason: string) =>
        waitForCondition(
          window,
          save + "?.disabled === true && !document.querySelector('[data-intake-destination]')" +
            " && Boolean(document.querySelector('[data-intake-review-status]'))",
          "fresh intake review after " + reason,
        );
      await setText(oldTitle);
      await analyze(names.initial);
      await setText(title);
      await assertReviewRequired("editing the source text");
      await analyze(names.initial);

      const matterTrigger = '[data-intake-matter] [role="combobox"]';
      await window.webContents.executeJavaScript(
        "document.querySelector(" + JSON.stringify(matterTrigger) + ")?.focus()",
      );
      sendKeyboardKey(window, "Enter");
      const matterOption =
        "[...document.querySelectorAll('[role=option]')].find((item) => item.textContent.trim() === " +
        JSON.stringify(names.selected) + ")";
      await waitForCondition(window, "Boolean(" + matterOption + ")", "explicit intake case option");
      await window.webContents.executeJavaScript(matterOption + "?.click()");
      await assertReviewRequired("changing the destination");
      await analyze(names.selected);
      await window.webContents.executeJavaScript(save + "?.click()");
      await waitForExactToast(window, "已添加 1 条任务、1 条时限");

      const isIntakeFixture = (text: string) => text.includes(title) || text.includes(oldTitle);
      const todos = repositories.list("todos").filter((item) => isIntakeFixture(item.title));
      const deadlines = repositories.list("deadlines").filter((item) => isIntakeFixture(item.matter_text));
      if (
        todos.length !== 1 || todos[0].matter_id !== matter.id || !todos[0].title.includes(title) ||
        deadlines.length !== 1 || deadlines[0].matter_id !== matter.id || !deadlines[0].matter_text.includes(title) ||
        deadlines[0].due_date !== due || deadlines[0].confirmed
      ) {
        throw new Error("AI intake did not persist the linked task and unconfirmed deadline.");
      }
    }

    async function assertHomeFocusedActions(
      window: BrowserWindow,
      dashboardEntry: DashboardEntry,
      seeded: {
        actionTodoId: string;
        actionDeadlineId: string;
        actionRiskId: string;
      },
    ) {
      const actions = [
        {
          id: seeded.actionTodoId,
          kind: "todo",
          pathname: "/todos",
          title: "UI Action Todo 1",
          dialogTitle: "编辑待办事项",
        },
        {
          id: seeded.actionDeadlineId,
          kind: "deadline",
          pathname: "/deadlines",
          title: "UI Action Deadline 1",
          dialogTitle: "编辑法律时限",
        },
        {
          id: seeded.actionRiskId,
          kind: "risk",
          pathname: "/risks",
          title: "UI Action Risk 1",
          dialogTitle: "编辑风险事项",
        },
      ];

      for (const action of actions) {
        await loadDashboard(window, dashboardEntry);
        await waitForCondition(
          window,
          "[...document.querySelectorAll('[data-home-action-id]')].some((item) => item.getAttribute('data-home-action-id') === " +
            JSON.stringify(action.id) +
            ")",
          "homepage " + action.kind + " action " + action.id,
        );
        const clicked = await window.webContents.executeJavaScript(
          "(() => { const item = [...document.querySelectorAll('[data-home-action-id]')].find((candidate) => candidate.getAttribute('data-home-action-id') === " +
            JSON.stringify(action.id) +
            "); if (!item) return false; item.click(); return true; })()",
        );
        if (!clicked) throw new Error("Homepage action could not be clicked: " + action.id);

        const condition =
          "(() => {" +
          "const routeUrl = location.protocol === 'file:' ? new URL(location.hash.slice(1) || '/', 'http://route.local') : new URL(location.href);" +
          "const outerParams = new URLSearchParams(location.search);" +
          "const dialog = document.querySelector('[role=\\\"dialog\\\"]');" +
          "return routeUrl.pathname === " +
          JSON.stringify(action.pathname) +
          " && !routeUrl.searchParams.has('focus') && (location.protocol !== 'file:' || (outerParams.has('apiBaseUrl') && outerParams.get('apiToken') === 'ui-smoke-token')) && Boolean(dialog) && " +
          "dialog.textContent.includes(" +
          JSON.stringify(action.dialogTitle) +
          ") && [...dialog.querySelectorAll('input')].some((input) => input.value === " +
          JSON.stringify(action.title) +
          ");" +
          "})()";
        await waitForCondition(
          window,
          condition,
          action.kind + " focus to open the exact edit dialog and consume focus",
        );
        await closeOpenDialog(window);
        if (action.kind === "todo") {
          await assertTaskLedgerRowsVisible(window, "homepage focused todo");
        }
      }
    }

    async function assertTaskLedgerRowsVisible(window: BrowserWindow, context: string) {
      const geometry = await window.webContents.executeJavaScript(\`
        (() => {
          const ledger = document.querySelector('[data-task-ledger]');
          const header = ledger?.querySelector('thead');
          const firstRow = ledger?.querySelector('[data-task-ledger-row]');
          if (!ledger || !header || !firstRow) return null;

          const ledgerRect = ledger.getBoundingClientRect();
          const headerRect = header.getBoundingClientRect();
          const rowRect = firstRow.getBoundingClientRect();
          return {
            ledgerTop: Math.round(ledgerRect.top),
            ledgerBottom: Math.round(ledgerRect.bottom),
            headerTop: Math.round(headerRect.top),
            headerBottom: Math.round(headerRect.bottom),
            rowTop: Math.round(rowRect.top),
            rowBottom: Math.round(rowRect.bottom),
            rowHeight: Math.round(rowRect.height),
            headerOverlapsRow: headerRect.bottom > rowRect.top + 1,
            rowClippedByLedger:
              rowRect.top < ledgerRect.top - 1 || rowRect.bottom > ledgerRect.bottom + 1,
          };
        })()
      \`);
      if (
        !geometry ||
        geometry.rowHeight < 36 ||
        geometry.headerOverlapsRow ||
        geometry.rowClippedByLedger
      ) {
        throw new Error(
          "Task ledger row is obscured after " + context + ": " + JSON.stringify(geometry),
        );
      }
    }

    const deadlinePinIds = {
      card: "ui-pin-card-1",
      table: "ui-pin-table-2",
      rejected: "ui-pin-rejected-3",
      autofill: "ui-pin-autofill",
    } as const;

    function deadlinePinSelector(id: string) {
      return '[data-deadline-home-pin="' + id + '"]';
    }

    function deadlinePinBadgeSelector(id: string) {
      return '[data-deadline-home-pin-badge="' + id + '"]';
    }

    function homeDeadlineSelector(id: string) {
      return '[data-home-action-kind="deadline"][data-home-action-id="' + id + '"]';
    }

    function exactToastExpression(message: string) {
      return (
        "[...document.querySelectorAll('[data-sonner-toast]')].some((toast) => {" +
        "const title = toast.querySelector('[data-title]');" +
        "return (title?.textContent ?? toast.textContent ?? '').trim() === " +
        JSON.stringify(message) +
        ";})"
      );
    }

    function seedDeadlineHomePinningFixtures(
      repositories: ReturnType<typeof createRepositories>,
      matterId: string,
    ) {
      const fixtures = [
        {
          id: deadlinePinIds.card,
          matter_text: "UI Pin Card Deadline 1",
          due_date: isoDay(30),
        },
        {
          id: deadlinePinIds.table,
          matter_text: "UI Pin Table Deadline 2",
          due_date: isoDay(31),
        },
        {
          id: deadlinePinIds.rejected,
          matter_text: "UI Pin Rejected Deadline 3",
          due_date: isoDay(32),
        },
        {
          id: deadlinePinIds.autofill,
          matter_text: "UI Pin Automatic Fill Deadline",
          due_date: isoDay(-5),
        },
      ];

      cleanupDeadlineHomePinFixtures = () => {
        for (const fixture of fixtures) repositories.remove("deadlines", fixture.id);
        const remaining = repositories
          .list("deadlines")
          .filter((deadline) => fixtures.some((fixture) => fixture.id === deadline.id));
        if (remaining.length > 0) {
          throw new Error(
            "Task 3 deadline fixture cleanup left records: " +
              remaining.map((deadline) => deadline.id).join(","),
          );
        }
        console.log("- Task 3 deadline fixture cleanup removed all 4 records");
      };

      for (const fixture of fixtures) {
        repositories.upsert("deadlines", {
          ...fixture,
          matter_id: matterId,
          status: "待处理",
          risk: "中",
          confirmed: false,
          pinned_to_home: false,
        });
      }
    }

    async function assertDeadlineHomePinning(
      window: BrowserWindow,
      repositories: ReturnType<typeof createRepositories>,
      matterId: string,
    ) {
      seedDeadlineHomePinningFixtures(repositories, matterId);
      window.webContents.reload();
      await waitForCondition(
        window,
        "document.querySelector(" + JSON.stringify(homeDeadlineSelector(deadlinePinIds.autofill)) + ") !== null",
        "automatic deadline pin fixture to appear after fixture reload",
      );

      await navigateByRouterLink(window, "/deadlines", "deadline pin scenario");
      await waitForText(window, "UI Pin Card Deadline 1");
      await clickDeadlinePin(window, deadlinePinIds.card, "cards");
      await waitForExactToast(window, "已置顶到首页。");
      await waitForPinnedState(window, deadlinePinIds.card, "pinned", true);
      console.log("Deadline home pin: card control pinned ui-pin-card-1 with exact feedback.");
      if (captureDeadlineHomePinning) {
        await captureDeadlineHomePinEvidence(
          window,
          "deadline-card-1280.png",
          1280,
          820,
          deadlinePinSelector(deadlinePinIds.card),
        );
      }
      await waitForExactToastToDisappear(window, "已置顶到首页。");
      console.log("Deadline home pin: card success toast cleared before the table mutation.");
      if (captureDeadlineHomePinning) {
        await captureDeadlineHomePinEvidence(
          window,
          "deadline-narrow-430.png",
          430,
          900,
          deadlinePinSelector(deadlinePinIds.card),
        );
      }

      await switchDeadlineView(window, "table");
      await waitForDeadlinePinView(window, deadlinePinIds.table, "table");
      await clickDeadlinePin(window, deadlinePinIds.table, "table");
      await waitForExactToast(window, "已置顶到首页。");
      await waitForPinnedState(window, deadlinePinIds.table, "pinned", true);
      console.log("Deadline home pin: table control pinned ui-pin-table-2 with exact feedback.");
      await waitForExactToastToDisappear(window, "已置顶到首页。");
      if (captureDeadlineHomePinning) {
        await captureDeadlineHomePinEvidence(
          window,
          "deadline-table-1280.png",
          1280,
          820,
          deadlinePinSelector(deadlinePinIds.table),
        );
      }

      await clickDeadlinePin(window, deadlinePinIds.rejected, "table");
      await waitForExactToast(window, "首页最多置顶 2 条，请先取消一条已有置顶。");
      if (captureDeadlineHomePinning) {
        await captureDeadlineHomePinEvidence(
          window,
          "third-pin-error-toast.png",
          1280,
          820,
          deadlinePinSelector(deadlinePinIds.rejected),
        );
      }
      await waitForPinnedState(window, deadlinePinIds.rejected, "unpinned", false);
      const rejectedRecord = repositories
        .list("deadlines")
        .find((deadline) => deadline.id === deadlinePinIds.rejected);
      if (!rejectedRecord || rejectedRecord.pinned_to_home) {
        throw new Error(
          "Third deadline pin rejection changed repository state: " +
            JSON.stringify(rejectedRecord),
        );
      }
      console.log("Deadline home pin: third pin rejected with exact error and no repository state change.");

      window.webContents.reload();
      await waitForCondition(
        window,
        "location.pathname === '/deadlines' && " +
          "document.querySelector(" +
          JSON.stringify(deadlinePinSelector(deadlinePinIds.card)) +
          ")?.getAttribute('data-deadline-home-pin-state') === 'pinned' && " +
          "document.querySelector(" +
          JSON.stringify(deadlinePinSelector(deadlinePinIds.table)) +
          ")?.getAttribute('data-deadline-home-pin-state') === 'pinned' && " +
          "document.querySelector(" +
          JSON.stringify(deadlinePinSelector(deadlinePinIds.rejected)) +
          ")?.getAttribute('data-deadline-home-pin-state') === 'unpinned'",
        "two accepted pins and rejected third pin to persist after reload",
      );
      console.log("Deadline home pin: accepted and rejected states persisted through real Electron reload.");

      await navigateByRouterLink(window, "/", "pinned deadline homepage verification");
      await waitForHomeDeadlineIds(window, [deadlinePinIds.card, deadlinePinIds.table]);
      const pinnedHomeState = await readHomeDeadlineState(window);
      if (
        pinnedHomeState.rows.length !== 2 ||
        pinnedHomeState.rows.some((row) => row.pinned !== "true")
      ) {
        throw new Error(
          "Pinned deadlines did not own both homepage rows: " + JSON.stringify(pinnedHomeState),
        );
      }
      console.log("Deadline home pin: both homepage rows carried data-home-action-pinned=true.");
      if (captureDeadlineHomePinning) {
        await captureDeadlineHomePinEvidence(
          window,
          "homepage-two-pins-1280.png",
          1280,
          820,
          homeDeadlineSelector(deadlinePinIds.card),
        );
      }

      await clickPinnedHomeDeadline(window, deadlinePinIds.table);
      await waitForFocusedDeadlineSheet(
        window,
        deadlinePinIds.table,
        "UI Pin Table Deadline 2",
      );
      console.log("Deadline home pin: pinned homepage action opened the exact sheet and consumed focus.");
      await closeOpenDialog(window);

      await waitForDeadlinePinView(window, deadlinePinIds.card, "cards");
      await clickDeadlinePin(window, deadlinePinIds.card, "cards");
      await waitForExactToast(window, "已取消首页置顶。");
      await waitForPinnedState(window, deadlinePinIds.card, "unpinned", false);
      console.log("Deadline home pin: unpin returned exact cancellation feedback.");

      await navigateByRouterLink(window, "/", "automatic deadline refill verification");
      await waitForHomeDeadlineIds(window, [deadlinePinIds.table, deadlinePinIds.autofill]);
      const refillState = await readHomeDeadlineState(window);
      const autofillRow = refillState.rows.find((row) => row.id === deadlinePinIds.autofill);
      if (!autofillRow || autofillRow.pinned !== null) {
        throw new Error("Automatic deadline did not fill the released slot: " + JSON.stringify(refillState));
      }
      console.log("Deadline home pin: ui-pin-autofill filled the released homepage slot.");

      await clickPinnedHomeDeadline(window, deadlinePinIds.table);
      await waitForFocusedDeadlineSheet(
        window,
        deadlinePinIds.table,
        "UI Pin Table Deadline 2",
      );
      await selectSheetStatus(window, "已完成");
      await saveOpenResourceSheet(window);
      await waitForExactToast(window, "已完成并取消首页置顶。");
      await waitForCondition(
        window,
        "!document.querySelector('[role=\\\"dialog\\\"]') && document.querySelector(" +
          JSON.stringify(deadlinePinSelector(deadlinePinIds.table)) +
          ")?.getAttribute('data-deadline-home-pin-state') === 'unpinned'",
        "completed deadline sheet to close and its pin control to clear",
      );
      const completedRecord = repositories
        .list("deadlines")
        .find((deadline) => deadline.id === deadlinePinIds.table);
      if (
        !completedRecord ||
        completedRecord.status !== "已完成" ||
        completedRecord.pinned_to_home
      ) {
        throw new Error(
          "Completed deadline did not clear its repository pin: " + JSON.stringify(completedRecord),
        );
      }
      console.log("Deadline home pin: completion closed on success and cleared the stored pin.");

      await navigateByRouterLink(window, "/", "completed deadline homepage absence");
      await waitForCondition(
        window,
        "document.querySelector(" +
          JSON.stringify(homeDeadlineSelector(deadlinePinIds.autofill)) +
          ") !== null && document.querySelector(" +
          JSON.stringify(homeDeadlineSelector(deadlinePinIds.table)) +
          ") === null",
        "completed deadline to be absent from homepage",
      );
      console.log("Deadline home pin: completed deadline stayed absent from homepage.");

      await navigateByRouterLink(window, "/deadlines", "completed pin no-op verification");
      await waitForDeadlinePinView(window, deadlinePinIds.table, "cards");
      const completedControl = await readDeadlinePinState(window, deadlinePinIds.table);
      if (
        !completedControl?.disabled ||
        completedControl.title !== "已完成期限不能置顶" ||
        completedControl.label !== "已完成期限不能置顶" ||
        completedControl.state !== "unpinned"
      ) {
        throw new Error(
          "Completed deadline pin control accessibility failed: " +
            JSON.stringify(completedControl),
        );
      }
      await waitForCondition(
        window,
        "!" + exactToastExpression("已置顶到首页。") +
          " && !" +
          exactToastExpression("已取消首页置顶。"),
        "prior deadline pin success toasts to clear",
        12000,
      );
      const deadlinePostCountBefore = await installDeadlinePostProbe(window);
      const clickDispatched = await window.webContents.executeJavaScript(
        "(() => { const button = document.querySelector(" +
          JSON.stringify(deadlinePinSelector(deadlinePinIds.table)) +
          "); if (!(button instanceof HTMLButtonElement)) return false; return button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); })()",
      );
      if (!clickDispatched) {
        throw new Error("Completed deadline click event could not be dispatched.");
      }
      await delay(700);
      const deadlinePostCountAfter = await readDeadlinePostCount(window);
      const afterDisabledClick = repositories
        .list("deadlines")
        .find((deadline) => deadline.id === deadlinePinIds.table);
      const pinToastAfterDisabledClick = await window.webContents.executeJavaScript(
        exactToastExpression("已置顶到首页。") +
          " || " +
          exactToastExpression("已取消首页置顶。"),
      );
      if (
        !afterDisabledClick ||
        afterDisabledClick.status !== "已完成" ||
        afterDisabledClick.pinned_to_home ||
        pinToastAfterDisabledClick ||
        deadlinePostCountAfter !== deadlinePostCountBefore
      ) {
        throw new Error(
          "Completed deadline dispatched a pin mutation or success toast: " +
            JSON.stringify({
              afterDisabledClick,
              pinToastAfterDisabledClick,
              deadlinePostCountBefore,
              deadlinePostCountAfter,
            }),
        );
      }
      console.log(
        "Deadline home pin: completed disabled control kept deadline POST count unchanged at " +
          deadlinePostCountAfter +
          " and dispatched no mutation or pin toast.",
      );

      await assertDeadlinePinGeometry(window, deadlinePinIds.card, "cards", 1280, 820);
      await assertDeadlinePinGeometry(window, deadlinePinIds.card, "cards", 430, 900);
      await switchDeadlineView(window, "table");
      await assertDeadlinePinGeometry(window, deadlinePinIds.card, "table", 430, 900);
      await assertDeadlinePinGeometry(window, deadlinePinIds.card, "table", 1280, 820);
      console.log("Deadline home pin: card/table geometry passed at 1280px and 430px.");
    }

    async function navigateByRouterLink(
      window: BrowserWindow,
      pathname: string,
      context: string,
    ) {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const link = [...document.querySelectorAll('a')].find((item) => item.getAttribute('href') === " +
          JSON.stringify(pathname) +
          "); if (!(link instanceof HTMLElement)) return false; link.click(); return true; })()",
      );
      if (!clicked) throw new Error("Router link missing for " + context + ": " + pathname);
      await waitForCondition(
        window,
        "location.pathname === " + JSON.stringify(pathname),
        context + " route " + pathname,
      );
    }

    async function switchDeadlineView(window: BrowserWindow, view: "cards" | "table") {
      const label = view === "cards" ? "卡片" : "表格";
      const focused = await window.webContents.executeJavaScript(
        "(() => { const tab = [...document.querySelectorAll('[role=\\\"tab\\\"]')].find((item) => item.textContent?.trim() === " +
          JSON.stringify(label) +
          "); if (!(tab instanceof HTMLElement)) return false; tab.focus(); return document.activeElement === tab; })()",
      );
      if (!focused) throw new Error("Deadline " + label + " tab could not receive focus.");
      sendKeyboardKey(window, "Enter");
      await waitForCondition(
        window,
        "[...document.querySelectorAll('[role=\\\"tab\\\"]')].some((item) => item.textContent?.trim() === " +
          JSON.stringify(label) +
          " && item.getAttribute('data-state') === 'active')",
        "deadline " + view + " view to activate",
      );
    }

    async function waitForDeadlinePinView(
      window: BrowserWindow,
      id: string,
      view: "cards" | "table",
    ) {
      const container = view === "cards" ? "article" : "table";
      await waitForCondition(
        window,
        "(() => { const button = document.querySelector(" +
          JSON.stringify(deadlinePinSelector(id)) +
          "); return button instanceof HTMLElement && Boolean(button.closest(" +
          JSON.stringify(container) +
          ")); })()",
        "deadline pin " + id + " in " + view + " view",
      );
    }

    async function clickDeadlinePin(
      window: BrowserWindow,
      id: string,
      view: "cards" | "table",
    ) {
      const selector = deadlinePinSelector(id);
      const container = view === "cards" ? "article" : "table";
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const button = document.querySelector(" +
          JSON.stringify(selector) +
          "); if (!(button instanceof HTMLButtonElement) || !button.closest(" +
          JSON.stringify(container) +
          ")) return false; button.click(); return true; })()",
      );
      if (!clicked) throw new Error("Deadline pin control missing: " + selector + ".");
    }

    async function waitForExactToast(window: BrowserWindow, message: string) {
      await waitForCondition(window, exactToastExpression(message), "exact toast " + message);
    }

    async function waitForExactToastToDisappear(window: BrowserWindow, message: string) {
      await waitForCondition(
        window,
        "!" + exactToastExpression(message),
        "exact toast " + message + " to disappear",
        12000,
      );
    }

    async function installDeadlinePostProbe(window: BrowserWindow) {
      const state = await window.webContents.executeJavaScript(
        "(() => {" +
          "const key = '__uiSmokeDeadlinePostProbe';" +
          "if (window[key]) return { installed: false, count: window[key].count };" +
          "const originalFetch = window.fetch.bind(window);" +
          "const probe = { count: 0 };" +
          "window[key] = probe;" +
          "window.fetch = (...args) => {" +
          "const input = args[0];" +
          "const init = args[1];" +
          "const rawUrl = typeof input === 'string' || input instanceof URL ? String(input) : input.url;" +
          "const method = String(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();" +
          "if (method === 'POST' && new URL(rawUrl, window.location.href).pathname === '/api/resources/deadlines') probe.count += 1;" +
          "return originalFetch(...args);" +
          "};" +
          "return { installed: true, count: probe.count };" +
          "})()",
      );
      if (!state?.installed || state.count !== 0) {
        throw new Error("Deadline POST probe did not install from a zero baseline: " + JSON.stringify(state));
      }
      return state.count;
    }

    async function readDeadlinePostCount(window: BrowserWindow) {
      const count = await window.webContents.executeJavaScript(
        "window['__uiSmokeDeadlinePostProbe']?.count ?? null",
      );
      if (!Number.isInteger(count)) {
        throw new Error("Deadline POST probe count unavailable: " + JSON.stringify(count));
      }
      return count;
    }

    async function waitForPinnedState(
      window: BrowserWindow,
      id: string,
      state: "pinned" | "unpinned",
      badgeExpected: boolean,
    ) {
      await waitForCondition(
        window,
        "(() => { const button = document.querySelector(" +
          JSON.stringify(deadlinePinSelector(id)) +
          "); const badge = document.querySelector(" +
          JSON.stringify(deadlinePinBadgeSelector(id)) +
          "); return button?.getAttribute('data-deadline-home-pin-state') === " +
          JSON.stringify(state) +
          " && " +
          (badgeExpected
            ? "badge?.textContent?.trim() === '首页置顶'"
            : "badge === null") +
          "; })()",
        "deadline pin state " + id + "=" + state,
      );
    }

    async function readDeadlinePinState(window: BrowserWindow, id: string) {
      return window.webContents.executeJavaScript(
        "(() => { const button = document.querySelector(" +
          JSON.stringify(deadlinePinSelector(id)) +
          "); if (!(button instanceof HTMLButtonElement)) return null; const rect = button.getBoundingClientRect(); return { state: button.getAttribute('data-deadline-home-pin-state'), disabled: button.disabled, title: button.getAttribute('title'), label: button.getAttribute('aria-label'), width: rect.width, height: rect.height, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, inCard: Boolean(button.closest('article')), inTable: Boolean(button.closest('table')) }; })()",
      );
    }

    async function waitForHomeDeadlineIds(window: BrowserWindow, expectedIds: string[]) {
      const sorted = [...expectedIds].sort();
      await waitForCondition(
        window,
        "(() => { const ids = [...document.querySelectorAll('[data-home-action-kind=\\\"deadline\\\"]')].map((item) => item.getAttribute('data-home-action-id')).sort(); return JSON.stringify(ids) === " +
          JSON.stringify(JSON.stringify(sorted)) +
          "; })()",
        "homepage deadline ids " + sorted.join(","),
      );
    }

    async function readHomeDeadlineState(window: BrowserWindow) {
      return window.webContents.executeJavaScript(
        "(() => ({ rows: [...document.querySelectorAll('[data-home-action-kind=\\\"deadline\\\"]')].map((item) => ({ id: item.getAttribute('data-home-action-id'), pinned: item.getAttribute('data-home-action-pinned') })) }))()",
      );
    }

    async function clickPinnedHomeDeadline(window: BrowserWindow, id: string) {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const item = document.querySelector(" +
          JSON.stringify(homeDeadlineSelector(id)) +
          "); if (!(item instanceof HTMLElement) || item.getAttribute('data-home-action-pinned') !== 'true') return false; item.click(); return true; })()",
      );
      if (!clicked) throw new Error("Pinned homepage deadline action missing: " + id);
    }

    async function waitForFocusedDeadlineSheet(
      window: BrowserWindow,
      id: string,
      matterText: string,
    ) {
      await waitForCondition(
        window,
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const params = new URLSearchParams(location.search); return location.pathname === '/deadlines' && !params.has('focus') && dialog?.textContent?.includes('编辑法律时限') && [...dialog.querySelectorAll('input')].some((input) => input.value === " +
          JSON.stringify(matterText) +
          "); })()",
        "focused deadline " + id + " to open exact sheet and consume focus",
      );
    }

    async function selectSheetStatus(window: BrowserWindow, status: string) {
      const opened = await window.webContents.executeJavaScript(
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const label = [...(dialog?.querySelectorAll('label') ?? [])].find((item) => item.textContent?.trim() === '状态'); const trigger = label?.parentElement?.querySelector('[role=\\\"combobox\\\"]'); if (!(trigger instanceof HTMLElement)) return false; trigger.focus(); trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, ctrlKey: false, pointerType: 'mouse' })); return document.activeElement === trigger; })()",
      );
      if (!opened) throw new Error("Sheet status select could not receive pointer activation.");
      await waitForCondition(
        window,
        "[...document.querySelectorAll('[role=\\\"option\\\"]')].some((item) => item.textContent?.trim() === " +
          JSON.stringify(status) +
          ")",
        "sheet status options to open",
      );
      const selected = await window.webContents.executeJavaScript(
        "(() => { const option = [...document.querySelectorAll('[role=\\\"option\\\"]')].find((item) => item.textContent?.trim() === " +
          JSON.stringify(status) +
          "); if (!(option instanceof HTMLElement)) return false; option.click(); return true; })()",
      );
      if (!selected) throw new Error("Sheet status option could not be selected: " + status);
      await waitForCondition(
        window,
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const label = [...(dialog?.querySelectorAll('label') ?? [])].find((item) => item.textContent?.trim() === '状态'); return label?.parentElement?.querySelector('[role=\\\"combobox\\\"]')?.textContent?.includes(" +
          JSON.stringify(status) +
          "); })()",
        "deadline status to become " + status,
      );
    }

    async function saveOpenResourceSheet(window: BrowserWindow) {
      const clicked = await window.webContents.executeJavaScript(
        "(() => { const dialog = document.querySelector('[role=\\\"dialog\\\"]'); const save = [...(dialog?.querySelectorAll('button') ?? [])].find((button) => button.textContent?.trim() === '保存'); if (!(save instanceof HTMLButtonElement)) return false; save.click(); return true; })()",
      );
      if (!clicked) throw new Error("Open resource sheet save button was missing.");
    }

    async function captureDeadlineHomePinEvidence(
      window: BrowserWindow,
      filename: string,
      width: number,
      height: number,
      targetSelector: string,
    ) {
      const previousSize = window.getSize();
      try {
        fs.mkdirSync(deadlineEvidenceDir, { recursive: true });
        window.setSize(width, height);
        await waitForCondition(
          window,
          width <= 430
            ? "document.documentElement.clientWidth <= 430"
            : "document.documentElement.clientWidth >= 1024",
          "deadline evidence viewport " + filename,
        );
        await waitForCondition(
          window,
          "document.querySelector(" + JSON.stringify(targetSelector) + ") !== null",
          "deadline evidence target " + filename,
        );
        const scrolled = await window.webContents.executeJavaScript(
          "(() => { const target = document.querySelector(" +
            JSON.stringify(targetSelector) +
            "); if (!(target instanceof HTMLElement)) return false; target.scrollIntoView({ block: 'center', inline: 'nearest' }); return true; })()",
        );
        if (!scrolled) throw new Error("Deadline evidence target could not be scrolled: " + filename);
        await waitForTwoRendererFrames(window);
        window.webContents.invalidate();
        await delay(120);
        const state = await window.webContents.executeJavaScript(
          "(() => { const target = document.querySelector(" +
            JSON.stringify(targetSelector) +
            "); const rect = target?.getBoundingClientRect(); return { clientWidth: document.documentElement.clientWidth, clientHeight: document.documentElement.clientHeight, scrollWidth: document.documentElement.scrollWidth, targetRect: rect ? { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom), width: Math.round(rect.width), height: Math.round(rect.height) } : null }; })()",
        );
        const capture = await window.webContents.capturePage();
        const png = capture.toPNG();
        const evidencePath = path.join(deadlineEvidenceDir, filename);
        fs.writeFileSync(evidencePath, png);
        const nativeSize = window.getSize();
        const imageSize = capture.getSize();
        if (
          Math.abs(nativeSize[0] - width) > 2 ||
          Math.abs(nativeSize[1] - height) > 2 ||
          state.scrollWidth > state.clientWidth + 1 ||
          !state.targetRect ||
          png.length === 0
        ) {
          throw new Error(
            "Deadline visual evidence failed: " +
              JSON.stringify({ filename, nativeSize, imageSize, state, bytes: png.length }),
          );
        }
        console.log(
          "Deadline visual evidence: " +
            evidencePath +
            " " +
            JSON.stringify({ nativeSize, imageSize, state, bytes: png.length }),
        );
      } finally {
        window.setSize(previousSize[0], previousSize[1]);
        await waitForCondition(
          window,
          previousSize[0] <= 430
            ? "document.documentElement.clientWidth <= 430"
            : "document.documentElement.clientWidth >= 1024",
          "deadline evidence viewport restore " + filename,
        );
      }
    }

    async function assertDeadlinePinGeometry(
      window: BrowserWindow,
      id: string,
      view: "cards" | "table",
      width: number,
      height: number,
    ) {
      window.setSize(width, height);
      await waitForCondition(
        window,
        width <= 430
          ? "document.documentElement.clientWidth <= 430"
          : "document.documentElement.clientWidth >= 1024",
        "deadline " + view + " geometry viewport " + width,
      );
      await waitForDeadlinePinView(window, id, view);
      const state = await readDeadlinePinState(window, id);
      const correctContainer = view === "cards" ? state?.inCard : state?.inTable;
      if (
        !state ||
        !correctContainer ||
        state.width < 44 ||
        state.height < 44 ||
        state.scrollWidth > state.clientWidth + 1 ||
        state.label !== "置顶到首页" ||
        state.title !== "置顶到首页"
      ) {
        throw new Error(
          "Deadline pin geometry failed for " +
            view +
            " at " +
            width +
            ": " +
            JSON.stringify(state),
        );
      }
      console.log(
        "Deadline pin geometry " +
          view +
          "@" +
          width +
          ": " +
          JSON.stringify(state),
      );
    }

    async function assertQuickEntryMenu(window: BrowserWindow, dashboardEntry: DashboardEntry) {
      const entries = [
        { id: "todo", pathname: "/todos", dialogTitle: "新增待办事项" },
        { id: "deadline", pathname: "/deadlines", dialogTitle: "新增法律时限" },
        { id: "communication", pathname: "/communications", dialogTitle: "新增沟通记录" },
        { id: "document", pathname: "/documents", dialogTitle: "新增文书成果" },
      ];

      await loadDashboard(window, dashboardEntry);
      await waitForCondition(
        window,
        "document.querySelector('[data-home-action-grid]') !== null",
        "homepage before quick-entry keyboard checks",
      );
      const closed = await window.webContents.executeJavaScript(
        "({ triggers: document.querySelectorAll('[data-home-quick-entry-trigger]').length, menus: document.querySelectorAll('[data-home-quick-entry-menu]').length, items: document.querySelectorAll('[data-home-quick-entry-item]').length })",
      );
      if (closed.triggers !== 1 || closed.menus !== 0 || closed.items !== 0) {
        throw new Error("Quick-entry closed state failed: " + JSON.stringify(closed));
      }

      await openHomeQuickEntryMenu(window, "keyboard-semantics");
      const opened = await window.webContents.executeJavaScript(
        "(() => {" +
          "const trigger = document.querySelector('[data-home-quick-entry-trigger]');" +
          "const items = [...document.querySelectorAll('[data-home-quick-entry-item]')];" +
          "return {" +
            "hasPopup: trigger?.getAttribute('aria-haspopup')," +
            "expanded: trigger?.getAttribute('aria-expanded')," +
            "menuCount: document.querySelectorAll('[data-home-quick-entry-menu][data-state=\\\"open\\\"]').length," +
            "itemCount: items.length," +
            "roles: items.map((item) => item.getAttribute('role'))" +
          "};" +
        "})()",
      );
      if (
        opened.hasPopup !== "menu" ||
        opened.expanded !== "true" ||
        opened.menuCount !== 1 ||
        opened.itemCount !== 4 ||
        opened.roles.some((role) => role !== "menuitem")
      ) {
        throw new Error("Quick-entry open semantics failed: " + JSON.stringify(opened));
      }

      sendKeyboardKey(window, "Down");
      await waitForCondition(
        window,
        "document.activeElement?.hasAttribute('data-home-quick-entry-item') === true",
        "ArrowDown to focus the first quick-entry menu item",
      );
      const initialActive = await window.webContents.executeJavaScript(
        "document.activeElement?.getAttribute('data-home-quick-entry-item') ?? ''",
      );
      sendKeyboardKey(window, "Down");
      await waitForCondition(
        window,
        "document.activeElement?.hasAttribute('data-home-quick-entry-item') === true && document.activeElement?.getAttribute('data-home-quick-entry-item') !== " +
          JSON.stringify(initialActive),
        "ArrowDown to change the active quick-entry menu item",
      );
      sendKeyboardKey(window, "Escape");
      await waitForCondition(
        window,
        "!document.querySelector('[data-home-quick-entry-menu]') && document.querySelector('[data-home-quick-entry-trigger]')?.getAttribute('aria-expanded') === 'false'",
        "Escape to close the quick-entry menu",
      );

      for (const entry of entries) {
        await loadDashboard(window, dashboardEntry);
        await waitForCondition(
          window,
          "document.querySelector('[data-home-quick-entry-trigger]') !== null",
          "homepage quick-entry trigger for " + entry.id,
        );
        await openHomeQuickEntryMenu(window, "create-" + entry.id, "renderer-pointer");
        const clicked = await window.webContents.executeJavaScript(
          "(() => { const item = [...document.querySelectorAll('[data-home-quick-entry-item]')].find((candidate) => candidate.getAttribute('data-home-quick-entry-item') === " +
            JSON.stringify(entry.id) +
            "); if (!item) return false; item.click(); return true; })()",
        );
        if (!clicked) throw new Error("Quick-entry item could not be clicked: " + entry.id);
        const condition =
          "(() => {" +
          "const routeUrl = location.protocol === 'file:' ? new URL(location.hash.slice(1) || '/', 'http://route.local') : new URL(location.href);" +
          "const outerParams = new URLSearchParams(location.search);" +
          "const dialog = document.querySelector('[role=\\\"dialog\\\"]');" +
          "return routeUrl.pathname === " +
          JSON.stringify(entry.pathname) +
          " && !routeUrl.searchParams.has('new') && (location.protocol !== 'file:' || (outerParams.has('apiBaseUrl') && outerParams.get('apiToken') === 'ui-smoke-token')) && Boolean(dialog) && " +
          "dialog.textContent.includes(" +
          JSON.stringify(entry.dialogTitle) +
          ");" +
          "})()";
        await waitForCondition(
          window,
          condition,
          "quick " + entry.id + " dialog to open and consume new=1",
        );
        await closeOpenDialog(window);
      }
    }

    async function openHomeQuickEntryMenu(
      window: BrowserWindow,
      context: string,
      activation: "pointer" | "renderer-pointer" = "pointer",
    ) {
      if (activation === "renderer-pointer") {
        const dispatched = await window.webContents.executeJavaScript(
          "(() => { const trigger = document.querySelector('[data-home-quick-entry-trigger]'); if (!trigger) return false; trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, ctrlKey: false, pointerType: 'mouse' })); return true; })()",
        );
        if (!dispatched) {
          throw new Error("Quick-entry trigger could not receive a renderer pointer for " + context);
        }
        await waitForCondition(
          window,
          "document.querySelector('[data-home-quick-entry-menu][data-state=\\\"open\\\"]') !== null",
          "Radix quick-entry portal menu to open for " + context,
        );
        return;
      }

      const attempts = [];
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        window.webContents.focus();
        await waitForTwoRendererFrames(window);
        const before = await collectNativePointerTelemetry(window);
        const rect = before.rect;
        const ready =
          before.triggerPresent &&
          rect !== null &&
          rect.width > 0 &&
          rect.height > 0 &&
          before.expanded === "false" &&
          before.bodyPointerEvents !== "none" &&
          before.triggerPointerEvents !== "none";

        if (ready) {
          window.webContents.sendInputEvent({
            type: "mouseMove",
            x: rect.centerX,
            y: rect.centerY,
          });
          await delay(16);
          window.webContents.sendInputEvent({
            type: "mouseDown",
            x: rect.centerX,
            y: rect.centerY,
            button: "left",
            clickCount: 1,
          });
          await delay(16);
          window.webContents.sendInputEvent({
            type: "mouseUp",
            x: rect.centerX,
            y: rect.centerY,
            button: "left",
            clickCount: 1,
          });
        }

        const opened = ready
          ? await waitForHomeQuickEntryMenuOpen(window, attempt === 1 ? 650 : 1800)
          : false;
        const after = await collectNativePointerTelemetry(window);
        attempts.push({
          attempt,
          ready,
          opened,
          before,
          after,
        });
        if (opened) {
          if (attempt === 2) {
            console.log(
              "Quick-entry native pointer retry used: " +
                context +
                " " +
                JSON.stringify(attempts),
            );
          }
          return;
        }
      }

      throw new Error(
        "Radix quick-entry native pointer failed after 2 attempts for " +
          context +
          ": " +
          JSON.stringify(attempts),
      );
    }

    async function waitForTwoRendererFrames(window: BrowserWindow) {
      await window.webContents.executeJavaScript(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      );
      await delay(16);
    }

    async function waitForHomeQuickEntryMenuOpen(
      window: BrowserWindow,
      timeoutMs: number,
    ) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        const menuCount = await window.webContents.executeJavaScript(
          "document.querySelectorAll('[data-home-quick-entry-menu][data-state=\\\"open\\\"]').length",
        );
        if (menuCount === 1) return true;
        await delay(40);
      }
      return false;
    }

    async function collectNativePointerTelemetry(window: BrowserWindow) {
      const renderer = await window.webContents.executeJavaScript(
        "(() => { const trigger = document.querySelector('[data-home-quick-entry-trigger]'); const active = document.activeElement; const rect = trigger?.getBoundingClientRect(); return { documentHasFocus: document.hasFocus(), activeTag: active?.tagName ?? '', activeQuickEntryItem: active?.getAttribute('data-home-quick-entry-item') ?? null, activeIsTrigger: active?.hasAttribute('data-home-quick-entry-trigger') ?? false, triggerPresent: Boolean(trigger), expanded: trigger?.getAttribute('aria-expanded') ?? null, bodyPointerEvents: getComputedStyle(document.body).pointerEvents, triggerPointerEvents: trigger ? getComputedStyle(trigger).pointerEvents : null, menuCount: document.querySelectorAll('[data-home-quick-entry-menu][data-state=\\\"open\\\"]').length, rect: rect ? { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom), width: Math.round(rect.width), height: Math.round(rect.height), centerX: Math.round(rect.left + rect.width / 2), centerY: Math.round(rect.top + rect.height / 2) } : null }; })()",
      );
      return {
        windowFocused: window.isFocused(),
        ...renderer,
      };
    }

    function sendKeyboardKey(window: BrowserWindow, keyCode: string) {
      window.webContents.sendInputEvent({ type: "keyDown", keyCode });
      window.webContents.sendInputEvent({ type: "keyUp", keyCode });
    }

    async function assertRecentMatterContinuation(
      window: BrowserWindow,
      dashboardUrl: string,
      repositories: ReturnType<typeof createRepositories>,
      seeded: {
        secondMatterId: string;
        bankruptcyMatterId: string;
        legalMatterId: string;
        removableActionIds: Array<{
          table: "todos" | "deadlines" | "risks";
          id: string;
        }>;
      },
    ) {
      for (const matterId of [
        seeded.secondMatterId,
        seeded.bankruptcyMatterId,
        seeded.legalMatterId,
      ]) {
        const overviewUrl = new URL(
          "/case-overview?matterId=" + encodeURIComponent(matterId),
          dashboardUrl,
        );
        await window.loadURL(overviewUrl.toString());
        await assertCurrentCaseContext(window, "/case-overview", matterId);
        await waitForCondition(
          window,
          "(() => { try { const value = JSON.parse(localStorage.getItem('legalAideRecentMatters.v1')); return value?.version === 1 && value.visits?.[0]?.matterId === " +
            JSON.stringify(matterId) +
            "; } catch { return false; } })()",
          "recent-matter history to record " + matterId,
        );
      }

      for (const fixture of seeded.removableActionIds) {
        repositories.remove(fixture.table, fixture.id);
      }
      const expected = [seeded.legalMatterId, seeded.bankruptcyMatterId, seeded.secondMatterId];
      const matters = repositories.list("matters").filter((matter) => expected.includes(matter.id));
      try {
        // The idle view also requires the seeded cases to have no active procedural deadlines.
        for (const matter of matters) {
          repositories.upsert("matters", { id: matter.id, status: "已结案" });
        }
        await assertIdleRecentMatters(window, dashboardUrl, expected);
      } finally {
        for (const matter of matters) {
          repositories.upsert("matters", { id: matter.id, status: matter.status });
        }
      }
    }

    async function assertIdleRecentMatters(
      window: BrowserWindow,
      dashboardUrl: string,
      expected: string[],
    ) {
      await window.loadURL(dashboardUrl);
      await waitForCondition(
        window,
        "document.querySelector('[data-home-empty]') !== null",
        "homepage idle continuation after removing action fixtures",
      );
      const recent = await window.webContents.executeJavaScript(
        "[...document.querySelectorAll('[data-home-recent-matter-id]')].map((item) => item.getAttribute('data-home-recent-matter-id'))",
      );
      if (recent.length !== 3 || recent.join(",") !== expected.join(",")) {
        throw new Error(
          "Recent matters were not in latest-first order: " +
            JSON.stringify({ recent, expected }),
        );
      }

      await window.webContents.executeJavaScript(
        "localStorage.setItem('legalAideRecentMatters.v1', 'not-json')",
      );
      await window.loadURL(dashboardUrl);
      await waitForCondition(
        window,
        "document.querySelector('[data-home-empty]') !== null",
        "homepage idle continuation after malformed recent history",
      );
      const fallback = await window.webContents.executeJavaScript(
        "(() => ({ recentCount: document.querySelectorAll('[data-home-recent-matter-id]').length, projects: Boolean(document.querySelector('[data-home-empty] a[href=\\\"/projects\\\"]')) }))()",
      );
      if (fallback.recentCount !== 0 || !fallback.projects) {
        throw new Error("Malformed recent history did not fail closed: " + JSON.stringify(fallback));
      }
    }

    async function assertLegalStageAdvance(
      window: BrowserWindow,
      dashboardUrl: string,
      legalMatterId: string,
    ) {
      const timelineUrl = new URL(
        \`/case-timeline?matterId=\${encodeURIComponent(legalMatterId)}\`,
        dashboardUrl,
      );
      await window.loadURL(timelineUrl.toString());
      await assertCurrentCaseContext(window, "/case-timeline", legalMatterId);
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-legal-stage-advance-trigger]'))\`,
        "legal stage advance trigger to render for the requested matter",
      );
      const opened = await window.webContents.executeJavaScript(\`
        (() => {
          const trigger = document.querySelector('[data-legal-stage-advance-trigger]');
          if (!trigger) return false;
          trigger.click();
          return true;
        })()
      \`);
      if (!opened) throw new Error("Legal stage advance trigger was not rendered.");
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-legal-stage-advance-dialog]'))\`,
        "legal stage advance dialog to open",
      );
      const confirmed = await window.webContents.executeJavaScript(\`
        (() => {
          const confirm = document.querySelector('[data-legal-stage-advance-confirm]');
          if (!confirm) return false;
          confirm.click();
          return true;
        })()
      \`);
      if (!confirmed) throw new Error("Legal stage advance confirm button was not rendered.");
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-stage-code="request_arrest_by_public_security"][data-stage-current="true"]'))\`,
        "legal deadline timeline to show the advanced stage as current",
      );
      const caseId = await window.webContents.executeJavaScript(\`
        document.querySelector('[data-case-id]')?.getAttribute('data-case-id') || ''
      \`);
      if (!caseId) throw new Error("Advanced timeline did not expose its case id.");

      const overviewUrl = new URL(\`/case-overview?matterId=\${encodeURIComponent(caseId)}\`, dashboardUrl);
      await window.loadURL(overviewUrl.toString());
      await waitForCondition(
        window,
        \`Boolean(document.querySelector('[data-stage-code="request_arrest_by_public_security"][data-stage-current="true"]'))\`,
        "case overview to show the advanced stage",
      );

      await window.loadURL(new URL("/case-flow", dashboardUrl).toString());
      await waitForText(window, "UI Legal Stage Matter");
      const workflowLink = await window.webContents.executeJavaScript(\`
        [...document.querySelectorAll('a')].some((item) =>
          item.getAttribute('href') === '/case-overview?matterId=' + \${JSON.stringify(caseId)}
        )
      \`);
      if (!workflowLink) throw new Error("Case flow did not link directly to the legal stage action.");

      await window.loadURL(
        new URL(
          \`/case-files?matterId=\${encodeURIComponent(caseId)}\`,
          dashboardUrl,
        ).toString(),
      );
      await assertCurrentCaseContext(window, "/case-files", caseId);
      await waitForCondition(
        window,
        \`document.querySelector('[data-case-files-stage-node]')?.value === 'request_arrest_by_public_security'\`,
        "case files to use the advanced stage as its default binding node",
      );
    }

    async function navigateToSystemHealth(window: BrowserWindow) {
      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const link = [...document.querySelectorAll("a")].find((item) => item.getAttribute("href") === "/system-health");
          if (!link) return false;
          link.click();
          return true;
        })()
      \`);
      if (!clicked) {
        throw new Error("System health navigation link was not rendered.");
      }
    }

    async function installBackupBridge(window: BrowserWindow) {
      await window.webContents.executeJavaScript(\`
        (() => {
          const pathFor = (name) => ["C:", "Backups", name].join(String.fromCharCode(92));
          const resultFor = (createdAt, name = "归序完整备份-20260714-143000") => ({
            backupPath: pathFor(name),
            createdAt,
            databaseBytes: 4096,
            archiveFileCount: 2,
            archiveBytes: 9,
            totalBytes: 4105,
          });
          window.__backupTestState = {
            statusCalls: 0,
            lastRevealPath: "",
            lastCreatedPath: "",
            releaseFirstStatus: null,
          };
          window.legalAide = {
            backup: {
              create: async () => {
                if (window.__backupCreateMode === "cancel") return null;
                if (window.__backupCreateMode === "fail") throw new Error("模拟创建失败");
                if (window.__backupCreateMode === "slow-cancel") {
                  await new Promise((resolve) => setTimeout(resolve, 250));
                  return null;
                }
                const createdResult = {
                  ...resultFor("2026-07-14T06:30:00.000Z", "新建完整备份-20260714-143000"),
                  statusRemembered: window.__backupCreateMode !== "remember-failure",
                };
                if (window.__backupStatusMode === "mount-refresh-race") {
                  createdResult.backupPath = pathFor("mount-race-new-created");
                }
                window.__backupTestState.lastCreatedPath = createdResult.backupPath;
                return createdResult;
              },
              status: async () => {
                const ageInDays = (days) =>
                  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
                const statusCall = (window.__backupTestState.statusCalls += 1);
                if (window.__backupStatusMode === "mount-refresh-race") {
                  if (statusCall === 1) {
                    return new Promise((resolve) => {
                      window.__backupTestState.releaseFirstStatus = () => {
                        window.__backupTestState.releaseFirstStatus = null;
                        resolve({
                          state: "available",
                          result: resultFor(ageInDays(13), "mount-race-old-available"),
                        });
                      };
                    });
                  }
                  return {
                    state: "missing",
                    result: resultFor(ageInDays(13), "mount-race-missing-record"),
                  };
                }
                if (window.__backupStatusMode === "refresh-failure" && window.__backupTestState.statusCalls > 1) {
                  throw new Error("模拟状态刷新失败");
                }
                if (window.__backupStatusMode === "slow-available") {
                  await new Promise((resolve) => setTimeout(resolve, 250));
                }
                switch (window.__backupStatusMode) {
                  case "available":
                  case "slow-available":
                  case "refresh-failure":
                    return { state: "available", result: resultFor(ageInDays(13)) };
                  case "stale":
                    return { state: "available", result: resultFor(ageInDays(31)) };
                  case "missing":
                    return { state: "missing", result: resultFor(ageInDays(13)) };
                  case "invalid":
                    return { state: "invalid", message: "备份清单无法核验，请重新创建完整备份。" };
                  case "incomplete":
                    return {
                      state: "invalid",
                      message: "备份缺少归档文件 files/test.txt。",
                      result: resultFor(ageInDays(13)),
                    };
                  default:
                    return { state: "never" };
                }
              },
              reveal: async (backupPath) => {
                window.__backupTestState.lastRevealPath = backupPath;
              },
            },
          };
        })()
      \`);
    }

    async function assertBackupStatusScenarios(window: BrowserWindow) {
      await assertBackupMode(window, "never", "尚未记录完整备份");
      await assertBackupAction(window, "创建完整备份");
      await assertBackupLiveSemantics(window, false);

      await navigateAwayAndBackToSystemHealth(window, "slow-available");
      await assertBackupLiveSemantics(window, true);
      await assertBackupMode(window, "available", "建议近期重新备份");
      await assertBackupText(window, "归序完整备份-20260714-143000");
      await assertBackupText(window, "2 个归档文件");
      await assertBackupText(window, "4.01 KB");
      await assertBackupAction(window, "打开备份位置");
      await assertBackupReveal(window);
      await assertAvailableStatusSurvivesCreateOutcomes(window);

      await navigateAwayAndBackToSystemHealth(window, "stale");
      await assertBackupMode(window, "stale", "较长时间未备份");

      await navigateAwayAndBackToSystemHealth(window, "missing");
      await assertBackupMode(window, "missing", "上次备份已找不到");
      await assertBackupText(window, "上次记录时间");
      await assertBackupText(window, "归序完整备份-20260714-143000");
      await assertBackupActionMissing(window, "打开备份位置");

      await assertSuccessfulCreationDefersToStatus(window, "missing");

      await navigateAwayAndBackToSystemHealth(window, "invalid");
      await assertBackupMode(window, "invalid", "上次备份记录无法确认");
      await assertBackupText(window, "备份清单无法核验，请重新创建完整备份。");
      await assertBackupActionMissing(window, "打开备份位置");

      await assertSuccessfulCreationDefersToStatus(window, "invalid");

      await navigateAwayAndBackToSystemHealth(window, "incomplete");
      await assertBackupMode(window, "incomplete", "上次备份未通过核验");
      await assertBackupText(window, "备份缺少归档文件 files/test.txt。");
      await assertBackupText(window, "归序完整备份-20260714-143000");
      await assertBackupActionMissing(window, "打开备份位置");

      await navigateAwayAndBackToSystemHealth(window, "never");
      await setBackupCreateMode(window, "remember-failure");
      await assertBackupAction(window, "创建完整备份", true);
      await waitForText(window, "备份已经创建，但系统无法记住这次位置");
      await assertMountRefreshCannotOverwriteNewerCreationStatus(window);
    }

    async function navigateAwayAndBackToSystemHealth(window: BrowserWindow, mode: string) {
      await window.webContents.executeJavaScript(\`window.__backupStatusMode = \${JSON.stringify(mode)}\`);
      await window.webContents.executeJavaScript(
        'window.__backupTestState.statusCalls = 0; window.__backupTestState.lastRevealPath = ""; window.__backupTestState.lastCreatedPath = ""; window.__backupTestState.releaseFirstStatus = null; window.__backupCreateMode = "success";',
      );
      const movedAway = await window.webContents.executeJavaScript(\`
        (() => {
          const link = [...document.querySelectorAll("a")].find((item) => item.getAttribute("href") === "/");
          if (!link) return false;
          link.click();
          return true;
        })()
      \`);
      if (!movedAway) throw new Error("Dashboard link was not rendered for backup status remount.");
      await waitForCondition(
        window,
        "document.querySelector('[data-dashboard=\\\"home\\\"]') !== null",
        "homepage before returning to system health",
      );
      await navigateToSystemHealth(window);
      await waitForText(window, "数据体检");
    }

    async function assertBackupMode(window: BrowserWindow, mode: string, text: string) {
      await waitForCondition(
        window,
        \`document.querySelector('[data-system-health="backup"]')?.innerText.includes(\${JSON.stringify(text)})\`,
        \`backup status \${mode}\`,
      );
    }

    async function assertBackupText(window: BrowserWindow, text: string) {
      await assertBackupMode(window, text, text);
    }

    async function assertBackupAction(window: BrowserWindow, text: string, click = false) {
      const found = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const button = [...(area?.querySelectorAll("button, a, [role=button]") ?? [])].find((item) =>
            item.textContent?.includes(\${JSON.stringify(text)}),
          );
          if (!button) return false;
          if (\${click}) button.click();
          return true;
        })()
      \`);
      if (!found) throw new Error(\`Backup action was not rendered: \${text}\`);
    }

    async function assertBackupActionMissing(window: BrowserWindow, text: string) {
      const found = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const controls = [...(area?.querySelectorAll('button, a, [role="button"]') ?? [])];
          return controls.some((item) =>
            (item.getAttribute("aria-label") || item.textContent || "").includes(\${JSON.stringify(text)}),
          );
        })()
      \`);
      if (found) throw new Error(\`Backup action must not be rendered: \${text}\`);
    }

    async function assertSuccessfulCreationDefersToStatus(
      window: BrowserWindow,
      mode: "missing" | "invalid",
    ) {
      await window.webContents.executeJavaScript('window.__backupCreateMode = "success";');
      const initialStateMarker = await window.webContents.executeJavaScript(\`
        document.querySelector('[data-system-health="backup"] .text-sm.font-semibold')?.textContent ?? ""
      \`);
      if (!initialStateMarker) throw new Error(\`Backup \${mode} state marker was not rendered.\`);
      const initialStatusCalls = await window.webContents.executeJavaScript(
        "window.__backupTestState.statusCalls",
      );

      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const button = area?.querySelector("button");
          if (!button) return false;
          button.click();
          return true;
        })()
      \`);
      if (!clicked) throw new Error(\`Backup create action was not rendered for \${mode} status.\`);
      await waitForCondition(
        window,
        \`window.__backupTestState.statusCalls > \${initialStatusCalls} && document.querySelector('[data-system-health="backup"]')?.getAttribute("aria-busy") === "false"\`,
        \`backup \${mode} refresh after successful creation\`,
      );

      const outcome = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const text = area?.innerText ?? "";
          return {
            stateMarkerVisible: text.includes(\${JSON.stringify(initialStateMarker)}),
            createdPathVisible: Boolean(window.__backupTestState.lastCreatedPath) &&
              text.includes(window.__backupTestState.lastCreatedPath),
            controlCount: area?.querySelectorAll('button, a, [role="button"]').length ?? 0,
          };
        })()
      \`);
      if (!outcome.stateMarkerVisible || outcome.createdPathVisible || outcome.controlCount !== 1) {
        throw new Error(
          \`Successful creation did not defer to definitive \${mode} status: \${JSON.stringify(outcome)}\`,
        );
      }
    }

    async function assertMountRefreshCannotOverwriteNewerCreationStatus(window: BrowserWindow) {
      await navigateAwayAndBackToSystemHealth(window, "mount-refresh-race");
      await waitForCondition(
        window,
        \`window.__backupTestState.statusCalls === 1 && typeof window.__backupTestState.releaseFirstStatus === "function" && document.querySelector('[data-system-health="backup"]')?.getAttribute("aria-busy") === "true"\`,
        "pending mount-time backup refresh",
      );

      const clicked = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const button = area?.querySelector("button");
          if (!button) return false;
          button.click();
          return true;
        })()
      \`);
      if (!clicked) throw new Error("Backup create action was not rendered during mount refresh.");
      await waitForCondition(
        window,
        \`window.__backupTestState.statusCalls === 2 && document.querySelector('[data-system-health="backup"]')?.getAttribute("aria-busy") === "false"\`,
        "newer post-create missing backup status",
      );
      await assertMountRefreshRaceSnapshot(window, "before releasing the mount request");

      const released = await window.webContents.executeJavaScript(\`
        (() => {
          const release = window.__backupTestState.releaseFirstStatus;
          if (typeof release !== "function") return false;
          release();
          return true;
        })()
      \`);
      if (!released) throw new Error("Pending mount-time backup refresh could not be released.");
      await window.webContents.executeJavaScript(\`
        new Promise((resolve) => setTimeout(() => setTimeout(resolve, 0), 0))
      \`);
      await assertMountRefreshRaceSnapshot(window, "after releasing the mount request");
    }

    async function assertMountRefreshRaceSnapshot(window: BrowserWindow, phase: string) {
      const snapshot = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          const text = area?.innerText ?? "";
          return {
            missingVisible: text.includes("\\u4e0a\\u6b21\\u5907\\u4efd\\u5df2\\u627e\\u4e0d\\u5230"),
            missingRecordVisible: text.includes("mount-race-missing-record"),
            staleAvailableVisible: text.includes("mount-race-old-available"),
            newCreationVisible: text.includes("mount-race-new-created"),
            controlCount: area?.querySelectorAll('button, a, [role="button"]').length ?? 0,
          };
        })()
      \`);
      if (
        !snapshot.missingVisible ||
        !snapshot.missingRecordVisible ||
        snapshot.staleAvailableVisible ||
        snapshot.newCreationVisible ||
        snapshot.controlCount !== 1
      ) {
        throw new Error(\`Mount refresh race regressed \${phase}: \${JSON.stringify(snapshot)}\`);
      }
    }

    async function assertBackupLiveSemantics(window: BrowserWindow, busy: boolean) {
      const semantics = await window.webContents.executeJavaScript(\`
        (() => {
          const area = document.querySelector('[data-system-health="backup"]');
          return {
            busy: area?.getAttribute("aria-busy"),
            live: area?.querySelector('[aria-live="polite"]')?.getAttribute("aria-live"),
            status: area?.querySelector('[role="status"]')?.getAttribute("role"),
          };
        })()
      \`);
      if (semantics.busy !== String(busy) || semantics.live !== "polite" || semantics.status !== "status") {
        throw new Error(\`Backup live semantics were incomplete: \${JSON.stringify(semantics)}\`);
      }
    }

    async function setBackupCreateMode(window: BrowserWindow, mode: string) {
      await window.webContents.executeJavaScript(\`window.__backupCreateMode = \${JSON.stringify(mode)}\`);
    }

    async function assertBackupReveal(
      window: BrowserWindow,
      backupName = "归序完整备份-20260714-143000",
    ) {
      await assertBackupAction(window, "打开备份位置", true);
      const revealedPath = await window.webContents.executeJavaScript(
        \`window.__backupTestState.lastRevealPath\`,
      );
      const expectedPath = ["C:", "Backups", backupName].join(String.fromCharCode(92));
      if (revealedPath !== expectedPath) {
        throw new Error(\`Backup reveal used an unexpected path: \${revealedPath}\`);
      }
    }

    async function assertAvailableStatusSurvivesCreateOutcomes(window: BrowserWindow) {
      const trustedPath = "归序完整备份-20260714-143000";
      await setBackupCreateMode(window, "slow-cancel");
      await assertBackupAction(window, "重新创建完整备份", true);
      await assertBackupLiveSemantics(window, true);
      await waitForBackupBusy(window, false);
      await assertBackupText(window, trustedPath);

      await setBackupCreateMode(window, "cancel");
      await assertBackupAction(window, "重新创建完整备份", true);
      await assertBackupText(window, trustedPath);

      await setBackupCreateMode(window, "fail");
      await assertBackupAction(window, "重新创建完整备份", true);
      await assertBackupText(window, trustedPath);
      await assertBackupAlert(window, "模拟创建失败");

      await setBackupCreateMode(window, "remember-failure");
      await window.webContents.executeJavaScript('window.__backupStatusMode = "refresh-failure";');
      await assertBackupAction(window, "重新创建完整备份", true);
      await assertBackupText(window, "新建完整备份-20260714-143000");
      await assertBackupText(window, "备份已经创建，但系统无法记住这次位置");
      await assertBackupAlert(window, "模拟状态刷新失败");
      await assertBackupReveal(window, "新建完整备份-20260714-143000");
    }

    async function waitForBackupBusy(window: BrowserWindow, busy: boolean) {
      await waitForCondition(
        window,
        \`document.querySelector('[data-system-health="backup"]')?.getAttribute("aria-busy") === \${JSON.stringify(String(busy))}\`,
        \`backup aria-busy to become \${busy}\`,
      );
    }

    async function assertBackupAlert(window: BrowserWindow, text: string) {
      await waitForCondition(
        window,
        \`[...document.querySelectorAll('[data-system-health="backup"] [role="alert"]')].some((item) => item.textContent?.includes(\${JSON.stringify(text)}))\`,
        \`backup alert \${text}\`,
      );
    }

    function createStaticServer(rootDir: string) {
      const server = http.createServer((request, response) => {
        const url = new URL(request.url ?? "/", "http://127.0.0.1");
        const requestedPath = decodeURIComponent(url.pathname);
        const relativePath = requestedPath === "/" ? "index.html" : requestedPath.replace(/^\\/+/, "");
        const absolutePath = path.resolve(rootDir, relativePath);
        const allowedRoot = path.resolve(rootDir);
        const targetPath =
          absolutePath === allowedRoot || absolutePath.startsWith(\`\${allowedRoot}\${path.sep}\`)
            ? absolutePath
            : path.join(rootDir, "index.html");
        const filePath = fs.existsSync(targetPath) && fs.statSync(targetPath).isFile()
          ? targetPath
          : path.join(rootDir, "index.html");

        response.writeHead(200, { "Content-Type": mimeType(filePath) });
        fs.createReadStream(filePath).pipe(response);
      });

      return new Promise<{ url: string; close(): Promise<void> }>((resolve, reject) => {
        server.on("error", reject);
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          if (!address || typeof address === "string") {
            reject(new Error("Unable to start renderer static server."));
            return;
          }
          resolve({
            url: \`http://127.0.0.1:\${address.port}/\`,
            close: () =>
              new Promise((closeResolve, closeReject) => {
                server.close((error) => (error ? closeReject(error) : closeResolve()));
              }),
          });
        });
      });
    }

    function mimeType(filePath: string) {
      const extension = path.extname(filePath).toLowerCase();
      if (extension === ".html") return "text/html; charset=utf-8";
      if (extension === ".js") return "text/javascript; charset=utf-8";
      if (extension === ".css") return "text/css; charset=utf-8";
      if (extension === ".json") return "application/json; charset=utf-8";
      if (extension === ".svg") return "image/svg+xml";
      return "application/octet-stream";
    }

    async function assertLocalStorage(window: BrowserWindow, apiBaseUrl: string, token: string) {
      const settings = await window.webContents.executeJavaScript(\`
        ({
          apiBaseUrl: window.localStorage.getItem("legalAideApiBaseUrl"),
          apiToken: window.localStorage.getItem("legalAideApiToken"),
        })
      \`);
      if (settings.apiBaseUrl !== apiBaseUrl || settings.apiToken !== token) {
        throw new Error("Renderer did not persist injected API settings.");
      }
    }

    async function assertBrandIdentity(window: BrowserWindow) {
      const state = await window.webContents.executeJavaScript(\`
        (() => {
          const identities = [...document.querySelectorAll("[data-brand-identity]")];
          const marks = [...document.querySelectorAll("img[data-brand-mark]")];
          return {
            title: document.title,
            text: identities.map((item) => item.textContent ?? "").join(" | "),
            bodyText: document.body.innerText,
            markCount: marks.length,
            marksLoaded: marks.every((mark) => mark.complete && mark.naturalWidth > 0),
          };
        })()
      \`);
      if (state.title !== "归序｜本地法律事务工作台") {
        throw new Error(\`Unexpected brand window title: \${state.title}\`);
      }
      if (!state.text.includes("归序") || !state.text.includes("本地法律事务工作台")) {
        throw new Error(\`Brand identity text is incomplete: \${state.text}\`);
      }
      if (state.markCount < 1 || !state.marksLoaded) {
        throw new Error(\`Brand mark did not load: \${JSON.stringify(state)}\`);
      }
    }

    async function assertNoBlankRoot(window: BrowserWindow) {
      const metrics = await window.webContents.executeJavaScript(\`
        (() => {
          const root = document.querySelector("#root");
          const box = root?.getBoundingClientRect();
          return {
            textLength: document.body.innerText.trim().length,
            width: box?.width ?? 0,
            height: box?.height ?? 0,
          };
        })()
      \`);
      if (metrics.textLength < 50 || metrics.width < 500 || metrics.height < 500) {
        throw new Error(\`Renderer root looked blank or collapsed: \${JSON.stringify(metrics)}\`);
      }
    }

    async function assertText(window: BrowserWindow, text: string) {
      const found = await hasText(window, text);
      if (!found) throw new Error(\`Expected UI text was not found: \${text}\`);
    }

    async function waitForText(window: BrowserWindow, text: string, timeoutMs = 8000) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        if (await hasText(window, text)) return;
        await delay(100);
      }
      const bodyText = await window.webContents.executeJavaScript("document.body.innerText.slice(0, 1000)");
      throw new Error(\`Timed out waiting for UI text: \${text}. Body: \${bodyText}\`);
    }

    async function waitForCondition(
      window: BrowserWindow,
      expression: string,
      description: string,
      timeoutMs = 8000,
    ) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        if (await window.webContents.executeJavaScript(expression)) return;
        await delay(100);
      }
      const state = await window.webContents.executeJavaScript(\`
        (() => {
          const url = new URL(location.href);
          const hashRoute = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
          const searchIndex = hashRoute.indexOf("?");
          const routeParams = new URLSearchParams(
            searchIndex === -1 ? "" : hashRoute.slice(searchIndex + 1),
          );
          return {
            href: location.href,
            protocol: url.protocol,
            outerApiBaseUrl: url.searchParams.get("apiBaseUrl"),
            outerApiToken: url.searchParams.get("apiToken"),
            outerMatterId: url.searchParams.get("matterId"),
            routePath: searchIndex === -1 ? hashRoute : hashRoute.slice(0, searchIndex),
            routeMatterId: routeParams.get("matterId"),
            routeTab: routeParams.get("tab"),
            bodyText: document.body.innerText.slice(0, 1000),
            dialogText: document.querySelector('[role="dialog"]')?.textContent?.slice(0, 500) ?? "",
            caseSelectorValue: document.querySelector('[data-case-context-select]')?.value ?? null,
            caseNavId: document.querySelector('[data-case-workspace-nav]')?.getAttribute('data-case-context-id') ?? null,
          };
        })()
      \`);
      throw new Error(\`Timed out waiting for \${description}: \${JSON.stringify(state)}\`);
    }

    async function hasText(window: BrowserWindow, text: string) {
      return Boolean(
        await window.webContents.executeJavaScript(\`document.body.innerText.includes(\${JSON.stringify(text)})\`),
      );
    }

    function delay(ms: number) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async function cleanup(exitCode: number) {
      if (cleanupPromise) return cleanupPromise;
      cleanupPromise = (async () => {
        const cleanupSteps: Array<() => void | Promise<void>> = [
          () => {
            for (const window of BrowserWindow.getAllWindows()) {
              if (!window.isDestroyed()) window.destroy();
            }
          },
          () => {
            cleanupDeadlineHomePinFixtures?.();
          },
          async () => {
            await staticServer?.close();
          },
          async () => {
            await apiServer?.close();
          },
          () => {
            db?.close();
          },
          () => {
            fs.rmSync(tempRoot, { recursive: true, force: true });
          },
        ];
        for (const step of cleanupSteps) {
          try {
            await step();
          } catch (error) {
            console.error(
              "UI smoke cleanup warning:",
              error instanceof Error ? error.message : String(error),
            );
          }
        }
        app.exit(exitCode);
      })();
      return cleanupPromise;
    }
  `;
}
