export type ResourceQueryPhase =
  | "initial-loading"
  | "initial-error"
  | "ready"
  | "refreshing"
  | "stale-error";

export type ResourceQuerySnapshot<T> = {
  data: T | undefined;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
};

export function classifyResourceQuery<T>(snapshot: ResourceQuerySnapshot<T>): ResourceQueryPhase {
  if (snapshot.data === undefined) {
    return snapshot.isError ? "initial-error" : "initial-loading";
  }
  if (snapshot.isError) return "stale-error";
  if (snapshot.isFetching) return "refreshing";
  return "ready";
}

export function canConsumeResourceRouteIntent(phase: ResourceQueryPhase) {
  return phase === "ready";
}
