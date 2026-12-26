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
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-case-calendar-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "case-calendar-ui-runner.ts");
    const runnerPath = path.join(tempDir, "case-calendar-ui-runner.cjs");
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
        !path.basename(resolvedTarget).startsWith(".tmp-case-calendar-ui-") ||
        fs.lstatSync(tempDir).isSymbolicLink()
      ) {
        throw new Error(`Refusing to remove an unexpected temporary path: ${tempDir}`);
      }
      fs.rmSync(resolvedTarget, { recursive: true, force: true });
    }
  }
}

// Uses an isolated SQLite database and real file/hash renderer through the actual API.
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
  const apiToken = "case-calendar-ui-fixture-token";
  const dbPath = path.join(tempRoot, "case-calendar.sqlite");
  const evidenceDir = path.join(projectRoot, ".superpowers", "sdd", "2026-09-11-case-calendar");
  const checks = [];
  const errors = [];
  const screenshots = [];
  let db, repositories, apiServer, window;
  const profile = path.join(tempRoot, "electron-profile");
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(evidenceDir, { recursive: true });
  app.setPath("userData", profile);
  app.commandLine.appendSwitch("disable-gpu");
  // Keep common-date linkage assertions stable across actual weekends and month ends.
  // Weekend/holiday arithmetic is covered separately by verify-legal-calendar-date.cjs.
  const fixtureNow = new Date("2026-09-11T12:00:00").getTime();
  const today = localDay(0);
  const shifted = localDay(3);
  const nextManual = localDay(5);
  const cases = [
    {
      id: "calendar-civil",
      name: "星河建设合同纠纷",
      type: "民事案件",
      code: "civil",
      rule: "civil_first_instance_ordinary",
      stage: "civil_first_instance_ordinary",
      months: 6,
    },
    {
      id: "calendar-criminal",
      name: "陈某涉嫌职务侵占案",
      type: "刑事案件",
      code: "criminal",
      rule: "review_prosecution_normal",
      stage: "review_prosecution",
      months: 1,
    },
    {
      id: "calendar-bankruptcy",
      name: "明远制造破产重整",
      type: "破产",
      code: "bankruptcy",
      rule: "bankruptcy_reorganization_draft",
      stage: "bankruptcy_reorganization_draft",
      months: 6,
    },
  ];
  for (const fixture of cases) {
    fixture.position = fixture.id + "-position";
    fixture.plan = `${fixture.id}:position:${fixture.position}:${fixture.stage}`;
    fixture.source = `position:${fixture.position}:${fixture.stage}`;
    fixture.dueKey = `case:${fixture.plan}:due`;
    fixture.nextKey = `case:${fixture.plan}:next`;
  }
  try {
    await app.whenReady();
    db = openDatabase(dbPath);
    runMigrations(db, path.join(projectRoot, "migrations"));
    repositories = createRepositories(db);
    seed();
    apiServer = await createApiServer(
      repositories,
      new FileStore(path.join(tempRoot, "data")),
      apiToken,
      {
        diagnostics: { dbPath, dataRoot: path.join(tempRoot, "data") },
        holidayCalendarService: {
          async getSnapshot(years) {
            return {
              calendars: BUILTIN_HOLIDAY_CALENDARS.filter((calendar) =>
                years.includes(calendar.year),
              ),
              refreshing: false,
              checkedAt: null,
              error: null,
              unavailableYears: years.filter(
                (year) => !BUILTIN_HOLIDAY_CALENDARS.some((calendar) => calendar.year === year),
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
              text: "法不阿贵，绳不挠曲。",
              attribution: "《韩非子·有度》",
              sourceUrl: "https://zh.wikisource.org/",
              verificationStatus: "verified",
              deliveryMode: "cache",
              verifiedAt: new Date().toISOString(),
            };
          },
        },
      },
    );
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
      if (level >= 2) errors.push(message);
    });
    window.webContents.on("render-process-gone", (_event, detail) =>
      errors.push("render process gone: " + detail.reason),
    );

    window.webContents.debugger.attach("1.3");
    await window.webContents.debugger.sendCommand("Page.enable");
    await window.webContents.debugger.sendCommand("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => {
        const NativeDate = Date;
        const offset = ${fixtureNow} - NativeDate.now();
        globalThis.Date = new Proxy(NativeDate, {
          construct(target, args) { return Reflect.construct(target, args.length ? args : [NativeDate.now() + offset]); },
          apply() { return new NativeDate(NativeDate.now() + offset).toString(); },
          get(target, property) { return property === "now" ? () => NativeDate.now() + offset : Reflect.get(target, property); },
        });
      })();`,
    });
    await load("/schedule?date=" + today, "[data-schedule-page]");
    const dueKeys = cases.map((item) => item.dueKey);
    await agenda(dueKeys, "three case types use latest positions and their current legal rule");
    const label = await inPage(
      (day) => document.querySelector(`[data-schedule-date="${day}"]`)?.getAttribute("aria-label"),
      today,
    );
    expect(label?.includes("3 项安排"), "schedule calendar marks three current case deadlines");
    for (const fixture of cases) {
      const text = await inPage(
        (key) => document.querySelector(`[data-schedule-item="${key}"]`)?.textContent,
        fixture.dueKey,
      );
      expect(
        text?.includes(fixture.name) && text.includes("规则估算"),
        "case row has matching matter and estimated status: " + fixture.id,
      );
    }
    await capture(1280, 900, "case-calendar-schedule-1280.png", "[data-schedule-page]");
    await capture(430, 932, "case-calendar-schedule-430.png", "[data-schedule-agenda]");
    checks.push(
      "Civil, criminal and bankruptcy current deadlines share the calendar; historical stage snapshots/events do not duplicate or move them.",
    );

    await load("/schedule?date=" + localDay(1), "[data-schedule-page]");
    await agenda(
      cases.map((item) => item.nextKey),
      "conditional next stage forecasts",
    );
    expect(
      await inPage(() =>
        [...document.querySelectorAll("[data-schedule-item]")].every((item) =>
          item.textContent.includes("阶段预计"),
        ),
      ),
      "next stage dates remain labeled as forecasts",
    );
    checks.push(
      "Next-day stage estimates are shown separately and remain conditional planning references.",
    );

    await load("/", "[data-home-calendar]");
    await homeMark(today, true);
    const homeText = await inPage(() => document.querySelector("[data-home-calendar]").textContent);
    for (const fixture of cases)
      expect(homeText.includes(fixture.name), "homepage displays " + fixture.name);
    await capture(1440, 900, "case-calendar-home-1440.png", "[data-home-calendar]");
    await capture(1024, 900, "case-calendar-home-1024.png", "[data-home-calendar]");
    await capture(1280, 900, "case-calendar-home-1280.png", "[data-home-calendar]");
    await capture(430, 932, "case-calendar-home-430.png", "[data-home-calendar]");
    const civil = cases[0];
    const homeLink = await inPage(
      (plan) =>
        [...document.querySelectorAll("[data-home-calendar] a")]
          .find((link) => new URL(link.href).hash.includes(encodeURIComponent(plan)))
          ?.getAttribute("href"),
      civil.plan,
    );
    expect(homeLink, "homepage links directly to the civil stage editor");
    await inPage(
      (href) =>
        [...document.querySelectorAll("[data-home-calendar] a")]
          .find((link) => link.getAttribute("href") === href)
          .click(),
      homeLink,
    );
    await editor(civil.plan);
    expect(
      await inPage(
        () =>
          location.protocol === "file:" &&
          location.search.includes("apiBaseUrl=") &&
          location.search.includes("caseCalendarVerification="),
      ),
      "homepage navigation preserves file routing and API settings",
    );
    await field("due_date", shifted);
    await field("next_stage_date", nextManual);
    await field("next_stage_name", "核对一审裁判送达");
    await field("reason", "按法院最新排期通知调整");
    await capture(430, 932, "case-calendar-editor-430.png", "[data-case-schedule-editor]");
    await saveEditor();
    const saved = repositories
      .list("case_schedule_adjustments")
      .find((row) => row.matter_id === civil.id);
    expect(
      saved?.source_key === civil.source &&
        saved.due_date === shifted &&
        saved.next_stage_date === nextManual &&
        saved.reason === "按法院最新排期通知调整",
      "UI saves exact date, reason and stage identity to SQLite",
    );
    await load("/schedule?date=" + today, "[data-schedule-page]");
    await agenda(
      cases.slice(1).map((item) => item.dueKey),
      "editing civil matter leaves other case deadlines unchanged",
    );
    await load("/schedule?date=" + shifted, "[data-schedule-page]");
    await agenda([civil.dueKey], "manual date after renderer reload");
    await click(`[data-schedule-item="${civil.dueKey}"]`);
    await editor(civil.plan);
    expect(
      await inPage(
        () =>
          document.querySelector('[data-case-schedule-field="reason"]').value ===
          "按法院最新排期通知调整",
      ),
      "reason survives real reload",
    );
    await saveEditor();
    await load("/schedule?date=" + nextManual, "[data-schedule-page]");
    await agenda([civil.nextKey], "manual next-stage date reaches schedule");
    await load("/", "[data-home-calendar]");
    await homeMark(shifted, true);
    await click(`[data-home-calendar-date="${shifted}"]`);
    await waitFor(
      (name) => document.querySelector("[data-home-calendar]").textContent.includes(name),
      [civil.name],
      "manual date reaches homepage",
    );
    checks.push(
      "Homepage opens exact stage editor; manual deadline, next date, name and reason persist through real reload and leave other matters unchanged.",
    );

    for (const route of ["/case-overview", "/case-timeline"]) {
      await load(route + "?matterId=" + civil.id, "[data-case-schedule-summary]");
      await waitFor(
        (date) => document.querySelector("[data-case-schedule-summary-due]")?.textContent === date,
        [shifted],
        "case summary date on " + route,
      );
      expect(
        await inPage(
          (plan) =>
            [...document.querySelectorAll("[data-case-schedule-summary-plan]")].every(
              (item) => item.getAttribute("data-case-schedule-summary-plan") === plan,
            ),
          civil.plan,
        ),
        "summary contains only selected case",
      );
    }
    await capture(1280, 900, "case-calendar-summary-1280.png", "[data-case-schedule-summary]");
    await capture(430, 932, "case-calendar-summary-430.png", "[data-case-schedule-summary]");
    await click(`[data-case-schedule-adjust="${civil.plan}"]`);
    await editor(civil.plan);
    await click('[data-case-schedule-field="completed"]');
    await saveEditor();
    expect(
      repositories.list("case_schedule_adjustments").find((row) => row.id === saved.id)
        ?.completed === true,
      "completed state persisted as boolean",
    );
    await load("/schedule?date=" + shifted, "[data-schedule-page]");
    await agenda([], "completed stage hidden by default");
    await click("[data-schedule-completed]");
    await agenda([civil.dueKey], "completed stage remains inspectable");
    await click(`[data-schedule-item="${civil.dueKey}"]`);
    await editor(civil.plan);
    await click("[data-case-schedule-restore]");
    await waitFor(
      () => !!document.querySelector("[data-case-schedule-restore-confirm]"),
      [],
      "restore preview opens",
    );
    await click("[data-case-schedule-restore-confirm]");
    await editorClosed();
    expect(
      !repositories.list("case_schedule_adjustments").some((row) => row.id === saved.id),
      "restore removes only this adjustment",
    );
    await load("/schedule?date=" + today, "[data-schedule-page]");
    await agenda(dueKeys, "restoring automatic calculation restores original date and completion");
    await load("/", "[data-home-calendar]");
    await homeMark(shifted, false);
    checks.push(
      "Overview and timeline show selected-case adjustments; completion hides active markers; restore removes adjustment and returns to automatic dates.",
    );

    repositories.upsert("case_schedule_adjustments", {
      matter_id: civil.id,
      source_key: civil.source,
      due_date: shifted,
      next_stage_date: nextManual,
      reason: "旧阶段记录不得跨阶段套用",
    });
    repositories.upsert("case_deadline_positions", {
      id: civil.position,
      current_stage_code: "civil_first_instance_summary",
      deadline_rule_id: "civil_first_instance_summary",
      start_date: monthsBefore(3),
    });
    const nextPlan = `${civil.id}:position:${civil.position}:civil_first_instance_summary`;
    await load("/case-overview?matterId=" + civil.id, "[data-case-schedule-summary]");
    await waitFor(
      (plan) => Boolean(document.querySelector(`[data-case-schedule-summary-plan="${plan}"]`)),
      [nextPlan],
      "new stage replaces old stage",
    );
    expect(
      await inPage(
        (date) => document.querySelector("[data-case-schedule-summary-due]")?.textContent === date,
        today,
      ),
      "old manual date does not apply to new stage",
    );
    await click(`[data-case-schedule-adjust="${nextPlan}"]`);
    await editor(nextPlan);
    expect(
      await inPage(
        () =>
          document.querySelector('[data-case-schedule-field="due_date"]').value === "" &&
          !document.querySelector("[data-case-schedule-restore]"),
      ),
      "new stage starts without stale adjustment",
    );
    await saveEditor();
    expect(
      repositories
        .list("case_schedule_adjustments")
        .some((row) => row.source_key === civil.source && row.due_date === shifted),
      "old scope remains recorded without being reapplied",
    );
    checks.push(
      "Changing stage on the same position creates a distinct scope; old manual overrides remain stored and are not applied to the new stage.",
    );

    repositories.upsert("claims", {
      id: "case-calendar-claim",
      matter_id: cases[2].id,
      creditor_name: "清源供应链有限公司",
      review_due_date: shifted,
      status: "待审查",
    });
    repositories.upsert("notices", {
      id: "case-calendar-notice",
      notice_date: today,
      matter_id: cases[2].id,
      recipient: "明远制造管理层",
      notice_type: "补充材料通知",
      deadline_date: shifted,
      delivery_status: "已送达",
    });
    await load("/schedule?date=" + shifted, "[data-schedule-page]");
    await agenda(
      ["claim:case-calendar-claim:review", "notice:case-calendar-notice:deadline"],
      "claim and notice operational deadlines",
    );
    for (const [key, expectedPath, id] of [
      ["claim:case-calendar-claim:review", "/claims", "case-calendar-claim"],
      ["notice:case-calendar-notice:deadline", "/notices", "case-calendar-notice"],
    ]) {
      const href = await inPage(
        (key) => document.querySelector(`[data-schedule-item="${key}"]`).href,
        key,
      );
      const route = new URL(new URL(href).hash.slice(1), "http://fixture.invalid");
      expect(
        route.pathname === expectedPath && route.searchParams.get("focus") === id,
        "registered record links to exact source",
      );
    }
    await load("/", "[data-home-calendar]");
    await homeMark(shifted, true);
    await click(`[data-home-calendar-date="${shifted}"]`);
    await waitFor(
      () =>
        document.querySelector("[data-home-calendar]").textContent.includes("清源供应链有限公司") &&
        document.querySelector("[data-home-calendar]").textContent.includes("明远制造管理层"),
      [],
      "claim and notice on homepage",
    );
    checks.push(
      "Claim review_due_date and notice deadline_date appear in both calendars and link to the exact original record.",
    );
    repositories.upsert("matters", {
      id: "legacy-civil",
      name: "旧档民事一审案件",
      type: "民事案件",
      status: "进行中",
      stage: "一审普通程序",
      start_date: monthsBefore(6),
    });
    repositories.upsert("matters", {
      id: "legacy-bankruptcy",
      name: "旧档破产债权申报",
      type: "破产",
      status: "进行中",
      stage: "债权申报",
      start_date: today,
    });
    await load("/case-overview?matterId=legacy-civil", "[data-case-schedule-summary]");
    await waitFor(
      (date) => document.querySelector("[data-case-schedule-summary-due]")?.textContent === date,
      [today],
      "legacy civil Chinese stage maps to ordinary first instance",
    );
    expect(
      await inPage(() =>
        document.querySelector("[data-case-schedule-summary]").textContent.includes("起算"),
      ),
      "legacy civil start date fallback asks for verification",
    );
    await load("/case-overview?matterId=legacy-bankruptcy", "[data-case-schedule-summary]");
    await waitFor(
      () => document.querySelector("[data-case-schedule-summary-due]")?.textContent === "待补充",
      [],
      "legacy claim filing has no invented deadline",
    );
    const legacyPlan = await inPage(() =>
      document
        .querySelector("[data-case-schedule-summary-plan]")
        .getAttribute("data-case-schedule-summary-plan"),
    );
    await load("/schedule?view=undated&matter=legacy-bankruptcy", "[data-schedule-page]");
    await agenda(
      [`case:${legacyPlan}:due`],
      "unconfirmed claim filing stays discoverable among undated deadlines",
    );
    await click(`[data-schedule-item="case:${legacyPlan}:due"]`);
    await editor(legacyPlan);
    expect(
      await inPage(
        () =>
          document.querySelector("[data-case-schedule-calculated]").textContent === "尚不能计算",
      ),
      "claim filing deadline requires manual date",
    );
    await field("due_date", nextManual);
    await field("reason", "依受理公告指定的申报期限登记");
    await saveEditor();
    await load(
      "/schedule?date=" + nextManual + "&matter=legacy-bankruptcy",
      "[data-schedule-page]",
    );
    await agenda([`case:${legacyPlan}:due`], "manual claim filing date persists in calendar");
    checks.push(
      "Legacy Chinese civil stage maps to ordinary first instance; claim filing without a confirmed period stays undated, editable and is scheduled only after manual confirmation.",
    );
    const bailId = "calendar-bail";
    const bailMeasureId = "calendar-bail-measure";
    const bailPlan = `${bailId}:measure:${bailMeasureId}:bail_pending_trial`;
    repositories.upsert("matters", {
      id: bailId,
      name: "黄某取保候审案",
      type: "刑事案件",
      status: "进行中",
      stage: "bail_pending_trial",
      start_date: monthsBefore(12),
    });
    repositories.upsert("case_deadline_positions", {
      id: "calendar-bail-position",
      case_id: bailId,
      case_type: "criminal",
      current_stage_code: "bail_pending_trial",
      deadline_rule_id: "bail_pending_trial",
      start_date: monthsBefore(12),
    });
    repositories.upsert("criminal_measure_timeline", {
      id: bailMeasureId,
      case_id: bailId,
      measure_type: "bail_pending_trial",
      start_date: monthsBefore(12),
      current: true,
    });
    await load("/schedule?date=" + today + "&matter=" + bailId, "[data-schedule-page]");
    await agenda(
      [`case:${bailPlan}:due`],
      "current bail stage and measure share only one calendar entry",
    );
    await click(`[data-schedule-item="case:${bailPlan}:due"]`);
    await editor(bailPlan);
    await field("due_date", shifted);
    await field("reason", "依变更强制措施决定核对日期");
    await saveEditor();
    for (const route of ["/case-overview", "/case-timeline"]) {
      await load(route + "?matterId=" + bailId, "[data-case-schedule-summary]");
      await waitFor(
        (date) => document.querySelector("[data-case-schedule-summary-due]")?.textContent === date,
        [shifted],
        "measure adjustment reaches summary " + route,
      );
      if (route === "/case-overview") {
        await waitFor(
          (date, oldDate) => {
            const title = [...document.querySelectorAll("div")].find(
              (node) => node.textContent.trim() === "当前法定期限",
            );
            const card = title?.parentElement?.parentElement;
            return (
              Boolean(card) &&
              card.textContent.includes(date) &&
              !card.textContent.includes(oldDate)
            );
          },
          [shifted, today],
          "measure adjustment replaces old date in current deadline card",
        );
      } else {
        await waitFor(
          (date, oldDate) => {
            const node = document.querySelector('[data-stage-current="true"]');
            return (
              Boolean(node) &&
              node.textContent.includes(date) &&
              !node.textContent.includes(oldDate)
            );
          },
          [shifted, today],
          "measure adjustment replaces old date in current timeline node",
        );
      }
    }
    checks.push(
      "A current bail stage and current measure generate one entry; the adjusted measure date replaces the old date in overview and timeline content as well as summary.",
    );
    expect(errors.length === 0, "no renderer errors: " + errors.join(" | "));
    fs.writeFileSync(
      path.join(evidenceDir, "case-calendar-ui-verification.json"),
      JSON.stringify(
        {
          passed: true,
          checkedAt: new Date().toISOString(),
          today,
          checks,
          screenshots,
          rendererErrors: errors,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      `CASE_CALENDAR_UI_PASS=1 CHECKS=${checks.length} SCREENSHOTS=${screenshots.length}`,
    );
  } catch (error) {
    if (window && !window.isDestroyed())
      fs.writeFileSync(
        path.join(evidenceDir, "case-calendar-failure.png"),
        (await window.webContents.capturePage()).toPNG(),
      );
    fs.writeFileSync(
      path.join(evidenceDir, "case-calendar-ui-failure.json"),
      JSON.stringify({ message: error.stack || String(error), checks, errors }, null, 2),
    );
    console.error(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (window && !window.isDestroyed()) window.destroy();
    if (apiServer) await apiServer.close();
    if (db?.open) db.close();
    app.exit(process.exitCode || 0);
  }
  function seed() {
    for (const item of cases) {
      expect(
        repositories.list("deadline_rules").some((rule) => rule.id === item.rule && rule.enabled),
        "fixture rule available " + item.rule,
      );
      repositories.upsert("matters", {
        id: item.id,
        name: item.name,
        type: item.type,
        status: "进行中",
        stage: item.stage,
        start_date: monthsBefore(item.months),
      });
      repositories.upsert("case_deadline_positions", {
        id: item.id + "-old-position",
        case_id: item.id,
        case_type: item.code,
        current_stage_code: "unrelated_historical_stage",
        start_date: "2020-01-01",
      });
      db.prepare(
        "UPDATE case_deadline_positions SET created_at = ?, updated_at = ? WHERE id = ?",
      ).run("2020-01-01", "2020-01-01", item.id + "-old-position");
      repositories.upsert("case_deadline_positions", {
        id: item.position,
        case_id: item.id,
        case_type: item.code,
        current_stage_code: item.stage,
        deadline_rule_id: item.rule,
        start_date: monthsBefore(item.months),
        is_extended: false,
        is_suspended: false,
      });
      repositories.upsert("case_deadline_events", {
        id: item.id + "-historic-current-event",
        case_id: item.id,
        stage_code: "unrelated_historical_stage",
        event_title: "历史阶段已设为当前的旧记录",
        event_date: "2020-01-01",
        start_date: "2020-01-01",
        set_as_current: true,
      });
      repositories.upsert("case_deadline_events", {
        id: item.id + "-repeat-stage-event",
        case_id: item.id,
        stage_code: item.stage,
        event_title: "重复登记阶段事件",
        event_date: "2020-02-01",
        start_date: "2020-02-01",
        set_as_current: true,
      });
    }
  }
  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }
  function localDay(offset) {
    const date = new Date(fixtureNow);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function monthsBefore(months) {
    const date = new Date(today + "T12:00:00");
    date.setMonth(date.getMonth() - months);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  async function inPage(fn, ...args) {
    return window.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);
  }
  async function waitFor(fn, args, label, timeout = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (await inPage(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    const snapshot = await inPage(() => ({
      hash: location.hash,
      body: document.body.innerText.slice(0, 3000),
      items: [...document.querySelectorAll("[data-schedule-agenda] [data-schedule-item]")].map(
        (item) => item.getAttribute("data-schedule-item"),
      ),
    }));
    throw new Error("Timed out: " + label + " " + JSON.stringify(snapshot));
  }
  async function reload(selector) {
    const origin = await inPage(() => performance.timeOrigin);
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error("Reload timed out")), 15000);
      const loaded = () => finish();
      const failed = (_event, code, description) =>
        finish(new Error(`Reload ${code}: ${description}`));
      function finish(error) {
        clearTimeout(timeout);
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
      (before, target) =>
        performance.timeOrigin !== before && Boolean(document.querySelector(target)),
      [origin, selector],
      "fresh renderer",
    );
  }
  async function load(route, selector) {
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: {
        apiBaseUrl: apiServer.url,
        apiToken,
        caseCalendarVerification: "preserve-outer-query",
      },
      hash: route,
    });
    await reload(selector);
    await waitFor(
      (target) =>
        Boolean(document.querySelector(target)) &&
        !document.querySelector(`${target} [aria-busy="true"]`) &&
        !document.querySelector(`${target} [role="alert"]`),
      [selector],
      "loaded " + route,
    );
  }
  async function click(selector) {
    await waitFor((target) => Boolean(document.querySelector(target)), [selector], selector);
    await inPage((target) => {
      const node = document.querySelector(target);
      if (node.disabled) throw new Error("Disabled " + target);
      node.click();
    }, selector);
  }
  async function agenda(keys, label) {
    await waitFor(
      (expected) => {
        const agenda = document.querySelector("[data-schedule-agenda]");
        if (!agenda) return false;
        const actual = [...agenda.querySelectorAll("[data-schedule-item]")]
          .map((item) => item.getAttribute("data-schedule-item"))
          .sort();
        return JSON.stringify(actual) === JSON.stringify(expected.slice().sort());
      },
      [keys],
      label,
    );
  }
  async function editor(plan) {
    await waitFor(
      (expected) =>
        document
          .querySelector("[data-case-schedule-editor]")
          ?.getAttribute("data-case-schedule-plan") === expected,
      [plan],
      "exact case editor",
    );
  }
  async function editorClosed() {
    await waitFor(
      () => !document.querySelector("[data-case-schedule-editor]"),
      [],
      "case editor closes after save",
    );
  }
  async function field(name, value) {
    await inPage(
      (field, value) => {
        const input = document.querySelector(`[data-case-schedule-field="${field}"]`);
        const proto =
          input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(input, value);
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
  async function homeMark(date, marked) {
    await waitFor(
      (date, marked) => {
        const node = document.querySelector(`[data-home-calendar-date="${date}"]`);
        return (
          Boolean(node) && (node.getAttribute("data-home-calendar-marked") === "true") === marked
        );
      },
      [date, marked],
      "home marker " + date + " " + marked,
    );
  }
  async function capture(width, height, filename, focus) {
    window.setContentSize(width, height);
    await waitFor((expected) => Math.abs(innerWidth - expected) <= 1, [width], "viewport width");
    await inPage(
      (selector) => document.querySelector(selector)?.scrollIntoView({ block: "center" }),
      focus,
    );
    await inPage(() => {
      for (const animation of document.getAnimations()) {
        if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
      }
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await new Promise((resolve) => setTimeout(resolve, 350));
    const metrics = await inPage((selector) => {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      return {
        width: innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        left: rect?.left,
        right: rect?.right,
      };
    }, focus);
    expect(
      metrics.scrollWidth <= metrics.width + 1 &&
        metrics.left >= -1 &&
        metrics.right <= metrics.width + 1,
      filename + " horizontal overflow: " + JSON.stringify(metrics),
    );
    if (width >= 640 && focus === "[data-schedule-page]") {
      const calendar = await inPage(() => {
        const cells = [...document.querySelectorAll("[data-schedule-date]")];
        const heights = cells.map((cell) => cell.getBoundingClientRect().height);
        let moreLabelCount = 0;
        let labelsFit = true;
        for (const cell of cells) {
          const bounds = cell.getBoundingClientRect();
          const dateLabel = cell.querySelector(":scope > span:first-child > span:first-child");
          const moreLabels = [...cell.querySelectorAll("span")].filter((node) =>
            /^另\s+\d+\s+项$/.test(node.textContent.trim()),
          );
          moreLabelCount += moreLabels.length;
          for (const label of [dateLabel, ...moreLabels]) {
            if (!label) {
              labelsFit = false;
              continue;
            }
            const rect = label.getBoundingClientRect();
            if (
              rect.width <= 0 ||
              rect.height <= 0 ||
              rect.left < bounds.left - 1 ||
              rect.right > bounds.right + 1 ||
              rect.top < bounds.top - 1 ||
              rect.bottom > bounds.bottom + 1
            )
              labelsFit = false;
          }
          if (cell.scrollHeight > cell.clientHeight + 1) labelsFit = false;
        }
        return {
          count: cells.length,
          minHeight: Math.min(...heights),
          maxHeight: Math.max(...heights),
          moreLabelCount,
          labelsFit,
        };
      });
      expect(
        calendar.count === 42 && calendar.maxHeight - calendar.minHeight <= 1,
        "desktop calendar dates must share one height: " + JSON.stringify(calendar),
      );
      expect(
        calendar.moreLabelCount >= 1 && calendar.labelsFit,
        "calendar dates and additional-item counts must stay inside their cells: " +
          JSON.stringify(calendar),
      );
      metrics.calendar = calendar;
    }
    // A hidden Windows window may finish layout before its captured compositor frame.
    // Warm the capture surface, then retain only a frame with stable geometry.
    await window.webContents.capturePage();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await inPage(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      const captured = await window.webContents.capturePage();
      const after = await inPage((selector) => {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        return {
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          left: rect?.left,
          right: rect?.right,
        };
      }, focus);
      if (
        Math.abs(after.left - metrics.left) <= 1 &&
        Math.abs(after.right - metrics.right) <= 1 &&
        after.scrollWidth <= after.width + 1
      ) {
        fs.writeFileSync(path.join(evidenceDir, filename), captured.toPNG());
        screenshots.push({ filename, width, height, metrics, after });
        return;
      }
    }
    throw new Error(filename + " did not settle before capture");
  }
}
