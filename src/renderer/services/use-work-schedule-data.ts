import { useMemo } from "react";
import { useList } from "./resource-service";
import { buildCaseSchedulePlans } from "./case-schedule-service";
import { buildScheduleEntries } from "./work-schedule-service";
import { useHolidayCalendar } from "./holiday-calendar-service";

export function useCaseScheduleData(today: string) {
  const matters = useList("matters");
  const rules = useList("deadline_rules");
  const procedureNodes = useList("procedure_nodes");
  const positions = useList("case_deadline_positions");
  const stageEvents = useList("case_deadline_events");
  const suspensions = useList("case_deadline_suspensions");
  const extensions = useList("case_deadline_extensions");
  const criminalMeasures = useList("criminal_measure_timeline");
  const adjustments = useList("case_schedule_adjustments");
  const queries = [
    matters,
    rules,
    procedureNodes,
    positions,
    stageEvents,
    suspensions,
    extensions,
    criminalMeasures,
    adjustments,
  ];
  const basePlans = useMemo(
    () =>
      buildCaseSchedulePlans({
        matters: matters.data ?? [],
        rules: rules.data ?? [],
        procedureNodes: procedureNodes.data ?? [],
        positions: positions.data ?? [],
        events: stageEvents.data ?? [],
        suspensions: suspensions.data ?? [],
        extensions: extensions.data ?? [],
        criminalMeasures: criminalMeasures.data ?? [],
        adjustments: adjustments.data ?? [],
        currentDate: today,
      }),
    [
      matters.data,
      rules.data,
      procedureNodes.data,
      positions.data,
      stageEvents.data,
      suspensions.data,
      extensions.data,
      criminalMeasures.data,
      adjustments.data,
      today,
    ],
  );
  // Fetch the years relevant to actual case anchors and estimated endpoints.
  // Holiday network failures keep the saved calendar and never hide business records.
  const currentYear = Number(today.slice(0, 4));
  const holidayYears = [
    ...new Set([
      currentYear - 1,
      currentYear,
      currentYear + 1,
      ...basePlans
        .flatMap((plan) => [plan.startDate, plan.calculatedDueDate, plan.estimatedNextStageDate])
        .filter((value): value is string => !!value)
        .map((value) => Number(value.slice(0, 4))),
    ]),
  ]
    .filter((year) => year >= 2000 && year <= 2100)
    .sort((a, b) => Math.abs(a - currentYear) - Math.abs(b - currentYear) || a - b)
    .slice(0, 12);
  const holidays = useHolidayCalendar(holidayYears);
  const plans = useMemo(
    () =>
      buildCaseSchedulePlans({
        matters: matters.data ?? [],
        rules: rules.data ?? [],
        procedureNodes: procedureNodes.data ?? [],
        positions: positions.data ?? [],
        events: stageEvents.data ?? [],
        suspensions: suspensions.data ?? [],
        extensions: extensions.data ?? [],
        criminalMeasures: criminalMeasures.data ?? [],
        adjustments: adjustments.data ?? [],
        currentDate: today,
        holidayCalendars: holidays.data.calendars,
      }),
    [
      matters.data,
      rules.data,
      procedureNodes.data,
      positions.data,
      stageEvents.data,
      suspensions.data,
      extensions.data,
      criminalMeasures.data,
      adjustments.data,
      today,
      holidays.data.calendars,
    ],
  );
  return {
    matters,
    plans,
    queries,
    loading: queries.some((query) => query.isLoading),
    failed: queries.some((query) => query.isError),
    ready: queries.every((query) => query.isSuccess && !query.isError),
  };
}

export function useDeadlineScheduleData(today: string) {
  const cases = useCaseScheduleData(today);
  const deadlines = useList("deadlines");
  const claims = useList("claims");
  const notices = useList("notices");
  const queries = [...cases.queries, deadlines, claims, notices];
  const entries = useMemo(
    () =>
      buildScheduleEntries({
        matters: cases.matters.data ?? [],
        todos: [],
        deadlines: deadlines.data ?? [],
        casePlans: cases.plans,
        claims: claims.data ?? [],
        notices: notices.data ?? [],
      }),
    [cases.matters.data, deadlines.data, cases.plans, claims.data, notices.data],
  );
  return {
    matters: cases.matters,
    deadlines,
    claims,
    notices,
    plans: cases.plans,
    entries,
    queries,
    loading: queries.some((query) => query.isLoading),
    failed: queries.some((query) => query.isError),
    ready: queries.every((query) => query.isSuccess && !query.isError),
  };
}

export function useWorkScheduleData(today: string) {
  const cases = useDeadlineScheduleData(today);
  const todos = useList("todos");
  const events = useList("calendar_events");
  const majorEvents = useList("case_major_events");
  const { deadlines, claims, notices } = cases;
  const queries = [...cases.queries, todos, events, majorEvents];
  const entries = useMemo(
    () =>
      buildScheduleEntries({
        matters: cases.matters.data ?? [],
        todos: todos.data ?? [],
        deadlines: deadlines.data ?? [],
        events: events.data ?? [],
        majorEvents: majorEvents.data ?? [],
        casePlans: cases.plans,
        claims: claims.data ?? [],
        notices: notices.data ?? [],
      }),
    [
      cases.matters.data,
      todos.data,
      deadlines.data,
      events.data,
      majorEvents.data,
      cases.plans,
      claims.data,
      notices.data,
    ],
  );
  return {
    matters: cases.matters,
    todos,
    deadlines,
    events,
    majorEvents,
    plans: cases.plans,
    entries,
    queries,
    deadlineQueries: cases.queries,
    deadlineReady: cases.ready,
    loading: queries.some((query) => query.isLoading),
    failed: queries.some((query) => query.isError),
    ready: queries.every((query) => query.isSuccess && !query.isError),
  };
}
