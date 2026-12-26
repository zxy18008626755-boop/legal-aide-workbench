const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const electronPath = require("electron");
const { build } = require("esbuild");

const root = fs.realpathSync(path.resolve(__dirname, ".."));
const rendererIndex = path.join(root, "out", "renderer", "index.html");

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});

async function main() {
  if (!fs.existsSync(rendererIndex)) {
    throw new Error("Missing out/renderer/index.html. Run npm run build before this verification.");
  }

  // Both the fixture database and Electron profile belong exclusively to this run.
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-holiday-calendar-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "holiday-calendar-ui-runner.ts");
    const runnerPath = path.join(tempDir, "holiday-calendar-ui-runner.cjs");
    fs.writeFileSync(
      runnerSourcePath,
      [
        'import fs from "node:fs";',
        'import path from "node:path";',
        'import { app, BrowserWindow } from "electron";',
        'import { openDatabase } from "../src/db/connection";',
        'import { runMigrations } from "../src/db/migrate";',
        'import { createRepositories } from "../src/db/repositories";',
        'import { createApiServer } from "../src/main/api-server";',
        'import { FileStore } from "../src/main/file-store";',
        'import { BUILTIN_HOLIDAY_CALENDARS } from "../src/shared/holiday-calendar";',
        `(${runInElectron.toString()})({ fs, path, app, BrowserWindow, openDatabase,`,
        "runMigrations, createRepositories, createApiServer, FileStore, BUILTIN_HOLIDAY_CALENDARS,",
        `projectRoot: ${JSON.stringify(root)}, tempRoot: ${JSON.stringify(createdTempPath)} });`,
      ].join("\n"),
    );
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      external: ["better-sqlite3", "electron"],
      plugins: [
        {
          name: "legal-aide-path-alias",
          setup(builder) {
            builder.onResolve({ filter: /^@\// }, (args) => {
              const absolutePath = path.join(root, "src", args.path.slice(2));
              for (const extension of [".ts", ".tsx", ""]) {
                if (fs.existsSync(absolutePath + extension)) {
                  return { path: absolutePath + extension };
                }
              }
              return null;
            });
          },
        },
      ],
      logLevel: "silent",
    });

    const result = spawnSync(electronPath, [runnerPath], {
      cwd: root,
      env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" },
      encoding: "utf8",
      stdio: "pipe",
      timeout: 240000,
      windowsHide: true,
    });
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`Electron schedule UI verification failed with status ${result.status}.`);
    }
  } finally {
    // Never derive a deletion target from a glob, another process, or user data.
    if (fs.existsSync(tempDir)) {
      const resolvedTarget = fs.realpathSync(tempDir);
      if (
        resolvedTarget !== createdTempPath ||
        path.dirname(resolvedTarget) !== root ||
        !path.basename(resolvedTarget).startsWith(".tmp-holiday-calendar-ui-") ||
        fs.lstatSync(tempDir).isSymbolicLink()
      ) {
        throw new Error(`Refusing to remove an unexpected temporary path: ${tempDir}`);
      }
      fs.rmSync(resolvedTarget, { recursive: true, force: true });
    }
  }
}

async function runInElectron({
  fs,
  path,
  app,
  BrowserWindow,
  openDatabase,
  runMigrations,
  createRepositories,
  createApiServer,
  FileStore,
  BUILTIN_HOLIDAY_CALENDARS,
  projectRoot,
  tempRoot,
}) {
  const evidenceDir = path.join(projectRoot, ".superpowers", "sdd", "2026-09-11-holiday-calendar");
  fs.mkdirSync(evidenceDir, { recursive: true });
  app.setPath("userData", path.join(tempRoot, "profile"));
  app.commandLine.appendSwitch("disable-gpu");
  const checks = [],
    screenshots = [],
    errors = [];
  let db, server, window;
  let refreshCalls = 0,
    getCalls = 0,
    offline = false;
  let calendar = {
    ...BUILTIN_HOLIDAY_CALENDARS[0],
    source: "cache",
    updatedAt: "2026-09-10T08:00:00.000Z",
  };
  const token = "holiday-ui-test-token";
  const snapshot = (years) => ({
    calendars: years.includes(2026) ? [calendar] : [],
    refreshing: false,
    checkedAt: "2026-09-11T08:00:00.000Z",
    unavailableYears: years.filter((y) => y !== 2026),
    error: offline ? "2026 年节假日联网更新失败，继续使用本地数据" : null,
  });
  try {
    await app.whenReady();
    db = openDatabase(path.join(tempRoot, "fixture.sqlite"));
    runMigrations(db, path.join(projectRoot, "migrations"));
    const repositories = createRepositories(db);
    repositories.upsert("calendar_events", {
      id: "holiday-event",
      title: "中秋节重要会议 · 核对案件材料",
      event_date: "2026-09-25",
      category: "会议",
      important: true,
      completed: false,
      event_time: "09:00",
    });
    server = await createApiServer(repositories, new FileStore(tempRoot), token, {
      holidayCalendarService: {
        async getSnapshot(years) {
          getCalls++;
          return snapshot(years);
        },
        async refresh(years) {
          refreshCalls++;
          if (!offline)
            calendar = { ...calendar, source: "online", updatedAt: "2026-09-11T08:00:00.000Z" };
          return snapshot(years);
        },
      },
      dailyMaximService: {
        async getToday() {
          return {
            date: "2026-09-11",
            text: "法不阿贵，绳不挠曲。",
            attribution: "《韩非子·有度》",
            sourceUrl: "https://zh.wikisource.org/wiki/韩非子/有度",
            verificationStatus: "verified",
            deliveryMode: "cache",
            verifiedAt: "2026-09-11T00:00:00Z",
          };
        },
      },
    });
    const unauthorized = await fetch(server.url + "/api/holidays?years=2026");
    expect(unauthorized.status === 401, "holiday API requires local token");
    for (const query of ["2026,NaN", "1999", Array(13).fill(2026).join(",")]) {
      const response = await fetch(server.url + "/api/holidays?years=" + query, {
        headers: { "X-Legal-Aide-Api-Token": token },
      });
      expect(response.status === 400, "invalid years rejected " + query);
    }
    const malformed = await fetch(server.url + "/api/holidays/refresh", {
      method: "POST",
      headers: { "X-Legal-Aide-Api-Token": token, "Content-Type": "application/json" },
      body: JSON.stringify({ years: ["2026"] }),
    });
    expect(malformed.status === 400, "POST validates numeric years");
    checks.push("Real API rejects unauthenticated and invalid year requests.");
    window = new BrowserWindow({
      show: false,
      width: 1280,
      height: 980,
      webPreferences: { contextIsolation: true, nodeIntegration: false },
    });
    window.webContents.on("render-process-gone", (_e, details) => errors.push(details.reason));
    window.webContents.on("console-message", (_e, level, message) => {
      if (level >= 3 && !/Content Security Policy|favicon/i.test(message)) errors.push(message);
    });
    await load("/", "[data-home-calendar]");
    // Move the homepage to September 2026 regardless of the machine's current month.
    for (let step = 0; step < 120; step++) {
      const current = await page(() =>
        document
          .querySelector("[data-home-calendar-date]")
          ?.getAttribute("data-home-calendar-date"),
      );
      const months = await page(() =>
        [...document.querySelectorAll("[data-home-calendar-date]")].map((n) =>
          n.getAttribute("data-home-calendar-date"),
        ),
      );
      if (months.includes("2026-09-25") && months.includes("2026-09-20")) break;
      await click(
        current < "2026-09-01" ? '[aria-label="首页日历下一月"]' : '[aria-label="首页日历上一月"]',
      );
    }
    await click('[data-home-calendar-date="2026-09-25"]');
    await until(
      () =>
        document
          .querySelector('[data-home-calendar-date="2026-09-25"]')
          ?.getAttribute("data-home-calendar-marked") === "true",
    );
    expect(
      await page(() =>
        document
          .querySelector('[data-home-calendar-date="2026-09-25"]')
          .getAttribute("aria-label")
          .includes("中秋"),
      ),
      "holiday in home accessible name",
    );
    expect(
      await page(() =>
        document.querySelector('[data-home-calendar-date="2026-09-20"]').textContent.includes("班"),
      ),
      "compensatory Sunday is workday",
    );
    expect(
      await page(() =>
        document.querySelector('[data-home-calendar-date="2026-09-25"]').textContent.includes("休"),
      ),
      "holiday shows off label",
    );
    expect(
      await page(() => document.querySelector('[data-home-calendar-date="2026-09-25"] svg')),
      "important event star survives",
    );
    expect(
      await page(() =>
        document.querySelector("[data-home-calendar]").textContent.includes("中秋节"),
      ),
      "selected holiday name visible",
    );
    await shot("holiday-home-1280.png", 1280, 1000, "[data-home-calendar]");
    await shot("holiday-home-430.png", 430, 1100, "[data-home-calendar]");
    checks.push(
      "Homepage shows off/work labels, selected holiday name, important event star and date highlights together.",
    );
    const before = refreshCalls;
    await click("[data-holiday-refresh]");
    await until(
      () => ![...document.querySelectorAll("[data-holiday-refresh]")].some((n) => n.disabled),
    );
    expect(refreshCalls > before, "manual refresh reaches backend");
    expect(calendar.source === "online", "online refresh replaces cache");
    checks.push("Manual refresh uses authenticated backend and updates saved-data status.");
    window.setContentSize(1280, 1000);
    await load("/schedule?date=2026-09-25", "[data-schedule-page]");
    await until(() =>
      document.querySelector('[data-schedule-date="2026-09-25"]')?.textContent.includes("休"),
    );
    expect(
      await page(() =>
        document.querySelector('[data-schedule-date="2026-09-20"]').textContent.includes("班"),
      ),
      "full calendar compensatory Sunday",
    );
    expect(
      await page(() =>
        document.querySelector('[data-schedule-date="2026-10-01"]').textContent.includes("休"),
      ),
      "adjacent month national day",
    );
    await shot("holiday-schedule-1280.png", 1280, 1050, "[data-schedule-page]");
    await shot("holiday-schedule-430.png", 430, 1050, "[data-schedule-page]");
    const origin = await page(() => performance.timeOrigin),
      getsBefore = getCalls;
    await new Promise((resolve) => {
      window.webContents.once("did-finish-load", resolve);
      window.webContents.reload();
    });
    await until(() =>
      document.querySelector('[data-schedule-date="2026-09-25"]')?.textContent.includes("休"),
    );
    expect(await page((v) => performance.timeOrigin !== v, origin), "real renderer reload");
    expect(getCalls > getsBefore, "reload retrieves holiday snapshot");
    expect(
      await page(() => location.hash.includes("2026-09-25")),
      "file hash selected date survives",
    );
    checks.push(
      "Full calendar retains equal row proportions, adjacent-month holidays and selected date after real file/hash reload.",
    );
    offline = true;
    await click("[data-holiday-refresh]");
    await until(
      () => ![...document.querySelectorAll("[data-holiday-refresh]")].some((n) => n.disabled),
    );
    expect(
      await page(() =>
        document.querySelector('[data-schedule-date="2026-09-25"]').textContent.includes("休"),
      ),
      "offline preserves holiday",
    );
    const offlineText = await page(() =>
      [...document.querySelectorAll("[data-holiday-status]")].map((n) => n.textContent).join(" "),
    );
    expect(/本地|离线|缓存|联网|保存/.test(offlineText), "offline data status visible");
    await shot("holiday-offline-430.png", 430, 1050, "[data-schedule-page]");
    checks.push("Offline refresh keeps dates and exposes saved-data status.");
    offline = false;
    await load("/schedule?date=2027-09-25", "[data-schedule-page]");
    await until(() => document.querySelector('[data-schedule-date="2027-09-25"]'));
    expect(
      await page(
        () =>
          ![...document.querySelectorAll("[data-schedule-date]")].some((n) =>
            /[休班]/.test(n.textContent),
          ),
      ),
      "unpublished year invents no off/work labels",
    );
    const futureText = await page(() => document.body.innerText);
    expect(/待公布|未公布|未获取|尚未|未取得/.test(futureText), "unpublished year explicit state");
    await shot("holiday-unpublished-430.png", 430, 1000, "[data-schedule-page]");
    checks.push("Unpublished next year shows no invented holiday or workday labels.");
    expect(errors.length === 0, "renderer errors " + errors.join("\n"));
    fs.writeFileSync(
      path.join(evidenceDir, "holiday-ui-verification.json"),
      JSON.stringify(
        {
          passed: true,
          at: new Date().toISOString(),
          checks,
          screenshots,
          getCalls,
          refreshCalls,
          errors,
        },
        null,
        2,
      ),
    );
    console.log(
      JSON.stringify({
        passed: true,
        checks: checks.length,
        screenshots: screenshots.length,
        getCalls,
        refreshCalls,
      }),
    );
  } catch (error) {
    if (window) {
      fs.writeFileSync(
        path.join(evidenceDir, "holiday-ui-failure.png"),
        (await window.webContents.capturePage()).toPNG(),
      );
    }
    fs.writeFileSync(
      path.join(evidenceDir, "holiday-ui-failure.json"),
      JSON.stringify({ message: String(error), checks, errors }, null, 2),
    );
    console.error(error);
    process.exitCode = 1;
  } finally {
    window?.destroy();
    await server?.close();
    db?.close();
    app.exit(process.exitCode || 0);
  }
  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }
  async function page(fn, ...args) {
    return window.webContents.executeJavaScript(
      "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")",
    );
  }
  async function until(fn, args = [], timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await page(fn, ...args)) return;
      await new Promise((r) => setTimeout(r, 80));
    }
    throw new Error(
      "Timeout " + fn.toString() + " " + (await page(() => document.body.innerText.slice(0, 3500))),
    );
  }
  async function load(route, selector) {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: { apiBaseUrl: server.url, apiToken: token },
      hash: route,
    });
    await until((s) => document.querySelector(s), [selector]);
    await until((s) => !document.querySelector(s + " [aria-busy=true]"), [selector]);
  }
  async function click(selector) {
    await until((s) => document.querySelector(s), [selector]);
    await page((s) => {
      const n = document.querySelector(s);
      if (n.disabled) throw new Error("disabled " + s);
      n.click();
    }, selector);
  }
  async function shot(filename, width, height, selector) {
    window.setContentSize(width, height);
    await new Promise((r) => setTimeout(r, 200));
    await page((s) => document.querySelector(s)?.scrollIntoView({ block: "center" }), selector);
    await page(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const metrics = await page((s) => {
      const cells = [
        ...document.querySelectorAll("[data-home-calendar-date],[data-schedule-date]"),
      ];
      const heights = cells.map((n) => n.getBoundingClientRect().height);
      const badges = cells.flatMap((cell) =>
        [...cell.querySelectorAll("span[title]")].filter((node) =>
          ["休", "班"].includes(node.textContent.trim()),
        ),
      );
      const badFits = badges.flatMap((n) => {
        const parent = n.closest("[data-home-calendar-date],[data-schedule-date]");
        if (!parent) return [];
        const b = n.getBoundingClientRect(),
          p = parent.getBoundingClientRect();
        return b.left < p.left - 1 ||
          b.right > p.right + 1 ||
          b.top < p.top - 1 ||
          b.bottom > p.bottom + 1
          ? [n.getAttribute("data-holiday-date")]
          : [];
      });
      return {
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        cellCount: cells.length,
        minHeight: Math.min(...heights),
        maxHeight: Math.max(...heights),
        badFits,
        section: document.querySelector(s)?.getBoundingClientRect().toJSON(),
      };
    }, selector);
    expect(metrics.scrollWidth <= width + 1, "horizontal overflow " + filename);
    expect(metrics.cellCount === 42, "42 calendar cells");
    expect(metrics.maxHeight - metrics.minHeight < 1, "equal calendar cell height " + filename);
    expect(metrics.badFits.length === 0, "holiday badge fits " + filename);
    await window.webContents.capturePage();
    await new Promise((r) => setTimeout(r, 160));
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
    screenshots.push({ filename, ...metrics });
  }
}
