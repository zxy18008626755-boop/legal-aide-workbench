const fs = require("node:fs");
const path = require("node:path");
const { build } = require("esbuild");

const root = path.resolve(__dirname, "..");
const tempDir = fs.mkdtempSync(path.join(root, ".tmp-dashboard-task-ledger-"));
const runnerSourcePath = path.join(tempDir, "runner.ts");
const runnerPath = path.join(tempDir, "runner.cjs");

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  try {
    fs.writeFileSync(runnerSourcePath, createRunnerSource());
    await build({
      entryPoints: [runnerSourcePath],
      outfile: runnerPath,
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "node22",
      plugins: [createAliasPlugin()],
      logLevel: "silent",
    });
    require(runnerPath);
    verifyStaticSources();
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function createAliasPlugin() {
  return {
    name: "legal-aide-path-alias",
    setup(context) {
      context.onResolve({ filter: /^@\// }, (args) => {
        const absolutePath = path.join(root, "src", args.path.slice(2));
        for (const candidate of [`${absolutePath}.ts`, `${absolutePath}.tsx`, absolutePath]) {
          if (fs.existsSync(candidate)) return { path: candidate };
        }
        return { path: absolutePath };
      });
    },
  };
}

function createRunnerSource() {
  return `
    import { filterAndSortTodos } from "../src/lib/todo-ledger";
    const base = {
      matter_id: "m1", source: null, responsible: "王律师", collaborator: null,
      priority: "中", blocker: null, next_action: null, completed_at: null,
      blocked_at: null, next_follow_up_at: null, created_at: "2026-07-01T00:00:00Z",
      updated_at: "2026-07-01T00:00:00Z",
    };
    const todos = [
      { ...base, id: "later", title: "普通任务", status: "待处理", due_date: "2026-07-25" },
      { ...base, id: "soon", title: "临期复核", status: "待处理", priority: "高", due_date: "2026-07-18" },
      { ...base, id: "blocked", title: "等待材料", status: "阻塞中", blocker: "外部回复", due_date: "2026-07-17" },
      { ...base, id: "done", title: "已经完成", status: "已完成", completed_at: "2026-07-16", due_date: "2026-07-16" },
    ];
    const pending = filterAndSortTodos(todos, { view: "pending", sort: "due_asc" });
    assert(pending.map((todo) => todo.id).join(",") === "soon,later", "Pending due-date order is wrong.");
    const blocked = filterAndSortTodos(todos, { view: "blocked", query: "材料" });
    assert(blocked.length === 1 && blocked[0].id === "blocked", "Blocked query filtering failed.");
    const completed = filterAndSortTodos(todos, { view: "completed", responsible: "王律师" });
    assert(completed.length === 1 && completed[0].id === "done", "Completed owner filtering failed.");
    const matter = filterAndSortTodos(todos, { view: "all", matterId: "missing" });
    assert(matter.length === 0, "Matter filtering failed.");
    function assert(condition: unknown, message: string): asserts condition {
      if (!condition) throw new Error(message);
    }
  `;
}

function verifyStaticSources() {
  const taskRoute = fs.readFileSync(path.join(root, "src/routes/_authenticated/todos.tsx"), "utf8");
  if (!taskRoute.includes("matter: normalizedSearchValue(search.matter)")) {
    throw new Error("Matter URL filter is missing.");
  }
  if (!taskRoute.includes("responsible: normalizedSearchValue(search.responsible)")) {
    throw new Error("Owner URL filter is missing.");
  }
  if (!taskRoute.includes("<TaskLedger")) throw new Error("Task route lacks D3 ledger.");
  console.log("Task ledger contract passed.");
}
