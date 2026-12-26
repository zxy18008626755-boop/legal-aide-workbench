const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const ts = require("typescript");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const moduleUrl = pathToFileURL(
    path.resolve(__dirname, "../src/lib/resource-query-state.ts"),
  ).href;
  const { canConsumeResourceRouteIntent, classifyResourceQuery } = await import(moduleUrl);

  const cases = [
    [{ data: undefined, isLoading: true, isFetching: true, isError: false }, "initial-loading"],
    [{ data: undefined, isLoading: false, isFetching: false, isError: true }, "initial-error"],
    [{ data: [], isLoading: false, isFetching: false, isError: false }, "ready"],
    [{ data: [{ id: "row-1" }], isLoading: false, isFetching: true, isError: false }, "refreshing"],
    [
      { data: [{ id: "row-1" }], isLoading: false, isFetching: false, isError: true },
      "stale-error",
    ],
  ];

  for (const [snapshot, expected] of cases) {
    assert.equal(classifyResourceQuery(snapshot), expected, `Expected ${expected}.`);
  }
  assert.equal(
    canConsumeResourceRouteIntent("ready"),
    true,
    "Ready data should consume route intent.",
  );
  for (const phase of ["initial-loading", "initial-error", "refreshing", "stale-error"]) {
    assert.equal(
      canConsumeResourceRouteIntent(phase),
      false,
      `${phase} must preserve focus/new route intent.`,
    );
  }

  const componentPath = path.resolve(
    __dirname,
    "../src/components/common/resource-query-state.tsx",
  );
  const componentSource = await readFile(componentPath, "utf8");
  for (const expected of [
    "data-resource-load-error",
    "data-resource-stale-warning",
    "data-resource-retry",
    'role={initial ? "alert" : "status"}',
    "数据暂时无法加载",
    "当前记录没有成功读取，请重新加载后再继续操作。",
    "刷新失败，当前展示上次成功加载的数据。",
    "重新加载",
    "min-h-[45px]",
  ]) {
    assert.ok(
      componentSource.includes(expected),
      `Missing resource query state contract: ${expected}`,
    );
  }
  for (const forbidden of ["error.message", "String(error)", "stack", "apiToken", "apiBaseUrl"]) {
    assert.ok(!componentSource.includes(forbidden), `Resource error UI leaks ${forbidden}.`);
  }

  const resourcePageSource = await read("src/components/resource-page.tsx");
  assert.ok(
    resourcePageSource.includes("classifyResourceQuery"),
    "ResourcePage must classify query state.",
  );
  assert.ok(
    resourcePageSource.includes("canConsumeResourceRouteIntent"),
    "Route intent needs a success gate.",
  );
  assert.ok(
    resourcePageSource.includes("<ResourceQueryState"),
    "ResourcePage must render the shared state UI.",
  );
  assert.ok(
    resourcePageSource.includes("listQuery.refetch()"),
    "Retry must refetch the same query.",
  );

  const consumers = [
    "projects",
    "claims",
    "assets",
    "notices",
    "risks",
    "communications",
    "documents",
    "deadlines",
    "expenses",
    "agent-fees",
    "worklogs",
  ];
  for (const route of consumers) {
    const routePath = `src/routes/_authenticated/${route}.tsx`;
    const source = await read(routePath);
    assert.ok(source.includes("<ResourcePage"), `${route} no longer uses ResourcePage.`);
    assertResourcePageConsumerHasNoErrorProps(source, routePath);
    if (["projects", "risks", "deadlines"].includes(route)) {
      assertResourcePageConsumerHasRenderList(source, routePath);
    }
  }

  assertResourcePageAstContracts(resourcePageSource);

  console.log("Resource page recovery verified:");
  console.log("- five query phases classify deterministically");
  console.log("- only ready data may consume route intent");
  console.log("- error UI presents fixed safe recovery copy");
  console.log("- ResourcePage gates recovery UI and route intent on query success");
  console.log("- all 11 route consumers retain their existing ResourcePage contract");
}

async function read(relativePath) {
  return readFile(path.resolve(__dirname, "..", relativePath), "utf8");
}

function parseTsx(source, fileName) {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function findDescendant(root, predicate) {
  let match;
  const visit = (node) => {
    if (match) return;
    if (predicate(node)) {
      match = node;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return match;
}

function findDescendants(root, predicate) {
  const matches = [];
  const visit = (node) => {
    if (predicate(node)) matches.push(node);
    ts.forEachChild(node, visit);
  };
  visit(root);
  return matches;
}

function assertResourcePageConsumerHasNoErrorProps(source, fileName) {
  const sourceFile = parseTsx(source, fileName);
  const resourcePage = findDescendant(
    sourceFile,
    (node) =>
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      node.tagName.getText(sourceFile) === "ResourcePage",
  );
  assert.ok(resourcePage, `${fileName} no longer renders ResourcePage.`);

  const forbidden = new Set(["error", "isError", "onRetry", "queryPhase", "retrying"]);
  for (const attribute of resourcePage.attributes.properties) {
    if (ts.isJsxAttribute(attribute)) {
      assert.ok(
        !forbidden.has(attribute.name.text),
        `${fileName} must not receive ResourcePage error props.`,
      );
    }
  }
}

function assertResourcePageConsumerHasRenderList(source, fileName) {
  const sourceFile = parseTsx(source, fileName);
  const resourcePage = findDescendant(
    sourceFile,
    (node) =>
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      node.tagName.getText(sourceFile) === "ResourcePage",
  );
  const hasRenderList = resourcePage.attributes.properties.some(
    (attribute) => ts.isJsxAttribute(attribute) && attribute.name.text === "renderList",
  );
  assert.ok(hasRenderList, `${fileName} must retain its custom renderList.`);
}

function assertResourcePageAstContracts(source) {
  const sourceFile = parseTsx(source, "src/components/resource-page.tsx");
  const resourcePage = findDescendant(
    sourceFile,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "ResourcePage",
  );
  assert.ok(resourcePage?.body, "ResourcePage function declaration is missing.");

  const queryPhaseDeclaration = findDescendant(
    resourcePage.body,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "queryPhase",
  );
  assert.ok(
    queryPhaseDeclaration?.initializer &&
      ts.isCallExpression(queryPhaseDeclaration.initializer) &&
      queryPhaseDeclaration.initializer.expression.getText(sourceFile) === "classifyResourceQuery",
    "ResourcePage query phase must call classifyResourceQuery.",
  );
  const querySnapshot = queryPhaseDeclaration.initializer.arguments[0];
  const dataProperty =
    querySnapshot && ts.isObjectLiteralExpression(querySnapshot)
      ? querySnapshot.properties.find(
          (property) =>
            ts.isPropertyAssignment(property) && property.name.getText(sourceFile) === "data",
        )
      : undefined;
  assert.ok(
    dataProperty &&
      ts.isPropertyAssignment(dataProperty) &&
      dataProperty.initializer.getText(sourceFile) === "listQuery.data",
    "Initial error classification must preserve undefined query data.",
  );

  const routeGateDeclaration = findDescendant(
    resourcePage.body,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "canConsumeRouteIntent",
  );
  assert.ok(
    routeGateDeclaration?.initializer &&
      normalizeNodeText(routeGateDeclaration.initializer, sourceFile) ===
        "isCurrentResourceRoute(props.table)&&canConsumeResourceRouteIntent(queryPhase)",
    "ResourcePage route gate must require the current table route and successful query phase.",
  );
  const searchDeclaration = findDescendant(
    resourcePage.body,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "searchStr",
  );
  const searchInitializer = normalizeNodeText(searchDeclaration?.initializer, sourceFile);
  assert.ok(
    searchInitializer.includes('window.location.protocol==="file:"') &&
      searchInitializer.includes("readRouteSearchFromHref(window.location.href)") &&
      searchInitializer.endsWith(":routerSearchStr"),
    "File/hash route intent must exclude the outer API query.",
  );

  const effects = findDescendants(
    resourcePage.body,
    (node) => ts.isCallExpression(node) && node.expression.getText(sourceFile) === "useEffect",
  );
  const newEffect = effects.find((effect) =>
    effect.arguments[0]?.getText(sourceFile).includes("consumeRouteSearchParamFromCurrentUrl"),
  );
  const focusEffect = effects.find((effect) =>
    effect.arguments[0]?.getText(sourceFile).includes("readFocusId"),
  );
  assertEffectUsesSuccessGate(newEffect, sourceFile, "New route intent needs the success gate.");
  assertEffectUsesSuccessGate(
    focusEffect,
    sourceFile,
    "Focus route intent needs the success gate.",
  );
  assertManualRetryContracts(resourcePage.body, sourceFile);
  assertResourcePageRenderContracts(resourcePage, sourceFile);
}

function assertManualRetryContracts(resourcePageBody, sourceFile) {
  const manualRetryState = findDescendant(
    resourcePageBody,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isArrayBindingPattern(node.name) &&
      node.name.elements.some(
        (element) =>
          ts.isBindingElement(element) && element.name.getText(sourceFile) === "manualRetrying",
      ),
  );
  assert.equal(
    normalizeNodeText(manualRetryState?.initializer, sourceFile),
    "useState(false)",
    "ResourcePage must track manual retry state.",
  );

  const retryLock = findDescendant(
    resourcePageBody,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "manualRetryingRef",
  );
  assert.equal(
    normalizeNodeText(retryLock?.initializer, sourceFile),
    "useRef(false)",
    "Manual retry needs a synchronous deduplication lock.",
  );

  const retryHandler = findDescendant(
    resourcePageBody,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === "retryList",
  );
  assert.ok(
    retryHandler?.initializer &&
      ts.isArrowFunction(retryHandler.initializer) &&
      retryHandler.initializer.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
      ) &&
      ts.isBlock(retryHandler.initializer.body),
    "ResourcePage must use one async manual retry handler.",
  );
  const retryHandlerText = normalizeNodeText(retryHandler.initializer.body, sourceFile);
  for (const [expected, message] of [
    ["if(manualRetryingRef.current)return", "Manual retry handler must reject duplicates."],
    [
      "manualRetryingRef.current=true",
      "Manual retry handler must acquire its lock before refetch.",
    ],
    ["setManualRetrying(true)", "Manual retry handler must expose retrying state."],
    ["awaitlistQuery.refetch()", "Manual retry handler must await the same query."],
    ["manualRetryingRef.current=false", "Manual retry handler must release its lock in finally."],
    ["setManualRetrying(false)", "Manual retry handler must clear retrying state in finally."],
  ]) {
    assert.ok(retryHandlerText.includes(expected), message);
  }
  assert.ok(
    findDescendant(
      retryHandler.initializer.body,
      (node) => ts.isTryStatement(node) && node.finallyBlock,
    ),
    "Manual retry cleanup must run in finally.",
  );

  const expectedPhases = new Map([
    ["initialLoading", 'queryPhase==="initial-loading"&&!manualRetrying'],
    ["initialError", 'queryPhase==="initial-error"||(manualRetrying&&listQuery.data===undefined)'],
    ["staleError", 'queryPhase==="stale-error"||(manualRetrying&&listQuery.data!==undefined)'],
  ]);
  for (const [name, expected] of expectedPhases) {
    const declaration = findDescendant(
      resourcePageBody,
      (node) =>
        ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name,
    );
    assert.equal(
      normalizeNodeText(declaration?.initializer, sourceFile),
      expected,
      `ResourcePage ${name} must preserve the active error panel during manual retry.`,
    );
  }
}

function assertEffectUsesSuccessGate(effect, sourceFile, message) {
  assert.ok(effect, message);
  const callback = effect.arguments[0];
  assert.ok(
    (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
      ts.isBlock(callback.body),
    message,
  );
  const guard = callback.body.statements[0];
  const hasNegatedGate =
    guard &&
    ts.isIfStatement(guard) &&
    Boolean(
      findDescendant(
        guard.expression,
        (node) =>
          ts.isPrefixUnaryExpression(node) &&
          node.operator === ts.SyntaxKind.ExclamationToken &&
          ts.isIdentifier(node.operand) &&
          node.operand.text === "canConsumeRouteIntent",
      ),
    );
  const dependencies = effect.arguments[1];
  const hasGateDependency =
    dependencies &&
    ts.isArrayLiteralExpression(dependencies) &&
    dependencies.elements.some(
      (element) => ts.isIdentifier(element) && element.text === "canConsumeRouteIntent",
    );
  assert.ok(hasNegatedGate && hasGateDependency, message);
}

function assertResourcePageRenderContracts(resourcePage, sourceFile) {
  const returnStatement = resourcePage.body.statements.find((node) => ts.isReturnStatement(node));
  assert.ok(returnStatement?.expression, "ResourcePage must return its recovery UI.");
  const returnTree = returnStatement.expression;

  const initialPanel = findResourceQueryStatePanel(returnTree, sourceFile, "initial-error");
  const stalePanel = findResourceQueryStatePanel(returnTree, sourceFile, "stale-error");
  assertJsxGate(
    initialPanel,
    returnTree,
    sourceFile,
    "initialError",
    "Initial error panel must be gated by initialError.",
  );
  assertJsxGate(
    stalePanel,
    returnTree,
    sourceFile,
    "!initialError&&staleError",
    "Stale error warning must remain visible while content stays available.",
  );
  assertPanelRetry(initialPanel, sourceFile, "Initial error retry must refetch the same query.");
  assertPanelRetry(stalePanel, sourceFile, "Stale error retry must refetch the same query.");

  assertBinaryRenderGate(
    returnTree,
    sourceFile,
    "props.summary?.(data)",
    "Summary must hide only for initial error and remain visible for stale error.",
  );
  assertBinaryRenderGate(
    returnTree,
    sourceFile,
    "props.viewControls",
    "View controls must hide only for initial error and remain visible for stale error.",
  );
  assertToolbarGate(returnTree, sourceFile);
  assertListAndTableGate(returnTree, sourceFile);
  assertActionDisabledContracts(returnTree, sourceFile);
}

function findResourceQueryStatePanel(returnTree, sourceFile, variant) {
  const panels = findDescendants(
    returnTree,
    (node) =>
      ts.isJsxSelfClosingElement(node) && node.tagName.getText(sourceFile) === "ResourceQueryState",
  );
  const matchingPanels = panels.filter(
    (candidate) => getJsxAttributeText(candidate, "variant", sourceFile) === variant,
  );
  assert.equal(
    matchingPanels.length,
    1,
    `ResourcePage must render exactly one ${variant} state panel.`,
  );
  return matchingPanels[0];
}

function assertJsxGate(node, boundary, sourceFile, expectedGate, message) {
  assertExpressionGate(node, boundary, sourceFile, expectedGate, message);
}

function assertExpressionGate(node, boundary, sourceFile, expectedGate, message) {
  let current = node.parent;
  while (current && current !== boundary) {
    if (
      ts.isBinaryExpression(current) &&
      current.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
      unwrapParentheses(current.right) === node
    ) {
      assert.equal(normalizeNodeText(current.left, sourceFile), expectedGate, message);
      return;
    }
    current = current.parent;
  }
  assert.fail(message);
}

function assertPanelRetry(panel, sourceFile, message) {
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(panel, "retrying"), sourceFile),
    "manualRetrying||listQuery.isFetching",
    message,
  );
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(panel, "onRetry"), sourceFile),
    "retryList",
    message,
  );
}

function assertBinaryRenderGate(returnTree, sourceFile, renderedExpression, message) {
  const renderedNodes = findDescendants(
    returnTree,
    (node) =>
      (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) &&
      normalizeNodeText(node, sourceFile) === renderedExpression,
  );
  assert.equal(renderedNodes.length, 1, message);
  assertExpressionGate(renderedNodes[0], returnTree, sourceFile, "!initialError", message);
}

function assertToolbarGate(returnTree, sourceFile) {
  const toolbars = findDescendants(returnTree, (node) =>
    isJsxElementNamed(node, "ActionToolbar", sourceFile),
  );
  assert.equal(toolbars.length, 1, "ResourcePage must render exactly one action toolbar.");
  assertExpressionGate(
    toolbars[0],
    returnTree,
    sourceFile,
    "!initialError",
    "Initial error must hide the action toolbar without hiding it for stale error.",
  );
}

function assertListAndTableGate(returnTree, sourceFile) {
  const branches = findDescendants(
    returnTree,
    (node) =>
      ts.isConditionalExpression(node) &&
      normalizeNodeText(node.condition, sourceFile) === "props.renderList",
  );
  assert.equal(
    branches.length,
    1,
    "ResourcePage must retain exactly one custom-list/table branch.",
  );
  const branch = branches[0];
  const customListCall = findDescendant(
    branch.whenTrue,
    (candidate) =>
      ts.isCallExpression(candidate) &&
      normalizeNodeText(candidate.expression, sourceFile) === "props.renderList",
  );
  const table = findDescendant(branch.whenFalse, (candidate) =>
    isJsxElementNamed(candidate, "table", sourceFile),
  );
  assert.ok(customListCall && table, "ResourcePage must retain custom-list and table rendering.");
  assertExpressionGate(
    branch,
    returnTree,
    sourceFile,
    "!initialError",
    "Initial error must hide custom-list/table content without hiding it for stale error.",
  );
}

function assertActionDisabledContracts(returnTree, sourceFile) {
  const pageHeaders = findDescendants(
    returnTree,
    (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText(sourceFile) === "PageHeader",
  );
  assert.equal(pageHeaders.length, 1, "ResourcePage must render exactly one PageHeader.");
  const actions = getJsxAttributeExpression(pageHeaders[0], "actions");
  assert.ok(actions, "ResourcePage PageHeader actions are missing.");
  const buttons = findDescendants(
    actions,
    (node) => ts.isJsxOpeningElement(node) && node.tagName.getText(sourceFile) === "Button",
  );
  const exportButtons = buttons.filter(
    (button) =>
      normalizeNodeText(getJsxAttributeExpression(button, "onClick"), sourceFile) === "exportCsv",
  );
  const newButtons = buttons.filter(
    (button) =>
      normalizeNodeText(getJsxAttributeExpression(button, "onClick"), sourceFile) ===
      "()=>setEditing(props.emptyDraft())",
  );
  assert.equal(exportButtons.length, 1, "ResourcePage must render exactly one export action.");
  assert.equal(newButtons.length, 1, "ResourcePage must render exactly one new action.");
  const exportButton = exportButtons[0];
  const newButton = newButtons[0];
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(exportButton, "disabled"), sourceFile),
    "initialLoading||initialError||filtered.length===0",
    "Export must be disabled during initial loading/error and when empty.",
  );
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(newButton, "disabled"), sourceFile),
    "initialLoading||initialError",
    "New must be disabled during initial loading/error.",
  );
}

function getJsxAttributeExpression(element, name) {
  const attribute = element.attributes.properties.find(
    (candidate) => ts.isJsxAttribute(candidate) && candidate.name.text === name,
  );
  if (!attribute || !ts.isJsxAttribute(attribute) || !attribute.initializer) return undefined;
  if (!ts.isJsxExpression(attribute.initializer)) return undefined;
  return attribute.initializer.expression;
}

function getJsxAttributeText(element, name) {
  const attribute = element.attributes.properties.find(
    (candidate) => ts.isJsxAttribute(candidate) && candidate.name.text === name,
  );
  if (!attribute || !ts.isJsxAttribute(attribute) || !attribute.initializer) return undefined;
  if (ts.isStringLiteral(attribute.initializer)) return attribute.initializer.text;
  return undefined;
}

function isJsxElementNamed(node, name, sourceFile) {
  return ts.isJsxElement(node) && node.openingElement.tagName.getText(sourceFile) === name;
}

function unwrapParentheses(node) {
  let current = node;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  return current;
}

function normalizeNodeText(node, sourceFile) {
  return node ? node.getText(sourceFile).replace(/\s+/g, "") : "";
}
