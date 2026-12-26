const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const evidencePath = path.join(
  root,
  ".superpowers",
  "sdd",
  "2026-09-11-holiday-calendar",
  "holiday-startup-verification.json",
);

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  const entry = path.join(root, "out", "main", "index.js");
  await fs.access(entry);
  await fs.access(path.join(root, "out", "preload", "index.cjs"));
  await fs.access(path.join(root, "out", "renderer", "index.html"));
  const temporary = await fs.mkdtemp(path.join(root, ".tmp-holiday-startup-"));
  try {
    const sharedPath = path.join(root, "src", "shared", "holiday-calendar.ts");
    const fixtureModule = new Module(sharedPath, module);
    const compiled = ts.transpileModule(await fs.readFile(sharedPath, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: sharedPath,
    });
    fixtureModule._compile(compiled.outputText, sharedPath);
    const fixture = fixtureModule.exports.BUILTIN_HOLIDAY_CALENDARS.find(
      (calendar) => calendar.year === 2026,
    );
    assert.equal(fixture.days.length, 39);
    const runner = path.join(temporary, "startup-runner.cjs");
    const profile = path.join(temporary, "app-data");
    await fs.mkdir(profile);
    await fs.writeFile(runner, `(${runElectronStartup.toString()})();`);
    const results = [];
    for (const mode of ["fixture-online", "offline"]) {
      const resultPath = path.join(temporary, `${mode}-result.json`);
      const configPath = path.join(temporary, `${mode}-config.json`);
      await fs.writeFile(
        configPath,
        JSON.stringify({ root, temporary, profile, entry, mode, resultPath, fixture }),
      );
      await launch(runner, configPath);
      results.push(JSON.parse(await fs.readFile(resultPath, "utf8")));
    }
    assert.equal(
      results[0].userData,
      results[1].userData,
      "Launches did not reuse the same isolated profile",
    );
    assert.equal(results[0].finalSource, "online");
    assert.equal(results[1].initialSource, "cache");
    assert.equal(results[1].finalSource, "cache");
    assert.equal(
      results[0].cacheSha256,
      results[1].cacheSha256,
      "Offline reopening altered last good data",
    );
    const report = {
      checkedAt: new Date().toISOString(),
      passed: true,
      entry: path.relative(root, entry),
      entrySha256: createHash("sha256")
        .update(await fs.readFile(entry))
        .digest("hex"),
      environment:
        "Actual production main/preload/renderer with isolated appData and controlled provider responses",
      network:
        "Fixture HTTPS responses on first launch; offline failures on second launch. Actual live provider fetching is verified separately.",
      assertions: [
        "Current year minus one/current year/plus one requested automatically on both production launches",
        "Home and preload usable while holiday downloads remain pending",
        "Authenticated GET snapshot responds before network settles",
        "First launch atomically persists the verified 2026 arrangement",
        "Second launch reads the same cache, checks online again, and preserves it after offline failures",
        "All application files remain inside the isolated workspace temporary profile",
      ],
      launches: results,
    };
    await fs.mkdir(path.dirname(evidencePath), { recursive: true });
    await fs.writeFile(evidencePath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      "Production holiday startup verified: two real launches, automatic annual checks, responsive home and offline cache preservation.",
    );
    console.log(path.relative(root, evidencePath));
  } finally {
    assert(
      path.dirname(temporary) === root &&
        path.basename(temporary).startsWith(".tmp-holiday-startup-"),
      "Unsafe cleanup target",
    );
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

async function launch(runner, configPath) {
  const env = { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_RENDERER_URL;
  await new Promise((resolve, reject) => {
    const child = spawn(require("electron"), [runner, configPath], {
      cwd: root,
      env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const collect = (chunk) => {
      output = `${output}${chunk}`.slice(-12000);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Production startup smoke exceeded 35 seconds"));
    }, 35000);
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.on("exit", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`Production startup smoke exited ${code}: ${output}`));
    });
  });
}

async function runElectronStartup() {
  const assert = require("node:assert/strict");
  const { createHash } = require("node:crypto");
  const fs = require("node:fs/promises");
  const path = require("node:path");
  const { pathToFileURL } = require("node:url");
  const { app } = require("electron");
  let releaseDownloads = () => undefined;
  try {
    const fsSync = require("node:fs");
    const config = JSON.parse(fsSync.readFileSync(process.argv[2], "utf8"));
    const expectedRoot = path.resolve(config.temporary);
    const inside = (target) => {
      const relative = path.relative(expectedRoot, path.resolve(target));
      assert(
        relative && !relative.startsWith("..") && !path.isAbsolute(relative),
        "Application path escaped isolated temporary root",
      );
    };
    inside(config.profile);
    inside(config.resultPath);
    app.setPath("appData", config.profile);
    // Isolate Electron defaults before production main selects its stable userData subdirectory.
    const initialUserData = path.join(config.profile, "bootstrap");
    const sessionData = path.join(config.profile, "session");
    fsSync.mkdirSync(initialUserData, { recursive: true });
    fsSync.mkdirSync(sessionData, { recursive: true });
    app.setPath("userData", initialUserData);
    app.setPath("sessionData", sessionData);
    app.commandLine.appendSwitch("disable-gpu");
    const nativeFetch = globalThis.fetch.bind(globalThis);
    const requests = [];
    const rendererErrors = [];
    let mainWindow;
    const startedAt = Date.now();
    let released = false;
    const downloads = new Promise((resolve) => {
      releaseDownloads = () => {
        released = true;
        resolve();
      };
    });
    globalThis.fetch = async (input, init) => {
      const value = String(input);
      const primary =
        /^https:\/\/raw\.githubusercontent\.com\/NateScarlet\/holiday-cn\/master\/(\d{4})\.json$/.exec(
          value,
        );
      const mirror =
        /^https:\/\/cdn\.jsdelivr\.net\/gh\/NateScarlet\/holiday-cn@master\/(\d{4})\.json$/.exec(
          value,
        );
      if (primary || mirror) {
        const year = Number((primary || mirror)[1]);
        assert.equal(init.redirect, "error");
        requests.push({
          year,
          provider: primary ? "github" : "jsdelivr",
          elapsedMs: Date.now() - startedAt,
        });
        await downloads;
        if (config.mode === "offline") throw new Error("Controlled offline fixture");
        return year === 2026
          ? new Response(JSON.stringify(config.fixture), { status: 200 })
          : new Response("", { status: 404 });
      }
      if (new URL(value).origin.startsWith("http://127.0.0.1:")) return nativeFetch(input, init);
      throw new Error("External network disabled in production startup fixture");
    };
    app.on("browser-window-created", (_, window) => {
      mainWindow = window;
      window.hide();
      window.on("show", () => window.hide());
      window.webContents.on("render-process-gone", (_, details) =>
        rendererErrors.push(details.reason),
      );
      window.webContents.on("preload-error", (_, __, error) => rendererErrors.push(error.message));
    });
    const currentYear = Number(
      new Intl.DateTimeFormat("en", { timeZone: "Asia/Shanghai", year: "numeric" }).format(
        new Date(),
      ),
    );
    const years = [currentYear - 1, currentYear, currentYear + 1];
    assert(
      years.includes(2026),
      "Update the verified annual fixture before running outside the 2026 startup window",
    );
    await import(pathToFileURL(config.entry).href);
    const userData = app.getPath("userData");
    inside(userData);
    assert.equal(path.dirname(userData), config.profile);
    assert.equal(path.basename(userData), "legal-aide-workbench-local");
    const waitFor = async (read, message, timeout = 15000) => {
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const result = await read();
        if (result) return result;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      const debug =
        mainWindow && !mainWindow.isDestroyed()
          ? await mainWindow.webContents
              .executeJavaScript(
                "({body: document.body.innerText.slice(0, 1200), preload: Boolean(window.legalAide?.resources?.list), loading: document.readyState})",
              )
              .catch((error) => ({ error: String(error) }))
          : { window: "missing" };
      throw new Error(`${message}: ${JSON.stringify({ debug, rendererErrors })}`);
    };
    await waitFor(
      () =>
        years.every((year) =>
          requests.some((request) => request.year === year && request.provider === "github"),
        ),
      "Production startup did not request all three annual calendars",
    );
    const home = await waitFor(async () => {
      if (!mainWindow || mainWindow.isDestroyed()) return null;
      try {
        const state = await mainWindow.webContents.executeJavaScript(
          "({home: document.body.innerText.includes('今日行动'), preload: Boolean(window.legalAide?.resources?.list)})",
        );
        return state.home && state.preload ? state : null;
      } catch {
        return null;
      }
    }, "Real production home/preload did not become usable while holiday network was pending");
    assert.equal(released, false);
    assert.equal(home.home, true);
    assert.equal(home.preload, true);
    const homeReadyMs = Date.now() - startedAt;
    const loadedUrl = new URL(mainWindow.webContents.getURL());
    assert.equal(loadedUrl.protocol, "file:");
    const apiBaseUrl = loadedUrl.searchParams.get("apiBaseUrl");
    const apiToken = loadedUrl.searchParams.get("apiToken");
    assert(apiBaseUrl && apiToken, "Production window lost local API connection query parameters");
    const apiOrigin = new URL(apiBaseUrl);
    assert.equal(apiOrigin.hostname, "127.0.0.1");
    const getSnapshot = async () => {
      const response = await nativeFetch(`${apiBaseUrl}/api/holidays?years=${years.join(",")}`, {
        headers: { "x-legal-aide-api-token": apiToken },
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    const initialAt = Date.now();
    const initial = await getSnapshot();
    const snapshotBeforeNetworkMs = Date.now() - initialAt;
    assert(snapshotBeforeNetworkMs < 1500, "Cached GET snapshot blocked on holiday network");
    assert.equal(initial.refreshing, true);
    const initialCalendar = initial.calendars.find((calendar) => calendar.year === 2026);
    assert.equal(initialCalendar?.source, config.mode === "fixture-online" ? "builtin" : "cache");
    assert.equal(initialCalendar.days.length, 39);
    const cacheFile = path.join(userData, "holiday-calendar", "2026.json");
    inside(cacheFile);
    const priorBytes = config.mode === "offline" ? await fs.readFile(cacheFile, "utf8") : null;
    const primaryRequestsBeforeRead = requests
      .filter((request) => request.provider === "github")
      .map((request) => request.year)
      .sort();
    assert.deepEqual(
      primaryRequestsBeforeRead,
      [...years].sort(),
      "Repeated or missing automatic startup fetch",
    );
    releaseDownloads();
    const final = await waitFor(async () => {
      const result = await getSnapshot();
      return result.refreshing ? null : result;
    }, "Holiday refresh did not settle");
    const finalCalendar = final.calendars.find((calendar) => calendar.year === 2026);
    assert.equal(finalCalendar?.source, config.mode === "fixture-online" ? "online" : "cache");
    assert.equal(finalCalendar.days.length, 39);
    assert.equal(finalCalendar.days.find((day) => day.date === "2026-09-20").isOffDay, false);
    const cacheBytes = await fs.readFile(cacheFile, "utf8");
    assert.equal(JSON.parse(cacheBytes).days.length, 39);
    if (priorBytes !== null)
      assert.equal(cacheBytes, priorBytes, "Offline startup damaged persisted data");
    assert.deepEqual(rendererErrors, []);
    const report = {
      mode: config.mode,
      userData,
      requestedYears: years,
      requests,
      homeReadyMs,
      snapshotBeforeNetworkMs,
      initialSource: initialCalendar.source,
      finalSource: finalCalendar.source,
      initialRefreshing: initial.refreshing,
      finalRefreshing: final.refreshing,
      preloadAvailable: home.preload,
      cacheDays: JSON.parse(cacheBytes).days.length,
      cacheSha256: createHash("sha256").update(cacheBytes).digest("hex"),
      unavailableYears: final.unavailableYears,
      rendererErrors,
    };
    await fs.writeFile(config.resultPath, JSON.stringify(report));
    app.quit();
  } catch (error) {
    releaseDownloads();
    console.error(error);
    app.exit(1);
  }
}
