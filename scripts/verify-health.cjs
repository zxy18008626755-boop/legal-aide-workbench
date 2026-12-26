const { spawnSync } = require("node:child_process");

const checks = [
  ["verify:electron-node-diagnostics", "Electron Node diagnostics"],
  ["verify:migrations", "数据库迁移验证"],
  ["verify:data-contracts", "数据层契约检查"],
  ["verify:repository-smoke", "Repository 真实写读检查"],
  ["verify:data-integrity-smoke", "Data integrity smoke"],
  ["verify:data-audit-smoke", "Data audit smoke"],
  ["verify:backup-smoke", "完整备份真实检查"],
  ["verify:backup-state-smoke", "最近备份状态真实检查"],
  ["verify:backup-freshness", "备份新鲜度检查"],
  ["verify:api-server-smoke", "API server HTTP smoke"],
  ["verify:renderer-service-smoke", "Renderer service HTTP smoke"],
  ["verify:global-search-smoke", "Global search ranking smoke"],
  ["verify:resource-focus-smoke", "Focused record navigation smoke"],
  ["verify:resource-page-recovery", "Resource page recovery"],
  ["verify:resource-table-focus", "Resource table focused view"],
  ["verify:global-search-integration", "Global search integration"],
  ["verify:case-context-smoke", "Case context smoke"],
  ["verify:case-context-integration", "Case context integration"],
  ["verify:home-action-desk", "Homepage action desk"],
  ["verify:deadline-attention", "首页期限关注与指定提醒日检查"],
  ["verify:work-schedule", "工作日程聚合与日历日期检查"],
  ["verify:calendar-events", "日历标记真实写读检查"],
  ["verify:daily-maxim-core", "Daily maxim core"],
  ["verify:daily-maxim-service", "Daily maxim service"],
  ["typecheck", "TypeScript 类型检查"],
  ["verify:text-encoding", "文本编码健康检查"],
  ["lint", "ESLint 静态检查"],
  ["verify:architecture", "架构边界检查"],
  ["verify:electron-security", "Electron 安全配置检查"],
  ["verify:file-storage-security", "文件归档安全检查"],
  ["verify:ai-local-intake", "AI 本地拆解检查"],
  ["verify:intake-persistence", "AI 草稿落库映射检查"],
  ["verify:intake-workflow-smoke", "AI intake workflow smoke"],
  ["build", "生产构建"],
  ["verify:schedule-ui", "首页日历与日程交互检查", "-- --temporary-evidence"],
  ["verify:ui-smoke", "Electron UI smoke"],
  ["verify:runtime", "构建产物运行时契约检查"],
  ["verify:bundle", "Renderer 首包体积检查"],
];

const results = [];
const startedAt = Date.now();
let failed = false;

for (const [script, label, args = ""] of checks) {
  console.log(`\n== ${label} (${script}) ==`);
  const checkStartedAt = Date.now();
  const result = spawnSync(`npm run ${script}${args ? " " + args : ""}`, {
    cwd: process.cwd(),
    shell: process.platform === "win32",
    stdio: "inherit",
  });
  const durationMs = Date.now() - checkStartedAt;
  const passed = !result.error && result.status === 0;

  results.push({ script, label, durationMs, passed });

  if (!passed) {
    failed = true;
    if (result.error) {
      console.error(result.error.message);
    }
    console.error(`\n${label} failed after ${formatDuration(durationMs)}.`);
    break;
  }
}

printSummary(results, Date.now() - startedAt);

if (failed) {
  process.exit(1);
}

console.log("\nHealth check passed.");

function printSummary(items, totalMs) {
  console.log("\n== Health Summary ==");
  for (const item of items) {
    const mark = item.passed ? "PASS" : "FAIL";
    console.log(
      `${mark.padEnd(4)} ${item.script.padEnd(18)} ${formatDuration(item.durationMs)}  ${item.label}`,
    );
  }
  console.log(`Total: ${formatDuration(totalMs)}`);
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}
