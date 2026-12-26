const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const electronPath = require("electron");
const { build } = require("esbuild");

const root = fs.realpathSync(path.resolve(__dirname, ".."));
const rendererIndex = path.join(root, "out", "renderer", "index.html");
const temporaryEvidence = process.argv.includes("--temporary-evidence");

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});

async function main() {
  if (!fs.existsSync(rendererIndex)) {
    throw new Error("Missing out/renderer/index.html. Run npm run build before this verification.");
  }

  // Both the fixture database and Electron profile belong exclusively to this run.
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-schedule-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "schedule-ui-runner.ts");
    const runnerPath = path.join(tempDir, "schedule-ui-runner.cjs");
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
        `(${runInElectron.toString()})({ fs, path, app, BrowserWindow, openDatabase,`,
        "runMigrations, createRepositories, createApiServer, FileStore,",
        `projectRoot: ${JSON.stringify(root)}, tempRoot: ${JSON.stringify(createdTempPath)}, temporaryEvidence: ${temporaryEvidence} });`,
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
      timeout: 180000,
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
        !path.basename(resolvedTarget).startsWith(".tmp-schedule-ui-") ||
        fs.lstatSync(tempDir).isSymbolicLink()
      ) {
        throw new Error(`Refusing to remove an unexpected temporary path: ${tempDir}`);
      }
      fs.rmSync(resolvedTarget, { recursive: true, force: true });
    }
  }
}

// This function is bundled with the actual repositories and API, then run by Electron.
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
  projectRoot,
  tempRoot,
  temporaryEvidence,
}) {
  const apiToken = "schedule-ui-fixture-token";
  const dbPath = path.join(tempRoot, "schedule.sqlite");
  const dataRoot = path.join(tempRoot, "data");
  const evidenceDir = temporaryEvidence
    ? path.join(tempRoot, "evidence")
    : path.join(projectRoot, ".superpowers", "sdd", "2026-09-11-work-schedule");
  let db;
  let apiServer;
  let window;
  let initialOuterSearch = "";
  const pageErrors = [];
  const checks = [];
  const profilePath = path.join(tempRoot, "electron-profile");
  fs.mkdirSync(profilePath, { recursive: true });
  app.setPath("userData", profilePath);
  app.commandLine.appendSwitch("disable-gpu");

  const dates = {
    today: localDay(0),
    tomorrow: localDay(1),
    overdue: localDay(-40),
  };
  const fixture = {
    matterA: "schedule-ui-matter-a",
    matterB: "schedule-ui-matter-b",
    todo: "schedule-ui-today-todo",
    deadline: "schedule-ui-today-deadline",
    followUp: "schedule-ui-follow-up",
    tomorrow: "schedule-ui-tomorrow",
    overdue: "schedule-ui-overdue",
    completed: "schedule-ui-completed",
    undated: "schedule-ui-undated",
  };
  const titles = {
    todo: "整理合同证据目录",
    deadline: "核对债权申报材料",
    followUp: "跟进鉴定材料送达",
    tomorrow: "整理庭前会议清单",
    overdue: "补齐往来款对账依据",
    completed: "完成送达地址确认",
    undated: "起草下一轮沟通提纲",
  };
  const key = (type, id, event = "due") => `${type}:${id}:${event}`;
  const todayKeys = [
    key("todo", fixture.todo),
    key("todo", fixture.followUp, "follow-up"),
    key("deadline", fixture.deadline),
  ];

  try {
    await app.whenReady();
    db = openDatabase(dbPath);
    runMigrations(db, path.join(projectRoot, "migrations"));
    const repositories = createRepositories(db);
    seed(repositories);
    const fixtureBefore = JSON.stringify({
      todos: repositories.list("todos"),
      deadlines: repositories.list("deadlines"),
    });
    apiServer = await createApiServer(repositories, new FileStore(dataRoot), apiToken, {
      diagnostics: { dbPath, dataRoot },
      dailyMaximService: {
        async getToday() {
          return {
            date: dates.today,
            text: "法不阿贵，绳不挠曲。",
            attribution: "《韩非子·有度》",
            sourceUrl: "https://zh.wikisource.org/",
            verificationStatus: "verified",
            deliveryMode: "cache",
            verifiedAt: new Date().toISOString(),
          };
        },
      },
    });
    window = new BrowserWindow({
      width: 1280,
      height: 900,
      useContentSize: true,
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        backgroundThrottling: false,
      },
    });
    window.webContents.on("console-message", (_event, level, message) => {
      if (level >= 2) pageErrors.push(message);
    });
    window.webContents.on("render-process-gone", (_event, details) => {
      pageErrors.push(`render process gone: ${details.reason}`);
    });

    await loadSchedule();
    initialOuterSearch = await inPage(() => location.search);
    await assertAgenda(todayKeys, "today combines tasks, follow-ups and deadlines");
    await assertOuterSettings();

    await click('[data-schedule-kind="todo"]');
    await assertAgenda([key("todo", fixture.todo)], "task type filter");
    await click('[data-schedule-kind="deadline"]');
    await assertAgenda([key("deadline", fixture.deadline)], "deadline type filter");
    await select("[data-schedule-matter-filter]", fixture.matterA);
    await assertAgenda([], "matter and type filters combine without unrelated entries");
    await assertEmptyState();
    await click('[data-schedule-kind="all"]');
    await assertAgenda(
      todayKeys.filter((item) => item.startsWith("todo:")),
      "matter filter",
    );
    await select("[data-schedule-matter-filter]", "");
    await click('[data-schedule-kind="follow-up"]');
    await assertAgenda([key("todo", fixture.followUp, "follow-up")], "follow-up type filter");
    await click('[data-schedule-kind="all"]');
    await enterSearch("债权申报");
    await assertAgenda([key("deadline", fixture.deadline)], "search matches the current agenda");
    await enterSearch("日程验收不存在的事项");
    await assertAgenda([], "no search matches");
    await assertEmptyState();
    await enterSearch("");
    await setCompleted(true);
    await assertAgenda(
      [...todayKeys, key("todo", fixture.completed)],
      "completed entries are opt-in",
    );
    checks.push("Live type, matter, text and completion controls filter the seeded API records.");

    await loadSchedule();
    if (!(await exists(`[data-schedule-date="${dates.tomorrow}"]`))) {
      await click('[data-schedule-month="next"]');
    }
    await click(`[data-schedule-date="${dates.tomorrow}"]`);
    await assertAgenda([key("todo", fixture.tomorrow)], "calendar date selection");
    await assertHashParams({ date: dates.tomorrow });
    await click('[data-schedule-month="today"]');
    await assertAgenda(todayKeys, "today shortcut restores the current date");
    await assertHashParams({ date: dates.today });
    checks.push(
      "The month calendar selects another day and the today shortcut restores its agenda.",
    );

    await click('[data-schedule-view="overdue"]');
    await assertAgenda(
      [key("todo", fixture.overdue)],
      "overdue entries include dates outside the displayed month",
    );
    await click('[data-schedule-kind="todo"]');
    await select("[data-schedule-matter-filter]", fixture.matterA);
    await enterSearch("对账依据");
    await setCompleted(true);
    const persistentParams = {
      date: dates.today,
      matter: fixture.matterA,
      kind: "todo",
      q: "对账依据",
      completed: "true",
      view: "overdue",
    };
    await assertHashParams(persistentParams);
    await reloadRenderer();
    await assertAgenda(
      [key("todo", fixture.overdue)],
      "filtered agenda after real Electron reload",
    );
    await assertHashParams(persistentParams);
    await assertOuterSettings();
    await waitFor(
      () => {
        const matter = document.querySelector("[data-schedule-matter-filter]");
        const search = document.querySelector("[data-schedule-search]");
        const completed = document.querySelector("[data-schedule-completed]");
        return (
          matter?.value === "schedule-ui-matter-a" &&
          search?.value === "对账依据" &&
          (completed?.checked === true || completed?.getAttribute("aria-checked") === "true") &&
          document.querySelector('[data-schedule-kind="todo"]')?.getAttribute("aria-pressed") ===
            "true"
        );
      },
      [],
      "controls restore from the hash route after reload",
    );
    checks.push(
      "A real file/hash reload preserves date, matter, kind, query, completed and view; outer API settings stay unchanged.",
    );

    await loadSchedule();
    await click('[data-schedule-view="undated"]');
    await assertAgenda([key("todo", fixture.undated)], "undated tasks remain discoverable");
    await assertHashParams({ view: "undated" });
    await click('[data-schedule-view="day"]');
    await assertAgenda(todayKeys, "return from undated to the selected day");
    checks.push("Overdue and undated views expose actionable records beyond the selected day.");

    for (const record of [
      { item: key("todo", fixture.todo), id: fixture.todo, title: titles.todo, route: "/todos" },
      {
        item: key("todo", fixture.followUp, "follow-up"),
        id: fixture.followUp,
        title: titles.followUp,
        route: "/todos",
      },
      {
        item: key("deadline", fixture.deadline),
        id: fixture.deadline,
        title: titles.deadline,
        route: "/deadlines",
      },
    ]) {
      await loadSchedule();
      await assertAgenda(todayKeys, "day agenda before record navigation");
      const selector = `[data-schedule-item="${record.item}"]`;
      const target = await inPage((itemSelector) => {
        const item = document.querySelector(itemSelector);
        const link = item?.matches("a") ? item : item?.querySelector("a");
        return link?.href ?? "";
      }, selector);
      const targetUrl = new URL(target);
      const targetRoute = new URL(targetUrl.hash.slice(1), "http://schedule.invalid");
      if (
        targetUrl.protocol !== "file:" ||
        targetRoute.pathname !== record.route ||
        targetRoute.searchParams.get("focus") !== record.id
      ) {
        throw new Error(`Schedule record did not link to its exact file/hash detail: ${target}`);
      }
      await click(selector);
      await waitFor(
        (expectedTitle, expectedRoute) => {
          const dialog = document.querySelector('[role="dialog"]');
          const fields = dialog?.querySelectorAll("input, textarea") ?? [];
          return (
            location.hash.startsWith("#" + expectedRoute) &&
            [...fields].some((field) => field.value === expectedTitle)
          );
        },
        [record.title, record.route],
        `exact detail dialog for ${record.title}`,
      );
      await assertOuterSettings();
    }
    checks.push(
      "Task, follow-up and deadline links open the exact source-record editor under file/hash routing.",
    );
    await assertFailureRecovery();
    checks.push(
      "A failed source request shows an explicit error; retry restores the agenda without changing filters.",
    );

    fs.mkdirSync(evidenceDir, { recursive: true });
    await assertHomeCalendarEvents(repositories);
    await assertUpcomingAppointments(repositories);
    await assertCalendarEditorPlanning(repositories);
    checks.push(
      "The homepage creates and edits meetings/hearings, retains highlighted dates after reload, and clears completed markers; completed events remain available for deletion in the schedule.",
    );
    await loadSchedule();
    await assertAgenda(todayKeys, "desktop screenshot agenda");
    await capture(1280, 900, "schedule-1280.png");
    await capture(430, 932, "schedule-430.png");
    await capture(430, 932, "schedule-day-agenda-430.png", true);
    await click('[data-schedule-view="undated"]');
    await assertAgenda([key("todo", fixture.undated)], "mobile undated agenda");
    await capture(430, 932, "schedule-undated-430.png");
    await click('[data-schedule-view="overdue"]');
    await assertAgenda([key("todo", fixture.overdue)], "desktop overdue agenda");
    await capture(1280, 900, "schedule-overdue-1280.png");
    checks.push(
      "1280px and 430px layouts fit the viewport; five current screenshots include the full mobile day agenda.",
    );

    const fixtureAfter = JSON.stringify({
      todos: repositories.list("todos"),
      deadlines: repositories.list("deadlines"),
    });
    if (fixtureAfter !== fixtureBefore)
      throw new Error("Read-only schedule checks unexpectedly mutated source records.");
    if (pageErrors.length) throw new Error(`Renderer errors: ${pageErrors.join(" | ")}`);
    checks.push("Reading, filtering and opening details do not mutate source records.");
    fs.writeFileSync(
      path.join(evidenceDir, "schedule-ui-results.json"),
      JSON.stringify(
        {
          passed: true,
          checkedAt: new Date().toISOString(),
          dates,
          checks,
          screenshots: [
            "schedule-1280.png",
            "schedule-430.png",
            "schedule-day-agenda-430.png",
            "schedule-undated-430.png",
            "schedule-overdue-1280.png",
            "home-calendar-1280.png",
            "home-calendar-430.png",
            "home-calendar-upcoming-1280.png",
            "home-calendar-upcoming-430.png",
            "calendar-editor-planning-1280.png",
            "calendar-editor-planning-430.png",
          ],
        },
        null,
        2,
      ) + "\n",
    );
    console.log("Schedule Electron UI verified:");
    checks.forEach((check) => console.log("- " + check));
    await cleanup(0);
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    await cleanup(1);
  }

  function localDay(offset) {
    const value = new Date();
    value.setHours(12, 0, 0, 0);
    value.setDate(value.getDate() + offset);
    return [
      value.getFullYear(),
      String(value.getMonth() + 1).padStart(2, "0"),
      String(value.getDate()).padStart(2, "0"),
    ].join("-");
  }

  function seed(repositories) {
    for (const [id, name, type] of [
      [fixture.matterA, "星河公司合同纠纷", "民事案件"],
      [fixture.matterB, "清禾公司破产案", "破产"],
    ]) {
      repositories.upsert("matters", {
        id,
        name,
        type,
        client: "日程验收示例",
        start_date: dates.overdue,
        status: "active",
      });
    }
    const todo = (id, title, due_date, extra = {}) =>
      repositories.upsert("todos", {
        id,
        matter_id: fixture.matterA,
        title,
        due_date,
        priority: "中",
        status: "待处理",
        responsible: "陈律师",
        ...extra,
      });
    todo(fixture.todo, titles.todo, dates.today, {
      priority: "高",
      next_action: "核对原件与电子目录",
    });
    todo(fixture.followUp, titles.followUp, null, {
      status: "阻塞中",
      blocker: "等待鉴定机构确认收件",
      next_follow_up_at: dates.today,
      next_action: "联系鉴定机构并记录反馈",
    });
    todo(fixture.tomorrow, titles.tomorrow, dates.tomorrow);
    todo(fixture.overdue, titles.overdue, dates.overdue, { priority: "高" });
    todo(fixture.completed, titles.completed, dates.today, {
      matter_id: fixture.matterB,
      status: "已完成",
      completed_at: dates.today + " 10:00:00",
    });
    todo(fixture.undated, titles.undated, null);
    repositories.upsert("deadlines", {
      id: fixture.deadline,
      matter_id: fixture.matterB,
      matter_text: titles.deadline,
      due_date: dates.today,
      start_date: dates.overdue,
      status: "待处理",
      risk: "高",
      confirmed: true,
      responsible: "林律师",
    });
  }

  async function inPage(fn, ...args) {
    return window.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
  }

  async function waitFor(fn, args, description, timeoutMs = 12000) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      if (await inPage(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    const snapshot = await inPage(() => ({
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      hash: location.hash,
      body: document.body.innerText.slice(0, 1800),
      agenda: document.querySelector("[data-schedule-agenda]")?.textContent,
      items: [...document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]")].map(
        (item) => item.getAttribute("data-schedule-item"),
      ),
    }));
    throw new Error(`Timed out waiting for ${description}: ${JSON.stringify(snapshot)}`);
  }

  async function loadSchedule(selectedDate = dates.today) {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: { apiBaseUrl: apiServer.url, apiToken, scheduleVerification: "preserve-outer-query" },
      hash: "/schedule?date=" + selectedDate,
    });
    // Electron may treat loadFile with only a changed hash as same-document
    // navigation. A fixture reset must create a fresh renderer/QueryClient.
    await reloadRenderer();
    await waitFor(
      () => Boolean(document.querySelector("[data-schedule-page]")),
      [],
      "schedule page entry",
    );
    await waitFor(
      () =>
        document.querySelector("[data-schedule-completed]")?.checked === false &&
        document.querySelector("[data-schedule-search]")?.value === "" &&
        document.querySelector('[data-schedule-kind="all"]')?.getAttribute("aria-pressed") ===
          "true",
      [],
      "fresh schedule filter defaults",
    );
  }

  async function exists(selector) {
    return inPage((value) => Boolean(document.querySelector(value)), selector);
  }

  async function click(selector) {
    await waitFor((value) => Boolean(document.querySelector(value)), [selector], selector);
    const clicked = await inPage((value) => {
      const node = document.querySelector(value);
      const target = node?.matches("a, button, input")
        ? node
        : (node?.querySelector("a, button, input") ?? node);
      if (!target || target.disabled) return false;
      target.click();
      return true;
    }, selector);
    if (!clicked) throw new Error(`Could not activate ${selector}`);
    if (/^\[data-schedule-(kind|view)=/.test(selector)) {
      await waitFor(
        (value) => document.querySelector(value)?.getAttribute("aria-pressed") === "true",
        [selector],
        "selected schedule control " + selector,
      );
    }
  }

  async function select(selector, value) {
    const selected = await inPage(
      (targetSelector, targetValue) => {
        const element = document.querySelector(targetSelector);
        if (!(element instanceof HTMLSelectElement)) return false;
        if (![...element.options].some((option) => option.value === targetValue)) return false;
        element.value = targetValue;
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      },
      selector,
      value,
    );
    if (!selected) throw new Error(`Could not select ${value} in ${selector}`);
    await waitFor(
      (targetValue) => {
        const route = new URL(location.hash.slice(1), "http://schedule.invalid");
        return (route.searchParams.get("matter") ?? "") === targetValue;
      },
      [value],
      "matter filter committed to the route",
    );
  }

  async function enterSearch(value) {
    const entered = await inPage((targetValue) => {
      const input = document.querySelector("[data-schedule-search]");
      if (!(input instanceof HTMLInputElement)) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(
        input,
        targetValue,
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }, value);
    if (!entered) throw new Error("Schedule search input was not available.");
    await waitFor(
      (targetValue) => {
        const route = new URL(location.hash.slice(1), "http://schedule.invalid");
        return (route.searchParams.get("q") ?? "") === targetValue;
      },
      [value],
      "search committed to the route",
    );
  }

  async function setCompleted(value) {
    await inPage((targetValue) => {
      const input = document.querySelector("[data-schedule-completed]");
      if (input?.checked !== targetValue) input?.click();
    }, value);
    await waitFor(
      (targetValue) => {
        const route = new URL(location.hash.slice(1), "http://schedule.invalid");
        return (
          document.querySelector("[data-schedule-completed]")?.checked === targetValue &&
          (route.searchParams.get("completed") === "true") === targetValue
        );
      },
      [value],
      "completed filter committed to the route",
    );
  }

  async function assertAgenda(expectedItems, description) {
    await waitFor(
      (items) => {
        const agenda = document.querySelector("[data-schedule-agenda]");
        if (!agenda) return false;
        const actual = [...agenda.querySelectorAll("[data-schedule-item]")]
          .map((item) => item.getAttribute("data-schedule-item"))
          .sort();
        return JSON.stringify(actual) === JSON.stringify([...items].sort());
      },
      [expectedItems],
      description,
    );
  }

  async function assertEmptyState() {
    await waitFor(
      () => {
        const text = document.querySelector("[data-schedule-agenda]")?.textContent ?? "";
        return /暂无|没有|未找到/.test(text);
      },
      [],
      "explicit agenda empty state",
    );
  }

  async function assertHashParams(expected) {
    await waitFor(
      (params) => {
        const route = new URL(location.hash.slice(1), "http://schedule.invalid");
        return (
          route.pathname === "/schedule" &&
          Object.entries(params).every(([name, value]) => route.searchParams.get(name) === value)
        );
      },
      [expected],
      "schedule search state " + JSON.stringify(expected),
    );
  }

  async function assertOuterSettings() {
    const settings = await inPage(() => ({
      protocol: location.protocol,
      outerSearch: location.search,
      routeParamNames: [
        ...new URL(location.hash.slice(1), "http://schedule.invalid").searchParams.keys(),
      ],
      apiBaseUrl: localStorage.getItem("legalAideApiBaseUrl"),
      apiToken: localStorage.getItem("legalAideApiToken"),
    }));
    if (
      settings.protocol !== "file:" ||
      settings.outerSearch !== initialOuterSearch ||
      settings.routeParamNames.some((name) =>
        ["apiBaseUrl", "apiToken", "scheduleVerification"].includes(name),
      ) ||
      settings.apiBaseUrl !== apiServer.url ||
      settings.apiToken !== apiToken
    ) {
      throw new Error("Schedule navigation changed outer API settings or left file routing.");
    }
  }

  async function reloadRenderer(pageSelector = "[data-schedule-page]") {
    const before = await inPage(() => performance.timeOrigin);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => done(new Error("Real Electron reload did not complete.")),
        15000,
      );
      const loaded = () => done();
      const failed = (_event, errorCode, description) =>
        done(new Error(`Reload failed: ${errorCode} ${description}`));
      function done(error) {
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
      (previousOrigin, selector) =>
        performance.timeOrigin !== previousOrigin && Boolean(document.querySelector(selector)),
      [before, pageSelector],
      "fresh document after reload",
    );
  }

  async function assertHomeCalendarEvents(repositories) {
    const eventDate = localDay(3);
    const eventTitle = "星河案庭前会议";
    const editedTitle = "星河案开庭（时间调整）";
    const markerSelector = `[data-home-calendar-date="${eventDate}"]`;
    await loadHome();
    await click(markerSelector);
    await waitFor(
      (selector) => document.querySelector(selector)?.getAttribute("aria-pressed") === "true",
      [markerSelector],
      "homepage selected date",
    );
    const initiallyMarked = await inPage(
      (selector) => document.querySelector(selector)?.getAttribute("data-home-calendar-marked"),
      markerSelector,
    );
    if (initiallyMarked === "true")
      throw new Error("Calendar-event fixture date unexpectedly already has an arrangement.");
    await click("[data-home-calendar-add]");
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-event-editor]")),
      [],
      "new calendar event editor",
    );
    const selectedEventDate = await inPage(
      () => document.querySelector('[data-calendar-event-field="date"]')?.value,
    );
    if (selectedEventDate !== eventDate)
      throw new Error("Homepage new event did not inherit the selected calendar day.");
    await setEditorField("title", eventTitle);
    await setEditorField("time", "09:30");
    await setEditorField("category", "会议");
    await setEditorField("matter", fixture.matterA);
    await setEditorField("location", "律所第二会议室");
    await setEditorField("notes", "核对证据原件并确认出席人员");
    await setEditorField("important", true);
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "saved event closes its editor",
    );
    const created = repositories
      .list("calendar_events")
      .find((event) => event.title === eventTitle);
    if (
      !created ||
      created.event_date !== eventDate ||
      created.event_time !== "09:30" ||
      created.category !== "会议" ||
      created.matter_id !== fixture.matterA ||
      created.important !== true ||
      created.location !== "律所第二会议室" ||
      created.notes !== "核对证据原件并确认出席人员"
    ) {
      throw new Error(
        "Homepage event fields were not persisted faithfully: " + JSON.stringify(created),
      );
    }
    await waitFor(
      (selector, id) =>
        document.querySelector(selector)?.getAttribute("data-home-calendar-marked") === "true" &&
        Boolean(document.querySelector(`[data-home-calendar-event="${id}"]`)),
      [markerSelector, created.id],
      "new event highlights its calendar day",
    );
    await click(`[data-home-calendar-event="${created.id}"]`);
    await waitFor(
      (title) => document.querySelector('[data-calendar-event-field="title"]')?.value === title,
      [eventTitle],
      "homepage opens the exact existing event",
    );
    await setEditorField("title", editedTitle);
    await setEditorField("time", "10:00");
    await setEditorField("category", "开庭");
    await setEditorField("location", "市中级人民法院第五法庭");
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "edited calendar event saves",
    );
    const edited = repositories.list("calendar_events").find((event) => event.id === created.id);
    if (
      edited?.title !== editedTitle ||
      edited.event_time !== "10:00" ||
      edited.category !== "开庭" ||
      edited.location !== "市中级人民法院第五法庭"
    )
      throw new Error("Edited hearing was not persisted: " + JSON.stringify(edited));

    await reloadRenderer("[data-home-calendar]");
    await waitFor(
      (selector) =>
        document.querySelector(selector)?.getAttribute("data-home-calendar-marked") === "true",
      [markerSelector],
      "event calendar highlight survives a real homepage reload",
    );
    await assertOuterSettings();
    await click(markerSelector);
    await waitFor(
      (id, title) =>
        document.querySelector(`[data-home-calendar-event="${id}"]`)?.textContent?.includes(title),
      [created.id, editedTitle],
      "saved hearing appears on its selected day after reload",
    );
    await captureHomeCalendar(1280, 900, "home-calendar-1280.png");
    await captureHomeCalendar(430, 932, "home-calendar-430.png");
    await assertGlobalSearchEvent(created.id, editedTitle, eventDate, false);

    await loadSchedule(eventDate);
    await click('[data-schedule-kind="event"]');
    await assertAgenda([key("event", created.id, "date")], "event-specific schedule type filter");
    await click(`[data-schedule-item="${key("event", created.id, "date")}"]`);
    await waitFor(
      (title) => document.querySelector('[data-calendar-event-field="title"]')?.value === title,
      [editedTitle],
      "schedule event opens the exact existing editor",
    );
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "schedule event editor closes",
    );
    await assertHashParams({ date: eventDate, kind: "event" });
    await assertOuterSettings();
    window.setContentSize(1280, 900);
    await waitFor(() => innerWidth >= 1200, [], "desktop navigation for browser history");
    await click('a[aria-label="任务"]');
    await waitFor(
      () =>
        location.hash.startsWith("#/todos") &&
        Boolean(document.querySelector("[data-task-ledger]")),
      [],
      "navigate to task ledger",
    );
    await inPage(() => history.back());
    await waitFor(
      () => Boolean(document.querySelector("[data-schedule-page]")),
      [],
      "browser back to schedule",
    );
    await assertHashParams({ date: eventDate, kind: "event" });
    await assertAgenda([key("event", created.id, "date")], "event filter after browser back");
    await inPage(() => history.forward());
    await waitFor(
      () =>
        location.hash.startsWith("#/todos") &&
        Boolean(document.querySelector("[data-task-ledger]")),
      [],
      "browser forward to task ledger",
    );
    await inPage(() => history.back());
    await waitFor(
      () => Boolean(document.querySelector("[data-schedule-page]")),
      [],
      "second browser back to schedule",
    );
    await assertHashParams({ date: eventDate, kind: "event" });
    await assertAgenda(
      [key("event", created.id, "date")],
      "event filter after browser history round trip",
    );
    await assertOuterSettings();
    checks.push(
      "Browser back and forward preserve event date and type filters after editing and cross-page navigation.",
    );

    await loadHome();
    await click(markerSelector);
    await click(`[data-home-calendar-event="${created.id}"]`);
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-event-editor]")),
      [],
      "hearing completion editor",
    );
    await setEditorField("completed", true);
    await click("[data-calendar-event-save]");
    await waitFor(
      (selector, id) =>
        !document.querySelector("[data-calendar-event-editor]") &&
        !document.querySelector(`[data-home-calendar-event="${id}"]`) &&
        document.querySelector(selector)?.getAttribute("data-home-calendar-marked") !== "true",
      [markerSelector, created.id],
      "completed event clears the homepage date highlight",
    );
    if (!repositories.list("calendar_events").find((event) => event.id === created.id)?.completed) {
      throw new Error("Completed hearing was not persisted.");
    }
    await reloadRenderer("[data-home-calendar]");
    await waitFor(
      (selector) =>
        document.querySelector(selector) &&
        document.querySelector(selector).getAttribute("data-home-calendar-marked") !== "true" &&
        !document.querySelector('[data-home-calendar] [aria-busy="true"]'),
      [markerSelector],
      "completed date remains unmarked after reload",
    );
    await loadSchedule(eventDate);
    await assertGlobalSearchEvent(created.id, editedTitle, eventDate, true);
    await loadSchedule(eventDate);
    await assertAgenda([], "completed calendar event is hidden by default");
    await setCompleted(true);
    await assertAgenda(
      [key("event", created.id, "date")],
      "completed calendar event remains retrievable",
    );
    await click(`[data-schedule-item="${key("event", created.id, "date")}"]`);
    await waitFor(
      (title) => document.querySelector('[data-calendar-event-field="title"]')?.value === title,
      [editedTitle],
      "completed event editor before delete",
    );
    await click("[data-calendar-event-delete]");
    await waitFor(
      () => Boolean(document.querySelector('[role="alertdialog"]')),
      [],
      "event deletion confirmation",
    );
    const confirmed = await inPage(() => {
      const dialog = document.querySelector('[role="alertdialog"]');
      const button = [...(dialog?.querySelectorAll("button") ?? [])].find((node) =>
        /^(确认)?删除$/.test(node.textContent?.trim() ?? ""),
      );
      if (!button) return false;
      button.click();
      return true;
    });
    if (!confirmed) throw new Error("Calendar-event deletion confirmation was not available.");
    await waitFor(
      () =>
        !document.querySelector('[role="alertdialog"]') &&
        !document.querySelector("[data-calendar-event-editor]"),
      [],
      "event deletion completes",
    );
    if (repositories.list("calendar_events").some((event) => event.id === created.id)) {
      throw new Error("Deleted event remains in the fixture database.");
    }
  }

  async function assertGlobalSearchEvent(id, title, eventDate, completed) {
    const documentBefore = await inPage(() => ({
      path: location.pathname,
      origin: performance.timeOrigin,
    }));
    await click("[data-global-search-trigger]");
    await waitFor(
      () => Boolean(document.querySelector("[data-global-search-input]")),
      [],
      "global search opens",
    );
    await inPage((value) => {
      const input = document.querySelector("[data-global-search-input]");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, title);
    const resultSelector = `[data-global-search-kind="calendar_event"][data-global-search-id="${id}"]`;
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [resultSelector],
      "global search finds the saved appointment",
    );
    await click(resultSelector);
    await waitFor(
      (expected) =>
        document.querySelector('[data-calendar-event-field="title"]')?.value === expected,
      [title],
      "global search opens the exact appointment",
    );
    const documentAfter = await inPage(() => ({
      path: location.pathname,
      origin: performance.timeOrigin,
    }));
    if (JSON.stringify(documentAfter) !== JSON.stringify(documentBefore))
      throw new Error(
        "Global search reloaded or changed the file path instead of navigating within the app.",
      );
    await assertHashParams({
      date: eventDate,
      kind: "event",
      ...(completed ? { completed: "true" } : {}),
    });
    await assertOuterSettings();
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "search-opened appointment editor closes",
    );
    await reloadRenderer();
    await assertAgenda(
      [key("event", id, "date")],
      "searched appointment stays visible after a real reload",
    );
    await assertOuterSettings();
    checks.push(
      `Global search opens the exact ${completed ? "completed" : "pending"} appointment through file: routing, preserves API settings and survives reload.`,
    );
  }

  async function assertUpcomingAppointments(repositories) {
    const rows = [
      ["tomorrow", 1, false, "09:00", "证据核对会议"],
      ["hearing", 3, false, "10:00", "星河公司合同案开庭"],
      ["later", 4, false, "14:30", "债权核查会议"],
      ["boundary", 7, false, null, "材料交接"],
      ["today", 0, false, "11:00", "当天安排"],
      ["outside", 8, false, "09:00", "七天范围以外"],
      ["completed", 2, true, "09:00", "已完成会议"],
    ];
    for (const [name, offset, completed, time, title] of rows) {
      repositories.upsert("calendar_events", {
        id: `upcoming-${name}`,
        title,
        event_date: localDay(offset),
        event_time: time,
        completed,
        important: name === "hearing",
        category: name === "hearing" ? "开庭" : "会议",
        location: name === "hearing" ? "市中级人民法院第五法庭" : "律所第二会议室",
      });
    }
    await loadHome();
    const expected = [
      "upcoming-tomorrow",
      "upcoming-hearing",
      "upcoming-later",
      "upcoming-boundary",
    ];
    const readIds = () =>
      inPage(() =>
        [...document.querySelectorAll("[data-home-calendar-upcoming-event]")].map((el) =>
          el.getAttribute("data-home-calendar-upcoming-event"),
        ),
      );
    if (JSON.stringify(await readIds()) !== JSON.stringify(expected.slice(0, 3)))
      throw new Error(
        "Upcoming preview did not limit itself to the first three future pending appointments.",
      );
    await click("[data-home-calendar-upcoming-toggle]");
    await waitFor(
      () => document.querySelectorAll("[data-home-calendar-upcoming-event]").length === 4,
      [],
      "expand all upcoming appointments",
    );
    if (JSON.stringify(await readIds()) !== JSON.stringify(expected))
      throw new Error("Upcoming preview included today, completed, or dates beyond seven days.");
    await click("[data-home-calendar-upcoming-toggle]");
    await captureHomeCalendar(1280, 900, "home-calendar-upcoming-1280.png");
    window.setContentSize(430, 932);
    await waitFor(() => Math.abs(innerWidth - 430) <= 1, [], "upcoming mobile viewport");
    await inPage(() =>
      document.querySelector("[data-home-calendar-upcoming]").scrollIntoView({ block: "center" }),
    );
    await new Promise((resolve) => setTimeout(resolve, 220));
    const fits = await inPage(() => {
      const rect = document.querySelector("[data-home-calendar-upcoming]").getBoundingClientRect();
      return (
        rect.left >= 0 &&
        rect.right <= innerWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth + 1
      );
    });
    if (!fits) throw new Error("Upcoming appointment cards overflow the mobile viewport.");
    fs.writeFileSync(
      path.join(evidenceDir, "home-calendar-upcoming-430.png"),
      (await window.webContents.capturePage()).toPNG(),
    );
    await click('[data-home-calendar-upcoming-event="upcoming-hearing"]');
    await waitFor(
      () =>
        document.querySelector('[data-calendar-event-field="title"]')?.value ===
        "星河公司合同案开庭",
      [],
      "upcoming card opens exact hearing",
    );
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "upcoming hearing editor closes",
    );
    const selectedDate = await inPage(() =>
      document
        .querySelector('[data-home-calendar-date][aria-pressed="true"]')
        ?.getAttribute("data-home-calendar-date"),
    );
    if (selectedDate !== localDay(3))
      throw new Error("Upcoming hearing card did not select its date on the homepage.");
    for (const [name] of rows) repositories.remove("calendar_events", `upcoming-${name}`);
    checks.push(
      "Upcoming cards show only the next seven calendar days, expand and collapse, open the exact hearing, and fit desktop and mobile widths.",
    );
  }

  async function assertCalendarEditorPlanning(repositories) {
    const sourceDate = localDay(2);
    const targetDate = localDay(5);
    const rows = [
      {
        id: "planning-source",
        event_date: sourceDate,
        completed: true,
        title: "星河案庭前会议",
        matter_id: fixture.matterA,
      },
      { id: "planning-source-neighbor", event_date: sourceDate, title: "当天其他会议" },
      {
        id: "planning-neighbor",
        event_date: targetDate,
        title: "清禾案材料核对会议",
        matter_id: fixture.matterB,
      },
      { id: "planning-all-day", event_date: targetDate, event_time: null, title: "准备听证材料" },
      { id: "planning-completed", event_date: targetDate, completed: true, title: "已完成的会议" },
    ];
    for (const row of rows)
      repositories.upsert("calendar_events", {
        category: "会议",
        event_time: "09:30",
        important: true,
        completed: false,
        location: "律所第二会议室",
        notes: "带齐证据原件",
        ...row,
      });
    const original = repositories
      .list("calendar_events")
      .find((event) => event.id === "planning-source");
    const before = JSON.stringify(repositories.list("calendar_events"));
    async function openSource() {
      await loadSchedule(sourceDate);
      await setCompleted(true);
      await click('[data-schedule-item="event:planning-source:date"]');
      await waitFor(
        () =>
          document.querySelector('[data-calendar-event-field="title"]')?.value === "星河案庭前会议",
        [],
        "completed source appointment opens",
      );
    }
    await openSource();
    await waitFor(
      () => document.querySelectorAll("[data-calendar-day-context-event]").length === 1,
      [],
      "editor shows other same-day appointments",
    );
    const initialContext = await inPage(() => ({
      id: document
        .querySelector("[data-calendar-day-context-event]")
        ?.getAttribute("data-calendar-day-context-event"),
      warning: Boolean(document.querySelector("[data-calendar-same-time]")),
    }));
    if (initialContext.id !== "planning-source-neighbor" || initialContext.warning)
      throw new Error("Editor context included itself or warned about a completed draft.");
    await click("[data-calendar-event-copy]");
    await waitFor(
      () =>
        document
          .querySelector("[data-calendar-event-editor]")
          ?.getAttribute("data-calendar-event-mode") === "copy",
      [],
      "copy switches to a new draft",
    );
    await inPage(() => {
      const cancel = [...document.querySelectorAll("[data-calendar-event-editor] button")].find(
        (button) => button.textContent?.trim() === "取消",
      );
      cancel.click();
    });
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-unsaved-dialog]")),
      [],
      "copied draft requests explicit discard",
    );
    await click("[data-calendar-unsaved-discard]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "cancel copied draft",
    );
    if (JSON.stringify(repositories.list("calendar_events")) !== before)
      throw new Error("Starting or cancelling a copy mutated stored appointments.");
    await openSource();
    await setEditorField("title", "星河案第二次庭前会议");
    await setEditorField("notes", "携带补充证据和授权材料");
    await click("[data-calendar-event-copy]");
    await waitFor(
      () =>
        document
          .querySelector("[data-calendar-event-editor]")
          ?.getAttribute("data-calendar-event-mode") === "copy",
      [],
      "copy retains current edited content",
    );
    const copyDraft = await inPage(() => ({
      date: document.querySelector('[data-calendar-event-field="date"]')?.value,
      title: document.querySelector('[data-calendar-event-field="title"]')?.value,
      time: document.querySelector('[data-calendar-event-field="time"]')?.value,
      notes: document.querySelector('[data-calendar-event-field="notes"]')?.value,
      completed: Boolean(document.querySelector('[data-calendar-event-field="completed"]')),
      delete: Boolean(document.querySelector("[data-calendar-event-delete]")),
      focusedDate:
        document.activeElement === document.querySelector('[data-calendar-event-field="date"]'),
    }));
    if (
      copyDraft.date !== "" ||
      copyDraft.title !== "星河案第二次庭前会议" ||
      copyDraft.time !== "09:30" ||
      copyDraft.notes !== "携带补充证据和授权材料" ||
      copyDraft.completed ||
      copyDraft.delete ||
      !copyDraft.focusedDate
    )
      throw new Error(
        "Copied draft fields, identity controls or date focus were incorrect: " +
          JSON.stringify(copyDraft),
      );
    await click("[data-calendar-event-save]");
    if (JSON.stringify(repositories.list("calendar_events")) !== before)
      throw new Error("Copy saved without selecting a new date.");
    await setEditorField("date", targetDate);
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-same-time]")),
      [],
      "same-time appointment prompts for review",
    );
    const dayIds = await inPage(() =>
      [...document.querySelectorAll("[data-calendar-day-context-event]")].map((item) =>
        item.getAttribute("data-calendar-day-context-event"),
      ),
    );
    if (JSON.stringify(dayIds) !== JSON.stringify(["planning-neighbor", "planning-all-day"]))
      throw new Error(
        "Day context missed a cross-case meeting or included completed/other-date appointments.",
      );
    await setEditorField("time", "10:45");
    await waitFor(
      () => !document.querySelector("[data-calendar-same-time]"),
      [],
      "changing time clears the exact-time prompt",
    );
    await setEditorField("time", "");
    await waitFor(
      () => !document.querySelector("[data-calendar-same-time]"),
      [],
      "all-day draft is not treated as a time collision",
    );
    await setEditorField("time", "09:30");
    await waitFor(
      () => Boolean(document.querySelector("[data-calendar-same-time]")),
      [],
      "restoring time restores the prompt",
    );
    for (const [width, height, filename] of [
      [1280, 900, "calendar-editor-planning-1280.png"],
      [430, 932, "calendar-editor-planning-430.png"],
    ]) {
      window.setContentSize(width, height);
      await waitFor(
        (expected) => Math.abs(innerWidth - expected) <= 1,
        [width],
        "planning editor viewport",
      );
      await inPage(() =>
        document
          .querySelector("[data-calendar-event-editor] form")
          .scrollTo({ top: 0, behavior: "instant" }),
      );
      await new Promise((resolve) => setTimeout(resolve, 250));
      await waitFor(
        () => {
          const rect = document
            .querySelector("[data-calendar-event-editor]")
            ?.getBoundingClientRect();
          return rect && rect.left >= -1 && rect.right <= innerWidth + 1;
        },
        [],
        "planning sheet finishes its resize transition",
      );
      const geometry = await inPage(() => {
        const editor = document.querySelector("[data-calendar-event-editor]");
        const rect = editor.getBoundingClientRect();
        const form = editor.querySelector("form");
        const save = editor.querySelector("[data-calendar-event-save]").getBoundingClientRect();
        return {
          left: rect.left,
          right: rect.right,
          width: innerWidth,
          formScroll: form.scrollWidth,
          formWidth: form.clientWidth,
          saveBottom: save.bottom,
          height: innerHeight,
        };
      });
      if (
        geometry.left < -1 ||
        geometry.right > geometry.width + 1 ||
        geometry.formScroll > geometry.formWidth + 1 ||
        geometry.saveBottom > geometry.height + 1
      )
        throw new Error(
          "Planning editor overflow or unreachable save button: " + JSON.stringify(geometry),
        );
      fs.writeFileSync(
        path.join(evidenceDir, filename),
        (await window.webContents.capturePage()).toPNG(),
      );
    }
    await click("[data-calendar-event-save]");
    await waitFor(
      () => !document.querySelector("[data-calendar-event-editor]"),
      [],
      "same-time prompt allows an intentional save",
    );
    const all = repositories.list("calendar_events");
    const copy = all.find((event) => event.title === "星河案第二次庭前会议");
    if (
      !copy ||
      copy.id === original.id ||
      copy.event_date !== targetDate ||
      copy.completed ||
      !copy.important ||
      copy.matter_id !== fixture.matterA ||
      copy.location !== original.location ||
      copy.notes !== "携带补充证据和授权材料"
    )
      throw new Error(
        "Copy did not create a distinct pending appointment with the current draft fields.",
      );
    if (JSON.stringify(all.find((event) => event.id === original.id)) !== JSON.stringify(original))
      throw new Error("Saving a copy changed the original appointment.");
    await loadSchedule(targetDate);
    await click('[data-schedule-kind="event"]');
    await assertAgenda(
      [copy.id, "planning-neighbor", "planning-all-day"].map((id) => key("event", id, "date")),
      "copied appointment survives reload under its new date",
    );
    for (const id of [...rows.map((row) => row.id), copy.id])
      repositories.remove("calendar_events", id);
    checks.push(
      "Editor previews other pending appointments, prompts only for exact matching start times, and keeps its copy action, validation, cancellation and persistence separate from the source record.",
    );
  }

  async function loadHome() {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: { apiBaseUrl: apiServer.url, apiToken, scheduleVerification: "preserve-outer-query" },
      hash: "/",
    });
    await reloadRenderer("[data-home-calendar]");
    await waitFor(
      () =>
        Boolean(document.querySelector("[data-home-calendar]")) &&
        !document.querySelector('[data-home-calendar] [aria-busy="true"]') &&
        !document.querySelector('[data-home-calendar] [role="alert"]'),
      [],
      "home calendar loaded",
    );
  }

  async function setEditorField(name, value) {
    const changed = await inPage(
      (field, nextValue) => {
        const element = document.querySelector(`[data-calendar-event-field="${field}"]`);
        if (element instanceof HTMLButtonElement && element.getAttribute("role") === "switch") {
          if ((element.getAttribute("aria-checked") === "true") !== nextValue) element.click();
          return true;
        }
        if (element instanceof HTMLInputElement && element.type === "checkbox") {
          if (element.checked !== nextValue) element.click();
          return true;
        }
        if (element instanceof HTMLSelectElement) {
          if (![...element.options].some((option) => option.value === nextValue)) return false;
          element.value = nextValue;
          element.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
        const prototype =
          element instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement))
          return false;
        Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, nextValue);
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      },
      name,
      value,
    );
    if (!changed) throw new Error(`Could not update calendar-event field ${name}.`);
  }

  async function captureHomeCalendar(width, height, filename) {
    window.setContentSize(width, height);
    await waitFor(
      (expectedWidth) => Math.abs(window.innerWidth - expectedWidth) <= 1,
      [width],
      "homepage calendar viewport resize",
    );
    await inPage(() => {
      const calendar = document.querySelector("[data-home-calendar]");
      const utilityHeight =
        document.querySelector("[data-app-utility-bar]")?.getBoundingClientRect().height ?? 48;
      const top =
        innerWidth >= 1024
          ? 0
          : Math.max(
              0,
              (calendar?.getBoundingClientRect().top ?? 0) + scrollY - utilityHeight - 12,
            );
      window.scrollTo({ top, behavior: "instant" });
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await new Promise((resolve) => setTimeout(resolve, 220));
    const geometry = await inPage(() => {
      const rect = document.querySelector("[data-home-calendar]")?.getBoundingClientRect();
      return {
        width: window.innerWidth,
        scroll: document.documentElement.scrollWidth,
        left: rect?.left,
        right: rect?.right,
        days: document.querySelectorAll("[data-home-calendar-date]").length,
      };
    });
    if (
      geometry.scroll > geometry.width + 2 ||
      geometry.left < -2 ||
      geometry.right > geometry.width + 2 ||
      geometry.days !== 42
    ) {
      throw new Error(`Homepage calendar overflowed at ${width}px: ${JSON.stringify(geometry)}`);
    }
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
  }

  async function assertFailureRecovery() {
    // A fresh non-resource route keeps React Query's schedule cache empty while
    // allowing the same in-page fetch fault used by the existing resource smoke.
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: { apiBaseUrl: apiServer.url, apiToken, scheduleVerification: "preserve-outer-query" },
      hash: "/ai",
    });
    await reloadRenderer("#root > *");
    await waitFor(
      () => Boolean(document.querySelector("#root")?.children.length),
      [],
      "renderer before failure injection",
    );
    await inPage(() => {
      const originalFetch = window.fetch.bind(window);
      window.__scheduleUiFault = { active: true, calls: 0, delayMs: 0 };
      window.__restoreScheduleUiFetch = () => {
        window.fetch = originalFetch;
      };
      window.fetch = async (input, init) => {
        const request = input instanceof Request ? input : new Request(input, init);
        const fault = window.__scheduleUiFault;
        if (request.method === "GET" && new URL(request.url).pathname === "/api/resources/todos") {
          fault.calls += 1;
          if (fault.active) throw new TypeError("Schedule UI injected request failure");
          if (fault.delayMs) await new Promise((resolve) => setTimeout(resolve, fault.delayMs));
        }
        return originalFetch(input, init);
      };
    });
    const params = {
      date: dates.today,
      matter: fixture.matterA,
      kind: "todo",
      q: "对账依据",
      completed: "true",
      view: "overdue",
    };
    try {
      await inPage((search) => {
        location.hash = "/schedule?" + new URLSearchParams(search);
      }, params);
      await waitFor(
        () => {
          const alert = document.querySelector('[data-schedule-page] [role="alert"]');
          return (
            alert?.textContent?.includes("日程暂时无法完整加载") &&
            !document.querySelector("[data-schedule-agenda]") &&
            window.__scheduleUiFault.calls >= 1
          );
        },
        [],
        "explicit schedule load failure instead of an incomplete agenda",
        18000,
      );
      await assertHashParams(params);
      const callsBeforeRetry = await inPage(() => {
        window.__scheduleUiFault.active = false;
        window.__scheduleUiFault.delayMs = 300;
        return window.__scheduleUiFault.calls;
      });
      await click('[data-schedule-page] [role="alert"] button');
      await waitFor(
        () =>
          document.querySelector('[data-schedule-page] [role="alert"] button')?.disabled === true,
        [],
        "retry is disabled while its request is pending",
      );
      await assertAgenda([key("todo", fixture.overdue)], "schedule recovery after retry");
      await assertHashParams(params);
      await assertOuterSettings();
      const callsAfterRetry = await inPage(() => window.__scheduleUiFault.calls);
      if (callsAfterRetry <= callsBeforeRetry)
        throw new Error("Schedule retry did not issue a new request.");
    } finally {
      await inPage(() => window.__restoreScheduleUiFetch?.());
    }
  }

  async function capture(width, height, filename, focusAgenda = false) {
    window.setContentSize(width, height);
    await waitFor(
      (expectedWidth) => Math.abs(window.innerWidth - expectedWidth) <= 1,
      [width],
      `${width}px viewport resize`,
    );
    await inPage((focus) => {
      const target = document.querySelector(
        focus ? "[data-schedule-agenda]" : "[data-schedule-page]",
      );
      target?.scrollIntoView({ block: "start", behavior: "instant" });
    }, focusAgenda);
    await inPage(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const geometry = await inPage(() => {
      const page = document.querySelector("[data-schedule-page]");
      const agenda = document.querySelector("[data-schedule-agenda]");
      const bounds = [page, agenda].filter(Boolean).map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width };
      });
      return {
        viewport: window.innerWidth,
        scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        bounds,
        dayButtons: document.querySelectorAll("[data-schedule-date]").length,
      };
    });
    if (
      geometry.scrollWidth > geometry.viewport + 2 ||
      geometry.dayButtons !== 42 ||
      geometry.bounds.length !== 2 ||
      geometry.bounds.some(
        (rect) => rect.left < -2 || rect.right > geometry.viewport + 2 || rect.width < 100,
      )
    ) {
      throw new Error(
        `${width}px schedule layout overflowed or collapsed: ${JSON.stringify(geometry)}`,
      );
    }
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
  }

  async function cleanup(exitCode) {
    let finalExitCode = exitCode;
    for (const close of [
      () => {
        if (window && !window.isDestroyed()) window.destroy();
      },
      async () => {
        await apiServer?.close();
      },
      () => {
        db?.close();
      },
    ]) {
      try {
        await close();
      } catch (error) {
        finalExitCode = 1;
        console.error(
          "Schedule UI cleanup failed:",
          error instanceof Error ? error.message : error,
        );
      }
    }
    app.exit(finalExitCode);
  }
}
