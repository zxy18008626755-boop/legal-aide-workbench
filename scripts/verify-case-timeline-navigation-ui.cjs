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
  const tempDir = fs.mkdtempSync(path.join(root, ".tmp-case-timeline-navigation-ui-"));
  const createdTempPath = fs.realpathSync(tempDir);
  try {
    const runnerSourcePath = path.join(tempDir, "case-timeline-navigation-ui-runner.ts");
    const runnerPath = path.join(tempDir, "case-timeline-navigation-ui-runner.cjs");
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

    const harnessSource = path.join(tempDir, "timeline-harness.tsx");
    fs.writeFileSync(
      harnessSource,
      [
        'import { createRoot } from "react-dom/client";',
        'import { CaseLegalTimeline } from "../src/components/case-legal-timeline";',
        'const root = createRoot(document.getElementById("root"));',
        "const events = [];",
        'let props = { caseId: "keyboard", caseType: "criminal", orientation: "horizontal", items: Array.from({ length: 12 }, (_, index) => ({ id: "stage-" + index, stageCode: "stage-" + index, title: "程序阶段 " + index, status: index === 9 ? "running" : "not_started", isCurrent: index === 9, durationLabel: "30 日", ruleTitle: null, startDate: null, dueDate: null, remainingDays: null, legalBasis: null, linkedFileCount: 0, nextStageCodes: [] })) };',
        'const render = (updates = {}) => { props = { ...props, ...updates }; root.render(<div id="timeline-harness-container" style={{ padding: 24, width: 650, maxWidth: "100%", boxSizing: "border-box" }}><CaseLegalTimeline {...props} onSelectStage={(code) => events.push("select:" + code)} onBindFile={(code) => events.push("bind:" + code)} /></div>); };',
        "Object.assign(window, { timelineHarness: { events, render, items: props.items } }); render();",
      ].join("\n"),
    );
    await build({
      entryPoints: [harnessSource],
      outfile: path.join(tempDir, "timeline-harness.js"),
      bundle: true,
      platform: "browser",
      format: "iife",
      target: "chrome142",
      jsx: "automatic",
      alias: { "@": path.join(root, "src") },
      logLevel: "silent",
    });
    const styles = fs
      .readdirSync(path.join(root, "out", "renderer", "assets"))
      .filter((file) => file.endsWith(".css"))
      .map((file) => '<link rel="stylesheet" href="../out/renderer/assets/' + file + '">')
      .join("");
    fs.writeFileSync(
      path.join(tempDir, "timeline-harness.html"),
      '<!doctype html><html><head><meta charset="utf-8">' +
        styles +
        '</head><body><div id="root"></div><script src="./timeline-harness.js"></script></body></html>',
    );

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
      throw new Error(
        `Electron timeline navigation verification failed with status ${result.status}.`,
      );
    }
  } finally {
    // Never derive a deletion target from a glob, another process, or user data.
    if (fs.existsSync(tempDir)) {
      const resolvedTarget = fs.realpathSync(tempDir);
      if (
        resolvedTarget !== createdTempPath ||
        path.dirname(resolvedTarget) !== root ||
        !path.basename(resolvedTarget).startsWith(".tmp-case-timeline-navigation-ui-") ||
        fs.lstatSync(tempDir).isSymbolicLink()
      ) {
        throw new Error(`Refusing to remove an unexpected temporary path: ${tempDir}`);
      }
      fs.rmSync(resolvedTarget, { recursive: true, force: true });
    }
  }
}

// Uses a temporary database, actual production file/hash renderer and real Electron scrolling.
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
}) {
  const apiToken = "timeline-navigation-fixture";
  const dbPath = path.join(tempRoot, "timeline.sqlite");
  const evidenceDir = path.join(
    projectRoot,
    ".superpowers",
    "sdd",
    "2026-09-11-timeline-navigation",
  );
  const checks = [],
    screenshots = [],
    errors = [];
  let db, repositories, apiServer, window;
  const profile = path.join(tempRoot, "electron-profile");
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(evidenceDir, { recursive: true });
  app.setPath("userData", profile);
  app.commandLine.appendSwitch("disable-gpu");
  try {
    await app.whenReady();
    db = openDatabase(dbPath);
    runMigrations(db, path.join(projectRoot, "migrations"));
    repositories = createRepositories(db);
    for (const [id, name] of [
      ["timeline-a", "星河建设执行案件"],
      ["timeline-b", "远航建设执行案件"],
    ]) {
      repositories.upsert("matters", {
        id,
        name,
        type: "民事案件",
        status: "进行中",
        stage: "civil_execution_escalation_milestone",
        start_date: "2026-09-01",
      });
      repositories.upsert("case_deadline_positions", {
        id: id + "-position",
        case_id: id,
        case_type: "civil",
        current_stage_code: "civil_execution_escalation_milestone",
        deadline_rule_id: "civil_execution_escalation_milestone",
        start_date: "2026-09-01",
      });
    }
    apiServer = await createApiServer(
      repositories,
      new FileStore(path.join(tempRoot, "data")),
      apiToken,
      {
        diagnostics: { dbPath, dataRoot: path.join(tempRoot, "data") },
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
    await window.loadFile(path.join(projectRoot, "out", "renderer", "index.html"), {
      query: { apiBaseUrl: apiServer.url, apiToken },
      hash: "/case-timeline?matterId=timeline-a",
    });
    await resizeViewport(1280, 900);
    await current("timeline-a", "civil_execution_escalation_milestone");
    const initial = await metrics();
    expect(
      initial.left > 0 && initial.visible,
      "far-right current stage is visible on initial load: " + JSON.stringify(initial),
    );
    expect(
      initial.outer.every((item) => Math.abs(item.top) <= 1 && Math.abs(item.left) <= 1),
      "initial auto positioning never moves the outer page",
    );
    checks.push(
      "Initial file/hash renderer opens a late civil stage inside the timeline without scrolling the outer page.",
    );

    await capture(1280, 900, "timeline-navigation-1280.png");
    await resizeViewport(430, 932);
    expect(
      (await metrics()).visible,
      "untouched current remains fully visible after 1280 to 430: " +
        JSON.stringify({ initial, narrowedCurrent: await metrics() }),
    );
    await capture(430, 932, "timeline-current-resize-430.png");
    await resizeViewport(1280, 900);
    expect(
      (await metrics()).visible,
      "untouched current remains fully visible after returning to 1280: " +
        JSON.stringify(await metrics()),
    );
    await capture(1280, 900, "timeline-current-returned-1280.png");
    checks.push(
      "Without deliberate browsing, the production page follows its current stage through 1280 to 430 to 1280, keeping the full card visible.",
    );

    const historyCode = await inPage(() =>
      document.querySelectorAll("[data-stage-code]")[2].getAttribute("data-stage-code"),
    );
    await browseHistory(historyCode, "start");
    await nativeStageClick(historyCode);
    await selectedDetail(historyCode);
    await resizeViewport(430, 932);
    await readingStage(historyCode, "manual history after narrowing");
    await selectedDetail(historyCode);
    await capture(430, 932, "timeline-history-resize-430.png", historyCode);
    await resizeViewport(1280, 900);
    await readingStage(historyCode, "manual history after widening");
    await selectedDetail(historyCode);
    await capture(1280, 900, "timeline-history-returned-1280.png", historyCode);
    checks.push(
      "Selecting a historical stage then narrowing and widening preserves that readable card and its selected detail, rather than returning to the current stage.",
    );
    const atHistory = await metrics();
    repositories.upsert("documents", {
      id: "timeline-file",
      matter_id: "timeline-a",
      file_name: "二审材料.pdf",
      linked_stage_code: "civil_execution_escalation_milestone",
      sent: false,
    });
    await refresh();
    await waitFor(
      () => {
        const rows = [...document.querySelectorAll('[data-stage-current="true"] div')];
        return rows.some((row) => row.textContent.replace(/\s+/g, "") === "文件1个");
      },
      [],
      "real document query refreshed",
    );
    await selectedDetail(historyCode);
    await readingStage(historyCode, "refreshed selected history");
    const refreshed = await metrics();
    expect(
      Math.abs(refreshed.left - atHistory.left) <= 1,
      "ordinary data refresh preserves manual history position",
    );
    equalOuter(atHistory, refreshed, "data refresh");
    checks.push(
      "An actual document database change refetches into the current card while preserving manual history navigation.",
    );

    const beforeReturn = await metrics();
    await click("[data-timeline-return-current]");
    await waitFor(
      () => {
        const viewport = document.querySelector("[data-timeline-viewport]");
        const card = document.querySelector('[data-stage-current="true"]');
        const a = viewport.getBoundingClientRect(),
          b = card.getBoundingClientRect();
        return b.left >= a.left - 1 && b.right <= a.right + 1;
      },
      [],
      "return current visible",
    );
    await selectedDetail("civil_execution_escalation_milestone");
    equalOuter(beforeReturn, await metrics(), "return-current control");
    await resizeViewport(430, 932);
    expect(
      (await metrics()).visible,
      "return-current re-enters follow mode at 430: " + JSON.stringify(await metrics()),
    );
    await selectedDetail("civil_execution_escalation_milestone");
    await capture(430, 932, "timeline-return-current-follow-430.png");
    await resizeViewport(1280, 900);
    expect((await metrics()).visible, "return-current follows current again at 1280");
    checks.push(
      "Return-current restores the current card and detail with no outer-page movement, and resumes following through subsequent viewport changes.",
    );
    const dotCode = await inPage(() => {
      const viewport = document.querySelector("[data-timeline-viewport]").getBoundingClientRect();
      const card = [...document.querySelectorAll('[data-stage-current="false"]')].find((node) => {
        const r = node.getBoundingClientRect();
        return r.left >= viewport.left && r.right <= viewport.right;
      });
      if (!card) throw Error("No visible noncurrent dot fixture");
      return card.getAttribute("data-stage-code");
    });
    await nativeStageClick(dotCode, "dot");
    await selectedDetail(dotCode);
    await resizeViewport(430, 932);
    await readingStage(dotCode, "noncentral historical dot remains after narrowing");
    await selectedDetail(dotCode);
    await capture(430, 932, "timeline-dot-history-430.png", dotCode);
    await resizeViewport(1280, 900);
    await readingStage(dotCode, "historical dot remains after widening");
    await selectedDetail(dotCode);
    checks.push(
      "Native pointer activation of a noncentral historical stage dot keeps that card and its selected detail through narrow and wide layouts.",
    );

    await goBoundary("left");
    await inPage(() => {
      const select = document.querySelector("[data-case-context-select]");
      select.value = "timeline-b";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await current("timeline-b", "civil_execution_escalation_milestone");
    await selectedDetail("civil_execution_escalation_milestone");
    expect(
      (await metrics()).left > 0,
      "a different case with the same stage code resets navigation",
    );
    checks.push("Changing case resets to its current stage even when the stage code is identical.");

    await browseHistory(historyCode);
    await nativeStageClick(historyCode);
    await selectedDetail(historyCode);
    const beforeStage = await metrics();
    repositories.upsert("matters", {
      id: "timeline-b",
      name: "远航建设执行案件",
      type: "民事案件",
      status: "进行中",
      stage: "civil_second_instance_judgment_appeal",
      start_date: "2026-09-01",
    });
    repositories.upsert("case_deadline_positions", {
      id: "timeline-b-position",
      case_id: "timeline-b",
      case_type: "civil",
      current_stage_code: "civil_second_instance_judgment_appeal",
      deadline_rule_id: "civil_second_instance_judgment_appeal",
      start_date: "2026-09-01",
    });
    await refresh();
    await current("timeline-b", "civil_second_instance_judgment_appeal");
    await selectedDetail("civil_second_instance_judgment_appeal");
    equalOuter(beforeStage, await metrics(), "current-stage data change");
    checks.push(
      "A real current-stage change repositions the matching card without scrolling the outer page.",
    );

    await capture(430, 932, "timeline-navigation-430.png");
    await goBoundary("left");
    const mobileHistory = await metrics();
    await click("[data-timeline-next]");
    await waitFor(
      () => document.querySelector("[data-timeline-viewport]").scrollLeft > 1,
      [],
      "right browse moves inside viewport",
    );
    equalOuter(mobileHistory, await metrics(), "mobile next button");
    await goBoundary("right");
    await goBoundary("left");
    checks.push(
      "Both viewport sizes fit the page; left/right controls move internally and disable at their respective boundaries.",
    );

    window.webContents.debugger.attach("1.3");
    await window.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    expect(
      await inPage(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
      "reduced motion emulation active",
    );
    const reduced = await inPage(() => {
      const viewport = document.querySelector("[data-timeline-viewport]");
      const behavior = [];
      const original = viewport.scrollTo;
      viewport.scrollTo = function (options) {
        behavior.push(options.behavior);
        return original.call(this, options);
      };
      document.querySelector("[data-timeline-return-current]").click();
      viewport.scrollTo = original;
      return behavior;
    });
    expect(
      reduced.length === 1 && reduced[0] === "auto",
      "reduced-motion return uses instant scrolling",
    );
    checks.push("Reduced-motion preference uses instant navigation.");
    window.webContents.debugger.detach();

    await keyboardChecks();
    expect(errors.length === 0, "no renderer errors: " + errors.join(" | "));
    fs.writeFileSync(
      path.join(evidenceDir, "timeline-navigation-ui-verification.json"),
      JSON.stringify(
        {
          passed: true,
          checkedAt: new Date().toISOString(),
          checks,
          screenshots,
          rendererErrors: errors,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      "TIMELINE_NAVIGATION_UI_PASS=1 CHECKS=" +
        checks.length +
        " SCREENSHOTS=" +
        screenshots.length,
    );
  } catch (error) {
    if (window && !window.isDestroyed())
      fs.writeFileSync(
        path.join(evidenceDir, "timeline-navigation-failure.png"),
        (await window.webContents.capturePage()).toPNG(),
      );
    fs.writeFileSync(
      path.join(evidenceDir, "timeline-navigation-ui-failure.json"),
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

  function expect(condition, message) {
    if (!condition) throw new Error(message);
  }
  async function inPage(fn, ...args) {
    return window.webContents.executeJavaScript(
      "(" + fn.toString() + ")(..." + JSON.stringify(args) + ")",
    );
  }
  async function waitFor(fn, args, label, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await inPage(fn, ...args)) return;
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    throw new Error(
      "Timed out: " +
        label +
        " " +
        JSON.stringify(
          await inPage(() => ({
            hash: location.hash,
            text: document.body.innerText.slice(0, 2000),
          })),
        ),
    );
  }
  async function settled() {
    await inPage(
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
  async function refresh() {
    await inPage(() => {
      // A hidden test window does not receive OS visibility transitions. Exercise
      // the browser lifecycle event used by React Query without reaching into React.
      const descriptor = Object.getOwnPropertyDescriptor(document, "visibilityState");
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      window.dispatchEvent(new Event("visibilitychange"));
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
      window.dispatchEvent(new Event("visibilitychange"));
      if (descriptor) Object.defineProperty(document, "visibilityState", descriptor);
      else delete document.visibilityState;
    });
  }
  async function current(caseId, stage) {
    await waitFor(
      (caseId, stage) => {
        const root = document.querySelector('[data-case-id="' + caseId + '"]');
        const viewport = root?.querySelector("[data-timeline-viewport]");
        const card = root?.querySelector('[data-stage-current="true"]');
        if (!viewport || !card || card.getAttribute("data-stage-code") !== stage) return false;
        const a = viewport.getBoundingClientRect(),
          b = card.getBoundingClientRect();
        return b.left >= a.left - 1 && b.right <= a.right + 1;
      },
      [caseId, stage],
      "current stage positioned " + caseId + "/" + stage,
    );
    await settled();
  }
  async function click(selector) {
    await inPage((selector) => {
      const button = document.querySelector(selector);
      if (!button || button.disabled) throw new Error("Missing/disabled button: " + selector);
      button.click();
    }, selector);
  }
  async function metrics() {
    return inPage(() => {
      const viewport = document.querySelector("[data-timeline-viewport]");
      const current = document.querySelector('[data-stage-current="true"]');
      const a = viewport.getBoundingClientRect(),
        b = current?.getBoundingClientRect();
      const outer = [];
      for (let node = viewport.parentElement; node; node = node.parentElement) {
        outer.push({ tag: node.tagName, top: node.scrollTop, left: node.scrollLeft });
      }
      return {
        width: innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        left: viewport.scrollLeft,
        viewportWidth: viewport.clientWidth,
        scrollWidth: viewport.scrollWidth,
        currentWidth: b?.width,
        currentLeft: b?.left,
        currentRight: b?.right,
        viewportLeft: a.left,
        viewportRight: a.right,
        visible: Boolean(b && b.left >= a.left - 1 && b.right <= a.right + 1),
        outer,
        previousDisabled: document.querySelector("[data-timeline-previous]").disabled,
        nextDisabled: document.querySelector("[data-timeline-next]").disabled,
      };
    });
  }
  function equalOuter(before, after, label) {
    expect(
      JSON.stringify(before.outer) === JSON.stringify(after.outer),
      label +
        " moved outer scrolling: " +
        JSON.stringify({ before: before.outer, after: after.outer }),
    );
  }
  async function goBoundary(side) {
    // Hidden-window compositing may defer smooth animation frames. Boundary
    // controls use the real reduced-motion path; smooth movement is checked once.
    window.webContents.debugger.attach("1.3");
    try {
      await window.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      });
      expect(
        await inPage(() => matchMedia("(prefers-reduced-motion: reduce)").matches),
        "instant boundary navigation enabled",
      );
      const selector = side === "left" ? "[data-timeline-previous]" : "[data-timeline-next]";
      await waitFor(
        () => {
          const viewport = document.querySelector("[data-timeline-viewport]");
          return (
            document.querySelector("[data-timeline-previous]").disabled ===
              viewport.scrollLeft <= 1 &&
            document.querySelector("[data-timeline-next]").disabled ===
              viewport.scrollLeft >= viewport.scrollWidth - viewport.clientWidth - 1
          );
        },
        [],
        "navigation controls match settled scroll position",
      );
      for (let i = 0; i < 40; i += 1) {
        if (await inPage((selector) => document.querySelector(selector).disabled, selector)) break;
        const before = await metrics();
        await click(selector);
        await waitFor(
          (selector, beforeLeft) => {
            const viewport = document.querySelector("[data-timeline-viewport]");
            return (
              Math.abs(viewport.scrollLeft - beforeLeft) > 1 ||
              document.querySelector(selector).disabled
            );
          },
          [selector, before.left],
          "boundary click applies " + side,
        );
        await new Promise((resolve) => setTimeout(resolve, 60));
        equalOuter(before, await metrics(), side + " browse");
      }
      const result = await metrics();
      expect(
        side === "left"
          ? result.previousDisabled && result.left <= 1
          : result.nextDisabled &&
              Math.abs(result.left - (result.scrollWidth - result.viewportWidth)) <= 1,
        side + " boundary: " + JSON.stringify(result),
      );
    } finally {
      await window.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [] });
      window.webContents.debugger.detach();
    }
  }
  async function resizeViewport(width, height) {
    window.setContentSize(width, height);
    await waitFor(
      (width) => Math.abs(innerWidth - width) <= 1,
      [width],
      "viewport resize to " + width,
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 450));
    await settled();
  }
  async function paintAfterResize(width, height) {
    await inPage(async () => {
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
    });
    await resizeViewport(width + 8, height);
    await resizeViewport(width, height);
    await inPage(() =>
      document
        .querySelector("[data-timeline-navigation]")
        .parentElement.scrollIntoView({ block: "center" }),
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  async function stageMetrics(code) {
    return inPage((code) => {
      const viewport = document.querySelector("[data-timeline-viewport]");
      const card = [...document.querySelectorAll("[data-stage-code]")].find(
        (node) => node.getAttribute("data-stage-code") === code,
      );
      if (!viewport || !card) return { visible: false, code };
      const a = viewport.getBoundingClientRect(),
        b = card.getBoundingClientRect();
      return {
        code,
        visible: b.left >= a.left - 1 && b.right <= a.right + 1,
        relativeLeft: b.left - a.left,
        width: b.width,
        viewportWidth: a.width,
        scrollLeft: viewport.scrollLeft,
        current: card.getAttribute("data-stage-current"),
        focused: card.contains(document.activeElement),
      };
    }, code);
  }
  async function browseHistory(code, alignment = "center") {
    await inPage(
      (code, alignment) => {
        const viewport = document.querySelector("[data-timeline-viewport]");
        const card = [...document.querySelectorAll("[data-stage-code]")].find(
          (node) => node.getAttribute("data-stage-code") === code,
        );
        viewport.dispatchEvent(new WheelEvent("wheel", { deltaX: -100, bubbles: true }));
        viewport.scrollTo({
          left:
            viewport.scrollLeft +
            card.getBoundingClientRect().left -
            viewport.getBoundingClientRect().left -
            (alignment === "start"
              ? 20
              : (viewport.clientWidth - card.getBoundingClientRect().width) / 2),
          behavior: "instant",
        });
      },
      code,
      alignment,
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 120));
    await readingStage(code, "deliberately browsed stage");
  }
  async function nativeStageClick(code, target = "card") {
    const attached = window.webContents.debugger.isAttached();
    if (!attached) window.webContents.debugger.attach("1.3");
    try {
      window.webContents.focus();
      await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
        enabled: true,
      });
      const point = await inPage(
        (code, target) => {
          const card = [...document.querySelectorAll("[data-stage-code]")].find(
            (node) => node.getAttribute("data-stage-code") === code,
          );
          const element =
            target === "dot"
              ? card.closest("[data-stage-anchor-code]")?.querySelector(":scope > button")
              : card;
          if (!element) throw Error("Missing native stage target " + code + "/" + target);
          const r = element.getBoundingClientRect();
          const x = r.left + r.width / 2,
            y = target === "dot" ? r.top + r.height / 2 : r.top + Math.min(20, r.height / 2);
          if (x < 0 || x > innerWidth || y < 0 || y > innerHeight)
            throw Error("Native stage target outside viewport " + JSON.stringify({ x, y }));
          return { x, y };
        },
        code,
        target,
      );
      for (const type of ["mousePressed", "mouseReleased"])
        await window.webContents.debugger.sendCommand("Input.dispatchMouseEvent", {
          type,
          button: "left",
          clickCount: 1,
          ...point,
        });
      await settled();
    } finally {
      if (!attached) window.webContents.debugger.detach();
    }
  }
  async function readingStage(code, label) {
    const snapshot = await stageMetrics(code);
    expect(snapshot.visible, label + ": " + JSON.stringify(snapshot));
  }
  async function selectedDetail(code) {
    await waitFor(
      (code) => {
        const detail = document.querySelector("[data-timeline-detail-stage]");
        const card = [...document.querySelectorAll("[data-stage-code]")].find(
          (node) => node.getAttribute("data-stage-code") === code,
        );
        return (
          detail?.getAttribute("data-timeline-detail-stage") === code &&
          card?.getAttribute("data-stage-selected") === "true" &&
          card.getAttribute("aria-pressed") === "true"
        );
      },
      [code],
      "selected detail remains " + code,
    );
  }
  async function containerWidth(width) {
    await inPage((width) => {
      const host = document.querySelector("#timeline-harness-container");
      const viewport = document.querySelector("[data-timeline-viewport]");
      window.__timelineContainerObserved = { requested: width, observed: false };
      host.style.width = width + "px";
      const expected = viewport.clientWidth;
      const observer = new ResizeObserver(() => {
        if (
          viewport.clientWidth === expected &&
          Math.abs(host.getBoundingClientRect().width - width) <= 1
        ) {
          window.__timelineContainerObserved = {
            requested: width,
            observed: true,
            viewportWidth: expected,
          };
          observer.disconnect();
        }
      });
      observer.observe(viewport);
    }, width);
    // DOM-only width changes in a hidden native window can await a compositor
    // frame. Observe the requested geometry, independently of whether it passes.
    await window.webContents.capturePage();
    await waitFor(
      (width) =>
        window.__timelineContainerObserved?.requested === width &&
        window.__timelineContainerObserved.observed,
      [width],
      "ResizeObserver delivered target container geometry " + width,
      4000,
    );
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  async function containerResizeChecks() {
    await inPage(() =>
      window.timelineHarness.render({
        caseId: "resize-harness",
        items: window.timelineHarness.items,
      }),
    );
    await settled();
    await containerWidth(650);
    expect((await metrics()).visible, "new harness case initially follows current");
    await containerWidth(320);
    expect(
      (await metrics()).visible,
      "current remains visible when only container narrows to 320: " +
        JSON.stringify(await metrics()),
    );
    await capture(1280, 900, "timeline-container-current-320.png");
    await containerWidth(900);
    expect((await metrics()).visible, "current follows container growth to 900");
    await browseHistory("stage-3");
    for (const width of [320, 650, 900]) {
      await containerWidth(width);
      await readingStage("stage-3", "history remains through container width " + width);
    }
    await click("[data-timeline-return-current]");
    await new Promise((resolve) => setTimeout(resolve, 650));
    await containerWidth(320);
    expect((await metrics()).visible, "return-current renews follow mode for container narrowing");
    await containerWidth(900);
    expect((await metrics()).visible, "return-current renews follow mode for container widening");
    // A focus action alone must opt into reading this visible historical card.
    const focusCode = await inPage(() => {
      const viewport = document.querySelector("[data-timeline-viewport]").getBoundingClientRect();
      const cards = [...document.querySelectorAll('[data-stage-current="false"]')].filter(
        (node) => {
          const r = node.getBoundingClientRect();
          return r.left >= viewport.left && r.right <= viewport.right;
        },
      );
      const card = cards[0];
      if (!card) throw Error("No visible history card for focus fixture");
      card.focus({ preventScroll: true });
      return card.getAttribute("data-stage-code");
    });
    await containerWidth(320);
    await readingStage(focusCode, "focus-only history remains after container shrink");
    expect((await stageMetrics(focusCode)).focused, "focused historical card retains focus");
    await capture(1280, 900, "timeline-container-focus-320.png", focusCode);
    await inPage(() =>
      window.timelineHarness.render({
        items: [
          ...window.timelineHarness.items,
          { ...window.timelineHarness.items[0], id: "extra-focus", stageCode: "extra-focus" },
        ],
      }),
    );
    await settled();
    await readingStage(focusCode, "focused history survives list refresh");
    await containerWidth(650);
    await readingStage(focusCode, "focused history survives container growth");
    await browseHistory("stage-0");
    checks.push(
      "Independent container changes keep current visible in follow mode and preserve deliberate or focus-only historical reading; returning to current renews follow mode and later data refreshes preserve history.",
    );
  }
  async function capture(width, height, filename, stageCode) {
    window.setContentSize(width, height);
    await waitFor((width) => Math.abs(innerWidth - width) <= 1, [width], "viewport resize");
    // Allow the app shell width transition to finish after a viewport resize.
    await settled();
    await new Promise((resolve) => setTimeout(resolve, 350));
    await paintAfterResize(width, height);
    await inPage(() =>
      document
        .querySelector("[data-timeline-navigation]")
        .parentElement.scrollIntoView({ block: "center" }),
    );
    await settled();
    const snapshot = await metrics();
    expect(
      snapshot.pageWidth <= width + 1 &&
        snapshot.currentWidth <= snapshot.viewportWidth &&
        (stageCode ? (await stageMetrics(stageCode)).visible : snapshot.visible),
      "responsive card bounds: " + JSON.stringify(snapshot),
    );
    const layout = await inPage(() => {
      const nav = document.querySelector("[data-timeline-navigation]");
      const bounds = nav.getBoundingClientRect();
      const controls = [...nav.querySelectorAll("button")].map((node) => {
        const rect = node.getBoundingClientRect();
        return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      });
      const cards = [...document.querySelectorAll("[data-stage-code]")].map(
        (node) => node.getBoundingClientRect().height,
      );
      return {
        left: bounds.left,
        right: bounds.right,
        height: bounds.height,
        controlsFit: controls.every(
          (rect) =>
            rect.left >= bounds.left &&
            rect.right <= bounds.right &&
            rect.top >= bounds.top &&
            rect.bottom <= bounds.bottom,
        ),
        cardMin: Math.min(...cards),
        cardMax: Math.max(...cards),
      };
    });
    expect(
      layout.left >= 0 && layout.right <= width + 1 && layout.controlsFit && layout.height <= 100,
      "compact navigation stays in container: " + JSON.stringify(layout),
    );
    expect(layout.cardMax - layout.cardMin <= 1, "horizontal cards have consistent height");
    await window.webContents.capturePage();
    await new Promise((resolve) => setTimeout(resolve, 250));
    fs.writeFileSync(
      path.join(evidenceDir, filename),
      (await window.webContents.capturePage()).toPNG(),
    );
    screenshots.push({ filename, width, height, stageCode: stageCode ?? null, snapshot, layout });
  }

  async function keyboardChecks() {
    // The standalone fixture loads this same production component to observe actual
    // callback counts, including nested actions which a parent state update can mask.
    window.setContentSize(1280, 900);
    await window.loadFile(path.join(tempRoot, "timeline-harness.html"));
    await waitFor(
      () =>
        Boolean(window.timelineHarness && document.querySelector('[data-stage-current="true"]')),
      [],
      "keyboard fixture",
    );
    await inPage(() =>
      window.timelineHarness.render({
        items: window.timelineHarness.items.filter((item) => item.isCurrent),
      }),
    );
    await settled();
    await inPage(() => window.timelineHarness.render({ items: window.timelineHarness.items }));
    await settled();
    expect(
      (await metrics()).left > 0 && (await metrics()).visible,
      "same-stage partial list finishes loading at its current card",
    );
    await inPage(() => {
      const viewport = document.querySelector("[data-timeline-viewport]");
      viewport.dispatchEvent(new WheelEvent("wheel", { deltaX: -100, bubbles: true }));
      viewport.scrollLeft = 0;
      window.timelineHarness.render({
        items: [
          ...window.timelineHarness.items,
          { ...window.timelineHarness.items[0], id: "extra", stageCode: "extra" },
        ],
      });
    });
    await settled();
    expect(
      (await metrics()).left === 0,
      "a list-shape refresh after manual history browsing does not reset navigation",
    );
    checks.push(
      "Deterministic partial-list loading finds the current stage, while a later list-shape update preserves deliberate history browsing.",
    );
    window.webContents.focus();
    window.webContents.debugger.attach("1.3");
    await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
      enabled: true,
    });
    expect(await inPage(() => document.hasFocus()), "keyboard fixture has Chromium input focus");
    await containerResizeChecks();
    const result = await inPage(() => {
      const api = window.timelineHarness;
      const card = document.querySelector('[data-stage-code="stage-0"]');
      const result = {};
      for (const key of ["Enter", " "]) {
        api.events.length = 0;
        card.focus({ preventScroll: true });
        const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
        card.dispatchEvent(event);
        result[key] = { events: api.events.slice(), prevented: event.defaultPrevented };
      }
      return result;
    });
    for (const key of ["Enter", " "]) {
      expect(
        result[key].prevented &&
          result[key].events.length === 1 &&
          result[key].events[0] === "select:stage-0",
        "card keyboard selection once " + JSON.stringify(result[key]),
      );
    }
    for (const [index, expected] of [
      [0, "select:stage-0"],
      [1, "bind:stage-0"],
    ]) {
      for (const key of ["Enter", "Space"]) {
        await inPage((index) => {
          window.timelineHarness.events.length = 0;
          document
            .querySelector('[data-stage-code="stage-0"]')
            .querySelectorAll("button")
            [index].focus({ preventScroll: true });
        }, index);
        const keyEvent =
          key === "Enter"
            ? {
                key: "Enter",
                code: "Enter",
                windowsVirtualKeyCode: 13,
                text: "\r",
                unmodifiedText: "\r",
              }
            : {
                key: " ",
                code: "Space",
                windowsVirtualKeyCode: 32,
                text: " ",
                unmodifiedText: " ",
              };
        await window.webContents.debugger.sendCommand("Input.dispatchKeyEvent", {
          type: "keyDown",
          ...keyEvent,
        });
        await window.webContents.debugger.sendCommand("Input.dispatchKeyEvent", {
          type: "keyUp",
          ...keyEvent,
        });
        await settled();
        const events = await inPage(() => window.timelineHarness.events.slice());
        expect(
          events.length === 1 && events[0] === expected,
          "nested action keyboard callback once " + key + ": " + JSON.stringify(events),
        );
      }
    }
    await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", {
      enabled: false,
    });
    window.webContents.debugger.detach();
    await inPage(() => window.timelineHarness.render({ orientation: "vertical" }));
    await settled();
    expect(
      await inPage(
        () =>
          !document.querySelector("[data-timeline-navigation]") &&
          !document.querySelector("[data-timeline-viewport]"),
      ),
      "vertical timeline has no horizontal navigation",
    );
    await inPage(() => window.timelineHarness.render({ orientation: "horizontal", items: [] }));
    await settled();
    expect(
      await inPage(() => document.body.textContent.includes("当前案件类型暂未匹配法定期限规则。")),
      "empty timeline still renders safely",
    );
    checks.push(
      "Enter/Space select cards once; native keyboard activation of nested select/bind buttons invokes only the intended callback. Vertical and empty variants remain safe.",
    );
  }
}
