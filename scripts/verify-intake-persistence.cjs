const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const persistencePath = path.join(root, "src/lib/intake-persistence.ts");
const aiRoutePath = path.join(root, "src/routes/_authenticated/ai.tsx");
const aiServicePath = path.join(root, "src/renderer/services/ai-intake-service.ts");
const source = fs.readFileSync(persistencePath, "utf8");
const aiRoute = fs.readFileSync(aiRoutePath, "utf8");
const aiService = fs.readFileSync(aiServicePath, "utf8");

const taskBlock = extractBetween(source, "for (const task of draft.tasks)", "  }");
const deadlineBlock = extractBetween(source, "for (const deadline of datedDeadlines)", "  }");
const newMatterBlock = extractBetween(source, 'if (target.kind === "new")', "  }");
const saveBlock = extractBetween(aiRoute, "const saveIntakeDraft = async () => {", "  return (");

const checks = [
  {
    label: "Shared intake persistence resolves the target matter",
    issues: expectAll(source, [
      [
        /selectedMatterId\s*\|\|\s*draft\.case_match\.existing_matter_id/,
        "The selected matter must take precedence over an inferred match.",
      ],
      [/throw new Error\(/, "Missing matter resolution must throw a user-facing error."],
      [/createdMatterId\s*=\s*matterId/, "Created matter id must be reported to callers."],
    ]),
  },
  {
    label: "New matter drafts are persisted without dropping fields",
    issues: expectAll(newMatterBlock, [
      [/options\.upsertMatter\(\{/, "New matter drafts must be persisted through upsertMatter."],
      [/name:\s*target\.name/, "New matter name must come from the resolved destination."],
      [/type:\s*newMatter\.type/, "New matter type must come from the draft."],
      [/start_date:\s*newMatter\.start_date/, "New matter start_date must come from the draft."],
      [
        /status:\s*MATTER_STATUSES\[0\]/,
        "New matter status should use the shared default constant.",
      ],
      [
        /notes:\s*newMatter\.notes\s*\?\?\s*["']["']/,
        "New matter notes should be preserved when present.",
      ],
    ]),
  },
  {
    label: "Intake task drafts map to todos without dropping key fields",
    issues: expectAll(taskBlock, [
      [/options\.upsertTodo\(\{/, "Task drafts must be persisted through upsertTodo."],
      [/matter_id:\s*matterId/, "Todos must be linked to the resolved matter."],
      [/title:\s*task\.title/, "Todo title must come from the task draft."],
      [
        /source:\s*task\.source\s*\?\?/,
        "Todo source must preserve the draft source with a fallback.",
      ],
      [
        /responsible:\s*task\.responsible\s*\?\?\s*["']["']/,
        "Todo responsible must preserve the draft value.",
      ],
      [
        /collaborator:\s*task\.collaborator\s*\?\?\s*["']["']/,
        "Todo collaborator must preserve the draft value.",
      ],
      [/priority:\s*task\.priority/, "Todo priority must come from the task draft."],
      [/due_date:\s*task\.due_date/, "Todo due_date must come from the task draft."],
      [/blocker:\s*task\.blocker\s*\?\?\s*["']["']/, "Todo blocker must preserve the draft value."],
      [
        /next_action:\s*task\.next_action\s*\?\?\s*["']["']/,
        "Todo next_action must preserve the draft value.",
      ],
      [
        /status:\s*TASK_STATUSES\[0\]/,
        "Todos created from intake must use the shared default status.",
      ],
    ]),
  },
  {
    label: "Intake deadline drafts map to deadlines without dropping key fields",
    issues: expectAll(source, [
      [
        /const datedDeadlines\s*=\s*draft\.deadlines\.filter\(\(item\) => item\.due_date\)/,
        "Only deadline drafts with due_date should be persisted.",
      ],
    ]).concat(
      expectAll(deadlineBlock, [
        [
          /options\.upsertDeadline\(\{/,
          "Deadline drafts must be persisted through upsertDeadline.",
        ],
        [/matter_id:\s*matterId/, "Deadlines must be linked to the resolved matter."],
        [/matter_text:\s*deadline\.matter_text/, "Deadline matter_text must come from the draft."],
        [
          /basis:\s*deadline\.basis\s*\?\?\s*["']["']/,
          "Deadline basis must preserve the draft value.",
        ],
        [/start_date:\s*deadline\.start_date/, "Deadline start_date must come from the draft."],
        [/days:\s*deadline\.days/, "Deadline days must come from the draft."],
        [/due_date:\s*deadline\.due_date!/, "Deadline due_date must come from the filtered draft."],
        [/remind_date:\s*deadline\.remind_date/, "Deadline remind_date must come from the draft."],
        [
          /responsible:\s*deadline\.responsible\s*\?\?\s*["']["']/,
          "Deadline responsible must preserve the draft value.",
        ],
        [
          /status:\s*DEADLINE_STATUSES\[0\]/,
          "Deadlines created from intake must use the shared default status.",
        ],
        [/risk:\s*deadline\.risk/, "Deadline risk must come from the draft."],
        [
          /ref_doc:\s*deadline\.ref_doc\s*\?\?/,
          "Deadline ref_doc must preserve the draft value with a fallback.",
        ],
        [
          /confirmed:\s*false/,
          "AI-created deadline drafts must remain unconfirmed until reviewed.",
        ],
      ]),
    ),
  },
  {
    label: "AI page sends one draft submission and retains it after an error",
    issues: expectAll(saveBlock, [
      [
        /saveIntake\.mutateAsync\(intakeSubmission\)/,
        "The save must use the exact reviewed submission for retries.",
      ],
      [/result\.tasksCreated/, "Saved toast should report persisted task count."],
      [/result\.deadlinesCreated/, "Saved toast should report persisted deadline count."],
      [/setIntakeText\(["']["']\)/, "Saved intake text should be cleared."],
      [
        /setIntakeSubmission\(null\);\s*}\s*catch/,
        "Clear the draft only after successful submission.",
      ],
    ]),
  },
  {
    label: "The preview and reviewed submission keep the same analysis inputs and destination",
    issues: expectAll(aiRoute, [
      [
        /resolveIntakeTarget\(intakeSubmission\.draft,\s*intakeSubmission\.selectedMatterId\)/,
        "The preview and persistence should resolve the same submitted destination.",
      ],
      [
        /await analyze\(input\);\s*if \(revision !== intakeInputRevision\.current\) return;/,
        "An old analysis response must not restore a draft after the form changes.",
      ],
      [
        /setIntakeSubmission\(\{\s*draft,\s*selectedMatterId:\s*input\.selectedMatterId,/,
        "Keep the case chosen at analysis time in the immutable review submission.",
      ],
    ]),
  },
  {
    label: "Intake submission uses one local endpoint and refreshes all affected resources",
    issues: expectAll(aiService, [
      [/"\/api\/ai\/intake\/save"/, "Intake must use the batch save endpoint."],
      [/mutationFn:\s*saveIntakeDraft/, "The intake mutation must use the batch save service."],
      [
        /onSuccess:\s*\(\) => \{\s*for \(const table of \["matters", "todos", "deadlines"\]\)/,
        "Refresh the matter, task and deadline lists when the batch is saved.",
      ],
    ]),
  },
];

const failures = checks.filter((check) => check.issues.length > 0);
if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`\n${failure.label}`);
    for (const issue of failure.issues) {
      console.error(`- ${issue}`);
    }
  }
  process.exit(1);
}

console.log(`AI intake persistence contracts verified (${checks.length} checks).`);

function expectAll(block, rules) {
  return rules.filter(([pattern]) => !pattern.test(block)).map(([, message]) => message);
}

function extractBetween(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  if (start === -1) {
    throw new Error(`Missing marker: ${startMarker}`);
  }
  const end = text.indexOf(endMarker, start + startMarker.length);
  if (end === -1) {
    throw new Error(`Missing marker after ${startMarker}: ${endMarker}`);
  }
  return text.slice(start, end);
}
