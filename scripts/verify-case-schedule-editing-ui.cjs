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
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-case-schedule-editing-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "case-schedule-editing-ui-runner.ts");
    const runnerPath = path.join(tempDir, "case-schedule-editing-ui-runner.cjs");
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
        !path.basename(resolvedTarget).startsWith(".tmp-case-schedule-editing-ui-") ||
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
    "2026-09-11-case-schedule-editing",
  );
  const reportPath = path.join(evidenceDir, "case-schedule-editing-ui-verification.json");
  const token = "case-schedule-editing-isolated-token";
  const checks = [],
    screenshots = [],
    errors = [],
    writes = [],
    httpErrors = [];
  const today = localDay(0),
    manualDue = localDay(4),
    manualNext = localDay(5),
    farDue = localDay(15);
  const registeredEnd = localDay(2),
    stage = "civil_first_instance_ordinary";
  const civil = stageFixture("editing-civil", "星河建设工程合同纠纷 · 审理期限", "进行中");
  const missing = stageFixture("editing-missing", "远山合同纠纷 · 起算日待补充", "进行中");
  const suspended = stageFixture("editing-suspended", "清源合同纠纷 · 已暂停核查", "进行中");
  const completed = stageFixture("editing-completed", "已结案的合同纠纷", "已结案");
  const measure = {
    id: "editing-measure",
    name: "陈某取保候审 · 登记结束日期核查",
    source: "measure:editing-bail-measure:bail_pending_trial",
  };
  measure.plan = measure.id + ":" + measure.source;
  measure.due = "case:" + measure.plan + ":due";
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
    seed();
    const rulesBefore = JSON.stringify(repositories.list("deadline_rules"));
    const positionsBefore = JSON.stringify(repositories.list("case_deadline_positions"));
    const measuresBefore = JSON.stringify(repositories.list("criminal_measure_timeline"));
    server = await createApiServer(
      {
        ...repositories,
        upsert(table, record) {
          const failed = table === "case_schedule_adjustments" && failSave;
          writes.push({ operation: "upsert", table, record, failed });
          if (failed) throw new Error("Isolated case adjustment save failure");
          return repositories.upsert(table, record);
        },
        remove(table, id) {
          writes.push({ operation: "remove", table, id });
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
      },
    );
    window = new BrowserWindow({
      show: false,
      width: 1280,
      height: 1040,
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
        !/Content Security Policy|favicon|Failed to load resource|Isolated case adjustment save failure/i.test(
          message,
        )
      )
        errors.push(message);
    });
    window.webContents.session.webRequest.onCompleted({ urls: [server.url + "/*"] }, (details) => {
      if (details.statusCode >= 400)
        httpErrors.push({
          url: details.url,
          method: details.method,
          status: details.statusCode,
          expected:
            failSave &&
            details.method === "POST" &&
            details.url.endsWith("/api/resources/case_schedule_adjustments"),
        });
    });

    await load("/schedule?date=" + today + "&matter=" + civil.id, "[data-schedule-page]");
    await waitFor(
      (key) => Boolean(document.querySelector('[data-schedule-item="' + key + '"]')),
      [civil.due],
      "civil source deadline ready",
    );
    await click('[data-schedule-item="' + civil.due + '"]');
    await editor(civil);
    const calculated = await page(() =>
      document.querySelector("[data-case-schedule-calculated]").textContent.trim(),
    );
    expect(
      /^\d{4}-\d{2}-\d{2}$/.test(calculated),
      "verified civil rule supplies a calculated deadline",
    );
    await expectPreview("draft", {
      due: calculated,
      next: addDays(calculated, 1),
      completed: false,
      suspended: false,
    });
    await field("due_date", addDays(monthsBefore(6), -1));
    await waitFor(
      () =>
        document
          .querySelector("[data-case-preview-issues]")
          ?.textContent.includes("早于阶段起算日期"),
      [],
      "draft warns when due precedes the starting date",
    );
    await field("due_date", manualDue);
    await waitFor(
      () =>
        !document
          .querySelector("[data-case-preview-issues]")
          ?.textContent.includes("早于阶段起算日期"),
      [],
      "correcting draft immediately clears the old warning",
    );
    await field("next_stage_name", "核对裁判文书送达及后续程序衔接");
    await field("reason", "依最新法院排期通知调整，起算事实与法定规则保持原记录。");
    await expectPreview("draft", {
      due: manualDue,
      next: manualNext,
      name: "核对裁判文书送达及后续程序衔接",
      sourceDue: "手工指定",
      sourceNext: "随期限联动",
      completed: false,
    });
    expect(
      (await page(() =>
        document.querySelector("[data-case-schedule-calculated]").textContent.trim(),
      )) === calculated,
      "draft never rewrites legal calculation",
    );
    for (const width of [1280, 1024, 430])
      await capture(width, 1040, "case-draft-preview-" + width + ".png", previewSelector("draft"));
    const savedPreview = await previewState("draft");
    expect(
      savedPreview.text.includes("原为 " + calculated) &&
        savedPreview.text.includes("原为 " + addDays(calculated, 1)),
      "draft visibly compares previous due and next dates with the new values",
    );
    await save();
    let civilAdjustment = adjustment(civil);
    expect(
      civilAdjustment?.due_date === manualDue &&
        civilAdjustment.next_stage_date === null &&
        civilAdjustment.next_stage_name === savedPreview.name,
      "SQLite stores explicit due and name while automatic next remains empty",
    );
    await load("/schedule?date=" + manualDue + "&matter=" + civil.id, "[data-schedule-page]");
    await rowPresent(civil.due, manualDue);
    await load("/schedule?date=" + manualNext + "&matter=" + civil.id, "[data-schedule-page]");
    await rowPresent(civil.next, manualNext, savedPreview.name);
    await openEditor(civil);
    await expectPreview("draft", {
      due: savedPreview.due,
      next: savedPreview.next,
      name: savedPreview.name,
      completed: false,
    });
    await cancel();
    await editorClosed();
    checks.push(
      "Civil draft previews show original and effective dates; changing due moves the automatic next-stage estimate to the following day. Preview, saved adjustment, actual calendar rows and real file/hash reload agree without changing the legal calculation.",
    );

    const baseline = JSON.stringify(adjustment(civil)),
      writesBeforeGuard = writes.length;
    await openEditor(civil);
    await cancel();
    await editorClosed();
    await noGuard();
    await openEditor(civil);
    await field("reason", civilAdjustment.reason + "  ");
    await cancel();
    await editorClosed();
    await noGuard();
    for (const method of ["escape", "overlay", "x", "cancel"]) {
      window.setContentSize(1280, 1040);
      await openEditor(civil);
      await field("reason", "未保存的期限调整说明：" + method);
      await closeAttempt(method);
      await guard();
      if (method === "escape") {
        for (const width of [1280, 1024, 430])
          await capture(
            width,
            1040,
            "case-unsaved-dialog-" + width + ".png",
            "[data-case-schedule-unsaved-dialog]",
          );
        window.setContentSize(1280, 1040);
        await settled();
      }
      await guardAction("continue");
      await noGuard();
      expect(
        (await fieldValue("reason")) === "未保存的期限调整说明：" + method,
        method + " retains draft on Continue",
      );
      await closeAttempt(method);
      await guard();
      await guardAction("discard");
      await editorClosed();
      expect(
        JSON.stringify(adjustment(civil)) === baseline,
        method + " discard leaves database unchanged",
      );
    }
    await openEditor(civil);
    await field("reason", "查看案件阶段前仍未保存");
    await click("[data-case-schedule-timeline]");
    await guard();
    await guardAction("continue");
    expect(
      (await page(() => location.hash.startsWith("#/schedule"))) &&
        (await fieldValue("reason")) === "查看案件阶段前仍未保存",
      "Keep prevents route change and preserves draft",
    );
    await click("[data-case-schedule-timeline]");
    await guard();
    await guardAction("discard");
    await waitFor(
      (id) =>
        location.hash.startsWith("#/case-timeline") &&
        new URLSearchParams(location.hash.split("?")[1]).get("matterId") === id &&
        Boolean(document.querySelector("[data-case-schedule-summary]")),
      [civil.id],
      "discard navigates to exact case timeline",
    );
    expect(
      JSON.stringify(adjustment(civil)) === baseline && writes.length === writesBeforeGuard,
      "all protected close/navigation paths write nothing",
    );
    checks.push(
      "Untouched or cosmetic-only edits close directly. Escape, backdrop, X, Cancel and View case stage protect substantive drafts; Keep retains them, and Discard closes or navigates to the exact case without writing.",
    );

    await openEditor(civil);
    await field("due_date", farDue);
    await field("reason", "保存失败后保留的人工延期安排");
    await expectPreview("draft", { due: farDue, next: addDays(farDue, 1) });
    failSave = true;
    await click("[data-case-schedule-save]");
    await waitFor(
      () =>
        document.querySelector("[data-case-schedule-editor]")?.getAttribute("aria-busy") ===
          "false" && document.body.textContent.includes("Isolated case adjustment save failure"),
      [],
      "case save failure shown",
    );
    expect(
      (await fieldValue("due_date")) === farDue && JSON.stringify(adjustment(civil)) === baseline,
      "failed save retains draft and original persisted adjustment",
    );
    await cancel();
    await guard();
    await guardAction("continue");
    failSave = false;
    await save();
    await load("/", "[data-home-calendar]");
    await homeCount(1);
    await homeDate(farDue);
    expect(
      await page(
        (date) =>
          document
            .querySelector('[data-home-calendar-date="' + date + '"]')
            .getAttribute("data-home-calendar-marked") === "true",
        farDue,
      ),
      "manual future date marks home calendar",
    );
    await openEditor(civil);
    await click("[data-case-schedule-restore]");
    await restoreDialog();
    await expectPreview("restore", {
      due: calculated,
      next: addDays(calculated, 1),
      completed: false,
    });
    for (const width of [1280, 1024, 430])
      await capture(
        width,
        1040,
        "case-restore-dialog-" + width + ".png",
        "[data-case-schedule-restore-dialog]",
      );
    civilAdjustment = adjustment(civil);
    const beforeRestoreCancel = JSON.stringify(civilAdjustment),
      restoreWrites = writes.length;
    await click("[data-case-schedule-restore-cancel]");
    await waitFor(
      () => !document.querySelector("[data-case-schedule-restore-dialog]"),
      [],
      "restore canceled",
    );
    expect(
      JSON.stringify(adjustment(civil)) === beforeRestoreCancel &&
        writes.length === restoreWrites &&
        (await fieldValue("due_date")) === farDue,
      "cancel restore preserves record and draft",
    );
    await waitFor(
      () => document.activeElement?.hasAttribute("data-case-schedule-restore"),
      [],
      "cancel restore returns focus to its trigger",
    );
    await click("[data-case-schedule-restore]");
    await restoreDialog();
    await escape();
    await waitFor(
      () =>
        !document.querySelector("[data-case-schedule-restore-dialog]") &&
        document.activeElement?.hasAttribute("data-case-schedule-restore"),
      [],
      "Escape cancels restore and returns focus",
    );
    expect(
      JSON.stringify(adjustment(civil)) === beforeRestoreCancel && writes.length === restoreWrites,
      "Escape restore never writes",
    );
    await noGuard();
    await click("[data-case-schedule-restore]");
    await restoreDialog();
    await click("[data-case-schedule-restore-confirm]");
    await editorClosed();
    expect(!adjustment(civil), "confirmed restore removes only this adjustment");
    await load("/", "[data-home-calendar]");
    await homeCount(2);
    await homeDate(farDue);
    expect(
      await page(
        (date) =>
          document
            .querySelector('[data-home-calendar-date="' + date + '"]')
            .getAttribute("data-home-calendar-marked") !== "true",
        farDue,
      ),
      "restoring automatic removes manual home date marker",
    );
    await load("/schedule?date=" + calculated + "&matter=" + civil.id, "[data-schedule-page]");
    await rowPresent(civil.due, calculated);
    checks.push(
      "A failed save preserves the draft. After retry, home attention and the calendar update; Restore previews concrete source values, Cancel makes no write, and Confirm removes the override and synchronizes home and calendar.",
    );

    await openEditor(measure);
    const measureCap = await page(() =>
      document.querySelector("[data-case-schedule-calculated]").textContent.trim(),
    );
    expect(
      measureCap !== registeredEnd && /^\d{4}-\d{2}-\d{2}$/.test(measureCap),
      "registered end differs from independently retained legal cap",
    );
    await field("due_date", "");
    await field("next_stage_date", "");
    await field("next_stage_name", "");
    await expectPreview("draft", {
      due: registeredEnd,
      next: null,
      name: "核查解除或变更强制措施",
      sourceDue: "已登记日期",
      sourceNext: "待安排",
      completed: false,
    });
    expect(
      (await page(() =>
        document.querySelector("[data-case-schedule-calculated]").textContent.trim(),
      )) === measureCap,
      "clear manual values leaves statutory cap intact",
    );
    await save();
    expect(
      adjustment(measure).due_date === null && adjustment(measure).next_stage_date === null,
      "empty manual values persisted as null",
    );
    await load("/schedule?date=" + registeredEnd + "&matter=" + measure.id, "[data-schedule-page]");
    await rowPresent(measure.due, registeredEnd);
    await load("/schedule?date=" + measureCap + "&matter=" + measure.id, "[data-schedule-page]");
    await waitFor(
      () => document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]").length === 0,
      [],
      "registered measure is not moved to legal cap",
    );
    await openEditor(measure);
    await field("due_date", localDay(12));
    await save();
    await load("/", "[data-home-calendar]");
    await homeCount(2);
    await openEditor(measure);
    await click("[data-case-schedule-restore]");
    await restoreDialog();
    await expectPreview("restore", {
      due: registeredEnd,
      next: null,
      name: "核查解除或变更强制措施",
      sourceDue: "已登记日期",
      sourceNext: "待安排",
    });
    await click("[data-case-schedule-restore-confirm]");
    await editorClosed();
    expect(!adjustment(measure), "measure restore removes override");
    await load("/", "[data-home-calendar]");
    await homeCount(3);
    await load("/schedule?date=" + registeredEnd + "&matter=" + measure.id, "[data-schedule-page]");
    await rowPresent(measure.due, registeredEnd);
    checks.push(
      "Clearing or restoring a measure adjustment returns to its registered end date, not its later legal cap. Manual next-stage data is removed, the original name returns, and reminders use the registered date.",
    );

    await openEditor(missing);
    await expectPreview("draft", { due: null, next: null, completed: false });
    await field("due_date", localDay(6));
    await expectPreview("draft", { due: localDay(6), next: null });
    await cancel();
    await guard();
    await guardAction("discard");
    await editorClosed();
    expect(!adjustment(missing), "discarding undated-plan trial creates no adjustment");
    await openEditor(suspended);
    await field("due_date", localDay(6));
    await expectPreview("draft", { due: localDay(6), next: null, suspended: true });
    await save();
    await load("/schedule?date=" + localDay(6) + "&matter=" + suspended.id, "[data-schedule-page]");
    await rowPresent(suspended.due, localDay(6), "暂停");
    await openEditor(completed);
    expect(
      await page(() => {
        const control = document.querySelector('[data-case-schedule-field="completed"]');
        return control.disabled && control.getAttribute("aria-checked") === "true";
      }),
      "intrinsically completed case cannot be unchecked",
    );
    await field("due_date", localDay(3));
    await expectPreview("draft", { due: localDay(3), completed: true });
    await save();
    await load("/schedule?date=" + localDay(3) + "&matter=" + completed.id, "[data-schedule-page]");
    await waitFor(
      () => document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]").length === 0,
      [],
      "completed case hidden from active agenda",
    );
    await click("[data-schedule-completed]");
    await rowPresent(completed.due, localDay(3), "已完成");
    await load("/", "[data-home-calendar]");
    await homeCount(3);
    checks.push(
      "Undated plans do not invent next-stage dates. Paused plans remain paused after editing, and an intrinsically completed case stays completed and cannot regain an active reminder by clearing an adjustment flag.",
    );

    expect(
      JSON.stringify(repositories.list("deadline_rules")) === rulesBefore &&
        JSON.stringify(repositories.list("case_deadline_positions")) === positionsBefore &&
        JSON.stringify(repositories.list("criminal_measure_timeline")) === measuresBefore,
      "editing never mutates legal rules, procedural positions or registered measures",
    );
    expect(
      errors.length === 0 && httpErrors.length === 1 && httpErrors[0].expected,
      "only the intended save failure occurs: " + JSON.stringify({ errors, httpErrors }),
    );
    fs.writeFileSync(
      reportPath,
      JSON.stringify(
        {
          passed: true,
          checkedAt: new Date().toISOString(),
          today,
          checks,
          screenshots,
          errors,
          httpErrors,
        },
        null,
        2,
      ),
    );
    console.log(
      "CASE_SCHEDULE_EDITING_UI_PASS=1 CHECKS=" +
        checks.length +
        " SCREENSHOTS=" +
        screenshots.length,
    );
  } catch (error) {
    if (window && !window.isDestroyed()) {
      try {
        fs.writeFileSync(
          path.join(evidenceDir, "case-schedule-editing-failure.png"),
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

  function stageFixture(id, name, status) {
    const source = "position:" + id + "-position:" + stage;
    const plan = id + ":" + source;
    return {
      id,
      name,
      status,
      source,
      plan,
      due: "case:" + plan + ":due",
      next: "case:" + plan + ":next",
    };
  }
  function seed() {
    expect(
      repositories.list("deadline_rules").some((rule) => rule.id === stage && rule.enabled),
      "verified civil fixture rule exists",
    );
    for (const item of [civil, missing, suspended, completed]) {
      const start = item === missing ? "" : monthsBefore(6);
      repositories.upsert("matters", {
        id: item.id,
        name: item.name,
        type: "民事案件",
        status: item.status,
        stage,
        start_date: start,
      });
      repositories.upsert("case_deadline_positions", {
        id: item.id + "-position",
        case_id: item.id,
        case_type: "civil",
        current_stage_code: stage,
        deadline_rule_id: stage,
        start_date: start,
        is_extended: false,
        is_suspended: item === suspended,
      });
    }
    repositories.upsert("matters", {
      id: measure.id,
      name: measure.name,
      type: "刑事案件",
      status: "进行中",
      stage: "",
      start_date: monthsBefore(1),
    });
    repositories.upsert("criminal_measure_timeline", {
      id: "editing-bail-measure",
      case_id: measure.id,
      measure_type: "bail_pending_trial",
      start_date: monthsBefore(1),
      end_date: registeredEnd,
      current: true,
    });
    repositories.upsert("case_schedule_adjustments", {
      id: "editing-measure-adjustment",
      matter_id: measure.id,
      source_key: measure.source,
      due_date: localDay(12),
      next_stage_date: localDay(13),
      next_stage_name: "人工登记的后续核查",
      reason: "原人工调整记录，供本次恢复核对",
      completed: false,
    });
  }
  function adjustment(item) {
    return repositories
      .list("case_schedule_adjustments")
      .find((row) => row.matter_id === item.id && row.source_key === item.source);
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
    const value = new Date();
    value.setHours(12, 0, 0, 0);
    value.setDate(value.getDate() + offset);
    return formatDay(value);
  }
  function addDays(date, days) {
    const value = new Date(date + "T12:00:00");
    value.setDate(value.getDate() + days);
    return formatDay(value);
  }
  function monthsBefore(months) {
    const value = new Date(today + "T12:00:00");
    value.setMonth(value.getMonth() - months);
    return formatDay(value);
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
      text: document.body.innerText.slice(0, 6000),
      fields: [...document.querySelectorAll("[data-case-schedule-field]")].map((node) => ({
        field: node.getAttribute("data-case-schedule-field"),
        value: node.value,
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
        caseEditingVerification: "preserve-api-context",
      },
      hash: route,
    });
    await reload(selector);
    if (route.startsWith("/schedule"))
      await waitFor(
        () => Boolean(document.querySelector("[data-schedule-agenda]")),
        [],
        "schedule data finished loading",
      );
  }
  async function reload(selector) {
    const before = await page(() => performance.timeOrigin);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error("Reload exceeded 15 seconds")), 15000),
        loaded = () => finish(),
        failed = (_event, code, message) => finish(new Error("Load " + code + ": " + message));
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
      "fresh file/hash renderer",
    );
    expect(
      await page(
        () =>
          location.protocol === "file:" &&
          new URLSearchParams(location.search).get("caseEditingVerification") ===
            "preserve-api-context",
      ),
      "reload preserves API context",
    );
  }
  async function navigate(route, selector) {
    await page((route) => {
      location.hash = route;
    }, route);
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "navigate " + route,
    );
    await settled();
  }
  async function click(selector) {
    await waitFor(
      (selector) => Boolean(document.querySelector(selector)),
      [selector],
      "click " + selector,
    );
    await page((selector) => {
      const node = document.querySelector(selector);
      if (node.disabled) throw new Error("Disabled " + selector);
      node.click();
    }, selector);
    await settled();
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
    await settled();
  }
  async function fieldValue(name) {
    return page(
      (name) => document.querySelector('[data-case-schedule-field="' + name + '"]')?.value,
      name,
    );
  }
  async function editor(item) {
    await waitFor(
      (id) =>
        document
          .querySelector("[data-case-schedule-editor]")
          ?.getAttribute("data-case-schedule-plan") === id,
      [item.plan],
      "exact case editor",
    );
    await settled();
  }
  async function editorClosed() {
    await waitFor(
      () => !document.querySelector("[data-case-schedule-editor]"),
      [],
      "case editor closes",
    );
  }
  async function openEditor(item) {
    await navigate(
      "/schedule?plan=" + encodeURIComponent(item.plan),
      "[data-case-schedule-editor]",
    );
    await editor(item);
  }
  async function cancel() {
    await click("[data-case-schedule-cancel]");
  }
  async function save() {
    await click("[data-case-schedule-save]");
    await editorClosed();
    await noGuard();
  }
  async function enableKeyboard() {
    if (!window.webContents.debugger.isAttached()) window.webContents.debugger.attach("1.3");
    window.webContents.focus();
    await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
      enabled: true,
    });
  }
  async function escape() {
    await enableKeyboard();
    for (const type of ["keyDown", "keyUp"])
      await window.webContents.debugger.sendCommand("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
    await settled();
  }
  async function closeAttempt(method) {
    if (method === "escape") {
      await escape();
      return;
    }
    if (method === "overlay") {
      await enableKeyboard();
      await new Promise((resolve) => setTimeout(resolve, 350));
      const point = await page(() => {
        const r = document.querySelector("[data-case-schedule-editor]").getBoundingClientRect();
        if (r.left < 80) throw new Error("No backdrop area");
        return { x: r.left / 2, y: innerHeight / 2 };
      });
      for (const type of ["mousePressed", "mouseReleased"])
        await window.webContents.debugger.sendCommand("Input.dispatchMouseEvent", {
          type,
          button: "left",
          clickCount: 1,
          ...point,
        });
      return;
    }
    if (method === "x") {
      await click("[data-case-schedule-editor] > button");
      return;
    }
    await cancel();
  }
  async function guard() {
    await waitFor(
      () => Boolean(document.querySelector("[data-case-schedule-unsaved-dialog]")),
      [],
      "unsaved case dialog",
    );
    await settled();
  }
  async function noGuard() {
    await waitFor(
      () => !document.querySelector("[data-case-schedule-unsaved-dialog]"),
      [],
      "no unsaved dialog",
    );
  }
  async function guardAction(action) {
    await click(
      action === "continue"
        ? "[data-case-schedule-unsaved-continue]"
        : "[data-case-schedule-unsaved-discard]",
    );
  }
  async function restoreDialog() {
    await waitFor(
      () => Boolean(document.querySelector("[data-case-schedule-restore-dialog]")),
      [],
      "restore preview dialog",
    );
    await settled();
  }
  function previewSelector(scope) {
    return '[data-case-schedule-preview="' + scope + '"]';
  }
  async function previewState(scope) {
    return page((selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const field = (name) =>
        node.querySelector('[data-case-preview-field="' + name + '"]')?.textContent.trim();
      const source = (name) =>
        node.querySelector('[data-case-preview-source="' + name + '"]')?.textContent.trim();
      const date = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : null);
      const status = field("status") || "";
      return {
        due: date(field("due")),
        next: date(field("next-date")),
        name: field("next-name"),
        completed: status.startsWith("已处理"),
        suspended: status.includes("暂停"),
        sourceDue: source("due"),
        sourceNext: source("next-date"),
        sourceName: source("next-name"),
        text: node.textContent,
      };
    }, previewSelector(scope));
  }
  async function expectPreview(scope, expected) {
    const start = Date.now();
    while (Date.now() - start < 14000) {
      const actual = await previewState(scope);
      if (actual && Object.entries(expected).every(([key, value]) => actual[key] === value)) return;
      await new Promise((resolve) => setTimeout(resolve, 70));
    }
    throw new Error(
      "Preview mismatch " +
        scope +
        " expected " +
        JSON.stringify(expected) +
        " actual " +
        JSON.stringify(await previewState(scope)),
    );
  }
  async function rowPresent(key, date, text) {
    await waitFor(
      (key, date, text) => {
        const row = document.querySelector(
          '[data-schedule-agenda] [data-schedule-item="' + key + '"]',
        );
        return !!row && row.textContent.includes(date) && (!text || row.textContent.includes(text));
      },
      [key, date, text],
      "matching saved calendar row " + key,
    );
  }
  async function homeCount(expected) {
    await waitFor(
      (expected) => {
        const link = [...document.querySelectorAll("[data-home-summary] a")].find((node) =>
          node.textContent.includes("期限关注"),
        );
        return (
          !document.querySelector("[data-home-action-loading]") &&
          !document.querySelector('[data-home-action-error="deadlines"]') &&
          link?.querySelector("strong")?.textContent.trim() === String(expected)
        );
      },
      [expected],
      "home deadline attention " + expected,
    );
  }
  async function homeDate(date) {
    if (
      !(await page(
        (date) => Boolean(document.querySelector('[data-home-calendar-date="' + date + '"]')),
        date,
      ))
    ) {
      await click('[data-calendar-month-picker="home"]');
      await page(
        (year) => {
          const input = document.querySelector("[data-calendar-year]");
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(
            input,
            year,
          );
          input.dispatchEvent(new Event("input", { bubbles: true }));
        },
        date.slice(0, 4),
      );
      await click('[data-calendar-pick-month="' + Number(date.slice(5, 7)) + '"]');
    }
    await click('[data-home-calendar-date="' + date + '"]');
  }
  async function capture(width, height, filename, selector) {
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "viewport " + width);
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await page(
      (selector) => document.querySelector(selector)?.scrollIntoView({ block: "center" }),
      selector,
    );
    await settled();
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
        // Chromium can return Range rectangles for the hidden body of a closed details.
        const closedDetails = node.parentElement.closest("details:not([open])");
        if (closedDetails && !closedDetails.querySelector(":scope > summary")?.contains(node))
          continue;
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
