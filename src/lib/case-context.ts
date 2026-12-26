import { getCaseTypeCode } from "../shared/legal-case-type.ts";

export type MatterContextResolution =
  | { status: "selected"; matterId: string; shouldReplaceUrl: boolean }
  | { status: "unsupported"; matterId: string; shouldReplaceUrl: false }
  | { status: "empty"; matterId: null; shouldReplaceUrl: boolean };

export const CASE_CONTEXT_CHANGE_EVENT = "case-context-change";

const CASE_WORKSPACE_PATHS = [
  "/case-overview",
  "/case-timeline",
  "/case-files",
  "/case-major-events",
] as const;
type CaseWorkspacePath = (typeof CASE_WORKSPACE_PATHS)[number];

export function readMatterIdFromHref(href: string) {
  const url = new URL(href, "http://local.invalid");
  if (url.protocol !== "file:") {
    return new URLSearchParams(url.search).get("matterId")?.trim() ?? "";
  }

  const routeHref = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const searchIndex = routeHref.indexOf("?");
  const routeSearch = searchIndex === -1 ? "" : routeHref.slice(searchIndex);
  return new URLSearchParams(routeSearch).get("matterId")?.trim() ?? "";
}

export function readMatterId(search?: string) {
  if (search !== undefined) {
    return new URLSearchParams(search).get("matterId")?.trim() ?? "";
  }
  return typeof window === "undefined" ? "" : readMatterIdFromHref(window.location.href);
}

export function readMatterIdForLocation(search: string, href: string) {
  const url = new URL(href, "http://local.invalid");
  return url.protocol === "file:" ? readMatterIdFromHref(url.href) : readMatterId(search);
}

export function resolveMatterContext(
  requestedMatterId: string,
  allMatterIds: string[],
  eligibleMatterIds: string[],
): MatterContextResolution {
  if (requestedMatterId && eligibleMatterIds.includes(requestedMatterId)) {
    return { status: "selected", matterId: requestedMatterId, shouldReplaceUrl: false };
  }
  if (requestedMatterId && allMatterIds.includes(requestedMatterId)) {
    return { status: "unsupported", matterId: requestedMatterId, shouldReplaceUrl: false };
  }

  const fallbackMatterId = eligibleMatterIds[0];
  if (fallbackMatterId) {
    return { status: "selected", matterId: fallbackMatterId, shouldReplaceUrl: true };
  }
  return { status: "empty", matterId: null, shouldReplaceUrl: !!requestedMatterId };
}

export function buildCaseHref(path: string, matterId: string, extra: Record<string, string> = {}) {
  const params = new URLSearchParams({ matterId, ...extra });
  return `${path}?${params.toString()}`;
}

export function isCaseWorkspacePath(path: string): path is CaseWorkspacePath {
  return (CASE_WORKSPACE_PATHS as readonly string[]).includes(path);
}

export function replaceMatterIdInHref(href: string, matterId: string | null) {
  const url = new URL(href, "http://local.invalid");
  if (url.protocol === "file:") {
    const routeHref = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
    const searchIndex = routeHref.indexOf("?");
    const routePath = searchIndex === -1 ? routeHref : routeHref.slice(0, searchIndex);
    const routeParams = new URLSearchParams(
      searchIndex === -1 ? "" : routeHref.slice(searchIndex + 1),
    );
    if (matterId) routeParams.set("matterId", matterId);
    else routeParams.delete("matterId");
    const routeSearch = routeParams.toString();
    url.hash = `${routePath}${routeSearch ? `?${routeSearch}` : ""}`;
    return url.href;
  }

  if (matterId) url.searchParams.set("matterId", matterId);
  else url.searchParams.delete("matterId");
  return `${url.pathname}${url.search}${url.hash}`;
}

export function replaceMatterIdInCurrentUrl(matterId: string | null) {
  if (typeof window === "undefined") return;
  window.history.replaceState(
    window.history.state,
    "",
    replaceMatterIdInHref(window.location.href, matterId),
  );
  window.dispatchEvent(new Event(CASE_CONTEXT_CHANGE_EVENT));
}

export function supportsCaseMajorEvents(matterType: string | null | undefined) {
  return getCaseTypeCode(matterType) !== "other";
}
