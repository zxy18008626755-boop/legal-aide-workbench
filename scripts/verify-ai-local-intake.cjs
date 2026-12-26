const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "..");
const intakeModuleUrl = pathToFileURL(path.join(root, "src/lib/ai-intake.ts")).href;

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

async function main() {
  const { analyzeTaskIntake } = await import(intakeModuleUrl);
  const draft = await analyzeTaskIntake({
    data: {
      currentDate: "2026-06-10",
      selectedMatterId: "matter-criminal-1",
      matters: [
        {
          id: "matter-criminal-1",
          name: "张三取保候审案",
          type: "刑事案件",
          client: "张三",
          opponent: null,
          case_number: "沪0101刑初88号",
          stage: "侦查",
        },
      ],
      text: [
        "明天联系当事人补委托手续",
        "本周五前完成阅卷摘录",
        "6月18日前提交取保候审申请，并提醒复核期限依据",
      ].join("；"),
    },
  });

  const expectations = [
    [draft.summary.length > 0, "summary should not be empty"],
    [draft.case_match.action === "existing", "selected matter should be matched as existing"],
    [
      draft.case_match.existing_matter_id === "matter-criminal-1",
      "selected matter id should be preserved",
    ],
    [draft.tasks.length >= 3, "local intake should produce one task per input segment"],
    [draft.deadlines.length >= 2, "local intake should produce deadline drafts from date hints"],
    [
      draft.tasks.every((task) => task.title && task.title.length <= 80),
      "task titles should be non-empty and bounded",
    ],
    [
      draft.tasks.some((task) => task.due_date === "2026-06-11"),
      "relative date 'tomorrow' should resolve from currentDate",
    ],
    [
      draft.deadlines.some((deadline) => deadline.due_date === "2026-06-18"),
      "explicit month/day date should resolve in the current year",
    ],
    [
      draft.deadlines.every(
        (deadline) =>
          deadline.matter_text &&
          /^\d{4}-\d{2}-\d{2}$/.test(deadline.due_date ?? "") &&
          deadline.confirmed === false,
      ),
      "deadline drafts should be save-ready but unconfirmed",
    ],
  ];

  const failures = expectations.filter(([passed]) => !passed).map(([, message]) => message);
  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  console.log("AI local intake verified:");
  console.log(`- tasks: ${draft.tasks.length}`);
  console.log(`- deadlines: ${draft.deadlines.length}`);
  console.log(`- matched matter: ${draft.case_match.existing_matter_id}`);
}
