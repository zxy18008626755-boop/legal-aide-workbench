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
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-home-deadline-attention-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "home-deadline-attention-ui-runner.ts");
    const runnerPath = path.join(tempDir, "home-deadline-attention-ui-runner.cjs");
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
        !path.basename(resolvedTarget).startsWith(".tmp-home-deadline-attention-ui-") ||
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
    "2026-09-11-home-deadline-attention",
  );
  const reportPath = path.join(evidenceDir, "home-deadline-attention-ui-verification.json");
  const checks = [],
    screenshots = [],
    errors = [],
    requests = [];
  const failedTables = new Set();
  const token = "home-deadline-attention-isolated-test";
  const today = localDay(0),
    future = localDay(30),
    stage = "civil_first_instance_ordinary";
  const caseId = "attention-civil",
    positionId = caseId + "-position";
  const planId = caseId + ":position:" + positionId + ":" + stage;
  const caseKey = "case:" + planId + ":due";
  const undatedId = "attention-undated";
  const undatedPlan = undatedId + ":position:" + undatedId + "-position:" + stage;
  const undatedKey = "case:" + undatedPlan + ":due";
  const expectedKeys = [
    "deadline:attention-pinned:due",
    "deadline:attention-manual:due",
    caseKey,
    undatedKey,
    "claim:attention-claim:review",
    "notice:attention-notice:deadline",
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
    const fixtureRepositories = {
      ...repositories,
      list(table) {
        requests.push({ table, failed: failedTables.has(table), at: Date.now() });
        if (failedTables.has(table))
          throw new Error("Isolated attention fixture unavailable: " + table);
        return repositories.list(table);
      },
    };
    const holidaySnapshot = (years) => ({
      calendars: BUILTIN_HOLIDAY_CALENDARS.filter((calendar) => years.includes(calendar.year)),
      refreshing: false,
      checkedAt: new Date().toISOString(),
      unavailableYears: years.filter(
        (year) => !BUILTIN_HOLIDAY_CALENDARS.some((calendar) => calendar.year === year),
      ),
      error: null,
    });
    server = await createApiServer(fixtureRepositories, new FileStore(tempRoot), token, {
      holidayCalendarService: {
        async getSnapshot(years) {
          return holidaySnapshot(years);
        },
        async refresh(years) {
          return holidaySnapshot(years);
        },
      },
      dailyMaximService: {
        async getToday() {
          return {
            date: today,
            text: "国无常强，无常弱。奉法者强则国强，奉法者弱则国弱。",
            attribution: "《韩非子·有度》",
            sourceUrl: "https://zh.wikisource.org/wiki/韩非子/有度",
            verificationStatus: "verified",
            deliveryMode: "cache",
            verifiedAt: new Date().toISOString(),
          };
        },
      },
    });
    window = new BrowserWindow({
      show: false,
      width: 1280,
      height: 1000,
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
        !/Content Security Policy|favicon|Failed to load resource|Isolated attention fixture unavailable/i.test(
          message,
        )
      )
        errors.push(message);
    });

    await load("/", '[data-dashboard="home"]');
    await homeCount(6);
    await waitFor(
      () =>
        document
          .querySelector("[data-home-calendar-maxim]")
          ?.textContent.includes("奉法者强则国强"),
      [],
      "real long maxim loaded",
    );
    const home = await page(() => {
      const rows = [...document.querySelectorAll('[data-home-action-kind="deadline"]')];
      const summary = [...document.querySelectorAll("[data-home-summary] a")].find((node) =>
        node.textContent.includes("期限关注"),
      );
      const all = [...document.querySelectorAll('[data-home-action-section="deadlines"] a')].find(
        (node) => node.textContent.includes("查看全部"),
      );
      return {
        rows: rows.map((node) => ({
          id: node.dataset.homeActionId,
          pinned: node.dataset.homeActionPinned,
          text: node.textContent,
          href: node.getAttribute("href"),
        })),
        summaryHref: summary?.getAttribute("href"),
        allHref: all?.getAttribute("href"),
      };
    });
    expect(home.rows.length === 2, "home deadline rows capped at two: " + JSON.stringify(home));
    expect(
      home.rows[0].id === "attention-pinned" && home.rows[0].pinned === "true",
      "manual pinned record keeps original ID and sorts first",
    );
    expect(
      home.rows[1].id === caseKey && home.rows[1].text.includes("规则估算"),
      "automatic case row is namespaced and visibly estimated: " + JSON.stringify(home),
    );
    expect(
      ["人工", "手工", "手动"].some((label) => home.rows[0].text.includes(label)),
      "manual source label visible",
    );
    expect(home.rows[1].text.includes("民事"), "case source label visible");
    expectRoute(
      home.summaryHref,
      "/schedule",
      { kind: "deadline", view: "attention" },
      "summary opens attention",
    );
    expectRoute(
      home.allHref,
      "/schedule",
      { kind: "deadline", view: "attention" },
      "view all opens attention",
    );
    checks.push(
      "Home counts all six eligible items across manual, case, claim and notice sources; only two rows appear, pinned manual first and estimated case second.",
    );

    for (const width of [1280, 1024, 430]) {
      await capture(
        width,
        width === 430 ? 1180 : 1000,
        "home-calendar-maxim-" + width + ".png",
        "[data-home-calendar]",
      );
      await capture(
        width,
        width === 430 ? 1180 : 1000,
        "home-attention-" + width + ".png",
        "[data-home-action-grid]",
        true,
      );
    }
    checks.push(
      "At 1280, 1024 and 430 px, home sections and text stay in bounds; desktop action columns retain their intended relative proportions, and exactly one long maxim fits inside the date plate.",
    );

    window.setContentSize(1280, 1000);
    await page(() =>
      [...document.querySelectorAll("[data-home-summary] a")]
        .find((node) => node.textContent.includes("期限关注"))
        .click(),
    );
    await agenda(expectedKeys, "all attention entries, before reload");
    expect(
      await page(
        () => new URLSearchParams(location.hash.split("?")[1]).get("view") === "attention",
      ),
      "attention route survives validation",
    );
    await reload("[data-schedule-agenda]");
    await agenda(expectedKeys, "all attention entries after real file/hash reload");
    await waitFor(
      (date) =>
        document
          .querySelector('[data-schedule-date="' + date + '"]')
          ?.getAttribute("aria-label")
          ?.includes("0 项安排"),
      [localDay(8)],
      "attention calendar excludes +8-day non-pinned deadlines",
    );
    await click('[data-schedule-kind="event"]');
    await waitFor(
      () => {
        const search = new URLSearchParams(location.hash.split("?")[1]);
        return search.get("kind") === "event" && search.get("view") !== "attention";
      },
      [],
      "changing kind exits attention",
    );
    await agenda(["event:attention-event:date"], "event kind remains usable outside attention");
    await click('[data-schedule-view="attention"]');
    await agenda(expectedKeys, "attention tab restores deadline-only scope");
    const full = await page(() =>
      [...document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]")].map((node) => ({
        id: node.dataset.scheduleItem,
        text: node.textContent,
        href: node.getAttribute("href"),
      })),
    );
    const undated = full.find((item) => item.id === undatedKey);
    expect(
      undated?.text.includes("期限待确认"),
      "undated case plan explains pending deadline confirmation",
    );
    expect(
      full.every((item) => !item.text.includes("阶段预计")),
      "conditional stage forecasts do not count as deadline attention",
    );
    expectRoute(
      full.find((item) => item.id === "claim:attention-claim:review")?.href,
      "/claims",
      { focus: "attention-claim" },
      "claim original link",
    );
    expectRoute(
      full.find((item) => item.id === "notice:attention-notice:deadline")?.href,
      "/notices",
      { focus: "attention-notice" },
      "notice original link",
    );
    expectRoute(
      full.find((item) => item.id === caseKey)?.href,
      "/schedule",
      { plan: planId },
      "case exact plan link",
    );
    await capture(1280, 1000, "schedule-attention-1280.png", "[data-schedule-agenda]");
    await capture(430, 1100, "schedule-attention-430.png", "[data-schedule-agenda]");
    checks.push(
      "View all shows exactly six attention records after a real file/hash reload, includes an undated case as pending confirmation, and excludes forecasts, suspended/completed cases and invalid or remote non-pinned records.",
    );

    for (const record of [
      {
        key: "claim:attention-claim:review",
        route: "/claims",
        value: "星河材料供应有限公司",
        title: "编辑债权",
      },
      {
        key: "notice:attention-notice:deadline",
        route: "/notices",
        value: "远山通知收件人",
        title: "编辑通知",
      },
    ]) {
      await navigate("/schedule?kind=deadline&view=attention", "[data-schedule-agenda]");
      await agenda(expectedKeys, "attention before original record navigation");
      await click('[data-schedule-item="' + record.key + '"]');
      await waitFor(
        (record) =>
          location.hash.startsWith("#" + record.route) &&
          [...document.querySelectorAll('[role="dialog"]')].some(
            (dialog) =>
              dialog.textContent.includes(record.title) &&
              [...dialog.querySelectorAll("input")].some((input) => input.value === record.value),
          ),
        [record],
        "exact original record editor " + record.key,
      );
    }
    checks.push(
      "Claim and notice links open their matching original record editors with the exact creditor or recipient, not an unrelated row.",
    );

    await navigate("/", '[data-dashboard="home"]');
    await homeCount(6);
    await click('[data-home-action-id="' + caseKey + '"]');
    await editor(planId);
    await field("due_date", future);
    // Keep an imminent next-stage estimate so it cannot accidentally replace the moved deadline.
    await field("next_stage_date", localDay(1));
    await field("reason", "界面验证：按通知将本项期限移至关注窗口以外");
    await saveEditor();
    const adjustment = repositories
      .list("case_schedule_adjustments")
      .find((item) => item.matter_id === caseId);
    expect(adjustment?.due_date === future, "case manual date saved through the actual API");
    await navigate("/schedule?kind=deadline&view=attention", "[data-schedule-agenda]");
    await agenda(
      expectedKeys.filter((key) => key !== caseKey),
      "manual date outside attention",
    );
    await waitFor(
      (date) =>
        document
          .querySelector('[data-schedule-date="' + date + '"]')
          ?.getAttribute("aria-label")
          ?.includes("0 项安排"),
      [localDay(1)],
      "attention calendar excludes imminent stage-only forecast",
    );
    await navigate("/", '[data-dashboard="home"]');
    await homeCount(5);
    expect(
      await page((key) => !document.querySelector('[data-home-action-id="' + key + '"]'), caseKey),
      "moved case no longer on home",
    );
    checks.push(
      "Opening the home case row selects the exact plan; saving a later manual deadline immediately reduces attention from six to five, despite an imminent stage forecast.",
    );

    await navigate(
      "/schedule?kind=deadline&view=attention&plan=" + encodeURIComponent(planId),
      "[data-case-schedule-editor]",
    );
    await editor(planId);
    await click("[data-case-schedule-restore]");
    await editorClosed();
    await agenda(expectedKeys, "restore automatic date restores full attention");
    expect(
      !repositories.list("case_schedule_adjustments").some((item) => item.id === adjustment.id),
      "restore removes the manual adjustment",
    );
    await click('[data-schedule-item="' + caseKey + '"]');
    await editor(planId);
    await click('[data-case-schedule-field="completed"]');
    await saveEditor();
    await agenda(
      expectedKeys.filter((key) => key !== caseKey),
      "completed case excluded",
    );
    await navigate("/", '[data-dashboard="home"]');
    await homeCount(5);
    await navigate(
      "/schedule?kind=deadline&view=attention&plan=" + encodeURIComponent(planId),
      "[data-case-schedule-editor]",
    );
    await editor(planId);
    await click("[data-case-schedule-restore]");
    await editorClosed();
    await navigate("/", '[data-dashboard="home"]');
    await homeCount(6);
    checks.push(
      "Marking the automatic deadline handled removes it from home and attention; Restore automatic removes the adjustment and restores the original count.",
    );

    for (const table of ["case_deadline_positions", "claims"]) {
      failedTables.add(table);
      await load("/", '[data-dashboard="home"]');
      await waitFor(
        () =>
          Boolean(document.querySelector('[data-home-action-error="deadlines"]')) &&
          !document.querySelector("[data-home-action-loading]"),
        [],
        table + " error is visible",
      );
      const failure = await page(() => ({
        summary: [...document.querySelectorAll("[data-home-summary] a")]
          .find((node) => node.textContent.includes("期限关注"))
          ?.querySelector("strong")
          ?.textContent.trim(),
        rows: document.querySelectorAll('[data-home-action-kind="deadline"]').length,
        text: document.querySelector('[data-home-action-section="deadlines"]')?.textContent,
      }));
      expect(
        failure.summary === "—" && failure.rows === 0 && failure.text.includes("重试"),
        table + " suppresses false zero and partial rows: " + JSON.stringify(failure),
      );
      failedTables.delete(table);
      const before = requests.filter(
        (request) => request.table === table && !request.failed,
      ).length;
      await click('[data-home-action-error="deadlines"] button');
      await homeCount(6);
      expect(
        requests.filter((request) => request.table === table && !request.failed).length > before,
        table + " retry reaches actual API",
      );
    }
    failedTables.add("calendar_events");
    await load("/", '[data-dashboard="home"]');
    await homeCount(6);
    await waitFor(
      () => Boolean(document.querySelector('[data-home-calendar] [role="alert"]')),
      [],
      "calendar-only error visible",
    );
    expect(
      await page(
        () =>
          !document.querySelector('[data-home-action-error="deadlines"]') &&
          document.querySelectorAll('[data-home-action-kind="deadline"]').length === 2,
      ),
      "calendar event failure leaves deadline attention intact",
    );
    await navigate("/schedule?kind=deadline&view=attention", "[data-schedule-agenda]");
    await agenda(expectedKeys, "calendar-only failure does not block complete attention view");
    expect(
      await page(() => !document.querySelector("[data-schedule-page] [role=alert]")),
      "attention view isolates failed calendar events",
    );
    failedTables.delete("calendar_events");
    checks.push(
      "Case-position and claim failures show an unavailable count and working retry instead of false zero or incomplete rows. Calendar-event failure leaves six deadline attention items and both home rows intact.",
    );

    expect(errors.length === 0, "unexpected renderer errors: " + JSON.stringify(errors));
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        { passed: true, checkedAt: new Date().toISOString(), today, checks, screenshots, errors },
        null,
        2,
      ),
    );
    console.log(
      "HOME_DEADLINE_ATTENTION_UI_PASS=1 CHECKS=" +
        checks.length +
        " SCREENSHOTS=" +
        screenshots.length,
    );
  } catch (error) {
    if (window && !window.isDestroyed()) {
      try {
        fs.writeFileSync(
          path.join(evidenceDir, "home-attention-failure.png"),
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
          today,
          checks,
          screenshots,
          errors,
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

  function seed() {
    expect(
      repositories.list("deadline_rules").some((rule) => rule.id === stage && rule.enabled),
      "verified civil rule exists",
    );
    const start = new Date(localDay(-14) + "T12:00:00");
    start.setMonth(start.getMonth() - 6);
    const startDate = formatDay(start);
    for (const spec of [
      { id: caseId, name: "星河建设工程合同纠纷 · 自动期限", start: startDate },
      { id: undatedId, name: "远山合同纠纷 · 起算日期待补充", start: null },
      {
        id: "attention-suspended",
        name: "已暂停案件不计入关注",
        start: startDate,
        suspended: true,
      },
      { id: "attention-completed", name: "已结案件不计入关注", start: startDate, completed: true },
    ]) {
      repositories.upsert("matters", {
        id: spec.id,
        name: spec.name,
        type: "民事案件",
        status: spec.completed ? "已结案" : "进行中",
        stage,
        start_date: spec.start ?? "",
      });
      repositories.upsert("case_deadline_positions", {
        id: spec.id + "-position",
        case_id: spec.id,
        case_type: "civil",
        current_stage_code: stage,
        deadline_rule_id: stage,
        start_date: spec.start ?? "",
        is_extended: false,
        is_suspended: !!spec.suspended,
      });
    }
    for (const item of [
      {
        id: "attention-pinned",
        title: "已获授权置顶的远期期限 · 核对付款与材料交接",
        date: future,
        pin: true,
      },
      { id: "attention-manual", title: "手工登记今日应提交的证据材料", date: today },
      { id: "attention-manual-future", title: "远期未置顶不计入", date: localDay(8) },
      {
        id: "attention-manual-completed",
        title: "已完成手工期限不计入",
        date: today,
        completed: true,
      },
      { id: "attention-manual-invalid", title: "无效日期不计入", date: "not-a-date" },
    ])
      repositories.upsert("deadlines", {
        id: item.id,
        matter_id: caseId,
        matter_text: item.title,
        due_date: item.date,
        status: item.completed ? "已完成" : "待处理",
        confirmed: true,
        pinned_to_home: !!item.pin,
      });
    for (const item of [
      { id: "attention-claim", date: localDay(2), name: "星河材料供应有限公司" },
      { id: "attention-claim-completed", date: today, status: "已确认" },
      { id: "attention-claim-future", date: localDay(8) },
      { id: "attention-claim-invalid", date: "2026-02-30" },
      { id: "attention-claim-undated", date: null },
    ])
      repositories.upsert("claims", {
        id: item.id,
        matter_id: caseId,
        creditor_name: item.name || item.id,
        claimed_amount: 125000,
        status: item.status || "待审查",
        risk_level: "中",
        review_due_date: item.date,
      });
    for (const item of [
      { id: "attention-notice", date: localDay(3), recipient: "远山通知收件人" },
      { id: "attention-notice-future", date: localDay(8) },
      { id: "attention-notice-invalid", date: "invalid" },
      { id: "attention-notice-undated", date: null },
    ])
      repositories.upsert("notices", {
        id: item.id,
        matter_id: caseId,
        notice_date: today,
        notice_type: "材料补交通知",
        recipient: item.recipient || item.id,
        delivery_status: "已送达",
        deadline_date: item.date,
        ai_generated: false,
      });
    repositories.upsert("todos", {
      id: "attention-todo",
      matter_id: caseId,
      title: "核对自动期限及来源文书，整理本周应提交的证据与附件目录",
      priority: "高",
      due_date: today,
      status: "待处理",
    });
    repositories.upsert("risks", {
      id: "attention-risk",
      matter_id: caseId,
      title: "期限来源文书与当事人确认记录需要交叉核对",
      level: "高",
      status: "待处理",
    });
    repositories.upsert("calendar_events", {
      id: "attention-event",
      matter_id: caseId,
      title: "日程标记不计入期限关注",
      event_date: today,
      category: "会议",
      important: true,
      completed: false,
    });
  }
  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }
  function formatDay(date) {
    return (
      date.getFullYear() +
      "-" +
      String(date.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(date.getDate()).padStart(2, "0")
    );
  }
  function localDay(offset) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    return formatDay(date);
  }
  function expectRoute(href, expectedPath, fields, label) {
    expect(typeof href === "string", label + " has href");
    const hash = href.includes("#") ? href.slice(href.indexOf("#") + 1) : href;
    const url = new URL(hash, "https://attention-fixture.invalid");
    expect(
      url.pathname === expectedPath &&
        Object.entries(fields).every(([key, value]) => url.searchParams.get(key) === value),
      label + ": " + href,
    );
  }
  async function page(fn, ...args) {
    return window.webContents.executeJavaScript(
      "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")",
    );
  }
  async function waitFor(fn, args, label, timeout = 16000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await page(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    const snapshot = await page(() => ({
      hash: location.hash,
      innerWidth,
      innerHeight,
      devicePixelRatio,
      text: document.body.innerText.slice(0, 5000),
      items: [...document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]")].map(
        (node) => node.dataset.scheduleItem,
      ),
    }));
    throw new Error("Timed out: " + label + " " + JSON.stringify(snapshot));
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
        attentionVerification: "preserve-outer-query",
      },
      hash: route,
    });
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "loaded " + route,
    );
    await reload(selector);
  }
  async function reload(selector) {
    const origin = await page(() => performance.timeOrigin);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => finish(new Error("Renderer reload exceeded 15 seconds")),
        15000,
      );
      const loaded = () => finish();
      const failed = (_event, code, text) =>
        finish(new Error("Renderer reload " + code + ": " + text));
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
      (origin, selector) =>
        performance.timeOrigin !== origin && Boolean(document.querySelector(selector)),
      [origin, selector],
      "fresh file/hash renderer",
    );
    expect(
      await page(
        () =>
          location.protocol === "file:" &&
          new URLSearchParams(location.search).get("attentionVerification") ===
            "preserve-outer-query",
      ),
      "real reload preserves file URL and API query context",
    );
  }
  async function navigate(route, selector) {
    await page((route) => {
      location.hash = route;
    }, route);
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "navigated " + route,
    );
    await settled();
  }
  async function click(selector) {
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "click target " + selector,
    );
    await page((selector) => {
      const node = document.querySelector(selector);
      if (node.disabled) throw new Error("Disabled " + selector);
      node.click();
    }, selector);
  }
  async function homeCount(expected) {
    await waitFor(
      (expected) => {
        const summary = [...document.querySelectorAll("[data-home-summary] a")].find((node) =>
          node.textContent.includes("期限关注"),
        );
        return (
          !document.querySelector("[data-home-action-loading]") &&
          !document.querySelector('[data-home-action-error="deadlines"]') &&
          summary?.querySelector("strong")?.textContent.trim() === String(expected)
        );
      },
      [expected],
      "home deadline count " + expected,
    );
  }
  async function agenda(expected, label) {
    await waitFor(
      (expected) => {
        const actual = [...document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]")]
          .map((node) => node.dataset.scheduleItem)
          .sort();
        return JSON.stringify(actual) === JSON.stringify(expected.slice().sort());
      },
      [expected],
      label,
    );
  }
  async function editor(expected) {
    await waitFor(
      (expected) =>
        document
          .querySelector("[data-case-schedule-editor]")
          ?.getAttribute("data-case-schedule-plan") === expected,
      [expected],
      "exact case plan editor",
    );
  }
  async function editorClosed() {
    await waitFor(
      () => !document.querySelector("[data-case-schedule-editor]"),
      [],
      "editor closes",
    );
  }
  async function field(name, value) {
    await page(
      (name, value) => {
        const input = document.querySelector('[data-case-schedule-field="' + name + '"]');
        const prototype =
          input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      },
      name,
      value,
    );
  }
  async function saveEditor() {
    await click("[data-case-schedule-save]");
    await editorClosed();
  }
  async function capture(width, height, filename, selector, home = false) {
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "viewport " + width);
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await page(
      (selector) => document.querySelector(selector)?.scrollIntoView({ block: "center" }),
      selector,
    );
    await settled();
    const metrics = await page(
      (selector, home) => {
        const rect = (node) => {
          const r = node.getBoundingClientRect();
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        };
        const root = document.querySelector(selector);
        const result = {
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          root: rect(root),
          children: [],
          columns: null,
        };
        if (home) {
          const todos = document.querySelector('[data-home-action-section="todos"]');
          const deadlines = document.querySelector('[data-home-action-section="deadlines"]');
          result.columns = { todos: rect(todos), deadlines: rect(deadlines) };
          result.children = [
            ...document.querySelectorAll(
              "[data-home-action-kind], [data-home-action-title], [data-home-action-reason]",
            ),
          ].map(rect);
        } else result.children = [...root.querySelectorAll("[data-schedule-item]")].map(rect);
        const plate = document.querySelector("[data-home-calendar-dateplate]");
        if (plate) {
          const wrapper = plate.querySelector("[data-home-calendar-maxim]");
          const slips = document.querySelectorAll("[data-daily-maxim-slip]");
          const slip = wrapper?.querySelector("[data-daily-maxim-slip]");
          const contains = (outer, inner) =>
            inner.left >= outer.left - 1 &&
            inner.right <= outer.right + 1 &&
            inner.top >= outer.top - 1 &&
            inner.bottom <= outer.bottom + 1;
          const textBounds = [];
          if (slip) {
            const walker = document.createTreeWalker(slip, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              if (!node.textContent.trim() || node.parentElement.closest(".sr-only")) continue;
              const range = document.createRange();
              range.selectNodeContents(node);
              for (const bound of range.getClientRects())
                if (bound.width && bound.height)
                  textBounds.push({
                    left: bound.left,
                    right: bound.right,
                    top: bound.top,
                    bottom: bound.bottom,
                  });
            }
          }
          result.maxim = {
            count: slips.length,
            plate: rect(plate),
            wrapper: wrapper ? rect(wrapper) : null,
            slip: slip ? rect(slip) : null,
            layout: slip?.getAttribute("data-maxim-layout"),
            contained:
              !!wrapper &&
              !!slip &&
              contains(rect(plate), rect(wrapper)) &&
              contains(rect(wrapper), rect(slip)),
            textFits:
              !!slip &&
              textBounds.length > 0 &&
              textBounds.every((bound) => contains(rect(slip), bound)),
            text: slip?.textContent,
            textBounds,
          };
        }
        return result;
      },
      selector,
      home,
    );
    expect(
      metrics.scrollWidth <= width + 1 &&
        metrics.root.left >= -1 &&
        metrics.root.right <= width + 1 &&
        metrics.children.every(
          (r) =>
            r.width > 0 && r.left >= metrics.root.left - 1 && r.right <= metrics.root.right + 1,
        ),
      "visible content fits " + filename + ": " + JSON.stringify(metrics),
    );
    if (home || selector === "[data-home-calendar]") {
      expect(
        metrics.maxim?.count === 1 &&
          metrics.maxim.layout === "calendar" &&
          metrics.maxim.contained &&
          metrics.maxim.textFits &&
          metrics.maxim.text.includes("奉法者强则国强"),
        "one long maxim fits entirely inside date plate at " +
          width +
          ": " +
          JSON.stringify(metrics.maxim),
      );
    }
    if (home && width >= 1024) {
      const { todos, deadlines } = metrics.columns;
      const ratio = todos.width / (todos.width + deadlines.width);
      expect(
        Math.abs(todos.top - deadlines.top) <= 2 &&
          todos.right < deadlines.left &&
          ratio >= 0.52 &&
          ratio <= 0.6,
        "desktop 58/42 column intent " + JSON.stringify(metrics.columns),
      );
    } else if (home) {
      expect(
        metrics.columns.deadlines.top >= metrics.columns.todos.bottom - 1,
        "narrow home stacks sections",
      );
    }
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
    screenshots.push({ filename, width, height, metrics });
  }
}
