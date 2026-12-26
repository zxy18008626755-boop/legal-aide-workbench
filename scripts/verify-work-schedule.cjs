const assert = require("node:assert/strict");
const path = require("node:path");
const Module = require("node:module");
const { build } = require("esbuild");

let checks = 0;
function check(label, run) {
  run();
  checks += 1;
  console.log(`PASS ${label}`);
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const filename = path.join(root, "src/renderer/services/work-schedule-service.ts");
  const result = await build({
    entryPoints: [filename],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    write: false,
    logLevel: "silent",
  });
  const compiled = new Module(filename, module);
  compiled.filename = filename;
  compiled.paths = module.paths;
  compiled._compile(result.outputFiles[0].text, filename);
  const service = compiled.exports;

  check("strict dates reject timestamps, rollover dates and unsupported values", () => {
    for (const value of [
      null,
      undefined,
      20260911,
      "",
      "2026-9-11",
      "2026-09-11 ",
      "2026-09-11T00:00:00+08:00",
      "2026-02-29",
      "1900-02-29",
      "2026-04-31",
      "2026-00-01",
      "2026-13-01",
      "0000-01-01",
    ]) {
      assert.equal(service.isScheduleDate(value), false, String(value));
    }
    for (const value of ["2024-02-29", "2000-02-29", "2026-09-11", "0099-02-28"]) {
      assert.equal(service.isScheduleDate(value), true, value);
    }
  });

  check("month grid always has 42 consecutive dates beginning on Monday", () => {
    for (const [date, first, last] of [
      ["2026-09-11", "2026-08-31", "2026-10-11"],
      ["2024-02-29", "2024-01-29", "2024-03-10"],
      ["2026-03-01", "2026-02-23", "2026-04-05"],
      ["2026-01-15", "2025-12-29", "2026-02-08"],
    ]) {
      const dates = service.getScheduleMonthDays(date);
      assert.equal(dates.length, 42);
      assert.equal(new Set(dates).size, 42);
      assert.equal(dates[0], first);
      assert.equal(dates[41], last);
      dates.forEach((value, index) => {
        assert.equal(service.isScheduleDate(value), true);
        if (index > 0) {
          assert.equal(
            Date.parse(`${value}T00:00:00Z`) - Date.parse(`${dates[index - 1]}T00:00:00Z`),
            86400000,
          );
        }
      });
    }
  });

  check("month shifting preserves days and clamps leap-year or shorter month ends", () => {
    for (const [date, offset, expected] of [
      ["2026-01-31", 1, "2026-02-28"],
      ["2024-01-31", 1, "2024-02-29"],
      ["2024-02-29", 12, "2025-02-28"],
      ["2026-03-31", -1, "2026-02-28"],
      ["2026-12-15", 1, "2027-01-15"],
      ["2026-01-15", -1, "2025-12-15"],
      ["2026-09-11", NaN, "2026-09-11"],
    ])
      assert.equal(service.shiftScheduleMonth(date, offset), expected);
  });

  check(
    "direct month selection preserves the day and respects leap years and supported bounds",
    () => {
      for (const [date, year, month, expected] of [
        ["2028-01-31", 2028, 2, "2028-02-29"],
        ["2028-01-31", 2027, 2, "2027-02-28"],
        ["2028-02-29", 1900, 2, "1900-02-28"],
        ["2028-02-29", 2000, 2, "2000-02-29"],
        ["2026-09-11", 2029, 12, "2029-12-11"],
        ["2026-01-31", 1, 2, "0001-02-28"],
        ["2026-01-31", 9999, 12, "9999-12-31"],
      ])
        assert.equal(service.selectScheduleMonth(date, year, month), expected);
      for (const [year, month] of [
        [0, 1],
        [10000, 1],
        [2026, 0],
        [2026, 13],
        [2026.5, 1],
        [NaN, 1],
        [2026, Infinity],
      ]) {
        assert.equal(service.selectScheduleMonth("2026-09-11", year, month), "2026-09-11");
      }
      assert.equal(service.selectScheduleMonth("2026-02-30", 2028, 2), "2026-02-30");
    },
  );

  check(
    "local today and calendar days remain correct across UTC offsets and daylight saving",
    () => {
      const originalTZ = process.env.TZ;
      const OriginalDate = Date;
      const now = OriginalDate.parse("2026-09-10T16:30:00Z");
      global.Date = class extends OriginalDate {
        constructor(...args) {
          super(...(args.length ? args : [now]));
        }
        static now() {
          return now;
        }
      };
      try {
        for (const [zone, expected] of [
          ["Asia/Shanghai", "2026-09-11"],
          ["America/Los_Angeles", "2026-09-10"],
          ["Pacific/Kiritimati", "2026-09-11"],
        ]) {
          process.env.TZ = zone;
          assert.equal(service.scheduleToday(), expected, zone);
          assert.equal(service.getScheduleMonthDays("2026-03-08")[0], "2026-02-23", zone);
          assert.equal(service.getScheduleMonthDays("2026-03-08")[41], "2026-04-05", zone);
          assert.equal(service.shiftScheduleMonth("2024-03-31", -1), "2024-02-29", zone);
          assert.equal(service.getScheduleMonthDays("invalid").length, 42, zone);
          assert.equal(service.shiftScheduleMonth("invalid", 0), expected, zone);
        }
      } finally {
        global.Date = OriginalDate;
        if (originalTZ === undefined) delete process.env.TZ;
        else process.env.TZ = originalTZ;
      }
    },
  );

  const base = { created_at: "", updated_at: "" };
  const todo = (id, patch = {}) => ({
    ...base,
    id,
    matter_id: "m1",
    title: `任务 ${id}`,
    source: null,
    responsible: "张律师",
    collaborator: null,
    priority: "高",
    due_date: "2026-09-11",
    blocker: null,
    next_action: null,
    status: "待处理",
    completed_at: null,
    blocked_at: null,
    next_follow_up_at: null,
    ...patch,
  });
  const deadline = (id, patch = {}) => ({
    ...base,
    id,
    matter_id: "m1",
    matter_text: `期限 ${id}`,
    basis: "法院送达通知",
    start_date: "2026-09-01",
    days: 10,
    due_date: "2026-09-11",
    remind_date: null,
    responsible: "李律师",
    status: "待处理",
    risk: "高",
    ref_doc: null,
    confirmed: false,
    pinned_to_home: false,
    ...patch,
  });
  const input = {
    matters: [
      { ...base, id: "m1", name: "Alpha 合同纠纷" },
      { ...base, id: "m2", name: "破产案件" },
    ],
    todos: [
      todo("pending"),
      todo("done", { status: "已完成", completed_at: "2026-09-10T16:30:00Z" }),
      todo("blocked", {
        status: "阻塞中",
        next_follow_up_at: "2026-09-11",
        blocker: "等待材料",
        next_action: "电话跟进",
      }),
      todo("follow-only", {
        status: "阻塞中",
        due_date: null,
        next_follow_up_at: "2026-09-12",
        matter_id: "m2",
      }),
      todo("undated", { due_date: null, matter_id: null }),
      todo("invalid", { due_date: "2026-02-30", next_follow_up_at: "invalid", status: "阻塞中" }),
      todo("stale-follow", { status: "进行中", due_date: null, next_follow_up_at: "2026-09-12" }),
      todo("done-undated", { status: "已完成", due_date: null }),
      todo("unknown-matter", { matter_id: "deleted", due_date: "2026-09-10" }),
    ],
    deadlines: [
      deadline("open"),
      deadline("done", { status: "已完成" }),
      deadline("invalid", { due_date: "invalid" }),
    ],
  };
  const before = JSON.stringify(input);
  const entries = service.buildScheduleEntries(input);

  check("blocked tasks retain both due and follow-up duties, including on the same date", () => {
    assert.deepEqual(
      entries
        .filter((entry) => entry.recordId === "blocked")
        .map((entry) => [entry.kind, entry.date]),
      [
        ["follow-up", "2026-09-11"],
        ["todo", "2026-09-11"],
      ],
    );
    assert.deepEqual(
      entries.filter((entry) => entry.recordId === "follow-only").map((entry) => entry.kind),
      ["follow-up"],
    );
    assert.equal(entries.filter((entry) => entry.recordId === "stale-follow").length, 1);
    assert.equal(entries.find((entry) => entry.recordId === "stale-follow").date, null);
    assert.equal(new Set(entries.map((entry) => entry.id)).size, entries.length);
  });

  check("invalid dates stay repairable in undated entries without crashing aggregation", () => {
    assert.equal(entries.find((entry) => entry.id === "todo:invalid:due").date, null);
    assert.equal(entries.find((entry) => entry.id === "deadline:invalid:due").date, null);
    assert.equal(entries.find((entry) => entry.recordId === "undated").matterName, "未关联案件");
    assert.equal(
      entries.find((entry) => entry.recordId === "unknown-matter").matterName,
      "案件信息暂不可用",
    );
    assert.equal(entries.find((entry) => entry.id === "deadline:open:due").confirmed, false);
  });

  check("completion defaults hide completed items and never show completed undated tasks", () => {
    const open = service.filterScheduleEntries(entries);
    assert.ok(open.every((entry) => !entry.completed));
    const inclusive = service.filterScheduleEntries(entries, { completed: true });
    assert.equal(inclusive.filter((entry) => entry.completed).length, 2);
    assert.equal(
      inclusive.some((entry) => entry.recordId === "done-undated"),
      false,
    );
  });

  check("kind, matter and case-insensitive text filters compose without losing source data", () => {
    const results = service.filterScheduleEntries(entries, {
      kind: "follow-up",
      matter: "m1",
      q: " 电话跟进 ",
    });
    assert.deepEqual(
      results.map((entry) => entry.id),
      ["todo:blocked:follow-up"],
    );
    assert.ok(service.filterScheduleEntries(entries, { q: "ALPHA" }).length > 0);
    assert.deepEqual(
      service.filterScheduleEntries(entries, { matter: "m2" }).map((entry) => entry.recordId),
      ["follow-only"],
    );
    assert.deepEqual(
      service
        .filterScheduleEntries(entries, { matter: "unassigned" })
        .map((entry) => entry.recordId),
      ["undated"],
    );
    assert.equal(service.filterScheduleEntries(entries, { q: "does not exist" }).length, 0);
    assert.equal(JSON.stringify(input), before);
  });

  check(
    "entry ordering puts earlier dates first, deadline then follow-up then tasks on a day",
    () => {
      const open = service.filterScheduleEntries(entries);
      assert.equal(open[0].recordId, "unknown-matter");
      assert.deepEqual(
        open.filter((entry) => entry.date === "2026-09-11").map((entry) => entry.kind),
        ["deadline", "follow-up", "todo", "todo"],
      );
      const lastDated = open.findLastIndex((entry) => entry.date !== null);
      assert.ok(open.slice(lastDated + 1).every((entry) => entry.date === null));
      const inputOrder = entries.map((entry) => entry.id);
      service.filterScheduleEntries(entries, { kind: "todo" });
      assert.deepEqual(
        entries.map((entry) => entry.id),
        inputOrder,
      );
    },
  );

  check("source navigation opens the exact record through existing focus routes", () => {
    assert.deepEqual(entries.find((entry) => entry.id === "todo:blocked:due").search, {
      view: "all",
      focus: "blocked",
    });
    assert.deepEqual(entries.find((entry) => entry.id === "todo:blocked:follow-up").search, {
      view: "all",
      focus: "blocked",
    });
    assert.deepEqual(entries.find((entry) => entry.id === "deadline:open:due").search, {
      focus: "open",
    });
    assert.equal(entries.find((entry) => entry.id === "deadline:open:due").to, "/deadlines");
    assert.equal(entries.find((entry) => entry.id === "todo:pending:due").to, "/todos");
  });

  check(
    "calendar appointments preserve time, highlight metadata, completion and exact edit links",
    () => {
      const common = {
        matter_id: "m-a",
        event_date: "2026-09-11",
        category: "开庭",
        location: "第一法庭",
        notes: "携带证据原件",
        important: true,
        completed: false,
      };
      const entries = service.buildScheduleEntries({
        todos: [],
        deadlines: [],
        matters: [{ id: "m-a", name: "星河合同案" }],
        events: [
          { ...common, id: "later", title: "庭后会议", event_time: "14:00" },
          { ...common, id: "early", title: "开庭", event_time: "09:00" },
          { ...common, id: "done", title: "已办会议", event_time: "08:00", completed: true },
        ],
      });
      const visible = service.filterScheduleEntries(entries);
      assert.deepEqual(
        visible.map((entry) => entry.recordId),
        ["early", "later"],
      );
      assert.equal(visible[0].important, true);
      assert.equal(visible[0].time, "09:00");
      assert.equal(visible[0].category, "开庭");
      assert.equal(visible[0].to, "/schedule");
      assert.deepEqual(visible[0].search, { focus: "early" });
      assert.equal(
        service.filterScheduleEntries(entries, { kind: "event", completed: true }).length,
        3,
      );
      assert.equal(
        service.filterScheduleEntries(entries, { q: "第一法庭", matter: "m-a" }).length,
        2,
      );
    },
  );

  const appointment = (id, date, time = null, patch = {}) => ({
    ...entries[0],
    id: `event:${id}:date`,
    recordId: id,
    title: id,
    kind: "event",
    date,
    time,
    completed: false,
    ...patch,
  });

  check(
    "upcoming appointments include days one through seven, exclude other sources and sort without mutation",
    () => {
      const source = Object.freeze(
        [
          appointment("day-seven", "2026-10-02", "23:59"),
          appointment("afternoon", "2026-09-26", "14:00"),
          appointment("today", "2026-09-25", "23:59"),
          appointment("past", "2026-09-24", "09:00"),
          appointment("day-eight", "2026-10-03", "00:00"),
          appointment("morning", "2026-09-26", "09:30"),
          appointment("completed", "2026-09-27", "09:00", { completed: true }),
          appointment("todo", "2026-09-27", null, { kind: "todo" }),
          appointment("deadline", "2026-09-28", null, { kind: "deadline" }),
          appointment("follow-up", "2026-09-29", null, { kind: "follow-up" }),
          appointment("undated", null),
          appointment("invalid-date", "2026-09-31"),
          appointment("timestamp", "2026-09-26T09:00:00+08:00"),
        ].map(Object.freeze),
      );
      const before = JSON.stringify(source);
      const upcoming = service.getUpcomingAppointments(source, "2026-09-25");
      assert.deepEqual(
        upcoming.map((entry) => entry.recordId),
        ["morning", "afternoon", "day-seven"],
      );
      assert.notEqual(upcoming, source);
      assert.equal(JSON.stringify(source), before);
    },
  );

  check("seven calendar days cross year ends and leap days with exact inclusive boundaries", () => {
    for (const [today, expectedDates, firstExcluded] of [
      ["2026-12-29", ["2026-12-30", "2027-01-01", "2027-01-05"], "2027-01-06"],
      ["2024-02-27", ["2024-02-28", "2024-02-29", "2024-03-05"], "2024-03-06"],
      ["1900-02-27", ["1900-02-28", "1900-03-01", "1900-03-06"], "1900-03-07"],
      ["2026-03-07", ["2026-03-08", "2026-03-10", "2026-03-14"], "2026-03-15"],
    ]) {
      const source = [
        appointment("beyond", firstExcluded),
        ...expectedDates
          .slice()
          .reverse()
          .map((date) => appointment(date, date)),
        appointment("today", today),
      ];
      assert.deepEqual(
        service.getUpcomingAppointments(source, today).map((entry) => entry.date),
        expectedDates,
        today,
      );
    }
    assert.deepEqual(
      service
        .getUpcomingAppointments(
          [appointment("last-day", "9999-12-31"), appointment("unsupported-year", "10000-01-01")],
          "9999-12-28",
        )
        .map((entry) => entry.recordId),
      ["last-day"],
    );
  });

  check("upcoming appointments reject malformed base dates and malformed entry dates", () => {
    const valid = appointment("valid", "2026-09-12");
    for (const today of [
      null,
      undefined,
      20260911,
      "",
      "invalid",
      "2026-02-29",
      "2026-9-11",
      "2026-09-11T00:00:00Z",
      "0000-01-01",
      "10000-01-01",
    ]) {
      assert.deepEqual(service.getUpcomingAppointments([valid], today), [], String(today));
    }
    const invalidDates = [
      null,
      undefined,
      "",
      "invalid",
      "2026-09-32",
      "2026-9-12",
      "2026-09-12T00:00:00Z",
      20260912,
    ];
    assert.deepEqual(
      service
        .getUpcomingAppointments(
          [...invalidDates.map((date, index) => appointment(`invalid-${index}`, date)), valid],
          "2026-09-11",
        )
        .map((entry) => entry.recordId),
      ["valid"],
    );
    assert.deepEqual(service.getUpcomingAppointments([], "2026-09-11"), []);
  });

  check("schedule search finds category, date and time independently of appointment titles", () => {
    const searchable = service.buildScheduleEntries({
      todos: [],
      deadlines: [],
      matters: [],
      events: [
        {
          id: "hearing",
          title: "准备材料",
          category: "开庭",
          event_date: "2026-09-12",
          event_time: "09:30",
          completed: false,
          matter_id: null,
        },
        {
          id: "meeting",
          title: "项目协调",
          category: "会议",
          event_date: "2026-10-02",
          event_time: "14:15",
          completed: false,
          matter_id: null,
        },
        {
          id: "finished",
          title: "归档记录",
          category: "会议",
          event_date: "2026-10-02",
          event_time: "14:15",
          completed: true,
          matter_id: null,
        },
      ],
    });
    for (const [q, expected] of [
      ["开庭", ["hearing"]],
      [" 会议 ", ["meeting"]],
      ["09:30", ["hearing"]],
      ["14:15", ["meeting"]],
      ["2026-10-02", ["meeting"]],
    ]) {
      assert.deepEqual(
        service.filterScheduleEntries(searchable, { q }).map((entry) => entry.recordId),
        expected,
        q,
      );
    }
    assert.deepEqual(
      service
        .filterScheduleEntries(searchable, { q: "会议", completed: true })
        .map((entry) => entry.recordId)
        .sort(),
      ["finished", "meeting"],
    );
    assert.deepEqual(
      service.filterScheduleEntries(searchable, { q: "09:30", kind: "deadline" }),
      [],
    );
  });
  const dayEvent = (id, event_time, patch = {}) => ({
    ...base,
    id,
    matter_id: "m1",
    title: id,
    event_date: "2026-09-11",
    event_time,
    category: "会议",
    location: null,
    notes: null,
    important: true,
    completed: false,
    ...patch,
  });
  const dayEvents = Object.freeze(
    [
      dayEvent("self", "09:00"),
      dayEvent("all-day", null),
      dayEvent("same-title-b", "10:00", { title: "Alpha" }),
      dayEvent("other-case", "09:00", { matter_id: "m2", title: "Same start B" }),
      dayEvent("done", "09:00", { completed: true }),
      dayEvent("next-day", "09:00", { event_date: "2026-09-12" }),
      dayEvent("later-title", "10:00", { title: "Beta" }),
      dayEvent("unassigned", "09:00", { matter_id: null, title: "Same start A" }),
      dayEvent("same-title-a", "10:00", { title: "Alpha" }),
      dayEvent("earlier", "08:30"),
      dayEvent("previous-day", "09:00", { event_date: "2026-09-10" }),
    ].map(Object.freeze),
  );

  check(
    "day context excludes the edited event and completed items but includes other cases and unassigned appointments",
    () => {
      const draft = Object.freeze({ id: "self", event_date: "2026-09-11", event_time: "09:00" });
      const beforeEvents = JSON.stringify(dayEvents);
      const beforeDraft = JSON.stringify(draft);
      const context = service.getCalendarDayContext(dayEvents, draft);
      assert.deepEqual(
        context.appointments.map((event) => event.id),
        [
          "earlier",
          "unassigned",
          "other-case",
          "same-title-a",
          "same-title-b",
          "later-title",
          "all-day",
        ],
      );
      assert.deepEqual(
        context.sameTime.map((event) => event.id),
        ["unassigned", "other-case"],
      );
      assert.notEqual(context.appointments, dayEvents);
      assert.equal(JSON.stringify(dayEvents), beforeEvents);
      assert.equal(JSON.stringify(draft), beforeDraft);
      assert.ok(
        service
          .getCalendarDayContext(dayEvents, {
            event_date: "2026-09-11",
            event_time: "09:00",
          })
          .sameTime.some((event) => event.id === "self"),
      );
    },
  );

  check(
    "day context compares exact start times without treating all-day or adjacent appointments as overlaps",
    () => {
      for (const event_time of [undefined, null, "", "09:01", "09:15"]) {
        const context = service.getCalendarDayContext(dayEvents, {
          id: "self",
          event_date: "2026-09-11",
          event_time,
        });
        assert.deepEqual(context.sameTime, [], String(event_time));
        assert.equal(context.appointments.length, 7);
        assert.equal(context.appointments.at(-1).id, "all-day");
      }
      const completedDraft = service.getCalendarDayContext(dayEvents, {
        id: "self",
        event_date: "2026-09-11",
        event_time: "09:00",
        completed: true,
      });
      assert.equal(completedDraft.appointments.length, 7);
      assert.deepEqual(completedDraft.sameTime, []);
      for (const event_time of ["00:00", "23:59"]) {
        assert.deepEqual(
          service
            .getCalendarDayContext([dayEvent("boundary", event_time), dayEvent("all-day", null)], {
              event_date: "2026-09-11",
              event_time,
            })
            .sameTime.map((event) => event.id),
          ["boundary"],
        );
      }
    },
  );

  check(
    "day context rejects invalid dates and times while preserving useful appointments for an invalid time",
    () => {
      for (const event_date of [
        undefined,
        null,
        "",
        "invalid",
        "2026-02-29",
        "2026-9-11",
        "2026-09-11T00:00:00Z",
        "0000-01-01",
      ]) {
        assert.deepEqual(
          service.getCalendarDayContext(dayEvents, {
            event_date,
            event_time: "09:00",
          }),
          { appointments: [], sameTime: [] },
          String(event_date),
        );
      }
      for (const event_time of [
        "9:00",
        "24:00",
        "12:60",
        "09:00:00",
        "09:00+08:00",
        " 09:00",
        900,
      ]) {
        const context = service.getCalendarDayContext(dayEvents, {
          id: "self",
          event_date: "2026-09-11",
          event_time,
        });
        assert.deepEqual(context.sameTime, [], String(event_time));
        assert.equal(context.appointments.length, 7);
      }
      assert.deepEqual(
        service.getCalendarDayContext([], {
          event_date: "2026-09-11",
          event_time: "09:00",
        }),
        { appointments: [], sameTime: [] },
      );
    },
  );

  check(
    "day context keeps different calendar dates separate, including leap-day appointments",
    () => {
      const context = service.getCalendarDayContext(
        [
          dayEvent("leap", "09:00", { event_date: "2024-02-29" }),
          dayEvent("before-leap", "09:00", { event_date: "2024-02-28" }),
          dayEvent("after-leap", "09:00", { event_date: "2024-03-01" }),
        ],
        { event_date: "2024-02-29", event_time: "09:00" },
      );
      assert.deepEqual(
        context.appointments.map((event) => event.id),
        ["leap"],
      );
      assert.deepEqual(
        context.sameTime.map((event) => event.id),
        ["leap"],
      );
    },
  );

  console.log(`WORK_SCHEDULE_PASS=1 CHECKS=${checks}`);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
