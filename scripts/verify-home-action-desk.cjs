const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-home-action-desk-"));
const runnerSourcePath = path.join(tempDir, "runner.ts");
const runnerPath = path.join(tempDir, "runner.cjs");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  try {
    verifyHomeUiContract();
    fs.writeFileSync(runnerSourcePath, createRunnerSource());
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      logLevel: "silent",
    });
    require(runnerPath);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function verifyHomeUiContract() {
  const homeAst = parseTsx("src/routes/_authenticated/index.tsx");
  const actionDeskAst = parseTsx("src/components/home-action-desk.tsx");
  const quickEntryAst = parseTsx("src/components/home-quick-entry.tsx");

  assertContract(
    hasNamedImport(actionDeskAst, "@tanstack/react-router", "Link"),
    "Home action desk must import TanStack Link.",
  );
  const nativeAnchors = jsxNodesByTag(actionDeskAst, "a");
  assertContract(
    nativeAnchors.length === 0,
    `Home action desk uses ${nativeAnchors.length} native <a> internal navigation nodes.`,
  );

  for (const selector of [
    "data-home-summary",
    "data-home-action-grid",
    "data-home-action-section",
    "data-home-action-kind",
    "data-home-action-id",
    "data-home-action-reason",
    "data-home-action-title",
    "data-home-action-matter",
    "data-home-action-date",
    "data-home-action-loading",
    "data-home-action-error",
    "data-home-empty",
    "data-home-recent-matters",
    "data-home-recent-matter-id",
  ]) {
    assertContract(
      jsxNodesWithAttribute(actionDeskAst, selector).length > 0,
      `Home action desk has no JSX attribute ${selector}.`,
    );
  }

  const sectionCalls = jsxNodesByTag(actionDeskAst, "ActionSection");
  assertContract(sectionCalls.length === 3, "Home action desk must render three action sections.");
  assertContract(
    JSON.stringify(
      sectionCalls.map((node) => jsxStringAttribute(node, "data-home-action-section")).sort(),
    ) === JSON.stringify(["deadlines", "risks", "todos"]),
    "Action sections must expose todos, deadlines, and risks selectors.",
  );
  for (const sectionCall of sectionCalls) {
    const kind = jsxStringAttribute(sectionCall, "kind");
    assertContract(
      jsxExpressionAttribute(sectionCall, "error") === `errors.${kind}` &&
        jsxExpressionAttribute(sectionCall, "onRetry") === "onRetry",
      `The ${kind} section does not own its local error and retry path.`,
    );
  }

  const semanticActionSection = jsxNodesByTag(actionDeskAst, "section").find((node) =>
    hasJsxAttribute(node, "data-home-action-section"),
  );
  assertContract(
    semanticActionSection && hasJsxAttribute(semanticActionSection, "aria-labelledby"),
    "ActionSection must render a semantic section with aria-labelledby.",
  );

  const actionRow = onlyJsxNodeWithAttribute(actionDeskAst, "data-home-action-kind");
  assertContract(jsxTagName(actionRow) === "Link", "Action rows must render TanStack Link.");
  for (const attribute of ["data-home-action-id", "to", "search"]) {
    assertContract(
      hasJsxAttribute(actionRow, attribute),
      `Action row Link is missing ${attribute}.`,
    );
  }
  assertContract(
    jsxExpressionAttribute(actionRow, "data-home-action-kind") === "item.kind" &&
      jsxExpressionAttribute(actionRow, "data-home-action-id") === "item.id",
    "Action row identity attributes must bind item.kind and item.id.",
  );
  assertContract(
    jsxExpressionAttribute(actionRow, "to") === "destination.to" &&
      jsxExpressionAttribute(actionRow, "search") === "destination.search",
    "Action row Link must use the parsed prebuilt destination and search.",
  );
  const actionRowFunction = findFunctionDeclaration(actionDeskAst, "ActionRow");
  const actionDestination = findVariableDeclaration(actionRowFunction, "destination");
  assertContract(
    actionDestination?.initializer?.getText(actionDeskAst) ===
      "parseInternalDestination(item.href)",
    "ActionRow must parse the prebuilt focused href.",
  );
  const actionRowClassTokens = jsxClassTokens(actionRow);
  for (const token of ["min-h-11", "border-l-[3px]", "focus-visible:ring-2"]) {
    assertContract(
      actionRowClassTokens.has(token),
      `Action row Link is missing literal class token ${token}.`,
    );
  }

  const actionRowElement = jsxElementForOpening(actionRow);
  for (const [selector, allowedExpressions] of new Map([
    ["data-home-action-title", ["item.title"]],
    ["data-home-action-matter", ["item.matterName"]],
    ["data-home-action-date", ["item.date", "formatActionDate(item.date)"]],
    ["data-home-action-reason", ["item.reason"]],
  ])) {
    const field = onlyJsxNodeWithAttribute(actionRowElement, selector);
    const visibleExpressions = jsxVisibleExpressions(field);
    assertContract(
      visibleExpressions.some((expression) => allowedExpressions.includes(expression)),
      `${selector} must visibly consume ${allowedExpressions.join(" or ")} inside ActionRow Link.`,
    );
  }
  findFunctionDeclaration(actionDeskAst, "formatActionDate");

  const grid = onlyJsxNodeWithAttribute(actionDeskAst, "data-home-action-grid");
  const gridClassTokens = jsxClassTokens(grid);
  assertContract(gridClassTokens.has("grid"), "Action grid must include the literal grid token.");
  assertContract(
    gridClassTokens.has("grid-cols-1"),
    "Action grid must include the literal mobile grid-cols-1 token.",
  );
  assertContract(
    gridClassTokens.has("lg:grid-cols-[minmax(0,1.38fr)_minmax(320px,1fr)]"),
    "Action grid must use the approved desktop 58/42 split.",
  );
  const baseColumnTokens = [...gridClassTokens].filter(
    (token) => !token.includes(":") && token.startsWith("grid-cols-"),
  );
  assertContract(
    JSON.stringify(baseColumnTokens) === JSON.stringify(["grid-cols-1"]),
    `Action grid has unexpected base column tokens: ${baseColumnTokens.join(",")}.`,
  );
  const preLgResponsiveColumnTokens = [...gridClassTokens].filter((token) => {
    const segments = token.split(":");
    const utility = segments.at(-1) ?? "";
    const variants = segments.slice(0, -1);
    return (
      utility.startsWith("grid-cols-") &&
      variants.some((variant) => ["sm", "md", "max-sm", "max-md", "max-lg"].includes(variant))
    );
  });
  assertContract(
    preLgResponsiveColumnTokens.length === 0,
    `Action grid changes columns before lg: ${preLgResponsiveColumnTokens.join(",")}.`,
  );

  const recentLinks = jsxNodesWithAttribute(actionDeskAst, "data-home-recent-matter-id");
  assertContract(
    recentLinks.length === 1 && jsxTagName(recentLinks[0]) === "Link",
    "Recent matters must render through TanStack Link.",
  );
  assertContract(
    jsxExpressionAttribute(recentLinks[0], "to") === "destination.to" &&
      jsxExpressionAttribute(recentLinks[0], "search") === "destination.search",
    "Recent matter Link must preserve its prebuilt matter destination.",
  );
  const recentFunction = findFunctionDeclaration(actionDeskAst, "RecentMatterContinuation");
  const recentDestination = findVariableDeclaration(recentFunction, "destination");
  assertContract(
    recentDestination?.initializer?.getText(actionDeskAst) ===
      "parseInternalDestination(matter.href)",
    "Recent matter rows must parse the prebuilt matterId href.",
  );

  const summaryFunction = findFunctionDeclaration(actionDeskAst, "SummaryLink");
  const summaries = jsxNodesByTag(actionDeskAst, "SummaryLink");
  for (const [label, href] of [
    ["逾期待办", "/todos?view=overdue"],
    ["期限关注", "/schedule?kind=deadline&view=attention"],
    ["未化解高风险", "/risks?scope=unresolved-high"],
  ]) {
    assertContract(
      summaries.some(
        (node) =>
          jsxStringAttribute(node, "label") === label && jsxStringAttribute(node, "href") === href,
      ),
      `Home summary ${label} does not open its matching list.`,
    );
  }
  const summaryLinks = jsxNodesByTag(summaryFunction, "Link");
  assertContract(
    summaryLinks.length === 1 &&
      jsxExpressionAttribute(summaryLinks[0], "to") === "destination.to" &&
      jsxExpressionAttribute(summaryLinks[0], "search") === "destination.search",
    "Summary navigation must use TanStack Link with parsed search.",
  );
  const sectionFunction = findFunctionDeclaration(actionDeskAst, "ActionSection");
  assertContract(
    jsxNodesByTag(sectionFunction, "Link").length === 1,
    "Each action section must use TanStack Link for its view-all destination.",
  );

  const actionDeskBranch = findNode(
    actionDeskAst,
    (node) =>
      ts.isConditionalExpression(node) &&
      node.condition.getText(actionDeskAst) === "model.hasActions || hasError",
  );
  assertContract(actionDeskBranch, "Action desk is missing the action/error versus idle branch.");
  assertContract(
    hasDescendantJsxAttribute(actionDeskBranch.whenTrue, "data-home-action-grid") &&
      hasDescendantJsxTag(actionDeskBranch.whenFalse, "RecentMatterContinuation"),
    "Errors/actions and idle continuation are not mutually exclusive JSX branches.",
  );
  const hasErrorDeclaration = findVariableDeclaration(actionDeskAst, "hasError");
  assertContract(hasErrorDeclaration?.initializer, "Home action desk is missing hasError.");
  const errorSources = collectPropertyAccesses(hasErrorDeclaration.initializer)
    .filter((value) => value.startsWith("errors."))
    .sort();
  assertContract(
    JSON.stringify(errorSources) ===
      JSON.stringify(["errors.deadlines", "errors.matters", "errors.risks", "errors.todos"]),
    "Idle suppression must include all four query errors.",
  );

  const mattersErrorBranch = findNode(
    actionDeskAst,
    (node) =>
      ts.isConditionalExpression(node) &&
      node.condition.getText(actionDeskAst) === "errors.matters",
  );
  assertContract(
    mattersErrorBranch && hasDescendantJsxTag(mattersErrorBranch.whenTrue, "ErrorRow"),
    "Matters errors need a separate local retry row.",
  );

  verifyRouteAst(homeAst);
  verifyQuickEntryAst(quickEntryAst);
}

function verifyRouteAst(sourceFile) {
  const useListCalls = collectNodes(
    sourceFile,
    (node) => ts.isCallExpression(node) && node.expression.getText(sourceFile) === "useList",
  );
  const resources = useListCalls.map((call) =>
    ts.isStringLiteral(call.arguments[0]) ? call.arguments[0].text : "",
  );
  assertContract(
    JSON.stringify(resources) === JSON.stringify(["todos", "risks"]),
    `Homepage must combine todos/risks with the shared deadline schedule queries; got ${resources.join(",")}.`,
  );

  const deadlineData = findVariableDeclaration(sourceFile, "deadlineData");
  assertContract(
    deadlineData?.initializer?.getText(sourceFile) === "useDeadlineScheduleData(today)",
    "Homepage must consume the shared deadline schedule data.",
  );
  const model = findVariableDeclaration(sourceFile, "model");
  assertContract(
    model?.initializer &&
      collectPropertyAccesses(model.initializer).includes("deadlineData.entries"),
    "Homepage action model must consume the shared schedule entries.",
  );
  const scheduleDataAst = parseTsx("src/renderer/services/use-work-schedule-data.ts");
  const deadlineHook = findFunctionDeclaration(scheduleDataAst, "useDeadlineScheduleData");
  const deadlineSources = collectNodes(
    deadlineHook,
    (node) => ts.isCallExpression(node) && node.expression.getText(scheduleDataAst) === "useList",
  )
    .map((call) => (ts.isStringLiteral(call.arguments[0]) ? call.arguments[0].text : ""))
    .sort();
  assertContract(
    JSON.stringify(deadlineSources) === JSON.stringify(["claims", "deadlines", "notices"]) &&
      findVariableDeclaration(deadlineHook, "cases")?.initializer?.getText(scheduleDataAst) ===
        "useCaseScheduleData(today)",
    "Deadline data must combine case plans, claims, manual deadlines, and notices.",
  );
  const calendarAst = parseTsx("src/components/home-schedule-calendar.tsx");
  const calendarMaxims = jsxNodesByTag(calendarAst, "DailyMaximSlip");
  assertContract(
    jsxNodesByTag(sourceFile, "DailyMaximSlip").length === 0 &&
      calendarMaxims.length === 1 &&
      jsxStringAttribute(calendarMaxims[0], "variant") === "calendar",
    "The daily maxim must occupy the calendar date plate without a separate homepage row.",
  );
  for (const tag of ["HomeScheduleCalendar", "HomeQuickEntry", "HomeActionDesk"]) {
    assertContract(
      jsxNodesByTag(sourceFile, tag).length === 1,
      `Homepage must render ${tag} once.`,
    );
  }
  const dashboard = onlyJsxNodeWithAttribute(sourceFile, "data-dashboard");
  assertContract(
    jsxStringAttribute(dashboard, "data-dashboard") === "home",
    'Homepage root must expose data-dashboard="home".',
  );
  const pageHeader = jsxNodesByTag(sourceFile, "PageHeader")[0];
  assertContract(
    jsxStringAttribute(pageHeader, "title") === "今日行动",
    'Homepage title must be "今日行动".',
  );
}

function verifyQuickEntryAst(sourceFile) {
  assertContract(
    hasNamedImport(sourceFile, "@tanstack/react-router", "Link"),
    "Quick entry must import TanStack Link.",
  );
  const entries = findVariableDeclaration(sourceFile, "entries");
  const entryArray =
    entries?.initializer &&
    ts.isAsExpression(entries.initializer) &&
    ts.isArrayLiteralExpression(entries.initializer.expression)
      ? entries.initializer.expression
      : null;
  assertContract(
    entryArray && entryArray.elements.length === 4,
    "Quick entry must define exactly four destinations.",
  );
  const expectedEntries = new Map([
    ["todo", "/todos"],
    ["deadline", "/deadlines"],
    ["communication", "/communications"],
    ["document", "/documents"],
  ]);
  const actualEntries = new Map();
  for (const element of entryArray.elements) {
    assertContract(ts.isObjectLiteralExpression(element), "Each quick entry must be an object.");
    const id = objectStringProperty(element, "id");
    const to = objectStringProperty(element, "to");
    const search = objectProperty(element, "search")?.initializer;
    assertContract(id && to && search, "Quick entry is missing id, to, or search.");
    assertContract(
      ts.isObjectLiteralExpression(search) &&
        search.properties.length === 1 &&
        objectNumericProperty(search, "new") === 1,
      `Quick entry ${id} search must be exactly { new: 1 } with numeric 1.`,
    );
    actualEntries.set(id, to);
  }
  assertContract(
    JSON.stringify([...actualEntries.entries()]) === JSON.stringify([...expectedEntries.entries()]),
    `Quick entry destinations are ${JSON.stringify([...actualEntries.entries()])}.`,
  );
  const expectedTags = new Map([
    ["data-home-quick-entry-trigger", "Button"],
    ["data-home-quick-entry-menu", "DropdownMenuContent"],
    ["data-home-quick-entry-item", "Link"],
  ]);
  for (const [attribute, tag] of expectedTags) {
    const node = onlyJsxNodeWithAttribute(sourceFile, attribute);
    assertContract(
      jsxTagName(node) === tag,
      `${attribute} must be attached to interactive ${tag}, not prose or a wrapper.`,
    );
  }
  const quickEntryLink = onlyJsxNodeWithAttribute(sourceFile, "data-home-quick-entry-item");
  assertContract(
    jsxExpressionAttribute(quickEntryLink, "data-home-quick-entry-item") === "id" &&
      jsxExpressionAttribute(quickEntryLink, "to") === "to" &&
      jsxExpressionAttribute(quickEntryLink, "search") === "search",
    "Quick entry Link must bind its dynamic id, to, and search values.",
  );
}

function parseTsx(relativePath) {
  const filePath = path.join(root, relativePath);
  assertContract(fs.existsSync(filePath), `Missing ${relativePath}.`);
  const sourceFile = ts.createSourceFile(
    relativePath,
    fs.readFileSync(filePath, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  assertContract(
    sourceFile.parseDiagnostics.length === 0,
    `${relativePath} has TypeScript parse diagnostics.`,
  );
  return sourceFile;
}

function hasNamedImport(sourceFile, moduleName, importedName) {
  return sourceFile.statements.some(
    (statement) =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === moduleName &&
      statement.importClause?.namedBindings &&
      ts.isNamedImports(statement.importClause.namedBindings) &&
      statement.importClause.namedBindings.elements.some(
        (element) => element.name.text === importedName,
      ),
  );
}

function collectNodes(rootNode, predicate) {
  const matches = [];
  walk(rootNode, (node) => {
    if (predicate(node)) matches.push(node);
  });
  return matches;
}

function findNode(rootNode, predicate) {
  let match;
  walk(rootNode, (node) => {
    if (!match && predicate(node)) match = node;
  });
  return match;
}

function walk(node, visitor) {
  visitor(node);
  ts.forEachChild(node, (child) => walk(child, visitor));
}

function jsxNodesByTag(sourceFile, tagName) {
  return collectNodes(sourceFile, (node) => isJsxOpeningLike(node) && jsxTagName(node) === tagName);
}

function jsxNodesWithAttribute(sourceFile, attributeName) {
  return collectNodes(
    sourceFile,
    (node) => isJsxOpeningLike(node) && hasJsxAttribute(node, attributeName),
  );
}

function onlyJsxNodeWithAttribute(sourceFile, attributeName) {
  const nodes = jsxNodesWithAttribute(sourceFile, attributeName);
  assertContract(
    nodes.length === 1,
    `Expected one JSX ${attributeName} attribute, found ${nodes.length}.`,
  );
  return nodes[0];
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

function jsxStringAttribute(node, attributeName) {
  const attribute = findJsxAttribute(node, attributeName);
  return attribute && attribute.initializer && ts.isStringLiteral(attribute.initializer)
    ? attribute.initializer.text
    : null;
}

function jsxExpressionAttribute(node, attributeName) {
  const attribute = findJsxAttribute(node, attributeName);
  return attribute?.initializer &&
    ts.isJsxExpression(attribute.initializer) &&
    attribute.initializer.expression
    ? attribute.initializer.expression.getText(node.getSourceFile())
    : null;
}

function jsxClassTokens(node) {
  const attribute = findJsxAttribute(node, "className");
  if (!attribute?.initializer) return new Set();
  if (ts.isStringLiteral(attribute.initializer)) {
    return classTokensFromTexts([attribute.initializer.text]);
  }
  if (!ts.isJsxExpression(attribute.initializer) || !attribute.initializer.expression) {
    return new Set();
  }

  const literalTexts = [];
  walk(attribute.initializer.expression, (child) => {
    if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) {
      literalTexts.push(child.text);
    } else if (
      child.kind === ts.SyntaxKind.TemplateHead ||
      child.kind === ts.SyntaxKind.TemplateMiddle ||
      child.kind === ts.SyntaxKind.TemplateTail
    ) {
      literalTexts.push(child.text);
    }
  });
  return classTokensFromTexts(literalTexts);
}

function classTokensFromTexts(texts) {
  return new Set(texts.flatMap((text) => text.split(/\s+/).filter(Boolean)));
}

function jsxElementForOpening(node) {
  assertContract(
    ts.isJsxOpeningElement(node) && ts.isJsxElement(node.parent),
    `Expected ${jsxTagName(node)} to have visible JSX children.`,
  );
  return node.parent;
}

function jsxVisibleExpressions(openingNode) {
  const element = jsxElementForOpening(openingNode);
  const expressions = [];
  const visitChildren = (children) => {
    for (const child of children) {
      if (ts.isJsxExpression(child) && child.expression) {
        expressions.push(child.expression.getText(child.getSourceFile()));
      } else if (ts.isJsxElement(child)) {
        visitChildren(child.children);
      } else if (ts.isJsxFragment(child)) {
        visitChildren(child.children);
      }
    }
  };
  visitChildren(element.children);
  return expressions;
}

function hasDescendantJsxAttribute(node, attributeName) {
  return Boolean(
    findNode(node, (child) => isJsxOpeningLike(child) && hasJsxAttribute(child, attributeName)),
  );
}

function hasDescendantJsxTag(node, tagName) {
  return Boolean(
    findNode(node, (child) => isJsxOpeningLike(child) && jsxTagName(child) === tagName),
  );
}

function findVariableDeclaration(sourceFile, name) {
  return findNode(
    sourceFile,
    (node) => ts.isVariableDeclaration(node) && node.name.getText(node.getSourceFile()) === name,
  );
}

function findFunctionDeclaration(sourceFile, name) {
  const declaration = findNode(
    sourceFile,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === name,
  );
  assertContract(declaration, `Missing function ${name}.`);
  return declaration;
}

function objectProperty(objectLiteral, name) {
  return objectLiteral.properties.find(
    (property) =>
      ts.isPropertyAssignment(property) && property.name.getText(property.getSourceFile()) === name,
  );
}

function objectStringProperty(objectLiteral, name) {
  const initializer = objectProperty(objectLiteral, name)?.initializer;
  return initializer && ts.isStringLiteral(initializer) ? initializer.text : null;
}

function objectNumericProperty(objectLiteral, name) {
  const initializer = objectProperty(objectLiteral, name)?.initializer;
  return initializer && ts.isNumericLiteral(initializer) ? Number(initializer.text) : null;
}

function collectPropertyAccesses(node) {
  return collectNodes(node, ts.isPropertyAccessExpression).map((item) =>
    item.getText(node.getSourceFile()),
  );
}

function assertContract(condition, message) {
  if (!condition) throw new Error(message);
}

function createRunnerSource() {
  return `
    import assert from "node:assert/strict";
    import { buildHomeActionDesk, HOME_ACTION_LIMITS } from "../src/lib/home-action-desk";
    import { isUnresolvedHighRisk } from "../src/lib/risk-status";
    import { filterAndSortTodos } from "../src/lib/todo-ledger";
    import {
      RECENT_MATTERS_STORAGE_KEY,
      parseRecentMatterVisits,
      readRecentMatterVisits,
      recordRecentMatterVisit,
      selectRecentMatterItems,
      updateRecentMatterVisits,
    } from "../src/lib/recent-matters";

    function memoryStorage() {
      const values = new Map<string, string>();
      return {
        getItem(key: string) {
          return values.has(key) ? values.get(key)! : null;
        },
        setItem(key: string, value: string) {
          values.set(key, value);
        },
      };
    }

    function throwingStorage() {
      return {
        getItem() {
          throw new Error("read failed");
        },
        setItem() {
          throw new Error("write failed");
        },
      };
    }

    const base = {
      matter_id: "matter-linked",
      source: null,
      responsible: null,
      collaborator: null,
      blocker: null,
      next_action: null,
      completed_at: null,
      blocked_at: null,
      created_at: "2026-08-01T08:00:00.000Z",
      updated_at: "2026-08-01T08:00:00.000Z",
    };
    const matters = [
      {
        id: "matter-linked", name: "关联案件", type: "民事案件", client: null, opponent: null,
        authority: null, case_number: null, stage: null, owner: null, assistants: null,
        start_date: null, status: "进行中", notes: null,
        created_at: base.created_at, updated_at: base.updated_at,
      },
    ];
    const todos = [
      { ...base, id: "overdue", title: "逾期待办", status: "待处理", priority: "高", due_date: "2026-08-07", next_follow_up_at: null },
      { ...base, id: "today", title: "今日待办", status: "待处理", priority: "中", due_date: "2026-08-09", next_follow_up_at: null, updated_at: "2026-08-03T08:00:00.000Z" },
      { ...base, id: "followup", title: "阻塞跟进", status: "阻塞中", priority: "中", due_date: "2026-08-02", next_follow_up_at: "2026-08-08", updated_at: "2026-08-04T08:00:00.000Z" },
      { ...base, id: "high", title: "高优先级待办", status: "待处理", priority: "高", due_date: null, next_follow_up_at: null, updated_at: "2026-08-05T08:00:00.000Z" },
      { ...base, id: "high-capped", title: "高优先级截断", status: "待处理", priority: "高", due_date: "2026-08-20", next_follow_up_at: null },
      { ...base, id: "done", title: "已完成待办", status: "已完成", priority: "高", due_date: "2026-08-01", next_follow_up_at: null },
      { ...base, id: "future-followup", title: "尚未跟进", status: "阻塞中", priority: "高", due_date: null, next_follow_up_at: "2026-08-10" },
      { ...base, id: "shelved-high", title: "已搁置高优先级", status: "已搁置", priority: "高", due_date: "2026-08-01", next_follow_up_at: null },
      { ...base, id: "invalid-date", title: "无效截止日期待办", status: "待处理", priority: "中", due_date: "2026-02-30", next_follow_up_at: null },
    ];
    const deadlineBase = {
      ...base, matter_text: "期限事项", basis: null, start_date: null, days: null,
      remind_date: null, responsible: null, risk: "中", ref_doc: null, pinned_to_home: false,
    };
    const deadlines = [
      { ...deadlineBase, id: "deadline-overdue", due_date: "2026-08-08", status: "待处理", confirmed: true, updated_at: "2026-08-03T08:00:00.000Z" },
      { ...deadlineBase, id: "deadline-unconfirmed", due_date: "2026-08-09", status: "待处理", confirmed: false, updated_at: "2026-08-02T08:00:00.000Z" },
      { ...deadlineBase, id: "deadline-confirmed", due_date: "2026-08-09", status: "待处理", confirmed: true, updated_at: "2026-08-08T08:00:00.000Z" },
      { ...deadlineBase, id: "deadline-day-7", due_date: "2026-08-16", status: "已延期", confirmed: true },
      { ...deadlineBase, id: "deadline-day-8", due_date: "2026-08-17", status: "待处理", confirmed: true },
      { ...deadlineBase, id: "deadline-impossible", due_date: "2026-02-30", status: "待处理", confirmed: true },
      { ...deadlineBase, id: "deadline-done", due_date: "2026-08-01", status: "已完成", confirmed: true },
    ];
    const riskBase = { ...base, description: null, identified_date: null, responsible: null, mitigation: null, impact: null, notes: null, level: "高" };
    const risks = [
      { ...riskBase, id: "risk-newer", title: "最新高风险", status: "待评估", updated_at: "2026-08-09T12:00:00.000Z" },
      { ...riskBase, id: "risk-older", title: "较早高风险", status: "跟踪中", updated_at: "2026-08-08T12:00:00.000Z" },
      { ...riskBase, id: "risk-occurred", title: "已发生高风险", status: "已发生", updated_at: "2026-08-07T12:00:00.000Z" },
      { ...riskBase, id: "risk-third", title: "第三高风险", status: "待评估", updated_at: "2026-08-06T12:00:00.000Z" },
      { ...riskBase, id: "risk-resolved", title: "已化解高风险", status: "已化解", updated_at: "2026-08-10T12:00:00.000Z" },
      { ...riskBase, id: "risk-mitigated", title: "已缓解高风险", status: "已缓解", updated_at: "2026-08-10T12:00:00.000Z" },
      { ...riskBase, id: "risk-moderate", title: "中等风险", level: "中", status: "待评估", updated_at: "2026-08-10T12:00:00.000Z" },
    ];

    const today = "2026-08-09";
    const model = buildHomeActionDesk({ matters, todos, deadlines, risks, today });
    assert(model.todos.map((item) => item.id).join(",") === "overdue,today,followup,high-capped");
    assert(model.todos.map((item) => item.reason).join("|") === "已逾期 2 天|今日到期|跟进已逾期 1 天|高优先级");
    assert(model.deadlines.map((item) => item.id).join(",") === "deadline-overdue,deadline-unconfirmed");
    assert(model.risks.map((item) => item.id).join(",") === "risk-newer,risk-older");
    assert(model.summary.overdueTodos === 1);
    assert(model.summary.deadlineAttention === 4);
    assert(model.summary.unresolvedHighRisks === 4);
    const overdueList = filterAndSortTodos(todos, { view: "overdue", today });
    assert(overdueList.map((todo) => todo.id).join(",") === "overdue");
    assert(overdueList.length === model.summary.overdueTodos);
    assert(filterAndSortTodos(todos, { view: "overdue", today: "2026-08-07" }).length === 0);
    const unresolvedHighRiskList = risks.filter(isUnresolvedHighRisk);
    assert(unresolvedHighRiskList.map((risk) => risk.id).join(",") === "risk-newer,risk-older,risk-occurred,risk-third");
    assert(unresolvedHighRiskList.length === model.summary.unresolvedHighRisks);
    assert(model.todos.length === 4 && model.deadlines.length === 2 && model.risks.length === 2);
    assert(!model.todos.some((item) => item.id === "high"));
    assert(!model.todos.some((item) => item.id === "done"));
    assert(!model.todos.some((item) => item.id === "future-followup"));
    assert(!model.todos.some((item) => item.id === "shelved-high"));
    assert(!model.deadlines.some((item) => item.id === "deadline-day-8"));
    assert(!model.deadlines.some((item) => item.id === "deadline-impossible"));
    assert(!model.risks.some((item) => item.id === "risk-resolved"));
    assert(model.todos[0].href === "/todos?view=all&focus=overdue");
    assert(model.deadlines[0].href === "/deadlines?focus=deadline-overdue");
    assert(model.risks[0].href === "/risks?focus=risk-newer");

    const farPinned = {
      ...deadlineBase,
      id: "deadline-pinned-far",
      due_date: "2026-09-10",
      status: "待处理",
      confirmed: true,
      pinned_to_home: true,
      updated_at: "2026-08-11T09:00:00.000Z",
    };
    const urgentPinned = {
      ...deadlineBase,
      id: "deadline-pinned-urgent",
      due_date: "2026-08-11",
      status: "待处理",
      confirmed: true,
      pinned_to_home: true,
      updated_at: "2026-08-11T10:00:00.000Z",
    };
    const automaticSoon = {
      ...deadlineBase,
      id: "deadline-automatic-soon",
      due_date: "2026-08-10",
      status: "待处理",
      confirmed: true,
      updated_at: "2026-08-10T08:00:00.000Z",
    };
    const farPinModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [farPinned, automaticSoon],
      today: "2026-08-11",
    });
    assert(farPinModel.deadlines[0].id === "deadline-pinned-far");
    assert(farPinModel.deadlines[0].reasonCode === "deadline_pinned");
    assert(farPinModel.deadlines[0].reason === "手动置顶");
    assert(farPinModel.deadlines[0].pinned === true);
    assert(farPinModel.deadlines[1].id === "deadline-automatic-soon");
    assert(farPinModel.summary.deadlineAttention === 2);

    const urgentPinModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [urgentPinned],
      today: "2026-08-11",
    });
    assert(urgentPinModel.deadlines[0].reasonCode === "deadline_due_today");
    assert(urgentPinModel.deadlines[0].reason === "今日到期");

    const twoPinsModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [farPinned, urgentPinned, automaticSoon],
      today: "2026-08-11",
    });
    assert(twoPinsModel.deadlines.map((item) => item.id).join(",") === "deadline-pinned-urgent,deadline-pinned-far");
    assert(twoPinsModel.summary.deadlineAttention === 3);
    assert(!twoPinsModel.deadlines.some((item) => item.id === "deadline-automatic-soon"));

    const noDuplicatePinnedModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [urgentPinned, automaticSoon],
      today: "2026-08-11",
    });
    assert(noDuplicatePinnedModel.deadlines.filter((item) => item.id === "deadline-pinned-urgent").length === 1);
    assert(noDuplicatePinnedModel.summary.deadlineAttention === 2);

    const pinnedOrderModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [
        { ...farPinned, id: "deadline-pin-later", due_date: "2026-09-02", updated_at: "2026-08-11T10:00:00.000Z" },
        { ...farPinned, id: "deadline-pin-earliest", due_date: "2026-09-01", updated_at: "2026-08-11T08:00:00.000Z" },
        { ...farPinned, id: "deadline-pin-later-a", due_date: "2026-09-02", updated_at: "2026-08-11T10:00:00.000Z" },
      ],
      today: "2026-08-11",
    });
    assert(pinnedOrderModel.deadlines.map((item) => item.id).join(",") === "deadline-pin-earliest,deadline-pin-later");
    assert(pinnedOrderModel.summary.deadlineAttention === 3);

    const pinnedUpdatedAtModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [
        { ...farPinned, id: "deadline-pin-updated-old", due_date: "2026-09-01", updated_at: "2026-08-11T08:00:00.000Z" },
        { ...farPinned, id: "deadline-pin-updated-new", due_date: "2026-09-01", updated_at: "2026-08-11T10:00:00.000Z" },
      ],
      today: "2026-08-11",
    });
    assert(pinnedUpdatedAtModel.deadlines.map((item) => item.id).join(",") === "deadline-pin-updated-new,deadline-pin-updated-old");

    const completedPinnedModel = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [{ ...farPinned, id: "deadline-pinned-completed", status: "已完成" }],
      today: "2026-08-11",
    });
    assert(completedPinnedModel.deadlines.length === 0);
    assert(completedPinnedModel.summary.deadlineAttention === 0);

    const crossYear = buildHomeActionDesk({
      matters,
      todos: [],
      risks: [],
      deadlines: [
        { ...deadlineBase, id: "cross-year-day-7", due_date: "2027-01-05", status: "待处理", confirmed: true },
        { ...deadlineBase, id: "cross-year-day-8", due_date: "2027-01-06", status: "待处理", confirmed: true },
      ],
      today: "2026-12-29",
    });
    assert(crossYear.deadlines.map((item) => item.id).join(",") === "cross-year-day-7");

    const undatedHigh = buildHomeActionDesk({
      matters: [],
      deadlines: [],
      risks: [],
      todos: [{ ...base, id: "undated-high", title: "未关联高优先级", matter_id: null, status: "待处理", priority: "高", due_date: null, next_follow_up_at: null }],
      today: "2026-08-09",
    });
    assert(undatedHigh.hasActions);
    assert(undatedHigh.summary.overdueTodos === 0 && undatedHigh.summary.deadlineAttention === 0 && undatedHigh.summary.unresolvedHighRisks === 0);
    assert(undatedHigh.todos[0].matterName === "未关联案件");

    const validMatters = Array.from({ length: 12 }, (_, index) => ({
      ...matters[0],
      id: "matter-" + index,
      name: "Matter " + index,
      type: "civil",
      stage: index % 2 === 0 ? "review" : null,
    }));
    const storage = memoryStorage();
    for (let index = 0; index < 12; index += 1) {
      recordRecentMatterVisit("matter-" + index, {
        storage,
        at: "2026-08-" + String(index + 1).padStart(2, "0") + "T08:00:00.000Z",
      });
    }
    recordRecentMatterVisit("matter-5", {
      storage,
      at: "2026-08-20T08:00:00.000Z",
    });
    const visits = readRecentMatterVisits(storage);
    assert(visits.length === 10);
    assert(visits[0].matterId === "matter-5");
    assert(new Set(visits.map((item) => item.matterId)).size === 10);
    assert(selectRecentMatterItems(visits, validMatters).length === 3);
    assert(
      selectRecentMatterItems(
        [{ matterId: "matter +&", lastVisitedAt: "2026-08-22T08:00:00.000Z" }],
        [{ ...matters[0], id: "matter +&", name: "Encoded", type: "civil", stage: null }],
      )[0].href === "/case-overview?matterId=matter+%2B%26",
    );
    assert(
      !selectRecentMatterItems(
        [...visits, { matterId: "deleted", lastVisitedAt: "2026-08-22T08:00:00.000Z" }],
        validMatters,
      ).some((item) => item.id === "deleted"),
    );
    assert(
      updateRecentMatterVisits(
        [{ matterId: "matter-1", lastVisitedAt: "2026-08-01T08:00:00.000Z" }],
        { matterId: " matter-1 ", lastVisitedAt: "2026-08-23T08:00:00.000Z" },
      )[0].matterId === "matter-1",
    );
    assert(parseRecentMatterVisits(null).length === 0);
    assert(parseRecentMatterVisits(JSON.stringify({ version: 1, visits: [{ matterId: "", lastVisitedAt: "2026-08-01T08:00:00.000Z" }] })).length === 0);
    assert(parseRecentMatterVisits(JSON.stringify({ version: 1, visits: [{ matterId: "matter-1", lastVisitedAt: "not-a-time" }] })).length === 0);

    storage.setItem(RECENT_MATTERS_STORAGE_KEY, "not-json");
    assert(readRecentMatterVisits(storage).length === 0);
    storage.setItem(RECENT_MATTERS_STORAGE_KEY, JSON.stringify({ version: 2, visits: [] }));
    assert(readRecentMatterVisits(storage).length === 0);
    assert(readRecentMatterVisits(throwingStorage()).length === 0);
    recordRecentMatterVisit("", { storage, at: "2026-08-21T08:00:00.000Z" });
    recordRecentMatterVisit("matter-invalid-time", { storage, at: "not-a-time" });
    assert(readRecentMatterVisits(storage).length === 0);
    recordRecentMatterVisit("matter-recovered", { storage, at: "2026-08-21T08:00:00.000Z" });
    assert(readRecentMatterVisits(storage)[0].matterId === "matter-recovered");
    recordRecentMatterVisit("matter-no-throw", { storage: throwingStorage(), at: "2026-08-22T08:00:00.000Z" });

    console.log("Home action desk verified:");
    console.log("- selected IDs: todos=" + model.todos.map((item) => item.id).join(",") + "; deadlines=" + model.deadlines.map((item) => item.id).join(",") + "; risks=" + model.risks.map((item) => item.id).join(","));
    console.log("- full counts: overdue=" + model.summary.overdueTodos + "; deadlines=" + model.summary.deadlineAttention + "; highRisks=" + model.summary.unresolvedHighRisks);
    console.log("- caps: todos=" + HOME_ACTION_LIMITS.todos + "; deadlines=" + HOME_ACTION_LIMITS.deadlines + "; risks=" + HOME_ACTION_LIMITS.risks);
    console.log("- exclusions: completed, shelved, future follow-up, day +8, impossible date, and resolved risk");
    console.log("- focused destinations: " + model.todos[0].href + "; " + model.deadlines[0].href + "; " + model.risks[0].href);
    console.log("- recent matters: versioned storage, duplicate move-to-front, capacity 10, valid homepage rows 3");
  `;
}
