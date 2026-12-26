const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
let checks = 0;
const failures = [];
function check(label, run) {
  try {
    run();
    checks += 1;
    console.log(`PASS ${label}`);
  } catch (error) {
    failures.push(label);
    console.error(`FAIL ${label}: ${error.message}`);
  }
}

const timestamps = {
  created_at: "2026-09-01T08:00:00.000Z",
  updated_at: "2026-09-12T09:00:00.000Z",
};
const matter = (id, type) => ({
  ...timestamps,
  id,
  type,
  name: `${type}案件 ${id}`,
  client: null,
  opponent: null,
  authority: null,
  case_number: null,
  stage: null,
  owner: null,
  assistants: null,
  start_date: null,
  status: "进行中",
  notes: null,
});
const major = (id, patch = {}) => ({
  ...timestamps,
  id,
  matter_id: "civil",
  event_date: "2026-09-15",
  event_type: "程序事项",
  title: `案件事项 ${id}`,
  content: "已收到通知",
  is_major: true,
  related_party: "法院",
  next_action: "准备材料",
  notes: "核对送达记录",
  attachment_link: null,
  ...patch,
});
const calendar = (id, patch = {}) => ({
  ...timestamps,
  id,
  matter_id: "civil",
  event_date: "2026-09-15",
  event_time: "09:30",
  category: "开庭",
  title: `日历事项 ${id}`,
  location: "第一法庭",
  notes: "携带证据原件",
  important: true,
  completed: false,
  ...patch,
});
const matters = [
  matter("civil", "民事"),
  matter("criminal", "刑事案件"),
  matter("bankruptcy", "破产"),
  matter("other", "法律顾问"),
];

async function load(relativePath, overrides = {}) {
  const filename = path.join(root, relativePath);
  const result = await build({
    entryPoints: [filename],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
    plugins: Object.keys(overrides).length
      ? [
          {
            name: "controlled-data-boundaries",
            setup(builder) {
              builder.onResolve({ filter: /.*/ }, ({ path: requested }) =>
                Object.hasOwn(overrides, requested)
                  ? { path: requested, external: true }
                  : undefined,
              );
            },
          },
        ]
      : [],
  });
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  const originalRequire = compiled.require.bind(compiled);
  compiled.require = (requested) =>
    Object.hasOwn(overrides, requested) ? overrides[requested] : originalRequire(requested);
  compiled._compile(result.outputFiles[0].text, filename);
  return compiled.exports;
}

async function main() {
  const service = await load("src/renderer/services/work-schedule-service.ts");
  const context = await load("src/lib/case-context.ts");
  const attention = await load("src/renderer/services/deadline-attention-service.ts");
  const schedule = (patch = {}) =>
    service.buildScheduleEntries({ matters, todos: [], deadlines: [], ...patch });

  check("civil, criminal and bankruptcy aliases support important events; non-cases do not", () => {
    for (const type of [
      "civil",
      "criminal",
      "bankruptcy",
      "民事",
      "民事案件",
      "诉讼",
      "刑事",
      "刑事案件",
      "破产",
      "破产案件",
      "重整",
      "清算",
      " 民事 ",
    ])
      assert.equal(context.supportsCaseMajorEvents(type), true, type);
    for (const type of ["other", "法律顾问", "其他", "", null, undefined])
      assert.equal(context.supportsCaseMajorEvents(type), false, String(type));
  });

  check("important case records from all supported matter types enter the calendar", () => {
    const entries = schedule({
      majorEvents: [
        major("c"),
        major("r", { matter_id: "criminal" }),
        major("b", { matter_id: "bankruptcy" }),
      ],
    });
    assert.equal(entries.length, 3);
    assert.deepEqual(
      new Set(entries.map((entry) => entry.matterId)),
      new Set(["civil", "criminal", "bankruptcy"]),
    );
    for (const entry of entries) {
      assert.equal(entry.kind, "event");
      assert.equal(entry.source, "case-major");
      assert.equal(entry.category, "案件事项");
      assert.equal(entry.important, true);
      assert.equal(entry.completed, false);
      assert.equal(entry.to, "/case-major-events");
      assert.deepEqual(entry.search, { matterId: entry.matterId, focus: entry.recordId });
    }
  });

  check(
    "ordinary, invalid-date, unassociated and unknown-case native records do not enter the calendar",
    () => {
      assert.deepEqual(
        schedule({
          majorEvents: [
            major("ordinary", { is_major: false }),
            major("invalid", { event_date: "2026-02-30" }),
            major("timestamp", { event_date: "2026-09-15T09:00:00Z" }),
            major("missing", { matter_id: "deleted" }),
            major("none", { matter_id: null }),
            major("other", { matter_id: "other" }),
          ],
        }),
        [],
      );
    },
  );

  check(
    "case changes update one calendar projection and clearing importance or deleting removes it",
    () => {
      const original = schedule({ majorEvents: [major("edited")] })[0];
      assert.ok(original, "Expected the case record in the calendar");
      const changed = schedule({
        majorEvents: [
          major("edited", {
            title: "变更后的开庭",
            event_date: "2026-10-01",
            matter_id: "criminal",
            content: "新通知",
          }),
        ],
      });
      assert.equal(changed.length, 1);
      assert.equal(changed[0].id, original.id);
      assert.equal(changed[0].title, "变更后的开庭");
      assert.equal(changed[0].date, "2026-10-01");
      assert.equal(changed[0].matterId, "criminal");
      assert.ok(changed[0].detail.includes("新通知"));
      assert.deepEqual(schedule({ majorEvents: [major("edited", { is_major: false })] }), []);
      assert.deepEqual(schedule({ majorEvents: [] }), []);
    },
  );

  check(
    "colliding original IDs preserve distinct source links and calendar editing targets",
    () => {
      const rawCalendar = calendar("shared");
      const entries = schedule({ events: [rawCalendar], majorEvents: [major("shared")] });
      assert.equal(entries.length, 2);
      assert.equal(new Set(entries.map((entry) => entry.id)).size, 2);
      const calendarEntry = entries.find((entry) => entry.source === "calendar");
      const majorEntry = entries.find((entry) => entry.source === "case-major");
      assert.ok(calendarEntry);
      assert.ok(majorEntry);
      assert.deepEqual(calendarEntry.search, { focus: "shared" });
      assert.equal(service.getCalendarEventForEntry(calendarEntry, [rawCalendar]), rawCalendar);
      assert.equal(service.getCalendarEventForEntry(majorEntry, [rawCalendar]), undefined);
      assert.equal(
        service.getCalendarEventForEntry({ ...calendarEntry, kind: "todo" }, [rawCalendar]),
        undefined,
      );
      assert.equal(
        service.getCalendarEventForEntry({ ...calendarEntry, source: undefined }, [rawCalendar]),
        rawCalendar,
      );
      assert.equal(service.getCalendarEventForEntry(calendarEntry, []), undefined);
    },
  );

  check(
    "case records retain case filtering, upcoming appointments and exclusion from legal deadline attention",
    () => {
      const entries = schedule({
        majorEvents: [
          major("civil-past", { event_date: "2026-09-01" }),
          major("civil-next"),
          major("criminal-next", { matter_id: "criminal", event_date: "2026-09-16" }),
        ],
      });
      assert.equal(service.filterScheduleEntries(entries, { matter: "civil" }).length, 2);
      assert.deepEqual(
        service.getUpcomingAppointments(entries, "2026-09-14").map((entry) => entry.recordId),
        ["civil-next", "criminal-next"],
      );
      assert.deepEqual(attention.selectDeadlineAttention(entries, "2026-09-14"), []);
    },
  );

  const timelinePath = "src/renderer/services/important-event-service.ts";
  const important = fs.existsSync(path.join(root, timelinePath)) ? await load(timelinePath) : {};
  check("the important-event read model is available", () => {
    assert.equal(typeof important.buildCaseImportantEvents, "function");
  });

  if (typeof important.buildCaseImportantEvents === "function") {
    const timeline = (patch = {}) =>
      important.buildCaseImportantEvents({
        majorEvents: [],
        calendarEvents: [],
        matterId: "civil",
        ...patch,
      });
    check(
      "timeline includes native ordinary records and only important calendar records for the exact case",
      () => {
        const entries = timeline({
          majorEvents: [
            major("ordinary", { is_major: false }),
            major("wrong-case", { matter_id: "criminal" }),
          ],
          calendarEvents: [
            calendar("included"),
            calendar("ordinary", { important: false }),
            calendar("wrong-case", { matter_id: "criminal" }),
            calendar("unassigned", { matter_id: null }),
          ],
        });
        assert.deepEqual(
          new Set(entries.map((entry) => entry.id)),
          new Set(["case-major:ordinary", "calendar:included"]),
        );
        assert.equal(entries.find((entry) => entry.source === "case-major").is_major, false);
        assert.deepEqual(
          timeline({ matterId: "", calendarEvents: [calendar("unassigned", { matter_id: null })] }),
          [],
        );
        assert.deepEqual(
          timeline({
            matterId: null,
            calendarEvents: [calendar("unassigned", { matter_id: null })],
          }),
          [],
        );
      },
    );

    check(
      "calendar projections preserve notes, time, location, completion and original timestamps",
      () => {
        const record = timeline({ calendarEvents: [calendar("done", { completed: true })] })[0];
        assert.equal(record.recordId, "done");
        assert.equal(record.event_type, "开庭");
        assert.equal(record.content, "携带证据原件");
        assert.equal(record.eventTime, "09:30");
        assert.equal(record.location, "第一法庭");
        assert.equal(record.is_major, true);
        assert.equal(record.completed, true);
        assert.equal(record.created_at, timestamps.created_at);
        assert.equal(record.updated_at, timestamps.updated_at);
      },
    );

    check(
      "calendar edits, reassociation, clearing importance and deletion immediately change the timeline",
      () => {
        const changed = calendar("edited", {
          title: "变更后的会见",
          event_date: "2026-10-01",
          event_time: "15:00",
        });
        const entry = timeline({ calendarEvents: [changed] })[0];
        assert.equal(entry.title, "变更后的会见");
        assert.equal(entry.event_date, "2026-10-01");
        assert.equal(entry.eventTime, "15:00");
        const moved = { ...changed, matter_id: "criminal" };
        assert.deepEqual(timeline({ calendarEvents: [moved] }), []);
        assert.equal(timeline({ matterId: "criminal", calendarEvents: [moved] }).length, 1);
        assert.deepEqual(timeline({ calendarEvents: [{ ...changed, important: false }] }), []);
        assert.deepEqual(timeline({ calendarEvents: [] }), []);
      },
    );

    check(
      "each supported case receives its calendar history without crossing matter boundaries",
      () => {
        const calendarEvents = [
          calendar("c"),
          calendar("r", { matter_id: "criminal" }),
          calendar("b", { matter_id: "bankruptcy" }),
        ];
        for (const [matterId, expected] of [
          ["civil", "calendar:c"],
          ["criminal", "calendar:r"],
          ["bankruptcy", "calendar:b"],
        ])
          assert.deepEqual(
            timeline({ matterId, calendarEvents }).map((entry) => entry.id),
            [expected],
          );
        assert.deepEqual(timeline({ matterId: "unknown", calendarEvents }), []);
      },
    );

    check(
      "timeline sorts recent dates and times first with stable source-namespaced ID ties",
      () => {
        const input = {
          majorEvents: [major("shared"), major("older", { event_date: "2026-09-14" })],
          calendarEvents: [
            calendar("shared"),
            calendar("afternoon", { event_time: "15:00" }),
            calendar("a", { event_time: "09:30" }),
            calendar("later", { event_date: "2026-09-16" }),
          ],
        };
        const entries = timeline(input);
        assert.deepEqual(
          entries.map((entry) => entry.id),
          [
            "calendar:later",
            "calendar:afternoon",
            "calendar:a",
            "calendar:shared",
            "case-major:shared",
            "case-major:older",
          ],
        );
        assert.deepEqual(
          timeline({
            majorEvents: [...input.majorEvents].reverse(),
            calendarEvents: [...input.calendarEvents].reverse(),
          }),
          entries,
        );
        assert.equal(entries.filter((entry) => entry.recordId === "shared").length, 2);
      },
    );

    check(
      "both projections are read-only and repeated rebuilds create no synthetic source rows",
      () => {
        const native = Object.freeze(major("immutable"));
        const marked = Object.freeze(calendar("immutable"));
        const majorEvents = Object.freeze([native]);
        const calendarEvents = Object.freeze([marked]);
        const before = JSON.stringify({ majorEvents, calendarEvents });
        const firstTimeline = timeline({ majorEvents, calendarEvents });
        const firstSchedule = schedule({ majorEvents, events: calendarEvents });
        assert.deepEqual(timeline({ majorEvents, calendarEvents }), firstTimeline);
        assert.deepEqual(schedule({ majorEvents, events: calendarEvents }), firstSchedule);
        assert.equal(JSON.stringify({ majorEvents, calendarEvents }), before);
        assert.notEqual(firstTimeline[0], marked);
        assert.notEqual(firstSchedule[0], native);
        assert.equal(Object.hasOwn(native, "source"), false);
        assert.equal(Object.hasOwn(marked, "recordId"), false);
      },
    );
  }

  const queried = [];
  const queryRecords = new Map();
  const successQuery = (data) => ({
    data,
    isLoading: false,
    isError: false,
    isSuccess: true,
    refetch: async () => undefined,
  });
  queryRecords.set("matters", successQuery(matters));
  queryRecords.set("case_major_events", successQuery([major("hook-linked")]));
  const hooks = await load("src/renderer/services/use-work-schedule-data.ts", {
    react: { useMemo: (factory) => factory() },
    "./resource-service": {
      useList: (table) => {
        queried.push(table);
        return queryRecords.get(table) ?? successQuery([]);
      },
    },
    "./holiday-calendar-service": { useHolidayCalendar: () => ({ data: { calendars: [] } }) },
  });
  check(
    "work schedule hook loads native events and includes their loading and failure state",
    () => {
      const loaded = hooks.useWorkScheduleData("2026-09-14");
      assert.equal(
        loaded.entries.some(
          (entry) => entry.source === "case-major" && entry.recordId === "hook-linked",
        ),
        true,
      );
      assert.equal(loaded.majorEvents, queryRecords.get("case_major_events"));
      assert.equal(loaded.ready, true);
      queryRecords.set("case_major_events", {
        ...successQuery([]),
        isLoading: true,
        isSuccess: false,
      });
      assert.equal(hooks.useWorkScheduleData("2026-09-14").loading, true);
      queryRecords.set("case_major_events", {
        ...successQuery([]),
        isError: true,
        isSuccess: false,
      });
      const failed = hooks.useWorkScheduleData("2026-09-14");
      assert.equal(failed.failed, true);
      assert.equal(failed.ready, false);
    },
  );
  check("deadline-only data stays independent of case important-event errors", () => {
    queried.length = 0;
    const deadlines = hooks.useDeadlineScheduleData("2026-09-14");
    assert.equal(queried.includes("case_major_events"), false);
    assert.equal(
      deadlines.entries.some((entry) => entry.source === "case-major"),
      false,
    );
    assert.equal(deadlines.ready, true);
    assert.equal(deadlines.failed, false);
  });
  if (failures.length)
    throw new Error(`${failures.length} linkage checks failed (${checks} passed).`);
  console.log(`Important-event linkage verified: ${checks} checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
