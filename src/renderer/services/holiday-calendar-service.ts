import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { requestJson } from "./api-client";
import {
  BUILTIN_HOLIDAY_CALENDARS,
  type HolidayDay,
  type HolidaySnapshot,
  type HolidayYear,
} from "@/shared/holiday-calendar";

const HOLIDAY_QUERY_PREFIX = ["holiday-calendar"] as const;

function mergeCalendars(existing: HolidayYear[], incoming: HolidayYear[]): HolidayYear[] {
  const years = new Map(existing.map((calendar) => [calendar.year, calendar]));
  for (const calendar of incoming) {
    const previous = years.get(calendar.year);
    if (previous?.updatedAt && (!calendar.updatedAt || previous.updatedAt > calendar.updatedAt))
      continue;
    years.set(calendar.year, calendar);
  }
  return [...years.values()].sort((a, b) => a.year - b.year);
}

function cachedCalendars(client: QueryClient) {
  return client
    .getQueriesData<HolidaySnapshot>({ queryKey: HOLIDAY_QUERY_PREFIX })
    .reduce(
      (calendars, [, snapshot]) => mergeCalendars(calendars, snapshot?.calendars ?? []),
      BUILTIN_HOLIDAY_CALENDARS,
    );
}

// Different calendar views and case deadlines can request different years.
// Share newly fetched calendars immediately so every consumer recalculates together.
function publishCalendars(client: QueryClient, snapshot: HolidaySnapshot, ownKey: string) {
  client.setQueriesData<HolidaySnapshot>(
    {
      queryKey: HOLIDAY_QUERY_PREFIX,
      predicate: (query) => query.queryKey[1] !== ownKey,
    },
    (previous) =>
      previous
        ? {
            ...previous,
            calendars: mergeCalendars(previous.calendars, snapshot.calendars),
            unavailableYears: previous.unavailableYears.filter(
              (year) =>
                !snapshot.calendars.some(
                  (calendar) =>
                    calendar.year === year && calendar.days.length && calendar.papers.length,
                ),
            ),
          }
        : previous,
  );
  return { ...snapshot, calendars: mergeCalendars(cachedCalendars(client), snapshot.calendars) };
}

export function useHolidayCalendar(years: number[]) {
  const client = useQueryClient();
  const yearsKey = [
    ...new Set(years.filter((year) => Number.isInteger(year) && year >= 2000 && year <= 2100)),
  ]
    .slice(0, 12)
    .sort((a, b) => a - b)
    .join(",");
  const requestedYears = useMemo(
    () => (yearsKey ? yearsKey.split(",").map(Number) : []),
    [yearsKey],
  );
  const fallback = useMemo<HolidaySnapshot>(() => {
    const calendars = cachedCalendars(client);
    return {
      calendars,
      refreshing: false,
      checkedAt: null,
      unavailableYears: requestedYears.filter(
        (year) => !calendars.some((calendar) => calendar.year === year),
      ),
      error: null,
    };
  }, [client, requestedYears]);
  const queryKey = [...HOLIDAY_QUERY_PREFIX, yearsKey] as const;
  const query = useQuery({
    queryKey,
    enabled: requestedYears.length > 0,
    initialData: fallback,
    initialDataUpdatedAt: 0,
    staleTime: 60_000,
    retry: false,
    queryFn: async () =>
      publishCalendars(
        client,
        await requestJson<HolidaySnapshot>("/api/holidays?years=" + yearsKey, { method: "GET" }),
        yearsKey,
      ),
    refetchInterval: (query) =>
      query.state.status !== "error" && query.state.data?.refreshing ? 2_000 : false,
    refetchIntervalInBackground: true,
  });
  const mutation = useMutation({
    mutationFn: () =>
      requestJson<HolidaySnapshot>("/api/holidays/refresh", {
        method: "POST",
        body: JSON.stringify({ years: requestedYears }),
      }),
    onSuccess: async (snapshot) => {
      client.setQueryData(queryKey, publishCalendars(client, snapshot, yearsKey));
      await client.invalidateQueries({ queryKey: HOLIDAY_QUERY_PREFIX });
    },
  });
  const data = useMemo<HolidaySnapshot>(
    () => ({
      ...(query.data ?? fallback),
      refreshing: query.isError ? false : (query.data?.refreshing ?? false),
      error: mutation.error?.message ?? query.error?.message ?? query.data?.error ?? null,
    }),
    [query.data, fallback, mutation.error, query.error, query.isError],
  );
  return {
    data,
    isRefreshing: query.isFetching || data.refreshing || mutation.isPending,
    refresh: async () => {
      if (!requestedYears.length || mutation.isPending) return;
      try {
        await mutation.mutateAsync();
      } catch {
        /* Keep cached dates and expose update status. */
      }
    },
  };
}

export function holidayDayLabel(day: HolidayDay) {
  return day.name + (day.isOffDay ? " · 放假" : " · 调休上班");
}
