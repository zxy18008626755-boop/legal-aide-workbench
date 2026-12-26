import { callAiChat } from "@/main/ai-client";
import {
  normalizeMaximText,
  parseDailyMaximCandidates,
  type DailyMaximCandidate,
  type VerifiedDailyMaximCandidate,
} from "@/main/daily-maxim-core";

const WIKISOURCE_API = "https://zh.wikisource.org/w/api.php";
const MAX_RESPONSE_BYTES = 512 * 1024;

export async function generateDailyMaximCandidates(recentTexts: string[] = []) {
  const avoid = recentTexts.length ? `不要重复这些近期内容：${recentTexts.join("；")}` : "";
  const result = await callAiChat({
    temperature: 0.35,
    maxTokens: 1200,
    messages: [
      {
        role: "system",
        content:
          "你是中国法律文献校勘助手。只从中文维基文库可核验的中国古典典籍中选择法治、守法、公正、程序或治理相关原文，不得改写或杜撰出处。",
      },
      {
        role: "user",
        content: `返回 8 条候选，严格输出 JSON 数组。每项仅含 text、attribution、source 三个字符串；text 6 至 80 字，source 使用可能对应维基文库页面的典籍/篇名。${avoid}`,
      },
    ],
  });
  return parseDailyMaximCandidates(result.content);
}

export async function verifyCandidateWithWikisource(
  candidate: DailyMaximCandidate,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 8_000,
): Promise<VerifiedDailyMaximCandidate | null> {
  const searchUrl = new URL(WIKISOURCE_API);
  searchUrl.search = new URLSearchParams({
    action: "query",
    list: "search",
    srsearch: `"${candidate.text}" ${candidate.source}`,
    srlimit: "5",
    format: "json",
    formatversion: "2",
  }).toString();
  const search = await fetchJson(searchUrl, fetchImpl, timeoutMs);
  const results = Array.isArray(search?.query?.search) ? search.query.search.slice(0, 3) : [];

  for (const result of results) {
    if (!Number.isInteger(result?.pageid) || typeof result?.title !== "string") continue;
    const pageUrl = new URL(WIKISOURCE_API);
    pageUrl.search = new URLSearchParams({
      action: "query",
      prop: "revisions",
      pageids: String(result.pageid),
      rvprop: "content",
      rvslots: "main",
      format: "json",
      formatversion: "2",
    }).toString();
    const page = await fetchJson(pageUrl, fetchImpl, timeoutMs);
    const content = page?.query?.pages?.[0]?.revisions?.[0]?.slots?.main?.content;
    if (
      typeof content === "string" &&
      normalizeMaximText(content).includes(normalizeMaximText(candidate.text))
    ) {
      return {
        ...candidate,
        attribution: `《${result.title.replaceAll("/", "·")}》`,
        source: result.title,
        sourceUrl: `https://zh.wikisource.org/wiki/${result.title
          .replace(/ /g, "_")
          .split("/")
          .map((part: string) => encodeURIComponent(part))
          .join("/")}`,
      };
    }
  }
  return null;
}

async function fetchJson(url: URL, fetchImpl: typeof fetch, timeoutMs: number): Promise<any> {
  if (url.origin !== "https://zh.wikisource.org" || url.pathname !== "/w/api.php") {
    throw new Error("Daily maxim source is not allowlisted.");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { "User-Agent": "GuiXu-Legal-Workbench/0.1 daily-maxim" },
    });
    if (!response.ok) throw new Error(`Wikisource HTTP ${response.status}`);
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
      throw new Error("Wikisource response too large.");
    }
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw new Error("Wikisource response too large.");
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timeout);
  }
}
