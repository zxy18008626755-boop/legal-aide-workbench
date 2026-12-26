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
        const rawValue = line.slice(index + 1).trim();
        const value = rawValue.replace(/^["']|["']$/g, "");
        return [key, value];
      }),
  );
}

function normalizeBaseUrl(baseUrl) {
  return baseUrl.replace(/\/+$/, "");
}

async function main() {
  const env = { ...loadDotEnv(path.resolve(__dirname, "..", ".env")), ...process.env };
  const provider = env.AI_PROVIDER || "openai-compatible";
  const baseUrl = normalizeBaseUrl(env.AI_BASE_URL || "");
  const apiKey = env.AI_API_KEY || "";
  const model = env.AI_MODEL || "";

  if (!baseUrl || !apiKey || !model) {
    throw new Error("缺少 AI_BASE_URL、AI_API_KEY 或 AI_MODEL。");
  }

  const url = `${baseUrl}/chat/completions`;
  const started = Date.now();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "user",
          content: "请只回复这 5 个字符：AI_OK",
        },
      ],
      temperature: 0,
      max_tokens: 32,
    }),
  });

  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 500) };
  }

  if (!response.ok) {
    const message = data?.error?.message || data?.message || JSON.stringify(data).slice(0, 500);
    throw new Error(`AI 调用失败：HTTP ${response.status} ${response.statusText}；${message}`);
  }

  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? "";
  console.log(`AI provider: ${provider}`);
  console.log(`AI model: ${model}`);
  console.log(`HTTP status: ${response.status}`);
  console.log(`Latency: ${Date.now() - started}ms`);
  console.log(`Finish reason: ${choice?.finish_reason ?? "-"}`);
  console.log(`Usage: ${JSON.stringify(data?.usage ?? {})}`);
  console.log(`Reply: ${content.trim() || "<empty>"}`);

  if (!content.trim()) {
    process.exitCode = 2;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
