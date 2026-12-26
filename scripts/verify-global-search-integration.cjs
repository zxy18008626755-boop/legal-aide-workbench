const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");

verifyResourcePageFocus();
verifyTodoFocus();
verifySearchKinds();
verifyGlobalSearchUi();

console.log("Global search integration verified:");
console.log("- generic resource pages consume exact focus ids once");
console.log("- completed todos keep their context when opened by exact focus");
console.log("- all 14 business kinds have destinations while unsupported cases stay explicit");
console.log(
  "- the header dialog supports keyboard opening, cancellation, retry and exact navigation",
);
console.log("- the header search trigger expands from lg while remaining icon-only below lg");

function verifyResourcePageFocus() {
  const source = read("src/components/resource-page.tsx");
  for (const expected of [
    "readFocusId",
    "consumeFocusFromCurrentUrl",
    "focusHandled",
    "setEditing(focusedRow)",
    "记录已不存在。",
  ]) {
    assert(source.includes(expected), `ResourcePage focus handling is missing ${expected}.`);
  }
}

function verifyTodoFocus() {
  const source = read("src/routes/_authenticated/todos.tsx");
  for (const expected of [
    "focus?: string",
    "search.focus",
    "focusedTodo",
    "setEditing(focusedTodo)",
    'view: "all"',
    "focus: undefined",
    "记录已不存在。",
  ]) {
    assert(source.includes(expected), `Todo focus handling is missing ${expected}.`);
  }
}

function verifySearchKinds() {
  const source = read("src/main/global-search.ts");
  for (const table of [
    "matters",
    "todos",
    "deadlines",
    "documents",
    "claims",
    "assets",
    "notices",
    "risks",
    "communications",
    "agent_fees",
    "expenses",
    "work_logs",
    "case_major_events",
    "calendar_events",
  ]) {
    assert(source.includes(`"${table}"`), `Global search is missing the ${table} adapter.`);
  }
}

function verifyGlobalSearchUi() {
  const componentPath = path.join(root, "src/components/global-search.tsx");
  assert(fs.existsSync(componentPath), "The global search component is missing.");

  const source = fs.readFileSync(componentPath, "utf8");
  for (const expected of [
    "data-global-search-trigger",
    "data-global-search-dialog",
    "data-global-search-input",
    "data-global-search-result",
    'event.key.toLowerCase() === "k"',
    "event.ctrlKey || event.metaKey",
    "shouldFilter={false}",
    "searchGlobalRecordsRequest",
    "AbortController",
    "retryNonce",
    "calendar_event: CalendarDays",
    "支持查找已完成日程",
    "router.navigate({ href: result.href })",
  ]) {
    assert(source.includes(expected), `Global search UI is missing ${expected}.`);
  }
  assert(
    !source.includes("reloadDocument: true"),
    "Global search results must use client-side navigation so file: routes keep the desktop shell.",
  );

  verifyResponsiveSearchTrigger(componentPath, source);

  const layout = read("src/routes/_authenticated.tsx");
  assert(
    layout.includes("<GlobalSearch />"),
    "The authenticated header does not mount global search.",
  );
}

function verifyResponsiveSearchTrigger(componentPath, source) {
  const sourceFile = ts.createSourceFile(
    componentPath,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  assert(
    sourceFile.parseDiagnostics.length === 0,
    "The global search component has TypeScript parse diagnostics.",
  );

  const trigger = onlyJsxNodeWithAttribute(sourceFile, "data-global-search-trigger");
  assert(jsxTagName(trigger) === "Button", "The global search trigger must remain a Button.");
  const triggerClasses = jsxClassTokens(trigger);
  assert(
    triggerClasses.has("w-9") &&
      ["lg:w-56", "lg:w-60", "lg:w-64"].some((token) => triggerClasses.has(token)),
    "The global search trigger must stay icon-sized below lg and expand to 224-256px at lg.",
  );
  assert(
    triggerClasses.has("lg:justify-start") && triggerClasses.has("lg:px-3"),
    "The expanded global search trigger must align its contents like a search field.",
  );

  const triggerElement = jsxElementForOpening(trigger);
  const label = onlyDescendantJsxNodeWithAttribute(triggerElement, "data-global-search-label");
  const labelClasses = jsxClassTokens(label);
  assert(
    jsxTagName(label) === "span" &&
      labelClasses.has("hidden") &&
      labelClasses.has("lg:inline") &&
      labelClasses.has("min-w-0") &&
      labelClasses.has("truncate"),
    "The search prompt must be a truncating label visible from lg upward.",
  );
  const labelText = jsxTextContent(label.parent);
  for (const expected of ["搜索", "案件", "日程", "待办", "文书"]) {
    assert(labelText.includes(expected), `The desktop search prompt is missing ${expected}.`);
  }

  const shortcut = onlyDescendantJsxNodeWithAttribute(
    triggerElement,
    "data-global-search-shortcut",
  );
  const shortcutClasses = jsxClassTokens(shortcut);
  assert(
    jsxTagName(shortcut) === "kbd" &&
      shortcutClasses.has("hidden") &&
      shortcutClasses.has("lg:inline-flex") &&
      shortcutClasses.has("shrink-0"),
    "The keyboard hint must be a non-shrinking kbd visible from lg upward.",
  );
  assert(
    jsxTextContent(shortcut.parent) === "Ctrl K",
    "The desktop keyboard hint must read Ctrl K.",
  );
}

function onlyJsxNodeWithAttribute(sourceFile, attributeName) {
  const nodes = collectNodes(
    sourceFile,
    (node) => isJsxOpeningLike(node) && hasJsxAttribute(node, attributeName),
  );
  assert(nodes.length === 1, `Expected one JSX ${attributeName} attribute, found ${nodes.length}.`);
  return nodes[0];
}

function onlyDescendantJsxNodeWithAttribute(rootNode, attributeName) {
  const nodes = collectNodes(
    rootNode,
    (node) => isJsxOpeningLike(node) && hasJsxAttribute(node, attributeName),
  );
  assert(
    nodes.length === 1,
    `Expected one ${attributeName} descendant in the search trigger, found ${nodes.length}.`,
  );
  return nodes[0];
}

function collectNodes(rootNode, predicate) {
  const matches = [];
  walk(rootNode, (node) => {
    if (predicate(node)) matches.push(node);
  });
  return matches;
}

function walk(node, visitor) {
  visitor(node);
  ts.forEachChild(node, (child) => walk(child, visitor));
}

function isJsxOpeningLike(node) {
  return ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node);
}

function jsxTagName(node) {
  return node.tagName.getText(node.getSourceFile());
}

function findJsxAttribute(node, attributeName) {
  return node.attributes.properties.find(
    (property) => ts.isJsxAttribute(property) && property.name.getText() === attributeName,
  );
}

function hasJsxAttribute(node, attributeName) {
  return Boolean(findJsxAttribute(node, attributeName));
}

function jsxClassTokens(node) {
  const attribute = findJsxAttribute(node, "className");
  if (!attribute?.initializer || !ts.isStringLiteral(attribute.initializer)) return new Set();
  return new Set(attribute.initializer.text.split(/\s+/).filter(Boolean));
}

function jsxElementForOpening(node) {
  assert(
    ts.isJsxOpeningElement(node) && ts.isJsxElement(node.parent),
    `Expected ${jsxTagName(node)} to contain visible JSX children.`,
  );
  return node.parent;
}

function jsxTextContent(node) {
  return collectNodes(node, ts.isJsxText)
    .map((textNode) => textNode.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
