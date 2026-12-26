export function readRouteSearchFromHref(href: string) {
  const url = new URL(href, "http://local.invalid");
  if (url.protocol !== "file:") return url.search;

  const routeHref = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
  const searchIndex = routeHref.indexOf("?");
  return searchIndex === -1 ? "" : routeHref.slice(searchIndex);
}

function readCurrentRouteSearch() {
  return typeof window === "undefined" ? "" : readRouteSearchFromHref(window.location.href);
}

export function readFocusId(search = readCurrentRouteSearch()) {
  return new URLSearchParams(search).get("focus")?.trim() ?? "";
}

export function buildFocusedHref(
  path: string,
  focusId: string,
  extra: Record<string, string> = {},
) {
  const params = new URLSearchParams({ ...extra, focus: focusId });
  return `${path}?${params.toString()}`;
}

export function removeRouteSearchParamFromHref(href: string, parameter: string) {
  const url = new URL(href, "http://local.invalid");
  if (url.protocol === "file:") {
    const routeHref = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
    const searchIndex = routeHref.indexOf("?");
    if (searchIndex === -1) return url.href;

    const routePath = routeHref.slice(0, searchIndex);
    const routeParams = new URLSearchParams(routeHref.slice(searchIndex + 1));
    routeParams.delete(parameter);
    const remainingSearch = routeParams.toString();
    url.hash = `${routePath}${remainingSearch ? `?${remainingSearch}` : ""}`;
    return url.href;
  }

  url.searchParams.delete(parameter);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function removeFocusFromHref(href: string) {
  return removeRouteSearchParamFromHref(href, "focus");
}

export function consumeRouteSearchParamFromCurrentUrl(
  parameter: string,
  search = readCurrentRouteSearch(),
  expectedValue?: string,
) {
  if (typeof window === "undefined") return "";
  const value = new URLSearchParams(search).get(parameter)?.trim() ?? "";
  if (!value || (expectedValue !== undefined && value !== expectedValue)) return "";
  window.history.replaceState(
    window.history.state,
    "",
    removeRouteSearchParamFromHref(window.location.href, parameter),
  );
  return value;
}

export function consumeFocusFromCurrentUrl(search = readCurrentRouteSearch()) {
  const focusId = readFocusId(search);
  if (!focusId) return "";
  return consumeRouteSearchParamFromCurrentUrl("focus", search);
}
