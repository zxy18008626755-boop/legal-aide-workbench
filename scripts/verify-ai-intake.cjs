const fs = require("node:fs");
const path = require("node:path");

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return {};

  return Object.fromEntries(
    fs
      .readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const index = line.indexOf("=");
        if (index === -1) return [line, ""];
        const key = line.slice(0, index).trim();
        const value = line
          .slice(index + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
        return [key, value];
      }),
  );
}

function extractJson(content) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  return trimmed.slice(trimmed.indexOf("{"), trimmed.lastIndexOf("}") + 1);
}

async function main() {
  const env = { ...loadDotEnv(path.resolve(__dirname, "..", ".env")), ...process.env };
  const baseUrl = (env.AI_BASE_URL || "").replace(/\/+$/, "");
  const apiKey = env.AI_API_KEY || "";
  const model = env.AI_MODEL || "";

  if (!baseUrl || !apiKey || !model) {
    throw new Error("缺少 AI_BASE_URL、AI_API_KEY 或 AI_MODEL。");
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 1600,
      messages: [
        {
          role: "system",
          content:
            "你是律师本地工作台中的任务拆解助手。必须只返回 JSON，不要 markdown。日期输出 YYYY-MM-DD；无法确认的信息用 null。tasks 每项必须有非空 title 字段。",
        },
        {
          role: "user",
          content: JSON.stringify({
            currentDate: "2026-06-10",
            text: "张律师负责明天联系当事人补委托手续；王律师周五前完成阅卷摘录；6月18日前由李律师提交取保候审申请，并提醒复核期限依据。",
            outputSchema: {
              summary: "string",
              case_match: {
                action: "existing | new | unknown",
                existing_matter_id: null,
                existing_matter_name: null,
                confidence: "高 | 中 | 低",
                reason: "string",
                new_matter: {},
              },
              tasks: [],
              deadlines: [],
              questions: [],
            },
          }),
        },
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || `HTTP ${response.status}`);
  }

  const content = data.choices?.[0]?.message?.content || "";
  const parsed = JSON.parse(extractJson(content));
  const taskCount = Array.isArray(parsed.tasks) ? parsed.tasks.length : 0;
  const deadlineCount = Array.isArray(parsed.deadlines) ? parsed.deadlines.length : 0;

  console.log(`AI intake model: ${model}`);
  console.log(`Tasks: ${taskCount}`);
  console.log(`Deadlines: ${deadlineCount}`);
  console.log(`First task: ${parsed.tasks?.[0]?.title || parsed.tasks?.[0]?.task_title || "-"}`);

  if (taskCount < 2) {
    throw new Error("AI 拆解结果任务数量过少。");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
