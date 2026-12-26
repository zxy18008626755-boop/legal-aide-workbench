const path = require("node:path");
const { pathToFileURL } = require("node:url");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const moduleUrl = pathToFileURL(path.resolve(__dirname, "../src/lib/case-context.ts")).href;
  const {
    buildCaseHref,
    readMatterId,
    readMatterIdFromHref,
    readMatterIdForLocation,
    replaceMatterIdInHref,
    resolveMatterContext,
    supportsCaseMajorEvents,
  } = await import(moduleUrl);

  assertDeepEqual(
    resolveMatterContext("case-b", ["case-a", "case-b"], ["case-a", "case-b"]),
    { status: "selected", matterId: "case-b", shouldReplaceUrl: false },
    "A valid requested matter should remain selected.",
  );
  assertDeepEqual(
    resolveMatterContext("", ["case-a", "case-b"], ["case-a", "case-b"]),
    { status: "selected", matterId: "case-a", shouldReplaceUrl: true },
    "A missing matter id should select the first eligible matter and repair the URL.",
  );
  assertDeepEqual(
    resolveMatterContext("deleted", ["case-a"], ["case-a"]),
    { status: "selected", matterId: "case-a", shouldReplaceUrl: true },
    "A deleted matter id should fall back to the first eligible matter.",
  );
  assertDeepEqual(
    resolveMatterContext("civil-case", ["civil-case", "bankruptcy-case"], ["bankruptcy-case"]),
    { status: "unsupported", matterId: "civil-case", shouldReplaceUrl: false },
    "An existing but unsupported matter must not silently switch to another matter.",
  );
  assertDeepEqual(
    resolveMatterContext("", [], []),
    { status: "empty", matterId: null, shouldReplaceUrl: false },
    "An empty matter list should return an empty context.",
  );
  assert(
    buildCaseHref("/case-files", "case b") === "/case-files?matterId=case+b",
    "Case links should encode the matter id.",
  );
  assert(
    buildCaseHref("/case-major-events", "case-a", { new: "1" }) ===
      "/case-major-events?matterId=case-a&new=1",
    "Case links should preserve explicit extra parameters.",
  );
  assert(
    readMatterId("?matterId=case%20b&new=1") === "case b",
    "Matter ids should decode from URL search parameters.",
  );
  assert(
    typeof readMatterIdFromHref === "function",
    "Case context should expose a pure route-aware matter id reader.",
  );
  assert(
    readMatterIdFromHref(
      "file:///C:/Legal%20Aide/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A4321&apiToken=token-1#/case-overview?matterId=case-b&tab=evidence",
    ) === "case-b",
    "File/hash matter ids should be read from the route query, not outer API settings.",
  );
  assert(
    readMatterIdFromHref(
      "http://127.0.0.1:5173/case-overview?matterId=case-b&tab=evidence#notes",
    ) === "case-b",
    "HTTP matter ids should continue to be read from the normal route search.",
  );
  assert(
    typeof readMatterIdForLocation === "function",
    "Case context should expose a protocol-aware location matter id reader.",
  );
  assert(
    readMatterIdForLocation(
      "?matterId=case-b%3FapiBaseUrl%3Dhttp%3A%2F%2F127.0.0.1%3A4321&apiToken=token-1",
      "file:///C:/Legal%20Aide/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A4321&apiToken=token-1#/case-files?matterId=case-b",
    ) === "case-b",
    "File/hash matter ids should ignore an outer API query appended to router searchStr.",
  );
  assert(
    readMatterIdForLocation(
      "?matterId=case-b&tab=evidence",
      "http://127.0.0.1:5173/case-files?matterId=case-b&tab=evidence",
    ) === "case-b",
    "HTTP matter ids should continue using the router search string.",
  );
  assert(
    typeof replaceMatterIdInHref === "function",
    "Case context should expose a pure route-aware matter href replacement.",
  );
  assert(
    replaceMatterIdInHref(
      "file:///C:/Legal%20Aide/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A4321&apiToken=token-1#/case-overview?matterId=case-a&tab=evidence",
      "case-b",
    ) ===
      "file:///C:/Legal%20Aide/index.html?apiBaseUrl=http%3A%2F%2F127.0.0.1%3A4321&apiToken=token-1#/case-overview?matterId=case-b&tab=evidence",
    "File/hash case changes should preserve outer API settings and other route parameters.",
  );
  assert(
    replaceMatterIdInHref(
      "http://127.0.0.1:5173/case-overview?matterId=case-a&tab=evidence#notes",
      "case-b",
    ) === "/case-overview?matterId=case-b&tab=evidence#notes",
    "HTTP case changes should continue replacing the normal route search parameter.",
  );
  assert(
    supportsCaseMajorEvents("破产"),
    "Existing bankruptcy matters should support major events.",
  );
  assert(supportsCaseMajorEvents("刑事案件"), "Criminal matters should expose major events.");
  assert(supportsCaseMajorEvents("民事"), "Civil matters should expose major events.");
  assert(!supportsCaseMajorEvents("法律顾问"), "Non-case matters should not expose major events.");

  console.log("Case context smoke verified:");
  console.log("- valid, missing and deleted matter ids resolve predictably");
  console.log("- unsupported matter types never switch silently");
  console.log("- case links retain encoded matter context and extra parameters");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertDeepEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${message} Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}.`,
    );
  }
}
