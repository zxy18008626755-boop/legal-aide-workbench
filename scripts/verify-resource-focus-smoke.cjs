const path = require("node:path");
const { pathToFileURL } = require("node:url");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const moduleUrl = pathToFileURL(path.resolve(__dirname, "../src/lib/resource-focus.ts")).href;
  const {
    buildFocusedHref,
    readFocusId,
    readRouteSearchFromHref,
    removeFocusFromHref,
    removeRouteSearchParamFromHref,
  } = await import(moduleUrl);

  assert(
    readFocusId("?focus=row%201&view=all") === "row 1",
    "Focus ids should decode from URL parameters.",
  );
  assert(
    buildFocusedHref("/documents", "row 1") === "/documents?focus=row+1",
    "Focus ids should be encoded in destinations.",
  );
  assert(
    buildFocusedHref("/todos", "row-1", { view: "all" }) === "/todos?view=all&focus=row-1",
    "Extra parameters should remain before the focus id.",
  );
  assert(
    removeFocusFromHref("/todos?view=all&focus=row-1#top") === "/todos?view=all#top",
    "Removing focus should preserve other parameters and the hash.",
  );
  assert(
    removeFocusFromHref("/case-major-events?matterId=case-1&focus=event-1") ===
      "/case-major-events?matterId=case-1",
    "Removing focus should preserve the selected matter.",
  );
  const fileDeadlineHref =
    "file:///C:/app/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A17645&apiToken=token#/deadlines?focus=row-1&view=all";
  assert(
    removeFocusFromHref(fileDeadlineHref) ===
      "file:///C:/app/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A17645&apiToken=token#/deadlines?view=all",
    "File focus consumption should preserve API settings, the route, and other route parameters.",
  );
  assert(
    readRouteSearchFromHref(fileDeadlineHref) === "?focus=row-1&view=all",
    "File routes should read search parameters from the hash, not the outer API query.",
  );
  assert(
    readRouteSearchFromHref("https://app.local/deadlines?focus=row-1&view=all") ===
      "?focus=row-1&view=all",
    "HTTP routes should continue to read the outer search parameters.",
  );
  assert(
    removeRouteSearchParamFromHref(
      "file:///C:/app/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A17645&apiToken=token#/documents?new=1&matterId=case-1",
      "new",
    ) ===
      "file:///C:/app/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A17645&apiToken=token#/documents?matterId=case-1",
    "File new-draft consumption should preserve outer settings and other route parameters.",
  );

  console.log("Resource focus verified:");
  console.log("- focus ids encode and decode predictably");
  console.log("- consuming focus preserves other parameters and hashes");
  console.log("- HTTP and file/hash routes consume focus/new without losing unrelated parameters");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
