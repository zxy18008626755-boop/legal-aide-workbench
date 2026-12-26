import type { CalendarEvent, CaseMajorEvent } from "@/shared/types";

/** A view of the original record; recordId always identifies its owning resource. */
export interface CaseImportantEvent extends CaseMajorEvent {
  source: "case-major" | "calendar";
  recordId: string;
  eventTime: string | null;
  location: string | null;
  completed: boolean;
}

export function buildCaseImportantEvents(input: {
  majorEvents: readonly CaseMajorEvent[];
  calendarEvents: readonly CalendarEvent[];
  matterId: string | null | undefined;
}): CaseImportantEvent[] {
  if (!input.matterId) return [];
  const events: CaseImportantEvent[] = [];

  for (const event of input.majorEvents) {
    if (event.matter_id !== input.matterId) continue;
    events.push({
      ...event,
      id: `case-major:${event.id}`,
      recordId: event.id,
      source: "case-major",
      eventTime: null,
      location: null,
      completed: false,
    });
  }

  for (const event of input.calendarEvents) {
    if (!event.important || !event.matter_id || event.matter_id !== input.matterId) continue;
    // Completed appointments remain in the case history, without copying either source row.
    events.push({
      id: `calendar:${event.id}`,
      recordId: event.id,
      source: "calendar",
      matter_id: event.matter_id,
      event_date: event.event_date,
      event_type: event.category,
      title: event.title,
      content: event.notes,
      is_major: true,
      related_party: null,
      next_action: null,
      notes: null,
      attachment_link: null,
      created_at: event.created_at,
      updated_at: event.updated_at,
      eventTime: event.event_time,
      location: event.location,
      completed: event.completed,
    });
  }

  return events.sort(
    (left, right) =>
      right.event_date.localeCompare(left.event_date) ||
      (right.eventTime ?? "").localeCompare(left.eventTime ?? "") ||
      left.id.localeCompare(right.id),
  );
}
