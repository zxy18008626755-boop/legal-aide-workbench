const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const navPath = path.join(root, "src/components/case-workspace-nav.tsx");
const hookPath = path.join(root, "src/hooks/use-case-matter-context.ts");

assert(fs.existsSync(navPath), "Case workspace navigation component is missing.");
assert(fs.existsSync(hookPath), "Shared case context hook is missing.");

const hookSource = fs.readFileSync(hookPath, "utf8");
assert(
  hookSource.includes("useRouterState") && hookSource.includes("location.searchStr"),
  "The shared case context hook does not react to router search changes.",
);
assert(
  hookSource.includes("isCaseWorkspacePath") &&
    hookSource.includes("location.pathname") &&
    hookSource.includes("isActiveCaseWorkspace"),
  "The shared case context hook can still repair matterId after leaving the case workspace.",
);
assert(hookSource.includes("recordRecentMatterVisit"), "Case context does not record visits.");
assert(
  hookSource.includes('resolution.status !== "selected"'),
  "Case context can record invalid or unsupported matters.",
);

const navSource = fs.readFileSync(navPath, "utf8");
for (const expected of [
  "data-case-workspace-nav",
  "data-case-context-id",
  "<Link",
  "search={{ matterId }}",
  'aria-current={isCurrent ? "page" : undefined}',
]) {
  assert(navSource.includes(expected), `Case workspace navigation is missing ${expected}.`);
}
assert(
  !navSource.includes("href={buildCaseHref"),
  "Case workspace navigation still bypasses hash history with native case links.",
);

for (const relativePath of [
  "src/routes/_authenticated/case-overview.tsx",
  "src/routes/_authenticated/case-timeline.tsx",
  "src/routes/_authenticated/case-files.tsx",
  "src/routes/_authenticated/case-major-events.tsx",
  "src/routes/_authenticated/case-flow.tsx",
  "src/routes/_authenticated/projects.tsx",
]) {
  const source = fs.readFileSync(path.join(root, relativePath), "utf8");
  assert(
    source.includes("<Link"),
    `${relativePath} does not use router-safe Link navigation for case routes.`,
  );
  assert(
    !/<a(?:\s|>)/.test(source),
    `${relativePath} still contains a native anchor that bypasses file/hash routing.`,
  );
}

for (const relativePath of [
  "src/routes/_authenticated/case-overview.tsx",
  "src/routes/_authenticated/case-timeline.tsx",
  "src/routes/_authenticated/case-files.tsx",
]) {
  const source = fs.readFileSync(path.join(root, relativePath), "utf8");
  assert(
    source.includes("useCaseMatterContext"),
    `${relativePath} does not use the shared matter context hook.`,
  );
  assert(
    source.includes("<CaseWorkspaceNav"),
    `${relativePath} does not render the shared case workspace navigation.`,
  );
  assert(
    source.includes("data-case-context-select"),
    `${relativePath} does not expose the shared matter selector for UI verification.`,
  );
}

const majorEventsSource = fs.readFileSync(
  path.join(root, "src/routes/_authenticated/case-major-events.tsx"),
  "utf8",
);
for (const expected of [
  "useCaseMatterContext",
  "<CaseWorkspaceNav",
  'resolution.status === "unsupported"',
  "当前案件暂不支持重要事项时间轴",
  "重要事项时间轴适用于民事、刑事和破产案件",
  '<Link to="/case-overview"',
  "search={{ matterId: resolution.matterId }}",
]) {
  assert(
    majorEventsSource.includes(expected),
    `Major events does not implement the required context boundary: ${expected}.`,
  );
}

const overviewSource = fs.readFileSync(
  path.join(root, "src/routes/_authenticated/case-overview.tsx"),
  "utf8",
);
assert(
  overviewSource.includes('<Link to="/case-major-events"') &&
    overviewSource.includes('search={{ matterId: matter.id, new: "1" }}'),
  "Case overview does not use router-safe major-events links.",
);

const sidebarSource = fs.readFileSync(path.join(root, "src/components/app-sidebar.tsx"), "utf8");
for (const expected of [
  "readMatterId",
  "isCaseWorkspacePath",
  "search={{ matterId }}",
  "CASE_CONTEXT_CHANGE_EVENT",
]) {
  assert(
    sidebarSource.includes(expected),
    `The sidebar does not preserve case context through ${expected}.`,
  );
}
assert(
  !sidebarSource.includes("href={buildCaseHref"),
  "The sidebar still bypasses hash history with native case links.",
);

for (const relativePath of [
  "src/routes/_authenticated/projects.tsx",
  "src/routes/_authenticated/case-flow.tsx",
]) {
  const source = fs.readFileSync(path.join(root, relativePath), "utf8");
  assert(
    source.includes('<Link to="/case-overview"') &&
      source.includes("search={{ matterId: matter.id }}"),
    `${relativePath} does not use a router-safe case overview link.`,
  );
}

console.log("Case context integration verified:");
console.log("- overview, timeline and files use one matter context hook");
console.log("- all three pages render the shared workspace navigation");
console.log("- stable selectors expose the current matter for real UI tests");
console.log("- sidebar and workspace navigation use router-safe matter searches");
console.log("- major events refuses unsupported matters without switching cases");
console.log("- every reviewed case route uses router-safe Link navigation");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
