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
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-schedule-entry-flow-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "schedule-entry-flow-ui-runner.ts");
    const runnerPath = path.join(tempDir, "schedule-entry-flow-ui-runner.cjs");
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
        !path.basename(resolvedTarget).startsWith(".tmp-schedule-entry-flow-ui-") ||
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
  const evidenceDir = path.join(
    projectRoot,
    ".superpowers",
    "sdd",
    "2026-09-11-schedule-entry-flow",
  );
  const reportPath = path.join(evidenceDir, "schedule-entry-flow-ui-verification.json");
  const token = "schedule-entry-flow-isolated-token";
  const date = "2028-01-31";
  let holdMatters = true;
  const heldMatters = [];
  const checks = [],
    screenshots = [],
    errors = [],
    writes = [],
    httpErrors = [];
  let db,
    repositories,
    server,
    window,
    failSave = false;
  fs.mkdirSync(evidenceDir, { recursive: true });
  app.setPath("userData", path.join(tempRoot, "profile"));
  app.commandLine.appendSwitch("disable-gpu");
  try {
    await app.whenReady();
    db = openDatabase(path.join(tempRoot, "fixture.sqlite"));
    runMigrations(db, path.join(projectRoot, "migrations"));
    repositories = createRepositories(db);
    for (const [id, name] of [
      ["flow-a", "星河建设工程合同纠纷"],
      ["flow-b", "远山材料买卖合同纠纷"],
    ]) {
      repositories.upsert("matters", {
        id,
        name,
        type: "民事案件",
        status: "进行中",
        stage: "",
        start_date: null,
      });
    }
    for (const [id, title, matter] of [
      ["flow-original", "星河案件证据交换会议", "flow-a"],
      ["flow-delete", "可删除的会议记录", "flow-a"],
      ["flow-b-event", "远山案件材料核对会议", "flow-b"],
    ])
      repositories.upsert("calendar_events", {
        id,
        title,
        matter_id: matter,
        event_date: date,
        event_time: "09:30",
        category: "会议",
        location: "第一会议室",
        notes: "原始备注：携带证据目录。",
        important: true,
        completed: false,
      });
    server = await createApiServer(
      {
        ...repositories,
        upsert(table, record) {
          writes.push({
            table,
            operation: "upsert",
            failed: failSave && table === "calendar_events",
            record,
          });
          if (failSave && table === "calendar_events")
            throw new Error("Isolated calendar save failure");
          return repositories.upsert(table, record);
        },
        remove(table, id) {
          writes.push({ table, operation: "remove", id });
          return repositories.remove(table, id);
        },
      },
      new FileStore(tempRoot),
      token,
      {
        holidayCalendarService: {
          async getSnapshot(years) {
            return {
              calendars: BUILTIN_HOLIDAY_CALENDARS.filter((item) => years.includes(item.year)),
              refreshing: false,
              checkedAt: null,
              unavailableYears: years.filter(
                (year) => !BUILTIN_HOLIDAY_CALENDARS.some((item) => item.year === year),
              ),
              error: null,
            };
          },
          async refresh(years) {
            return this.getSnapshot(years);
          },
        },
        dailyMaximService: {
          async getToday() {
            return {
              date: "2026-09-11",
              text: "国无常强，无常弱。奉法者强则国强，奉法者弱则国弱。",
              attribution: "《韩非子·有度》",
              sourceUrl: "https://zh.wikisource.org/wiki/韩非子/有度",
              verificationStatus: "verified",
              deliveryMode: "cache",
              verifiedAt: new Date().toISOString(),
            };
          },
        },
      },
    );
    window = new BrowserWindow({
      show: false,
      width: 1280,
      height: 980,
      useContentSize: true,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
      },
    });
    window.webContents.on("render-process-gone", (_event, details) => errors.push(details.reason));
    window.webContents.on("console-message", (_event, level, message) => {
      if (
        level >= 3 &&
        !/Content Security Policy|favicon|Failed to load resource|Isolated calendar save failure/i.test(
          message,
        )
      )
        errors.push(message);
    });
    window.webContents.session.webRequest.onBeforeRequest(
      { urls: [server.url + "/api/resources/matters"] },
      (_details, callback) => {
        if (holdMatters) heldMatters.push(callback);
        else callback({});
      },
    );
    window.webContents.session.webRequest.onCompleted({ urls: [server.url + "/*"] }, (details) => {
      if (details.statusCode >= 400)
        httpErrors.push({
          url: details.url,
          status: details.statusCode,
          method: details.method,
          expected:
            failSave &&
            details.method === "POST" &&
            details.url.endsWith("/api/resources/calendar_events"),
        });
    });
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: {
        apiBaseUrl: server.url,
        apiToken: token,
        scheduleFlowVerification: "keep-api-context",
      },
      hash: "/schedule?matter=flow-a&date=" + date + "&kind=event",
    });
    await waitFor(
      () => document.querySelector("[data-schedule-add]")?.disabled === true,
      [],
      "cold matter filter waits before opening an event",
    );
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(heldMatters.length > 0, "matters request is actually held for cold-start test");
    holdMatters = false;
    for (const callback of heldMatters.splice(0)) callback({});
    await waitFor(
      () => document.querySelector("[data-schedule-add]")?.disabled === false,
      [],
      "new event enabled after matters loads",
    );
    await installGuardObserver();
    await enableKeyboard();

    await click("[data-schedule-add]");
    await waitEditor();
    await expectMatter("flow-a", "valid matter is preselected");
    await field("title", "甲案筛选中登记的新会议");
    await save();
    const createdA = repositories
      .list("calendar_events")
      .find((item) => item.title === "甲案筛选中登记的新会议");
    expect(
      createdA?.matter_id === "flow-a" && createdA.event_date === date,
      "new event persists current matter and date",
    );
    await waitFor(
      (id) => Boolean(document.querySelector('[data-schedule-item="event:' + id + ':date"]')),
      [createdA.id],
      "new event stays visible in matter A filter",
    );
    checks.push(
      "A cold matter request keeps Add disabled until data arrives. Adding then preselects the valid matter, saves through the actual API, and remains visible in its filtered agenda.",
    );

    await navigate(
      "/schedule?matter=unassigned&date=" + date + "&kind=event",
      "[data-schedule-page]",
    );
    await click("[data-schedule-add]");
    await waitEditor();
    await expectMatter("", "unassigned defaults to no matter");
    await field("title", "无关联案件的会议");
    await save();
    const unassigned = repositories
      .list("calendar_events")
      .find((item) => item.title === "无关联案件的会议");
    expect(unassigned?.matter_id === null, "unassigned persisted as null");
    await waitFor(
      (id) => Boolean(document.querySelector('[data-schedule-item="event:' + id + ':date"]')),
      [unassigned.id],
      "unassigned entry visible",
    );
    await navigate(
      "/schedule?matter=missing-case&date=" + date + "&kind=event",
      "[data-schedule-page]",
    );
    await click("[data-schedule-add]");
    await waitEditor();
    await expectMatter("", "invalid filter does not invent a matter");
    expect(
      await page(
        () =>
          ![...document.querySelector('[data-calendar-event-field="matter"]').options].some(
            (option) => option.value === "missing-case",
          ),
      ),
      "invalid matter is not offered as a fabricated default",
    );
    await field("matter", "flow-b");
    await field("title", "手动改为乙案的新会议");
    await save();
    const changedB = repositories
      .list("calendar_events")
      .find((item) => item.title === "手动改为乙案的新会议");
    expect(changedB?.matter_id === "flow-b", "manual matter selection B is honored");
    await navigate("/schedule?matter=flow-b&date=" + date + "&kind=event", "[data-schedule-page]");
    await waitFor(
      (id) => Boolean(document.querySelector('[data-schedule-item="event:' + id + ':date"]')),
      [changedB.id],
      "manually selected B appears in B filter",
    );
    checks.push(
      "Unassigned stays unlinked; a stale matter filter produces no fake reference, and the user can select B and save into its agenda.",
    );

    const baseline = repositories
      .list("calendar_events")
      .find((item) => item.id === "flow-original");
    const writesBeforeGuards = writes.length;
    await openEvent("flow-original");
    await closeAttempt("cancel");
    await editorClosed();
    await noGuard();
    // Persisted normalization treats cosmetic whitespace as no substantive change.
    await openEvent("flow-original");
    await field("title", baseline.title + "  ");
    await closeAttempt("cancel");
    await editorClosed();
    await noGuard();
    for (const method of ["escape", "overlay", "x", "cancel"]) {
      window.setContentSize(1280, 980);
      await settled();
      await openEvent("flow-original");
      const draftText = "尚未保存的会议安排与证据目录修改：" + method;
      await field("notes", draftText);
      await closeAttempt(method);
      await guard();
      expect(
        await page(() => document.querySelector("[data-calendar-event-editor]") !== null),
        "editor remains mounted behind guard",
      );
      if (method === "escape") {
        for (const width of [1280, 1024, 430])
          await capture(
            width,
            980,
            "unsaved-dialog-" + width + ".png",
            "[data-calendar-unsaved-dialog]",
          );
        window.setContentSize(1280, 980);
        await settled();
      }
      await guardAction("continue");
      await noGuard();
      expect((await fieldValue("notes")) === draftText, method + " continue editing retains draft");
      await closeAttempt(method);
      await guard();
      await guardAction("discard");
      await editorClosed();
      expect(
        JSON.stringify(
          repositories.list("calendar_events").find((item) => item.id === "flow-original"),
        ) === JSON.stringify(baseline),
        method + " discard does not mutate original record",
      );
    }
    expect(
      writes.length === writesBeforeGuards,
      "all unmodified/guard/discard paths make no database mutation calls",
    );
    checks.push(
      "Untouched or cosmetic-only drafts close directly. Escape, backdrop, X and Cancel protect substantive changes; Continue retains the draft and Discard closes without writing.",
    );

    await openEvent("flow-original");
    await click("[data-calendar-event-copy]");
    await waitFor(
      () =>
        document
          .querySelector("[data-calendar-event-editor]")
          ?.getAttribute("data-calendar-event-mode") === "copy",
      [],
      "copy mode",
    );
    await closeAttempt("cancel");
    await guard();
    await guardAction("continue");
    expect(
      (await fieldValue("title")) === baseline.title && (await fieldValue("date")) === "",
      "copy preserves title but requires a new date",
    );
    await closeAttempt("cancel");
    await guard();
    await guardAction("discard");
    await editorClosed();
    expect(writes.length === writesBeforeGuards, "discarding a copy writes no duplicate");

    await openEvent("flow-original");
    await field("notes", "保存失败后仍应保留：明日核对证据原件。");
    failSave = true;
    const failedBefore = writes.filter((item) => item.failed).length;
    await click("[data-calendar-event-save]");
    await waitFor(
      () =>
        document.querySelector("[data-calendar-event-editor]")?.getAttribute("aria-busy") ===
          "false" && document.body.textContent.includes("Isolated calendar save failure"),
      [],
      "save failure is visible",
    );
    expect(
      writes.filter((item) => item.failed).length === failedBefore + 1,
      "one intended API failure occurred",
    );
    expect(
      (await fieldValue("notes")) === "保存失败后仍应保留：明日核对证据原件。",
      "failed save retains current fields",
    );
    expect(
      JSON.stringify(
        repositories.list("calendar_events").find((item) => item.id === "flow-original"),
      ) === JSON.stringify(baseline),
      "failed save does not write database",
    );
    await closeAttempt("cancel");
    await guard();
    await guardAction("continue");
    failSave = false;
    await resetGuardCount();
    await save();
    expect(
      repositories
        .list("calendar_events")
        .find((item) => item.id === "flow-original")
        .notes.includes("保存失败后仍应保留"),
      "retry saves retained draft",
    );
    expect((await guardCount()) === 0, "successful save never opens unsaved guard");
    await openEvent("flow-delete");
    await field("notes", "删除时仍有未保存的更改");
    await resetGuardCount();
    await click('[data-calendar-event-delete] button[aria-label="删除"]');
    await waitFor(
      () =>
        [...document.querySelectorAll('[role="alertdialog"]')].some((node) =>
          node.textContent.includes("确认删除这项日程"),
        ),
      [],
      "delete confirmation",
    );
    await page(() =>
      [...document.querySelectorAll('[role="alertdialog"] button')]
        .find((node) => node.textContent.trim() === "删除")
        .click(),
    );
    await editorClosed();
    await noGuard();
    expect(
      !repositories.list("calendar_events").some((item) => item.id === "flow-delete"),
      "successful delete removes actual record",
    );
    expect((await guardCount()) === 0, "successful delete bypasses unsaved guard");
    checks.push(
      "Copying is dirty even before further edits. A failed save preserves the draft and database; successful retry and confirmed deletion close without an unsaved guard.",
    );

    await load(
      "/schedule?date=2028-01-31&matter=flow-a&q=" +
        encodeURIComponent("会议") +
        "&kind=event&completed=true&view=overdue",
      "[data-schedule-page]",
    );
    await enableKeyboard();
    await picker("schedule");
    await fieldSelector("[data-calendar-year]", "2029");
    for (const width of [1280, 1024, 430])
      await capture(
        width,
        980,
        "schedule-month-picker-" + width + ".png",
        '[data-calendar-month-popover="schedule"]',
      );
    await click('[data-calendar-pick-month="2"]');
    await selectedDate("schedule", "2029-02-28");
    const filterState = await page(() =>
      Object.fromEntries(new URLSearchParams(location.hash.split("?")[1])),
    );
    expect(
      filterState.matter === "flow-a" &&
        filterState.q === "会议" &&
        filterState.kind === "event" &&
        filterState.completed === "true" &&
        !filterState.view,
      "schedule month jump preserves filters and clears range view: " + JSON.stringify(filterState),
    );
    await reload("[data-schedule-page]");
    await selectedDate("schedule", "2029-02-28");
    await picker("schedule");
    await fieldSelector("[data-calendar-year]", "2030");
    await key("Enter");
    await selectedDate("schedule", "2030-02-28");
    await picker("schedule");
    await fieldSelector("[data-calendar-year]", "2040");
    await click('[data-calendar-year-step="next"]');
    expect(
      (await fieldValueSelector("[data-calendar-year]")) === "2041",
      "year arrow edits draft only",
    );
    await selectedDate("schedule", "2030-02-28");
    await key("Escape");
    await waitFor(
      () => !document.querySelector("[data-calendar-month-popover]"),
      [],
      "escape closes month chooser",
    );
    await selectedDate("schedule", "2030-02-28");
    checks.push(
      "Schedule month selection jumps across years, clamps January 31 to February 28, preserves matter/search/kind/completed, clears view, and survives real file/hash reload. Enter commits; year arrows and Escape only edit/cancel the draft.",
    );

    await load("/", "[data-home-calendar]");
    await enableKeyboard();
    await picker("home");
    await fieldSelector("[data-calendar-year]", "2028");
    for (const width of [1280, 1024, 430])
      await capture(
        width,
        1060,
        "home-month-picker-" + width + ".png",
        '[data-calendar-month-popover="home"]',
      );
    await click('[data-calendar-pick-month="1"]');
    await waitFor(
      () => Boolean(document.querySelector('[data-home-calendar-date="2028-01-31"]')),
      [],
      "home January available",
    );
    await click('[data-home-calendar-date="2028-01-31"]');
    await selectedDate("home", "2028-01-31");
    await picker("home");
    await fieldSelector("[data-calendar-year]", "2028");
    await click('[data-calendar-pick-month="2"]');
    await selectedDate("home", "2028-02-29");
    await picker("home");
    await fieldSelector("[data-calendar-year]", "2029");
    await click('[data-calendar-pick-month="2"]');
    await selectedDate("home", "2029-02-28");
    await picker("home");
    await fieldSelector("[data-calendar-year]", "2033");
    await key("Escape");
    await waitFor(
      () => !document.querySelector("[data-calendar-month-popover]"),
      [],
      "home month escape closes",
    );
    await selectedDate("home", "2029-02-28");
    for (const scope of ["home", "schedule"]) {
      if (scope === "schedule") await load("/schedule?date=2029-02-28", "[data-schedule-page]");
      await picker(scope);
      for (const invalid of ["0", "10000", "abcd", ""]) {
        await fieldSelector("[data-calendar-year]", invalid);
        expect(
          await page(
            () =>
              document.querySelector("[data-calendar-year]").getAttribute("aria-invalid") ===
                "true" &&
              [...document.querySelectorAll("[data-calendar-pick-month]")].length === 12 &&
              [...document.querySelectorAll("[data-calendar-pick-month]")].every(
                (node) => node.disabled,
              ),
          ),
          scope + " rejects invalid year " + invalid,
        );
      }
      await fieldSelector("[data-calendar-year]", "1");
      expect(
        await page(() => document.querySelector('[data-calendar-year-step="previous"]').disabled),
        "previous year disabled at year one",
      );
      await click('[data-calendar-pick-month="1"]');
      await selectedDate(scope, "0001-01-28");
      await picker(scope);
      await fieldSelector("[data-calendar-year]", "9999");
      expect(
        await page(() => document.querySelector('[data-calendar-year-step="next"]').disabled),
        "next year disabled at 9999",
      );
      await click('[data-calendar-pick-month="12"]');
      await selectedDate(scope, "9999-12-28");
      const nextSelector =
        scope === "home" ? '[aria-label="首页日历下一月"]' : '[data-schedule-month="next"]';
      expect(
        await page((selector) => document.querySelector(selector)?.disabled === true, nextSelector),
        scope + " next month is disabled at maximum calendar month",
      );
    }
    checks.push(
      "Home month selection preserves the selected day and clamps leap/non-leap February. Both pickers reject invalid years, support 0001 and 9999, disable boundary navigation, and leave selection unchanged on Escape.",
    );

    expect(errors.length === 0, "unexpected renderer errors: " + JSON.stringify(errors));
    expect(
      httpErrors.length === 1 && httpErrors.every((item) => item.expected),
      "HTTP failures only include the single injected save failure: " + JSON.stringify(httpErrors),
    );
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          passed: true,
          checkedAt: new Date().toISOString(),
          checks,
          screenshots,
          errors,
          httpErrors,
          writes: writes.map(({ record, ...item }) => ({ ...item, title: record?.title })),
        },
        null,
        2,
      ),
    );
    console.log(
      "SCHEDULE_ENTRY_FLOW_UI_PASS=1 CHECKS=" +
        checks.length +
        " SCREENSHOTS=" +
        screenshots.length,
    );
  } catch (error) {
    if (window && !window.isDestroyed()) {
      try {
        fs.writeFileSync(
          path.join(evidenceDir, "schedule-entry-flow-failure.png"),
          (await window.webContents.capturePage()).toPNG(),
        );
      } catch {}
    }
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          passed: false,
          checkedAt: new Date().toISOString(),
          checks,
          screenshots,
          errors,
          httpErrors,
          error: String(error?.stack || error),
        },
        null,
        2,
      ),
    );
    console.error(error?.stack || error);
    process.exitCode = 1;
  } finally {
    if (window && !window.isDestroyed()) window.destroy();
    if (server) await server.close();
    if (db) db.close();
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
  async function waitFor(fn, args, label, timeout = 14000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await page(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    const state = await page(() => ({
      hash: location.hash,
      width: innerWidth,
      text: document.body.innerText.slice(0, 4500),
      fields: [
        ...document.querySelectorAll("[data-calendar-event-field], [data-calendar-year]"),
      ].map((input) => ({
        field: input.getAttribute("data-calendar-event-field") || "year",
        value: input.value,
      })),
    }));
    throw new Error("Timed out: " + label + " " + JSON.stringify(state));
  }
  async function settled() {
    await page(
      () =>
        new Promise((resolve) => {
          const timer = setTimeout(resolve, 120);
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              clearTimeout(timer);
              resolve();
            }),
          );
        }),
    );
  }
  async function load(route, selector) {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: {
        apiBaseUrl: server.url,
        apiToken: token,
        scheduleFlowVerification: "keep-api-context",
      },
      hash: route,
    });
    await reload(selector);
  }
  async function reload(selector) {
    const before = await page(() => performance.timeOrigin);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Reload exceeded 15 seconds")), 15000);
      const loaded = () => finish();
      const failed = (_event, code, message) => finish(new Error("Load " + code + ": " + message));
      function finish(error) {
        clearTimeout(timer);
        window.webContents.removeListener("did-finish-load", loaded);
        window.webContents.removeListener("did-fail-load", failed);
        if (error) reject(error);
        else resolve();
      }
      window.webContents.once("did-finish-load", loaded);
      window.webContents.once("did-fail-load", failed);
      window.webContents.reload();
    });
    await waitFor(
      (before, selector) =>
        performance.timeOrigin !== before && Boolean(document.querySelector(selector)),
      [before, selector],
      "real file/hash reload",
    );
    expect(
      await page(
        () =>
          location.protocol === "file:" &&
          new URLSearchParams(location.search).get("scheduleFlowVerification") ===
            "keep-api-context",
      ),
      "file reload preserves API context",
    );
    await installGuardObserver();
  }
  async function navigate(route, selector) {
    await page((route) => {
      location.hash = route;
    }, route);
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "navigation " + route,
    );
    const matter = new URLSearchParams(route.split("?")[1]).get("matter");
    if (route.startsWith("/schedule") && matter) {
      await waitFor(
        (matter) => document.querySelector("[data-schedule-matter-filter]")?.value === matter,
        [matter],
        "new matter filter rendered",
      );
    }
    await settled();
  }
  async function click(selector) {
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "click " + selector,
    );
    await page((selector) => {
      const element = document.querySelector(selector);
      if (element.disabled) throw new Error("Disabled " + selector);
      element.click();
    }, selector);
    await settled();
  }
  async function field(name, value) {
    await fieldSelector('[data-calendar-event-field="' + name + '"]', value);
  }
  async function fieldSelector(selector, value) {
    await page(
      (selector, value) => {
        const input = document.querySelector(selector);
        const prototype =
          input instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : input instanceof HTMLTextAreaElement
              ? HTMLTextAreaElement.prototype
              : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      },
      selector,
      value,
    );
    await settled();
  }
  async function fieldValue(name) {
    return fieldValueSelector('[data-calendar-event-field="' + name + '"]');
  }
  async function fieldValueSelector(selector) {
    return page((selector) => document.querySelector(selector)?.value, selector);
  }
  async function waitEditor() {
    await waitFor(
      () =>
        Boolean(document.querySelector("[data-calendar-event-editor]")) &&
        !document.querySelector('[data-calendar-event-field="matter"]')?.disabled,
      [],
      "calendar editor ready",
    );
    await settled();
  }
  async function expectMatter(value, label) {
    await waitFor(
      (value) => document.querySelector('[data-calendar-event-field="matter"]')?.value === value,
      [value],
      label,
    );
  }
  async function editorClosed() {
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "editor closes",
    );
  }
  async function save() {
    await click("[data-calendar-event-save]");
    await editorClosed();
    await noGuard();
  }
  async function openEvent(id) {
    await navigate("/schedule?date=" + date + "&focus=" + id, "[data-calendar-event-editor]");
    await waitEditor();
    await waitFor(
      (title) => document.querySelector('[data-calendar-event-field="title"]')?.value === title,
      [repositories.list("calendar_events").find((item) => item.id === id).title],
      "exact event editor",
    );
  }
  async function closeAttempt(method) {
    if (method === "escape") {
      await key("Escape");
      return;
    }
    if (method === "overlay") {
      await new Promise((resolve) => setTimeout(resolve, 350));
      const point = await page(() => {
        const rect = document.querySelector("[data-calendar-event-editor]").getBoundingClientRect();
        if (rect.left < 80) throw new Error("No exterior area for backdrop test");
        return { x: Math.max(10, rect.left / 2), y: innerHeight / 2 };
      });
      await window.webContents.debugger.sendCommand("Input.dispatchMouseEvent", {
        type: "mousePressed",
        button: "left",
        clickCount: 1,
        ...point,
      });
      await window.webContents.debugger.sendCommand("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        button: "left",
        clickCount: 1,
        ...point,
      });
      return;
    }
    if (method === "x") {
      await click("[data-calendar-event-editor] > button");
      return;
    }
    await page(() =>
      [...document.querySelectorAll("[data-calendar-event-editor] button")]
        .find((button) => button.textContent.trim() === "取消")
        .click(),
    );
  }
  async function guard() {
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-unsaved-dialog]")),
      [],
      "unsaved guard visible",
    );
    await settled();
  }
  async function noGuard() {
    await waitFor(
      () => !document.querySelector("[data-calendar-unsaved-dialog]"),
      [],
      "no unsaved guard",
    );
  }
  async function guardAction(action) {
    await click(
      action === "continue"
        ? "[data-calendar-unsaved-continue]"
        : "[data-calendar-unsaved-discard]",
    );
  }
  async function installGuardObserver() {
    await page(() => {
      window.__flowGuardObserver?.disconnect();
      window.__flowGuardCount = 0;
      let wasOpen = false;
      window.__flowGuardObserver = new MutationObserver(() => {
        const open = !!document.querySelector("[data-calendar-unsaved-dialog]");
        if (open && !wasOpen) window.__flowGuardCount++;
        wasOpen = open;
      });
      window.__flowGuardObserver.observe(document.body, { childList: true, subtree: true });
    });
  }
  async function resetGuardCount() {
    await page(() => {
      window.__flowGuardCount = 0;
    });
  }
  async function guardCount() {
    await settled();
    return page(() => window.__flowGuardCount);
  }
  async function enableKeyboard() {
    if (!window.webContents.debugger.isAttached()) window.webContents.debugger.attach("1.3");
    window.webContents.focus();
    await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
      enabled: true,
    });
  }
  async function key(name) {
    await enableKeyboard();
    if (name === "Enter")
      await page(() =>
        document.querySelector("[data-calendar-year]")?.focus({ preventScroll: true }),
      );
    const payload =
      name === "Enter"
        ? {
            key: "Enter",
            code: "Enter",
            windowsVirtualKeyCode: 13,
            text: "\r",
            unmodifiedText: "\r",
          }
        : { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 };
    await window.webContents.debugger.sendCommand("Input.dispatchKeyEvent", {
      type: "keyDown",
      ...payload,
    });
    await window.webContents.debugger.sendCommand("Input.dispatchKeyEvent", {
      type: "keyUp",
      ...payload,
    });
    await settled();
  }
  async function picker(scope) {
    await click('[data-calendar-month-picker="' + scope + '"]');
    await waitFor(
      (scope) => Boolean(document.querySelector('[data-calendar-month-popover="' + scope + '"]')),
      [scope],
      "month picker " + scope,
    );
  }
  async function selectedDate(scope, expected) {
    await waitFor(
      (scope, expected) =>
        scope === "schedule"
          ? new URLSearchParams(location.hash.split("?")[1]).get("date") === expected
          : document
              .querySelector('[data-home-calendar-date="' + expected + '"]')
              ?.getAttribute("aria-pressed") === "true",
      [scope, expected],
      scope + " date " + expected,
    );
  }
  async function capture(width, height, filename, selector) {
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "viewport " + width);
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await page(async () => {
      const finite = document
        .getAnimations()
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));
      for (const animation of finite) {
        try {
          animation.finish();
        } catch {}
      }
      await Promise.race([
        Promise.all(finite.map((animation) => animation.finished.catch(() => undefined))),
        new Promise((resolve) => setTimeout(resolve, 1000)),
      ]);
      window.__flowShotPrevious = null;
    });
    // Hidden native windows may return the previous compositor surface until a real resize.
    // Resize after ending CSS entrance animations, then restore the exact test viewport.
    window.setContentSize(width + 8, height);
    await waitFor(
      (width) => Math.abs(innerWidth - width) <= 1,
      [width + 8],
      "force hidden-window repaint",
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 120));
    window.setContentSize(width, height);
    await waitFor(
      (width) => Math.abs(innerWidth - width) <= 1,
      [width],
      "restore screenshot viewport",
    );
    await settled();
    await waitFor(
      (selector) => {
        const node = document.querySelector(selector);
        if (!node) return false;
        const style = getComputedStyle(node),
          rect = node.getBoundingClientRect();
        const next = [rect.left, rect.top, rect.width, rect.height];
        const previous = window.__flowShotPrevious;
        window.__flowShotPrevious = next;
        let ancestorsVisible = true;
        for (let element = node; element; element = element.parentElement) {
          const item = getComputedStyle(element);
          if (Number(item.opacity) < 0.99 || item.visibility !== "visible")
            ancestorsVisible = false;
        }
        return (
          ancestorsVisible &&
          Math.abs(rect.width - parseFloat(style.width)) <= 1 &&
          previous?.every((value, index) => Math.abs(value - next[index]) < 0.5)
        );
      },
      [selector],
      "popup painted at full opacity and stable unscaled size",
      5000,
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const metrics = await page((selector) => {
      const target = document.querySelector(selector),
        box = target.getBoundingClientRect();
      const shape = (r) => ({
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
      const controls = [...target.querySelectorAll("button,input")].map((node) =>
        shape(node.getBoundingClientRect()),
      );
      const textBounds = [],
        walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim() || node.parentElement.closest(".sr-only")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects())
          if (rect.width && rect.height) textBounds.push(shape(rect));
      }
      return {
        width: innerWidth,
        height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        target: shape(box),
        opacity: getComputedStyle(target).opacity,
        computedWidth: getComputedStyle(target).width,
        controls,
        textBounds,
      };
    }, selector);
    const within = (outer, inner) =>
      inner.left >= outer.left - 1 &&
      inner.right <= outer.right + 1 &&
      inner.top >= outer.top - 1 &&
      inner.bottom <= outer.bottom + 1;
    expect(
      metrics.scrollWidth <= metrics.width + 1 &&
        within({ left: 0, right: metrics.width, top: 0, bottom: metrics.height }, metrics.target),
      "dialog/popover fits viewport " + filename + ": " + JSON.stringify(metrics),
    );
    expect(
      metrics.controls.every(
        (rect) => rect.width > 0 && rect.height > 0 && within(metrics.target, rect),
      ) && metrics.textBounds.every((rect) => within(metrics.target, rect)),
      "content fits popup " + filename + ": " + JSON.stringify(metrics),
    );
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
    screenshots.push({ filename, width, height, metrics });
  }
}
