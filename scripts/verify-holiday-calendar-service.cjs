const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const fsSync = require("node:fs");
const path = require("node:path");

const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const previousTsLoader = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const compiled = ts.transpileModule(fsSync.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  module._compile(compiled.outputText, filename);
};
const { createHolidayCalendarService } = require("../src/main/holiday-calendar-service.ts");
const {
  BUILTIN_HOLIDAY_CALENDARS,
  getHolidayDateInfo,
} = require("../src/shared/holiday-calendar.ts");
if (previousTsLoader) require.extensions[".ts"] = previousTsLoader;
else delete require.extensions[".ts"];

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main() {
  const temporary = await fs.mkdtemp(path.join(root, ".tmp-holiday-calendar-"));
  try {
    await run(temporary);
  } finally {
    assert(
      path.dirname(temporary) === root &&
        path.basename(temporary).startsWith(".tmp-holiday-calendar-"),
    );
    await fs.rm(temporary, { recursive: true, force: true });
  }
}

function payload(year = 2026) {
  const base = structuredClone(BUILTIN_HOLIDAY_CALENDARS[0]);
  return {
    year,
    papers: base.papers,
    days: base.days.map((day) => ({ ...day, date: String(year) + day.date.slice(4) })),
  };
}
const now = () => new Date("2026-09-11T08:00:00.000Z");
const json = (value) => new Response(JSON.stringify(value), { status: 200 });
const offline = async () => {
  throw new Error("offline");
};

async function run(temporary) {
  const builtin = BUILTIN_HOLIDAY_CALENDARS[0];
  assert.equal(builtin.days.length, 39);
  assert.equal(builtin.days.filter((day) => day.isOffDay).length, 33);
  assert.deepEqual(
    builtin.days.filter((day) => !day.isOffDay).map((day) => day.date),
    ["2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10"],
  );
  assert.equal(getHolidayDateInfo("2026-09-20", [builtin]).day.name, "国庆节");
  assert.equal(getHolidayDateInfo("2026-10-10", [builtin]).day.isOffDay, false);
  assert.deepEqual(getHolidayDateInfo("2026-02-30", [builtin]), { day: null, knownYear: false });
  assert.deepEqual(getHolidayDateInfo("bad", [builtin]), { day: null, knownYear: false });
  assert.deepEqual(getHolidayDateInfo("2027-01-01", [builtin]), { day: null, knownYear: false });
  const laterNotice = {
    ...payload(2027),
    source: "online",
    updatedAt: null,
    days: [{ name: "元旦", date: "2026-12-31", isOffDay: true }],
  };
  const earlierNotice = {
    ...builtin,
    days: [...builtin.days, { name: "旧安排", date: "2026-12-31", isOffDay: false }],
  };
  assert.equal(getHolidayDateInfo("2026-12-31", [laterNotice, earlierNotice]).day.isOffDay, true);
  assert.equal(getHolidayDateInfo("2026-12-31", [laterNotice]).knownYear, false);
  assert.equal(
    getHolidayDateInfo("2027-01-01", [{ ...laterNotice, days: [], papers: [] }]).knownYear,
    false,
  );

  let unblock;
  let initialCalls = 0;
  const gate = new Promise((resolve) => {
    unblock = resolve;
  });
  const initial = createHolidayCalendarService({
    now,
    fetchImpl: async () => {
      initialCalls += 1;
      await gate;
      return json(payload());
    },
  });
  const started = Date.now();
  const instant = await initial.getSnapshot([2026]);
  assert(Date.now() - started < 500, "Snapshot blocked on the network");
  assert.equal(instant.calendars[0].source, "builtin");
  assert.equal(instant.refreshing, true);
  const refreshing = initial.refresh([2026]);
  const concurrent = initial.refresh([2026]);
  await initial.getSnapshot([2026]);
  unblock();
  await Promise.all([refreshing, concurrent]);
  assert.equal(initialCalls, 1, "Concurrent refresh requests were not coalesced");
  assert.equal((await initial.getSnapshot([2026])).refreshing, false);
  assert.equal(initialCalls, 1, "Polling triggered a duplicate update");
  await initial.refresh([2026]);
  assert.equal(initialCalls, 2, "An explicit refresh must check again");

  const cacheDir = path.join(temporary, "cache");
  let sourceCalls = 0;
  const online = createHolidayCalendarService({
    cacheDir,
    now,
    fetchImpl: async (input, init) => {
      const url = String(input);
      assert.equal(init.redirect, "error");
      assert.equal(init.headers.Accept, "application/json");
      sourceCalls += 1;
      if (sourceCalls === 1) {
        assert.equal(
          url,
          "https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/2026.json",
        );
        throw new Error("primary unavailable");
      }
      assert.equal(url, "https://cdn.jsdelivr.net/gh/NateScarlet/holiday-cn@master/2026.json");
      return json(payload());
    },
  });
  const synced = await online.refresh([2026]);
  assert.equal(synced.calendars[0].source, "online");
  assert.equal(synced.checkedAt, now().toISOString());
  assert.equal(synced.error, null);
  const cachePath = path.join(cacheDir, "2026.json");
  const goodCache = await fs.readFile(cachePath, "utf8");
  assert.equal(JSON.parse(goodCache).days.length, 39);
  assert.deepEqual(
    await fs.readdir(cacheDir),
    ["2026.json"],
    "Atomic writes leaked temporary files",
  );

  let restartCalls = 0;
  const restarted = createHolidayCalendarService({
    cacheDir,
    now,
    fetchImpl: async () => {
      restartCalls += 1;
      throw new Error("offline");
    },
  });
  const restored = await restarted.getSnapshot([2026]);
  assert.equal(restored.calendars[0].source, "cache");
  await restarted.refresh([2026]);
  assert.equal(restartCalls, 2, "Opening after restart must automatically check both sources");
  assert.equal((await restarted.getSnapshot([2026])).calendars[0].source, "cache");
  assert.equal(restartCalls, 2);
  assert.equal(await fs.readFile(cachePath, "utf8"), goodCache, "Failure damaged last good cache");

  const stale = JSON.parse(goodCache);
  stale.updatedAt = "2025-01-01T00:00:00.000Z";
  await fs.writeFile(cachePath, JSON.stringify(stale));
  const staleService = createHolidayCalendarService({ cacheDir, now, fetchImpl: offline });
  assert.equal(
    (await staleService.refresh([2026])).calendars[0].source,
    "cache",
    "Offline stale data should remain usable",
  );
  await fs.writeFile(cachePath, goodCache);

  const badPayloads = [
    null,
    { ...payload(), days: [payload().days[0]] },
    { ...payload(), days: payload().days.filter((day) => day.name !== "中秋节") },
    { ...payload(), year: 2025 },
    { ...payload(), days: [], papers: [] },
    { ...payload(), days: [] },
    { ...payload(), papers: ["https://www.gov.cn.evil.example/notice"] },
    { ...payload(), papers: ["javascript:alert(1)"] },
    { ...payload(), papers: ["https://user@www.gov.cn/notice"] },
    { ...payload(), days: [{ name: "元旦", date: "2026-02-30", isOffDay: true }] },
    { ...payload(), days: [{ name: "元旦", date: "2028-01-01", isOffDay: true }] },
    { ...payload(), days: [{ name: "元旦", date: "2026-01-01", isOffDay: "false" }] },
    { ...payload(), days: [payload().days[0], payload().days[0]] },
  ];
  for (const invalid of badPayloads) {
    const service = createHolidayCalendarService({
      cacheDir,
      now,
      fetchImpl: async () => json(invalid),
    });
    const result = await service.refresh([2026]);
    assert.equal(result.calendars[0].source, "cache");
    assert.equal(result.calendars[0].days.length, 39);
    assert(result.error);
    assert.equal(
      await fs.readFile(cachePath, "utf8"),
      goodCache,
      "Malformed data overwrote last good cache",
    );
  }

  const unpublished = createHolidayCalendarService({
    cacheDir,
    now,
    fetchImpl: async () => json({ year: 2027, days: [], papers: [] }),
  });
  const nextYear = await unpublished.refresh([2027]);
  assert.deepEqual(nextYear.unavailableYears, [2027]);
  assert.deepEqual(nextYear.calendars, []);
  await assert.rejects(fs.stat(path.join(cacheDir, "2027.json")), { code: "ENOENT" });
  const corruptDir = path.join(temporary, "corrupt");
  await fs.mkdir(corruptDir);
  for (const badCache of [
    "{broken",
    JSON.stringify({ ...payload(2027), version: 2, updatedAt: now().toISOString() }),
    JSON.stringify({ ...payload(2027), version: 1, updatedAt: "2027-01-01T00:00:00.000Z" }),
  ]) {
    await fs.writeFile(path.join(corruptDir, "2027.json"), badCache);
    const service = createHolidayCalendarService({ cacheDir: corruptDir, now, fetchImpl: offline });
    assert.deepEqual((await service.refresh([2027])).unavailableYears, [2027]);
  }

  const neighbor = createHolidayCalendarService({
    now,
    fetchImpl: async () =>
      json({
        ...payload(),
        days: [...payload().days, { name: "元旦", date: "2025-12-31", isOffDay: true }],
      }),
  });
  assert.equal((await neighbor.refresh([2026])).calendars[0].days.length, 40);

  for (const oversized of [
    () => new Response("{}", { headers: { "content-length": "300000" } }),
    () => new Response("x".repeat(300000)),
    () => new Response("{incomplete"),
  ]) {
    const service = createHolidayCalendarService({
      cacheDir,
      now,
      fetchImpl: async () => oversized(),
    });
    assert.equal((await service.refresh([2026])).calendars[0].source, "cache");
    assert.equal(await fs.readFile(cachePath, "utf8"), goodCache);
  }

  let aborted = 0;
  const timeout = createHolidayCalendarService({
    now,
    timeoutMs: 30,
    fetchImpl: (_, init) => {
      init.signal.addEventListener("abort", () => {
        aborted += 1;
      });
      return new Promise(() => {});
    },
  });
  const timeoutStart = Date.now();
  const timedOut = await timeout.refresh([2026]);
  assert(Date.now() - timeoutStart < 1000, "Unresponsive fetch escaped its deadline");
  assert.equal(aborted, 2);
  assert.equal(timedOut.calendars[0].source, "builtin");
  assert.equal(timedOut.refreshing, false);

  const slowBody = createHolidayCalendarService({
    now,
    timeoutMs: 30,
    fetchImpl: async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("{"));
          },
        }),
      ),
  });
  const slowStart = Date.now();
  assert.equal((await slowBody.refresh([2026])).calendars[0].source, "builtin");
  assert(Date.now() - slowStart < 1000, "Stalled response body escaped its deadline");

  await assert.rejects(online.getSnapshot([2026.5]));
  await assert.rejects(online.getSnapshot(Array.from({ length: 13 }, (_, index) => 2026 + index)));
  const copy = await initial.getSnapshot([2026]);
  copy.calendars[0].days[0].name = "changed";
  assert.equal((await initial.getSnapshot([2026])).calendars[0].days[0].name, "元旦");

  if (process.argv.includes("--live")) {
    const live = createHolidayCalendarService({
      cacheDir: path.join(temporary, "live"),
      timeoutMs: 8000,
    });
    const result = await live.refresh([2026, 2027]);
    assert.equal(
      result.calendars.find((calendar) => calendar.year === 2026)?.source,
      "online",
      result.error ?? "Live holiday request failed",
    );
    assert.equal(result.calendars.find((calendar) => calendar.year === 2026)?.days.length, 39);
    assert.deepEqual(
      result.unavailableYears,
      [2027],
      "Recheck this expectation after publication of the 2027 notice",
    );
    console.log("Holiday calendar live update: 2026 downloaded, 2027 correctly unavailable.");
  }
  console.log(
    "Holiday calendar service: builtin dates, instant cache, coalescing, restart, offline preservation, validation, adjacent years, size limits and deadlines passed.",
  );
}
