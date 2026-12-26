const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const ts = require("typescript");

const requiredContracts = {
  toggleOptions: ["focus", "full"],
  toggleLabel: "表格显示字段",
  minimumHeightToken: "h-[45px]",
  defaultMode: "focus",
  focusedTableClassTokens: ["min-w-[42rem]", "table-fixed", "lg:min-w-0", "lg:w-full"],
  fullTableClassTokens: ["min-w-max"],
  focusedScrollClassTokens: ["overflow-x-auto", "lg:overflow-x-hidden"],
  fullScrollClassToken: "overflow-x-auto",
};

const wrappingFocusHeaders = new Set([
  "所属项目 / 案件",
  "所属项目/案件",
  "所属案件",
  "代理费事项",
  "资产名称",
  "债权人",
  "沟通对象",
  "主题",
  "跟进事项",
  "时限事项",
  "文件名称",
  "费用说明",
  "接收人",
  "名称",
  "客户 / 委托人",
  "风险事项",
  "缓解措施",
  "具体内容",
]);

const resourceLedgerContracts = {
  agent_fees: {
    route: "agent-fees",
    headers: [
      "日期",
      "所属项目 / 案件",
      "代理费事项",
      "代理费总额",
      "实际现金到账",
      "目标 / 补留个税",
      "合作方分成",
      "账上留下",
      "我能到手",
      "应转出",
      "测算方式",
      "管理费垫付方",
      "财务申请",
      "到账确认",
      "备注",
    ],
    focusedColumns: [
      ["日期", "10%"],
      ["所属项目 / 案件", "15%"],
      ["代理费事项", "20%"],
      ["代理费总额", "11%"],
      ["实际现金到账", "11%"],
      ["我能到手", "11%"],
      ["到账确认", "10%"],
    ],
  },
  assets: {
    route: "assets",
    headers: [
      "所属案件",
      "资产名称",
      "类型",
      "权属",
      "估值",
      "状态",
      "控制状态",
      "估值日期",
      "风险",
      "处置计划",
    ],
    focusedColumns: [
      ["所属案件", "18%"],
      ["资产名称", "22%"],
      ["类型", "10%"],
      ["估值", "14%"],
      ["状态", "12%"],
      ["风险", "12%"],
    ],
  },
  claims: {
    route: "claims",
    headers: [
      "所属案件",
      "债权人",
      "类型",
      "申报金额",
      "确认金额",
      "审查期限",
      "状态",
      "证据状态",
      "风险",
      "审查人",
      "异议点",
    ],
    focusedColumns: [
      ["所属案件", "15%"],
      ["债权人", "15%"],
      ["类型", "10%"],
      ["申报金额", "13%"],
      ["确认金额", "13%"],
      ["状态", "12%"],
      ["风险", "10%"],
    ],
  },
  communications: {
    route: "communications",
    headers: [
      "所属项目 / 案件",
      "沟通时间",
      "渠道",
      "沟通对象",
      "主题",
      "纪要",
      "参与人",
      "跟进事项",
      "附件链接",
    ],
    focusedColumns: [
      ["所属项目 / 案件", "16%"],
      ["沟通时间", "14%"],
      ["沟通对象", "16%"],
      ["主题", "26%"],
      ["跟进事项", "16%"],
    ],
  },
  deadlines: {
    route: "deadlines",
    headers: [
      "所属项目 / 案件",
      "时限事项",
      "起算依据",
      "起算日期",
      "期限天数",
      "截止日期",
      "距离截止",
      "提醒日期",
      "责任人",
      "依据文件",
      "状态",
      "风险等级",
      "律师确认",
    ],
    focusedColumns: [
      ["所属项目 / 案件", "14%"],
      ["时限事项", "22%"],
      ["截止日期", "12%"],
      ["距离截止", "14%"],
      ["状态", "10%"],
      ["风险等级", "8%"],
      ["律师确认", "8%"],
    ],
  },
  documents: {
    route: "documents",
    headers: [
      "所属项目/案件",
      "文件名称",
      "文件类型",
      "起草人",
      "修改人",
      "形成日期",
      "当前版本",
      "发送对象",
      "文件路径/链接",
      "是否已发送",
      "备注",
    ],
    focusedColumns: [
      ["所属项目/案件", "15%"],
      ["文件名称", "25%"],
      ["文件类型", "12%"],
      ["形成日期", "12%"],
      ["当前版本", "10%"],
      ["是否已发送", "14%"],
    ],
  },
  expenses: {
    route: "expenses",
    headers: [
      "所属项目 / 案件",
      "费用日期",
      "类别",
      "费用说明",
      "金额",
      "付款方式",
      "付款人",
      "可报销",
      "状态",
      "票据链接",
      "备注",
    ],
    focusedColumns: [
      ["所属项目 / 案件", "15%"],
      ["费用日期", "12%"],
      ["类别", "10%"],
      ["费用说明", "25%"],
      ["金额", "13%"],
      ["状态", "13%"],
    ],
  },
  notices: {
    route: "notices",
    headers: [
      "所属案件",
      "通知日期",
      "类型",
      "接收人",
      "渠道",
      "送达状态",
      "跟进期限",
      "内容摘要",
      "AI",
    ],
    focusedColumns: [
      ["所属案件", "16%"],
      ["通知日期", "12%"],
      ["类型", "12%"],
      ["接收人", "16%"],
      ["送达状态", "14%"],
      ["跟进期限", "18%"],
    ],
  },
  matters: {
    route: "projects",
    headers: [
      "名称",
      "类型",
      "客户 / 委托人",
      "对方主体",
      "案号",
      "当前阶段",
      "负责人",
      "状态",
      "开始日期",
      "备注",
    ],
    focusedColumns: [
      ["名称", "22%"],
      ["类型", "12%"],
      ["客户 / 委托人", "18%"],
      ["当前阶段", "14%"],
      ["负责人", "10%"],
      ["状态", "12%"],
    ],
  },
  risks: {
    route: "risks",
    headers: [
      "所属项目 / 案件",
      "风险事项",
      "风险描述",
      "风险等级",
      "状态",
      "识别日期",
      "责任人",
      "影响",
      "缓解措施",
      "备注",
    ],
    focusedColumns: [
      ["所属项目 / 案件", "16%"],
      ["风险事项", "24%"],
      ["风险等级", "10%"],
      ["状态", "10%"],
      ["责任人", "10%"],
      ["缓解措施", "18%"],
    ],
  },
  work_logs: {
    route: "worklogs",
    headers: [
      "日期",
      "所属项目 / 案件",
      "工作类型",
      "具体内容",
      "经办人",
      "参与人",
      "耗时",
      "形成成果",
      "下一步",
      "完成",
      "计入工作量",
      "服务范围",
    ],
    focusedColumns: [
      ["日期", "12%"],
      ["所属项目 / 案件", "15%"],
      ["工作类型", "11%"],
      ["具体内容", "22%"],
      ["经办人", "10%"],
      ["耗时", "8%"],
      ["完成", "10%"],
    ],
  },
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const moduleUrl = pathToFileURL(
    path.resolve(__dirname, "../src/lib/resource-table-view.ts"),
  ).href;
  const contract = await import(moduleUrl);

  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };

  assert.equal(contract.DEFAULT_RESOURCE_TABLE_VIEW_MODE, requiredContracts.defaultMode);
  assert.equal(contract.RESOURCE_TABLE_VIEW_STORAGE_PREFIX, "legal-aide:resource-table-view:v1");
  assert.equal(
    contract.resourceTableViewStorageKey("documents"),
    "legal-aide:resource-table-view:v1:documents",
  );
  assert.equal(contract.parseResourceTableViewMode("focus"), "focus");
  assert.equal(contract.parseResourceTableViewMode("full"), "full");
  for (const invalid of [undefined, null, "", "all", "FOCUS", 1, {}]) {
    assert.equal(contract.parseResourceTableViewMode(invalid), "focus");
  }

  assert.equal(contract.readResourceTableViewMode("documents", storage), "focus");
  assert.equal(contract.writeResourceTableViewMode("documents", "full", storage), true);
  assert.equal(contract.readResourceTableViewMode("documents", storage), "full");
  assert.equal(contract.readResourceTableViewMode("expenses", storage), "focus");
  assert.notEqual(
    contract.resourceTableViewStorageKey("documents"),
    contract.resourceTableViewStorageKey("expenses"),
  );

  values.set(contract.resourceTableViewStorageKey("documents"), "damaged");
  assert.equal(contract.readResourceTableViewMode("documents", storage), "focus");

  const throwingStorage = {
    getItem: () => {
      throw new Error("read denied");
    },
    setItem: () => {
      throw new Error("write denied");
    },
  };
  assert.equal(contract.readResourceTableViewMode("documents", throwingStorage), "focus");
  assert.equal(contract.writeResourceTableViewMode("documents", "full", throwingStorage), false);

  const togglePath = path.resolve(
    __dirname,
    "../src/components/common/resource-table-view-toggle.tsx",
  );
  assert.ok(existsSync(togglePath), "ResourceTableViewToggle component is missing.");

  const [toggleSource, resourcePageSource] = await Promise.all([
    readFile(togglePath, "utf8"),
    read("src/components/resource-page.tsx"),
  ]);
  assertToggleContracts(toggleSource);
  assertResourcePageContracts(resourcePageSource);
  await assertResourceLedgerFocusContracts();

  console.log("Resource table focus contract verified:");
  console.log("- persisted focus/full mode is isolated per resource table");
  console.log("- accessible toggle and semantic table hooks are stable");
  console.log("- focus fallback, visible columns, and full-column CSV are protected");
  console.log("- custom card renderers remain isolated from the table toggle");
}

async function read(relativePath) {
  return readFile(path.resolve(__dirname, "..", relativePath), "utf8");
}

function parseTsx(source, fileName) {
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  assert.equal(
    sourceFile.parseDiagnostics.length,
    0,
    `${fileName} must parse before its contracts can be verified.`,
  );
  return sourceFile;
}

function assertToggleContracts(source) {
  const sourceFile = parseTsx(source, "src/components/common/resource-table-view-toggle.tsx");
  const toggle = findDescendant(
    sourceFile,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "ResourceTableViewToggle",
  );
  assert.ok(
    toggle?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
    "ResourceTableViewToggle must be exported.",
  );
  assert.equal(
    normalizeNodeText(toggle.parameters[0]?.type, sourceFile),
    "{mode:ResourceTableViewMode;onModeChange:(mode:ResourceTableViewMode)=>void;}",
    "ResourceTableViewToggle must retain its complete input contract.",
  );

  const group = findDescendant(
    toggle,
    (node) =>
      isJsxElementNamed(node, "div", sourceFile) &&
      hasJsxAttribute(node, "data-resource-table-view-toggle"),
  );
  assert.ok(group, "Toggle group must expose data-resource-table-view-toggle.");
  const groupOpening = getOpeningElement(group);
  assert.equal(getJsxAttributeText(groupOpening, "role"), "group", "Toggle must be a group.");
  assert.equal(
    getJsxAttributeText(groupOpening, "aria-label"),
    requiredContracts.toggleLabel,
    "Toggle group must have the exact accessible label.",
  );

  const buttons = findDescendants(group, (node) => isJsxElementNamed(node, "Button", sourceFile));
  const foundOptions = [];
  for (const option of requiredContracts.toggleOptions) {
    const matches = buttons.filter(
      (button) =>
        getJsxAttributeText(getOpeningElement(button), "data-resource-table-view-option") ===
        option,
    );
    assert.equal(matches.length, 1, `Toggle must render exactly one ${option} option.`);
    foundOptions.push(option);
    const opening = getOpeningElement(matches[0]);
    assert.equal(
      normalizeNodeText(getJsxAttributeExpression(opening, "aria-pressed"), sourceFile),
      `mode==="${option}"`,
      `${option} must expose its exact aria-pressed state.`,
    );
    const className = getJsxAttributeText(opening, "className") ?? "";
    assert.ok(
      className.split(/\s+/).includes(requiredContracts.minimumHeightToken),
      `${option} must retain ${requiredContracts.minimumHeightToken}.`,
    );
    assert.equal(
      normalizeNodeText(getJsxAttributeExpression(opening, "onClick"), sourceFile),
      `()=>onModeChange("${option}")`,
      `${option} must request its matching mode.`,
    );
  }
  assert.deepEqual(foundOptions, requiredContracts.toggleOptions);
}

function assertResourcePageContracts(source) {
  const sourceFile = parseTsx(source, "src/components/resource-page.tsx");
  assertColumnInterfaces(sourceFile);

  const resourcePage = findDescendant(
    sourceFile,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "ResourcePage",
  );
  assert.ok(resourcePage?.body, "ResourcePage function declaration is missing.");
  const body = resourcePage.body;

  const tableModeState = findVariable(body, "tableViewModeByTable");
  const tableModeInitializer = tableModeState?.initializer;
  const tableModeFactory =
    tableModeInitializer && ts.isCallExpression(tableModeInitializer)
      ? tableModeInitializer.arguments[0]
      : undefined;
  assert.ok(
    tableModeInitializer &&
      ts.isCallExpression(tableModeInitializer) &&
      tableModeInitializer.expression.getText(sourceFile) === "useState" &&
      tableModeInitializer.typeArguments?.length === 1 &&
      normalizeNodeText(tableModeInitializer.typeArguments[0], sourceFile) ===
        "Partial<Record<TableName,ResourceTableViewMode>>" &&
      tableModeFactory &&
      ts.isArrowFunction(tableModeFactory) &&
      normalizeNodeText(tableModeFactory.body, sourceFile) ===
        "({[props.table]:readResourceTableViewMode(props.table)})",
    "ResourcePage must initialize a table-keyed mode cache from persisted state.",
  );
  assert.equal(
    normalizeNodeText(findVariable(body, "tableViewMode")?.initializer, sourceFile),
    "tableViewModeByTable[props.table]??readResourceTableViewMode(props.table)",
    "ResourcePage must derive the current mode synchronously from the current table identity.",
  );

  assert.equal(
    normalizeNodeText(findVariable(body, "focusColumns")?.initializer, sourceFile),
    "useMemo(()=>props.columns.filter((column)=>column.focus),[props.columns])",
    "Focus columns must be derived from column.focus metadata.",
  );
  assert.equal(
    normalizeNodeText(findVariable(body, "effectiveTableViewMode")?.initializer, sourceFile),
    'tableViewMode==="focus"&&focusColumns.length===0?"full":tableViewMode',
    "Empty-focus safety must fall back to props.columns through full mode.",
  );
  assert.equal(
    normalizeNodeText(findVariable(body, "visibleColumns")?.initializer, sourceFile),
    'effectiveTableViewMode==="focus"?focusColumns:props.columns',
    "Empty-focus safety requires visibleColumns to fall back to props.columns.",
  );
  assert.equal(
    normalizeNodeText(findVariable(body, "focusedTable")?.initializer, sourceFile),
    'effectiveTableViewMode==="focus"',
    "Focused-table semantics must follow the effective mode.",
  );

  const changeMode = findVariable(body, "changeTableViewMode");
  assert.ok(
    changeMode?.initializer && ts.isArrowFunction(changeMode.initializer),
    "ResourcePage must define one mode-change handler.",
  );
  const changeModeText = normalizeNodeText(changeMode.initializer, sourceFile);
  assert.ok(
    changeModeText.includes(
      "setTableViewModeByTable((current)=>({...current,[props.table]:mode}))",
    ),
    "Mode changes must update the cache entry for the current table only.",
  );
  assert.ok(
    changeModeText.includes("writeResourceTableViewMode(props.table,mode)"),
    "Mode changes must persist through writeResourceTableViewMode(props.table, mode).",
  );

  assertCsvContracts(body, sourceFile);
  assertTableRenderContracts(resourcePage, sourceFile);
}

function assertColumnInterfaces(sourceFile) {
  const focusInterface = sourceFile.statements.find(
    (node) => ts.isInterfaceDeclaration(node) && node.name.text === "ResourceColumnFocus",
  );
  assert.ok(
    focusInterface?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
    "ResourceColumnFocus must be exported.",
  );
  assert.deepEqual(
    focusInterface.members.map((member) => normalizeNodeText(member, sourceFile)),
    ["width:`${number}%`;", "className?:string;"],
    "ResourceColumnFocus must retain its complete interface contract.",
  );
  const width = getInterfaceProperty(focusInterface, "width");
  assert.ok(
    width?.type && isExactPercentageType(width.type),
    "ResourceColumnFocus.width must use the exact `${number}%` type.",
  );
  const focusClassName = getInterfaceProperty(focusInterface, "className");
  assert.ok(
    focusClassName?.questionToken && focusClassName.type?.kind === ts.SyntaxKind.StringKeyword,
    "ResourceColumnFocus.className must be optional string metadata.",
  );

  const columnInterface = sourceFile.statements.find(
    (node) => ts.isInterfaceDeclaration(node) && node.name.text === "ResourcePageColumn",
  );
  assert.ok(
    columnInterface?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword),
    "ResourcePageColumn must be exported.",
  );
  assert.deepEqual(
    columnInterface.members.map((member) => normalizeNodeText(member, sourceFile)),
    [
      "header:string;",
      "render:(row:Row)=>ReactNode;",
      "className?:string;",
      "sortValue?:(row:Row)=>string|number|null|undefined;",
      "exportValue?:(row:Row)=>ReactNode;",
      "focus?:ResourceColumnFocus;",
    ],
    "ResourcePageColumn must retain its complete interface contract.",
  );
  const focus = getInterfaceProperty(columnInterface, "focus");
  assert.ok(
    focus?.questionToken &&
      focus.type &&
      ts.isTypeReferenceNode(focus.type) &&
      focus.type.typeName.getText(sourceFile) === "ResourceColumnFocus",
    "ResourcePageColumn.focus must be optional ResourceColumnFocus metadata.",
  );

  const propsInterface = sourceFile.statements.find(
    (node) => ts.isInterfaceDeclaration(node) && node.name.text === "ResourcePageProps",
  );
  const columns = getInterfaceProperty(propsInterface, "columns");
  assert.equal(
    normalizeNodeText(columns?.type, sourceFile),
    "Array<ResourcePageColumn<ResourceRow<T>>>",
    "ResourcePage columns must use the exported ResourcePageColumn contract.",
  );
}

function assertCsvContracts(resourcePageBody, sourceFile) {
  const exportCsv = findVariable(resourcePageBody, "exportCsv");
  assert.ok(exportCsv?.initializer, "ResourcePage exportCsv function is missing.");
  const filteredMap = findDescendant(
    exportCsv.initializer,
    (node) => ts.isCallExpression(node) && node.expression.getText(sourceFile) === "filtered.map",
  );
  assert.ok(
    filteredMap &&
      findDescendant(
        filteredMap.arguments[0],
        (node) =>
          ts.isCallExpression(node) && node.expression.getText(sourceFile) === "props.columns.map",
      ),
    "Full-column CSV rows must map props.columns.",
  );

  const toCsvCall = findDescendant(
    exportCsv.initializer,
    (node) => ts.isCallExpression(node) && node.expression.getText(sourceFile) === "toCsv",
  );
  const csvRows = toCsvCall?.arguments[0];
  const headerMap =
    csvRows && ts.isArrayLiteralExpression(csvRows) ? csvRows.elements[0] : undefined;
  assert.ok(
    headerMap &&
      ts.isCallExpression(headerMap) &&
      headerMap.expression.getText(sourceFile) === "props.columns.map",
    "Full-column CSV headers must use props.columns.map.",
  );
}

function assertTableRenderContracts(resourcePage, sourceFile) {
  const returnStatement = resourcePage.body.statements.find((node) => ts.isReturnStatement(node));
  assert.ok(returnStatement?.expression, "ResourcePage must return its renderer.");
  const returnTree = returnStatement.expression;

  const toggles = findDescendants(returnTree, (node) =>
    isJsxElementNamed(node, "ResourceTableViewToggle", sourceFile),
  );
  assert.equal(toggles.length, 1, "ResourcePage must render exactly one table view toggle.");
  const toggleOpening = getOpeningElement(toggles[0]);
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(toggleOpening, "mode"), sourceFile),
    "effectiveTableViewMode",
    "Table toggle must expose the effective mode.",
  );
  assert.equal(
    normalizeNodeText(getJsxAttributeExpression(toggleOpening, "onModeChange"), sourceFile),
    "changeTableViewMode",
    "Table toggle must use the persisted mode handler.",
  );
  assert.ok(
    hasAncestorGate(toggles[0], returnTree, sourceFile, "!props.renderList"),
    "Custom card isolation requires !props.renderList around the table toggle.",
  );

  const table = findDescendant(returnTree, (node) => isJsxElementNamed(node, "table", sourceFile));
  assert.ok(table, "Default ResourcePage table is missing.");
  const tableOpening = getOpeningElement(table);
  assert.equal(
    normalizeNodeText(
      getJsxAttributeExpression(tableOpening, "data-resource-table-mode"),
      sourceFile,
    ),
    "effectiveTableViewMode",
    "Table must expose its effective mode through data-resource-table-mode.",
  );
  const tableClass = getJsxAttributeExpression(tableOpening, "className");
  assert.ok(
    tableClass &&
      ts.isCallExpression(tableClass) &&
      tableClass.expression.getText(sourceFile) === "cn",
    "Table classes must be assembled with cn.",
  );
  const tableModeClass = tableClass.arguments[1];
  assert.ok(
    tableModeClass && ts.isConditionalExpression(tableModeClass),
    "Table must choose mode-specific width classes.",
  );
  assert.equal(normalizeNodeText(tableModeClass.condition, sourceFile), "focusedTable");
  assertTokens(
    literalText(tableModeClass.whenTrue),
    requiredContracts.focusedTableClassTokens,
    "Focused table class",
  );
  assertTokens(
    literalText(tableModeClass.whenFalse),
    requiredContracts.fullTableClassTokens,
    "Full table class",
  );

  const scroll = findAncestor(
    table,
    returnTree,
    (node) =>
      isJsxElementNamed(node, "div", sourceFile) &&
      hasJsxAttribute(node, "data-resource-table-scroll"),
  );
  assert.ok(scroll, "Table scroll container must expose data-resource-table-scroll.");
  const scrollClass = getJsxAttributeExpression(getOpeningElement(scroll), "className");
  assert.ok(
    scrollClass && ts.isConditionalExpression(scrollClass),
    "Scroll classes must follow table mode.",
  );
  assert.equal(normalizeNodeText(scrollClass.condition, sourceFile), "focusedTable");
  assertTokens(
    literalText(scrollClass.whenTrue),
    requiredContracts.focusedScrollClassTokens,
    "Focused scroll class",
  );
  assert.equal(
    literalText(scrollClass.whenFalse),
    requiredContracts.fullScrollClassToken,
    "Full mode must retain horizontal scrolling.",
  );

  const colgroups = findDescendants(table, (node) =>
    isJsxElementNamed(node, "colgroup", sourceFile),
  );
  assert.equal(colgroups.length, 1, "Focused table must render exactly one colgroup.");
  const colgroup = colgroups[0];
  assert.ok(
    hasAncestorGate(colgroup, table, sourceFile, "focusedTable"),
    "Focused table colgroup must render only when focusedTable is true.",
  );
  const focusColumnMaps = findDescendants(
    colgroup,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(sourceFile) === "visibleColumns.map" &&
      Boolean(
        findDescendant(node.arguments[0], (child) => isJsxElementNamed(child, "col", sourceFile)),
      ),
  );
  assert.equal(focusColumnMaps.length, 1, "Focused colgroup must map visibleColumns exactly once.");
  const focusColumn = findDescendant(focusColumnMaps[0].arguments[0], (node) =>
    isJsxElementNamed(node, "col", sourceFile),
  );
  assert.equal(
    normalizeNodeText(
      getJsxAttributeExpression(getOpeningElement(focusColumn), "style"),
      sourceFile,
    ),
    "{width:column.focus?.width}",
    "Focused colgroup width must bind column.focus?.width.",
  );
  const actionColumn = findDescendants(colgroup, (node) =>
    isJsxElementNamed(node, "col", sourceFile),
  ).find(
    (node) =>
      normalizeNodeText(getJsxAttributeExpression(getOpeningElement(node), "style"), sourceFile) ===
      '{width:"7.5rem"}',
  );
  assert.ok(actionColumn, "Focused colgroup must retain the fixed 7.5rem action-column width.");

  const headerMaps = findDescendants(
    table,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(sourceFile) === "visibleColumns.map" &&
      Boolean(
        findDescendant(node.arguments[0], (child) => isJsxElementNamed(child, "th", sourceFile)),
      ),
  );
  assert.equal(headerMaps.length, 1, "Table headers must map visibleColumns exactly once.");
  const bodyMaps = findDescendants(
    table,
    (node) =>
      ts.isCallExpression(node) &&
      node.expression.getText(sourceFile) === "visibleColumns.map" &&
      Boolean(
        findDescendant(node.arguments[0], (child) => isJsxElementNamed(child, "td", sourceFile)),
      ),
  );
  assert.equal(bodyMaps.length, 1, "Table body cells must map visibleColumns exactly once.");
  const bodyCell = findDescendant(bodyMaps[0].arguments[0], (node) =>
    isJsxElementNamed(node, "td", sourceFile),
  );
  assert.equal(
    normalizeNodeText(
      getJsxAttributeExpression(getOpeningElement(bodyCell), "className"),
      sourceFile,
    ),
    'cn("leading-6",focusedTable?column.focus?.className:column.className)',
    "Focused body cells must bind column.focus?.className while full mode retains className.",
  );

  for (const rowName of ["LoadingRow", "EmptyRow"]) {
    const row = findDescendant(table, (node) => isJsxElementNamed(node, rowName, sourceFile));
    assert.equal(
      normalizeNodeText(getJsxAttributeExpression(getOpeningElement(row), "colSpan"), sourceFile),
      "visibleColumns.length+1",
      `${rowName} colSpan must use visibleColumns.`,
    );
  }
}

async function assertResourceLedgerFocusContracts() {
  for (const [table, contract] of Object.entries(resourceLedgerContracts)) {
    const fileName = `src/routes/_authenticated/${contract.route}.tsx`;
    const sourceFile = parseTsx(await read(fileName), fileName);
    const resourcePages = findDescendants(sourceFile, (node) =>
      isJsxElementNamed(node, "ResourcePage", sourceFile),
    );
    assert.equal(resourcePages.length, 1, `${fileName} must render exactly one ResourcePage.`);

    const opening = getOpeningElement(resourcePages[0]);
    assert.equal(
      getJsxAttributeText(opening, "table"),
      table,
      `${fileName} must use table=\"${table}\".`,
    );

    const columns = getJsxAttributeExpression(opening, "columns");
    assert.ok(
      columns && ts.isArrayLiteralExpression(columns),
      `${fileName} columns must be a static array literal; runtime-generated or conditional focus sets are forbidden.`,
    );

    const headers = [];
    const focusedColumns = [];
    for (const column of columns.elements) {
      assert.ok(
        ts.isObjectLiteralExpression(column),
        `${fileName} columns must use static object literals; runtime-generated or conditional focus sets are forbidden.`,
      );
      const header = getObjectLiteralProperty(column, "header", sourceFile);
      assert.ok(
        header && ts.isStringLiteral(header.initializer),
        `${fileName} every column must have a static string header.`,
      );
      const headerText = header.initializer.text;
      headers.push(headerText);

      const focusProperties = getObjectLiteralProperties(column, "focus", sourceFile);
      assert.ok(
        focusProperties.length <= 1,
        `${fileName} → ${headerText} must not declare focus more than once.`,
      );
      if (focusProperties.length === 0) continue;

      const focus = focusProperties[0];
      assert.ok(
        ts.isObjectLiteralExpression(focus.initializer),
        `${fileName} → ${headerText} focus must be a static object literal; runtime-generated or conditional focus sets are forbidden.`,
      );
      const focusPropertiesInObject = focus.initializer.properties;
      assert.ok(
        focusPropertiesInObject.every((property) => ts.isPropertyAssignment(property)),
        `${fileName} → ${headerText} focus must use static object properties.`,
      );
      const width = getObjectLiteralProperty(focus.initializer, "width", sourceFile);
      assert.ok(
        width &&
          ts.isStringLiteral(width.initializer) &&
          /^\d+(?:\.\d+)?%$/.test(width.initializer.text),
        `${fileName} → ${headerText} focus.width must be a string percentage.`,
      );
      const className = getObjectLiteralProperty(focus.initializer, "className", sourceFile);
      const expectedFocusKeys = wrappingFocusHeaders.has(headerText)
        ? ["width", "className"]
        : ["width"];
      assert.deepEqual(
        focusPropertiesInObject.map((property) => property.name.getText(sourceFile)),
        expectedFocusKeys,
        `${fileName} → ${headerText} focus must contain only its exact metadata.`,
      );
      if (wrappingFocusHeaders.has(headerText)) {
        assert.ok(
          className &&
            ts.isStringLiteral(className.initializer) &&
            className.initializer.text === "whitespace-normal break-words",
          `${fileName} → ${headerText} focus.className must preserve wrapping.`,
        );
      }
      focusedColumns.push([headerText, width.initializer.text]);
    }

    assert.deepEqual(headers, contract.headers, `${fileName} full header sequence changed.`);
    for (const [header, expectedWidth] of contract.focusedColumns) {
      const actualFocus = focusedColumns.find(([actualHeader]) => actualHeader === header);
      assert.ok(actualFocus, `${fileName} → ${header} is missing focus metadata.`);
      assert.equal(
        actualFocus[1],
        expectedWidth,
        `${fileName} → ${header} focus.width must be ${expectedWidth}.`,
      );
    }
    const unexpectedFocus = focusedColumns.find(
      ([header]) => !contract.focusedColumns.some(([expectedHeader]) => expectedHeader === header),
    );
    assert.ok(
      !unexpectedFocus,
      `${fileName} → ${unexpectedFocus?.[0]} is an unexpected focused column.`,
    );
    assert.deepEqual(
      focusedColumns,
      contract.focusedColumns,
      `${fileName} focused columns must exactly match the ${table} contract.`,
    );
    assert.ok(
      focusedColumns.length >= 5 && focusedColumns.length <= 7,
      `${fileName} focus count must be between 5 and 7.`,
    );
    const focusWidthTotal = focusedColumns.reduce(
      (total, [, width]) => total + Number.parseFloat(width),
      0,
    );
    assert.equal(focusWidthTotal, 88, `${fileName} focus widths must sum to 88%.`);
  }
}

function getObjectLiteralProperties(objectLiteral, name, sourceFile) {
  return objectLiteral.properties.filter(
    (property) => ts.isPropertyAssignment(property) && property.name.getText(sourceFile) === name,
  );
}

function getObjectLiteralProperty(objectLiteral, name, sourceFile) {
  const properties = getObjectLiteralProperties(objectLiteral, name, sourceFile);
  assert.ok(properties.length <= 1, `Object literal must not declare ${name} more than once.`);
  return properties[0];
}

function getInterfaceProperty(interfaceNode, name) {
  return interfaceNode?.members.find(
    (member) => ts.isPropertySignature(member) && member.name?.getText() === name,
  );
}

function isExactPercentageType(node) {
  return (
    ts.isTemplateLiteralTypeNode(node) &&
    node.head.text === "" &&
    node.templateSpans.length === 1 &&
    node.templateSpans[0].type.kind === ts.SyntaxKind.NumberKeyword &&
    node.templateSpans[0].literal.text === "%"
  );
}

function findVariable(root, name) {
  return findDescendant(
    root,
    (node) =>
      ts.isVariableDeclaration(node) &&
      ((ts.isIdentifier(node.name) && node.name.text === name) ||
        (ts.isArrayBindingPattern(node.name) &&
          node.name.elements.some(
            (element) =>
              ts.isBindingElement(element) &&
              ts.isIdentifier(element.name) &&
              element.name.text === name,
          ))),
  );
}

function findDescendant(root, predicate) {
  if (!root) return undefined;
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
  if (!root) return [];
  const matches = [];
  const visit = (node) => {
    if (predicate(node)) matches.push(node);
    ts.forEachChild(node, visit);
  };
  visit(root);
  return matches;
}

function findAncestor(node, boundary, predicate) {
  let current = node?.parent;
  while (current && current !== boundary) {
    if (predicate(current)) return current;
    current = current.parent;
  }
  return undefined;
}

function hasAncestorGate(node, boundary, sourceFile, expectedGate) {
  return Boolean(
    findAncestor(
      node,
      boundary,
      (current) =>
        ts.isBinaryExpression(current) &&
        current.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
        normalizeNodeText(current.left, sourceFile) === expectedGate,
    ),
  );
}

function isJsxElementNamed(node, name, sourceFile) {
  return (
    (ts.isJsxElement(node) && node.openingElement.tagName.getText(sourceFile) === name) ||
    (ts.isJsxSelfClosingElement(node) && node.tagName.getText(sourceFile) === name)
  );
}

function getOpeningElement(node) {
  if (ts.isJsxElement(node)) return node.openingElement;
  if (ts.isJsxSelfClosingElement(node)) return node;
  return undefined;
}

function hasJsxAttribute(node, name) {
  const opening = getOpeningElement(node);
  return Boolean(
    opening?.attributes.properties.some(
      (attribute) => ts.isJsxAttribute(attribute) && attribute.name.text === name,
    ),
  );
}

function getJsxAttribute(opening, name) {
  return opening?.attributes.properties.find(
    (attribute) => ts.isJsxAttribute(attribute) && attribute.name.text === name,
  );
}

function getJsxAttributeExpression(opening, name) {
  const attribute = getJsxAttribute(opening, name);
  if (!attribute?.initializer || !ts.isJsxExpression(attribute.initializer)) return undefined;
  return attribute.initializer.expression;
}

function getJsxAttributeText(opening, name) {
  const attribute = getJsxAttribute(opening, name);
  return attribute?.initializer && ts.isStringLiteral(attribute.initializer)
    ? attribute.initializer.text
    : undefined;
}

function literalText(node) {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined;
}

function assertTokens(value, expectedTokens, label) {
  assert.equal(typeof value, "string", `${label} must be a string literal.`);
  const tokens = value.split(/\s+/);
  for (const token of expectedTokens) {
    assert.ok(tokens.includes(token), `${label} must include ${token}.`);
  }
}

function normalizeNodeText(node, sourceFile) {
  return node
    ? node
        .getText(sourceFile)
        .replace(/\s+/g, "")
        .replace(/,([)\]])/g, "$1")
    : "";
}
