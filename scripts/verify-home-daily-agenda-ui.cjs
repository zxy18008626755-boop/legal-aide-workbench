const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const electronPath = require("electron");
const { build } = require("esbuild");

const root = fs.realpathSync(path.resolve(__dirname, ".."));
const rendererIndex = path.join(root, "out", "renderer", "index.html");
const baseline = process.argv.includes("--baseline");

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});

async function main() {
  if (!fs.existsSync(rendererIndex)) {
    throw new Error("Missing out/renderer/index.html. Run npm run build before this verification.");
  }
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-home-daily-agenda-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const sourcePath = path.join(tempDir, "home-daily-agenda-runner.ts");
    const runnerPath = path.join(tempDir, "home-daily-agenda-runner.cjs");
    fs.writeFileSync(
      sourcePath,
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
        `projectRoot: ${JSON.stringify(root)}, tempRoot: ${JSON.stringify(createdTempPath)}, baseline: ${JSON.stringify(baseline)} });`,
      ].join("\n"),
    );
    await build({
      entryPoints: [sourcePath],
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
                if (fs.existsSync(absolutePath + extension))
                  return { path: absolutePath + extension };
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
    if (result.status !== 0)
      throw new Error(
        `Electron home daily agenda verification failed with status ${result.status}.`,
      );
  } finally {
    if (fs.existsSync(tempDir)) {
      const resolvedTarget = fs.realpathSync(tempDir);
      if (
        resolvedTarget !== createdTempPath ||
        path.dirname(resolvedTarget) !== root ||
        !path.basename(resolvedTarget).startsWith(".tmp-home-daily-agenda-ui-") ||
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
  baseline,
}) {
  const evidenceDir = path.join(
    projectRoot,
    ".superpowers",
    "sdd",
    "2026-09-15-important-event-linkage",
  );
  const reportPath = path.join(
    evidenceDir,
    baseline ? "home-daily-agenda-baseline.json" : "home-daily-agenda-ui-verification.json",
  );
  const token = "home-daily-agenda-isolated-token";
  const today = localDay(0);
  const dates = { today, three: localDay(1), empty: localDay(2), dense: localDay(3) };
  const checks = [],
    screenshots = [],
    errors = [],
    httpErrors = [],
    writes = [];
  const heldCalendarRequests = [];
  let holdCalendarRequests = false;
  const todayIds = [
    "event:daily-event-0:date",
    "event:daily-event-1:date",
    "event:daily-event-2:date",
    "event:daily-event-3:date",
    "event:daily-event-4:date",
    "event:daily-event-5:date",
    "deadline:daily-deadline:due",
    "todo:daily-followup:follow-up",
    "todo:daily-todo-0:due",
    "todo:daily-todo-1:due",
  ];
  let db, repositories, server, window;
  fs.mkdirSync(evidenceDir, { recursive: true });
  app.setPath("userData", path.join(tempRoot, "profile"));
  app.commandLine.appendSwitch("disable-gpu");
  try {
    await app.whenReady();
    db = openDatabase(path.join(tempRoot, "fixture.sqlite"));
    runMigrations(db, path.join(projectRoot, "migrations"));
    repositories = createRepositories(db);
    seed();
    server = await createApiServer(
      {
        ...repositories,
        upsert(table, record) {
          writes.push({ table, id: record.id, title: record.title, completed: record.completed });
          return repositories.upsert(table, record);
        },
      },
      new FileStore(path.join(tempRoot, "data")),
      token,
      {
        holidayCalendarService: {
          async getSnapshot(years) {
            return {
              calendars: BUILTIN_HOLIDAY_CALENDARS.filter((item) => years.includes(item.year)),
              refreshing: false,
              checkedAt: null,
              error: null,
              unavailableYears: years.filter(
                (year) => !BUILTIN_HOLIDAY_CALENDARS.some((item) => item.year === year),
              ),
            };
          },
          async refresh(years) {
            return this.getSnapshot(years);
          },
        },
        dailyMaximService: {
          async getToday() {
            return {
              date: today,
              text: "国无常强，无常弱。奉法者强则国强，奉法者弱则国弱。法不阿贵，绳不挠曲。法之所加，智者弗能辞，勇者弗敢争。",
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
      if (level >= 3 && !/Content Security Policy|favicon/i.test(message)) errors.push(message);
    });
    window.webContents.session.webRequest.onCompleted({ urls: [server.url + "/*"] }, (details) => {
      if (details.statusCode >= 400)
        httpErrors.push({ url: details.url, status: details.statusCode, method: details.method });
    });
    window.webContents.session.webRequest.onBeforeRequest(
      { urls: [server.url + "/api/resources/calendar_events"] },
      (details, callback) => {
        if (holdCalendarRequests && details.method === "GET") heldCalendarRequests.push(callback);
        else callback({});
      },
    );
    await loadHome();
    await waitFor(
      () =>
        document.querySelector("[data-home-calendar-dateplate]")?.textContent.includes("10 项安排"),
      [],
      "all ten fixture entries loaded",
    );
    checks.push(
      "Real Electron file/hash reload loads ten mixed records from an isolated migrated SQLite database.",
    );
    if (baseline) await capture(1280, 980, "home-daily-agenda-baseline-1280.png");
    expect(
      await page(() => Boolean(document.querySelector("[data-home-calendar-daily-toggle]"))),
      "Ten daily entries must expose an inline expand/collapse toggle; the current homepage omits it.",
    );
    await assertRows(todayIds.slice(0, 3), false, 10, "initial daily disclosure");
    const initialLocation = await page(() => location.href);
    await focus("[data-home-calendar-daily-toggle]");
    await key("Enter");
    await assertRows(todayIds, true, 10, "keyboard expands all ten mixed records");
    await key("Enter");
    await assertRows(todayIds.slice(0, 3), false, 10, "keyboard collapses back to three");
    expect(
      await page(() => document.activeElement?.hasAttribute("data-home-calendar-daily-toggle")),
      "collapse must keep keyboard focus on its disclosure button",
    );
    expect(
      (await page(() => location.href)) === initialLocation,
      "inline disclosure must preserve the current file/hash location and API settings",
    );
    checks.push(
      "The native disclosure button exposes aria-expanded and a live aria-controls target, expands exactly ten distinct records, then collapses to three while retaining keyboard focus and the current URL.",
    );

    await click("[data-home-calendar-daily-toggle]");
    await selectDate(today);
    await assertRows(todayIds, true, 10, "reselecting the same date preserves expansion");
    await click('[data-home-calendar-event="daily-event-3"]');
    await waitEditor("向委托人说明举证安排", "daily-matter-b");
    await key("Escape");
    await editorClosed();
    await assertRows(todayIds, true, 10, "closing the fourth event retains the expanded list");
    await click('[data-home-calendar-event="daily-event-3"]');
    await waitEditor("向委托人说明举证安排", "daily-matter-b");
    const updatedTitle = "向委托人说明举证安排（已核对）";
    await field('[data-calendar-event-field="title"]', updatedTitle);
    holdCalendarRequests = true;
    await click("[data-calendar-event-save]");
    await editorClosed();
    const refreshStarted = Date.now();
    while (!heldCalendarRequests.length && Date.now() - refreshStarted < 12000)
      await new Promise((resolve) => setTimeout(resolve, 70));
    expect(
      heldCalendarRequests.length > 0,
      "saving the event must trigger the real calendar query refresh",
    );
    await assertRows(todayIds, true, 10, "same-date expansion survives an in-flight event refresh");
    expect(
      repositories.list("calendar_events").find((entry) => entry.id === "daily-event-3")?.title ===
        updatedTitle,
      "the fourth event edit must persist in the isolated database",
    );
    holdCalendarRequests = false;
    for (const release of heldCalendarRequests.splice(0)) release({});
    await waitFor(
      (title) =>
        document
          .querySelector('[data-home-calendar-event="daily-event-3"]')
          ?.textContent.includes(title),
      [updatedTitle],
      "saved fourth event appears after asynchronous refresh",
    );
    await assertRows(todayIds, true, 10, "same-date expansion survives refreshed event data");
    checks.push(
      "The fourth appointment opens its own editor with the correct associated case. Closing, saving, an intentionally delayed real query refresh, and the refreshed title all preserve same-date expansion.",
    );

    for (const target of [
      {
        entry: "todo:daily-todo-0:due",
        route: "/todos",
        id: "daily-todo-0",
        title: "核对合同证据目录",
        matter: "星河建设工程合同纠纷",
      },
      {
        entry: "deadline:daily-deadline:due",
        route: "/deadlines",
        id: "daily-deadline",
        title: "核对债权申报材料",
        matter: "清禾公司破产案",
      },
    ]) {
      const selector = '[data-home-calendar-entry="' + target.entry + '"]';
      const destination = await page((selector) => {
        const node = document.querySelector(selector);
        const url = new URL(node.href);
        return {
          tag: node.tagName,
          protocol: url.protocol,
          pathname: url.pathname,
          search: url.search,
          hash: url.hash,
        };
      }, selector);
      const parameters = new URLSearchParams(destination.hash.split("?")[1]);
      expect(
        destination.tag === "A" &&
          destination.protocol === "file:" &&
          destination.pathname.endsWith("/index.html") &&
          destination.search === new URL(initialLocation).search &&
          destination.hash.startsWith("#" + target.route + "?") &&
          parameters.get("focus") === target.id,
        "expanded record Link must preserve file URL, API context and exact record focus: " +
          JSON.stringify(destination),
      );
      await click(selector);
      await waitFor(
        (target) =>
          location.hash.startsWith("#" + target.route) &&
          [...document.querySelectorAll('[role="dialog"]')].some(
            (dialog) =>
              [...dialog.querySelectorAll("input,textarea")].some(
                (input) => input.value === target.title,
              ) &&
              [...dialog.querySelectorAll('[role="combobox"]')].some((node) =>
                node.textContent.includes(target.matter),
              ),
          ),
        [target],
        "linked record opens with correct case " + target.id,
      );
      await key("Escape");
      await waitFor(() => !document.querySelector('[role="dialog"]'), [], "linked editor closes");
      await loadHome();
      await assertRows(todayIds.slice(0, 3), false, 10, "return to homepage");
      await click("[data-home-calendar-daily-toggle]");
    }
    checks.push(
      "Expanded todo and deadline rows remain real links. Each opens the exact record and associated case while retaining file/hash routing and the API connection settings.",
    );

    await selectDate(dates.three);
    await assertRows(
      ["event:three-event-0:date", "event:three-event-1:date", "event:three-event-2:date"],
      false,
      3,
      "three entries need no disclosure",
    );
    await selectDate(today);
    await assertRows(
      todayIds.slice(0, 3),
      false,
      10,
      "returning to a previously expanded date resets it",
    );
    await selectDate(dates.empty);
    await assertRows([], false, 0, "an empty date has neither records nor disclosure");
    expect(
      await page(() =>
        document.querySelector("[data-home-calendar]")?.textContent.includes("这一天，留待安排。"),
      ),
      "empty date keeps its meaningful empty state",
    );
    await selectDate(dates.dense);
    await assertRows(
      ["event:dense-event-0:date", "event:dense-event-1:date", "event:dense-event-2:date"],
      false,
      4,
      "another dense date starts collapsed",
    );
    await click("[data-home-calendar-daily-toggle]");
    await assertRows(
      [
        "event:dense-event-0:date",
        "event:dense-event-1:date",
        "event:dense-event-2:date",
        "event:dense-event-3:date",
      ],
      true,
      4,
      "the other dense date expands independently",
    );
    await click('[data-home-calendar-event="dense-event-3"]');
    await waitEditor("庭前准备会议 4", "daily-matter-a");
    await click('[data-calendar-event-field="completed"]');
    await click("[data-calendar-event-save]");
    await editorClosed();
    await assertRows(
      ["event:dense-event-0:date", "event:dense-event-1:date", "event:dense-event-2:date"],
      false,
      3,
      "refresh shrinking four unfinished entries to three removes disclosure",
    );
    checks.push(
      "Dates with three or zero entries show no toggle. Switching dates resets expansion, and completing the fourth record removes the toggle when the live list shrinks to three.",
    );

    await selectDate(today);
    for (const direction of ["下一月", "上一月"]) {
      await click("[data-home-calendar-daily-toggle]");
      await click('[aria-label="首页日历' + direction + '"]');
      await waitFor(
        (today) =>
          document
            .querySelector('[data-home-calendar-date][aria-pressed="true"]')
            ?.getAttribute("data-home-calendar-date") !== today,
        [today],
        "month navigation changes selected date",
      );
      await click("[data-home-calendar] button", "今天");
      await assertRows(
        todayIds.slice(0, 3),
        false,
        10,
        "today after " + direction + " starts collapsed",
      );
    }
    await click("[data-home-calendar-daily-toggle]");
    await click('[data-calendar-month-picker="home"]');
    const otherMonth = Number(today.slice(5, 7)) === 12 ? 11 : Number(today.slice(5, 7)) + 1;
    await click('[data-calendar-pick-month="' + otherMonth + '"]');
    await waitFor(
      (today) =>
        document
          .querySelector('[data-home-calendar-date][aria-pressed="true"]')
          ?.getAttribute("data-home-calendar-date") !== today,
      [today],
      "month picker changes date",
    );
    await click("[data-home-calendar] button", "今天");
    await assertRows(todayIds.slice(0, 3), false, 10, "today after month picker starts collapsed");
    checks.push(
      "Both month arrows, the month picker and returning to today reset expansion when the selected date changes; reselecting the same date keeps it open.",
    );

    for (const [width, height] of [
      [1280, 980],
      [1024, 980],
      [430, 932],
    ]) {
      if (width === 430)
        await capture(width, height, "home-daily-agenda-calendar-430.png", "calendar");
      const collapsed = await capture(
        width,
        height,
        "home-daily-agenda-collapsed-" + width + ".png",
        width < 1024 ? "agenda" : "page",
      );
      await click("[data-home-calendar-daily-toggle]");
      await assertRows(todayIds, true, 10, "responsive expansion " + width);
      const expanded = await capture(
        width,
        height,
        "home-daily-agenda-expanded-" + width + ".png",
        width < 1024 ? "agenda" : "page",
      );
      expect(
        expanded.list.scrollHeight > expanded.list.clientHeight + 2 &&
          /auto|scroll/.test(expanded.list.overflowY),
        "ten entries must scroll inside the daily list at " +
          width +
          ": " +
          JSON.stringify(expanded.list),
      );
      expect(
        !expanded.toggleInsideList && expanded.toggle.top >= expanded.list.bottom - 1,
        "the disclosure must stay below and outside the scrolling list at " + width,
      );
      if (width >= 1024) {
        expect(
          Math.abs(expanded.calendar.height - collapsed.calendar.height) <= 2 &&
            Math.abs(expanded.dateplate.height - collapsed.dateplate.height) <= 2,
          "expansion must preserve desktop calendar proportions at " +
            width +
            ": " +
            JSON.stringify({ collapsed, expanded }),
        );
      } else {
        expect(
          expanded.list.clientHeight <= 321,
          "mobile daily list is capped at 20rem instead of lengthening with all records",
        );
      }
      await focus('[data-home-calendar-entry="todo:daily-todo-1:due"]');
      expect(
        await page(() => {
          const list = document.querySelector("[data-home-calendar-daily-list]"),
            last = list.lastElementChild;
          const outer = list.getBoundingClientRect(),
            inner = last.getBoundingClientRect();
          return (
            document.activeElement === last &&
            list.scrollTop > 0 &&
            inner.top >= outer.top - 1 &&
            inner.bottom <= outer.bottom + 1
          );
        }),
        "keyboard focus must scroll the final record into the list viewport at " + width,
      );
      if (width === 430)
        await capture(width, height, "home-daily-agenda-expanded-last-430.png", "agenda", true);
      await focus("[data-home-calendar-daily-toggle]");
      await key("Space");
      await assertRows(todayIds.slice(0, 3), false, 10, "Space collapses at " + width);
      expect(
        await page(() => document.activeElement?.hasAttribute("data-home-calendar-daily-toggle")),
        "responsive collapse retains focus at " + width,
      );
    }
    checks.push(
      "At 1280, 1024 and 430 CSS pixels the long maxim stays inside its dateplate and the page has no horizontal overflow. Desktop calendar height stays unchanged, mobile expansion is capped at 320px, and keyboard focus reveals the final record before collapsing with Space.",
    );
    expect(
      writes.length === 2 &&
        writes.every((write) => write.table === "calendar_events") &&
        writes.some((write) => write.id === "daily-event-3" && write.title === updatedTitle) &&
        writes.some((write) => write.id === "dense-event-3" && write.completed === true),
      "only the two deliberate event edits reach the fixture database",
    );
    expect(errors.length === 0, "unexpected renderer errors: " + JSON.stringify(errors));
    expect(httpErrors.length === 0, "unexpected HTTP failures: " + JSON.stringify(httpErrors));
    report(true);
    console.log(
      "HOME_DAILY_AGENDA_UI_PASS=1 CHECKS=" + checks.length + " SCREENSHOTS=" + screenshots.length,
    );
  } catch (error) {
    if (window && !window.isDestroyed()) {
      try {
        fs.writeFileSync(
          path.join(
            evidenceDir,
            baseline ? "home-daily-agenda-baseline-failure.png" : "home-daily-agenda-failure.png",
          ),
          (await window.webContents.capturePage()).toPNG(),
        );
      } catch {}
    }
    report(false, error);
    console.error(error?.stack || error);
    process.exitCode = 1;
  } finally {
    holdCalendarRequests = false;
    for (const release of heldCalendarRequests.splice(0)) release({});
    if (window && !window.isDestroyed()) window.destroy();
    if (server) await server.close();
    if (db) db.close();
    app.exit(process.exitCode || 0);
  }

  function report(passed, error) {
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          passed,
          baseline,
          checkedAt: new Date().toISOString(),
          dates,
          checks,
          screenshots,
          errors,
          httpErrors,
          writes,
          error: error ? String(error.stack || error) : undefined,
        },
        null,
        2,
      ),
    );
  }
  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }
  function localDay(offset) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  }
  function seed() {
    repositories.upsert("matters", {
      id: "daily-matter-a",
      name: "星河建设工程合同纠纷",
      type: "民事案件",
      status: "进行中",
      stage: "",
      start_date: null,
    });
    repositories.upsert("matters", {
      id: "daily-matter-b",
      name: "清禾公司破产案",
      type: "破产",
      status: "进行中",
      stage: "",
      start_date: null,
    });
    const titles = [
      "建设工程案件开庭",
      "债权人会议材料核对",
      "证据交换会议",
      "向委托人说明举证安排",
      "核对鉴定机构补充材料清单及原件提交范围",
      "破产案件财产调查工作会议",
    ];
    for (const [index, title] of titles.entries())
      repositories.upsert("calendar_events", {
        id: "daily-event-" + index,
        title,
        matter_id: index % 2 ? "daily-matter-b" : "daily-matter-a",
        event_date: today,
        event_time: String(index + 8).padStart(2, "0") + ":30",
        category: index === 0 ? "开庭" : "会议",
        location: index === 0 ? "市中级人民法院第二审判庭" : "第一会议室",
        notes: "携带原件及证据目录。",
        important: index < 2,
        completed: false,
      });
    for (let index = 0; index < 2; index++)
      repositories.upsert("todos", {
        id: "daily-todo-" + index,
        matter_id: "daily-matter-a",
        title: index ? "整理原始凭证及完整往来函件" : "核对合同证据目录",
        due_date: today,
        priority: "中",
        status: "待处理",
        responsible: "陈律师",
      });
    repositories.upsert("todos", {
      id: "daily-followup",
      matter_id: "daily-matter-a",
      title: "跟进鉴定材料送达",
      due_date: null,
      priority: "高",
      status: "阻塞中",
      next_follow_up_at: today,
      next_action: "联系鉴定机构",
      responsible: "陈律师",
    });
    repositories.upsert("deadlines", {
      id: "daily-deadline",
      matter_id: "daily-matter-b",
      matter_text: "核对债权申报材料",
      due_date: today,
      start_date: localDay(-10),
      status: "待处理",
      risk: "高",
      confirmed: true,
      responsible: "林律师",
    });
    for (const [date, count, prefix] of [
      [dates.three, 3, "three"],
      [dates.dense, 4, "dense"],
    ]) {
      for (let index = 0; index < count; index++)
        repositories.upsert("calendar_events", {
          id: prefix + "-event-" + index,
          title: "庭前准备会议 " + (index + 1),
          matter_id: "daily-matter-a",
          event_date: date,
          event_time: "09:30",
          category: "会议",
          location: "第二会议室",
          notes: "",
          important: true,
          completed: false,
        });
    }
  }
  async function page(fn, ...args) {
    return window.webContents.executeJavaScript(
      "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")",
    );
  }
  async function waitFor(fn, args, label, timeout = 12000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await page(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    throw new Error(
      "Timed out: " +
        label +
        " " +
        JSON.stringify(
          await page(() => ({ hash: location.hash, text: document.body.innerText.slice(0, 5000) })),
        ),
    );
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
  async function click(selector, text) {
    await waitFor(
      (selector, text) =>
        [...document.querySelectorAll(selector)].some(
          (node) => text === undefined || node.textContent.trim() === text,
        ),
      [selector, text],
      "click " + selector,
    );
    await page(
      (selector, text) => {
        const node = [...document.querySelectorAll(selector)].find(
          (item) => text === undefined || item.textContent.trim() === text,
        );
        if (node.disabled) throw new Error("Disabled " + selector);
        node.click();
      },
      selector,
      text,
    );
    await settled();
  }
  async function focus(selector) {
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "focus " + selector,
    );
    await page((selector) => document.querySelector(selector).focus(), selector);
    await settled();
  }
  async function key(keyCode) {
    window.webContents.sendInputEvent({ type: "keyDown", keyCode });
    window.webContents.sendInputEvent({ type: "keyUp", keyCode });
    await settled();
  }
  async function field(selector, value) {
    await page(
      (selector, value) => {
        const node = document.querySelector(selector);
        const prototype =
          node instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : node instanceof HTMLTextAreaElement
              ? HTMLTextAreaElement.prototype
              : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, value);
        node.dispatchEvent(new Event("input", { bubbles: true }));
        node.dispatchEvent(new Event("change", { bubbles: true }));
      },
      selector,
      value,
    );
    await settled();
  }
  async function selectDate(date) {
    await click('[data-home-calendar-date="' + date + '"]');
    await waitFor(
      (date) =>
        document
          .querySelector('[data-home-calendar-date][aria-pressed="true"]')
          ?.getAttribute("data-home-calendar-date") === date,
      [date],
      "selected date " + date,
    );
  }
  async function waitEditor(title, matter) {
    await waitFor(
      (title, matter) =>
        Boolean(document.querySelector("[data-calendar-event-editor]")) &&
        document.querySelector('[data-calendar-event-field="title"]')?.value === title &&
        document.querySelector('[data-calendar-event-field="matter"]')?.value === matter &&
        !document.querySelector('[data-calendar-event-field="matter"]')?.disabled,
      [title, matter],
      "exact calendar editor " + title,
    );
    await settled();
  }
  async function editorClosed() {
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "calendar editor closes",
    );
    await settled();
  }
  async function assertRows(ids, expanded, total, label) {
    await waitFor(
      (ids, expanded, total) => {
        const list = document.querySelector("[data-home-calendar-daily-list]");
        const toggle = document.querySelector("[data-home-calendar-daily-toggle]");
        const actual = [
          ...document.querySelectorAll(
            "[data-home-calendar-daily-list] [data-home-calendar-entry]",
          ),
        ].map((node) => node.getAttribute("data-home-calendar-entry"));
        return (
          JSON.stringify(actual) === JSON.stringify(ids) &&
          new Set(actual).size === actual.length &&
          document
            .querySelector("[data-home-calendar-dateplate]")
            ?.textContent.includes(total + " 项安排") &&
          (total <= 3
            ? !toggle
            : toggle?.tagName === "BUTTON" &&
              toggle.getAttribute("aria-expanded") === String(expanded) &&
              toggle.getAttribute("aria-controls") === list?.id &&
              document.getElementById(toggle.getAttribute("aria-controls")) === list)
        );
      },
      [ids, expanded, total],
      label,
    );
    await settled();
  }
  async function loadHome() {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: {
        apiBaseUrl: server.url,
        apiToken: token,
        dailyAgendaVerification: "keep-api-context",
      },
      hash: "/",
    });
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
      (before) =>
        performance.timeOrigin !== before &&
        Boolean(document.querySelector("[data-home-calendar]")) &&
        !document.querySelector('[data-home-calendar] [aria-busy="true"]') &&
        !document.querySelector('[data-home-calendar] [role="alert"]'),
      [before],
      "real file/hash reload",
    );
    expect(
      await page(
        () =>
          location.protocol === "file:" &&
          location.hash === "#/" &&
          new URLSearchParams(location.search).get("dailyAgendaVerification") ===
            "keep-api-context",
      ),
      "file/hash reload preserves API context",
    );
    await settled();
  }
  async function capture(width, height, filename, focusArea = "page", retainListScroll = false) {
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "viewport " + width);
    await page(
      (focusArea, retainListScroll) => {
        for (const animation of document.getAnimations()) {
          if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) {
            try {
              animation.finish();
            } catch {}
          }
        }
        window.scrollTo({ top: 0, behavior: "instant" });
        const list = document.querySelector("[data-home-calendar-daily-list]");
        if (list && !retainListScroll) list.scrollTop = 0;
        const target =
          focusArea === "agenda"
            ? list?.parentElement?.parentElement
            : focusArea === "calendar"
              ? document.querySelector("[data-home-calendar-date]")?.closest(".min-w-0")
              : document.querySelector("[data-home-calendar]");
        target?.scrollIntoView({
          block: focusArea === "page" ? "start" : "center",
          behavior: "instant",
        });
      },
      focusArea,
      retainListScroll,
    );
    await settled();
    window.setContentSize(width + 8, height);
    await waitFor(
      (width) => Math.abs(innerWidth - width) <= 1,
      [width + 8],
      "force hidden-window repaint",
    );
    await settled();
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "restore viewport");
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 200));
    const metrics = await page(() => {
      const shape = (node) => {
        if (!node) return null;
        const rect = node.getBoundingClientRect(),
          style = getComputedStyle(node);
        return {
          left: rect.left,
          top: rect.top,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
          clientHeight: node.clientHeight,
          scrollHeight: node.scrollHeight,
          scrollWidth: node.scrollWidth,
          overflowY: style.overflowY,
        };
      };
      const calendar = document.querySelector("[data-home-calendar]");
      const list = document.querySelector("[data-home-calendar-daily-list]");
      const toggle = document.querySelector("[data-home-calendar-daily-toggle]");
      return {
        width: innerWidth,
        height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        calendar: shape(calendar),
        dateplate: shape(document.querySelector("[data-home-calendar-dateplate]")),
        maxim: shape(document.querySelector("[data-home-calendar-maxim]")),
        list: shape(list),
        toggle: shape(toggle),
        toggleInsideList: Boolean(list?.contains(toggle)),
        days: document.querySelectorAll("[data-home-calendar-date]").length,
      };
    });
    expect(
      metrics.scrollWidth <= width + 1 &&
        metrics.calendar.left >= -1 &&
        metrics.calendar.right <= width + 1 &&
        metrics.days === 42,
      "home calendar must fit viewport " + filename + ": " + JSON.stringify(metrics),
    );
    expect(
      metrics.maxim.left >= metrics.dateplate.left - 1 &&
        metrics.maxim.right <= metrics.dateplate.right + 1 &&
        metrics.maxim.top >= metrics.dateplate.top - 1 &&
        metrics.maxim.bottom <= metrics.dateplate.bottom + 1 &&
        metrics.maxim.scrollWidth <= metrics.maxim.width + 1,
      "long maxim stays inside its dateplate " + filename + ": " + JSON.stringify(metrics),
    );
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
    screenshots.push({ filename, width, height, metrics });
    return metrics;
  }
}
