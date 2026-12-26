import { readConfigValue } from "@/main/local-env";
import type { AiChatRequest, AiChatResponse, AiRuntimeStatus } from "@/shared/types";

export class AiServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 500,
  ) {
    super(message);
    this.name = "AiServiceError";
  }
}

type ChatCompletionResponse = {
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string | null;
    };
  }>;
  usage?: AiChatResponse["usage"];
  error?: {
    message?: string;
  };
  message?: string;
};

export function getAiStatus(): AiRuntimeStatus {
  const provider = readConfigValue("AI_PROVIDER") || "openai-compatible";
  const model = readConfigValue("AI_MODEL");
  const baseUrl = readConfigValue("AI_BASE_URL");
  const apiKey = readConfigValue("AI_API_KEY");
  const missing = [
    ["AI_BASE_URL", baseUrl],
    ["AI_API_KEY", apiKey],
    ["AI_MODEL", model],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  return {
    configured: missing.length === 0,
    provider,
    model: model || undefined,
    baseUrl: baseUrl ? maskBaseUrl(baseUrl) : undefined,
    missing,
  };
}

export async function callAiChat(request: AiChatRequest): Promise<AiChatResponse> {
  const provider = readConfigValue("AI_PROVIDER") || "openai-compatible";
  const model = readConfigValue("AI_MODEL");
  const baseUrl = normalizeBaseUrl(readConfigValue("AI_BASE_URL"));
  const apiKey = readConfigValue("AI_API_KEY");

  const missing = [
    ["AI_BASE_URL", baseUrl],
    ["AI_API_KEY", apiKey],
    ["AI_MODEL", model],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    throw new AiServiceError(
      "未配置云端模型 API，请先配置 AI_API_KEY、AI_BASE_URL、AI_MODEL。",
      400,
    );
  }

  if (!request.messages.length) {
    throw new AiServiceError("AI 请求不能为空。", 400);
  }

  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  let response: Response;

  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: request.messages,
        temperature: request.temperature ?? 0.3,
        max_tokens: request.maxTokens ?? 2048,
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new AiServiceError("模型服务请求超时，请稍后重试", 504);
    }
    throw new AiServiceError(error instanceof Error ? error.message : "模型服务请求失败", 502);
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  const data = parseJson(text);

  if (!response.ok) {
    const message = data?.error?.message || data?.message || text.slice(0, 500);
    if (isAuthOrBalanceError(response.status, message)) {
      throw new AiServiceError("模型服务鉴权失败或余额不足", response.status);
    }
    throw new AiServiceError(
      message || `模型服务调用失败：HTTP ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  const choice = data?.choices?.[0];
  const content = choice?.message?.content?.trim() ?? "";

  if (!content) {
    throw new AiServiceError("模型服务已响应，但返回内容为空。", 502);
  }

  return {
    provider,
    model,
    content,
    finishReason: choice?.finish_reason ?? null,
    usage: data?.usage,
    latencyMs: Date.now() - started,
  };
}

function isAuthOrBalanceError(status: number, message: string) {
  if ([401, 402, 403].includes(status)) return true;
  return /auth|unauthori[sz]ed|forbidden|invalid api key|insufficient|balance|quota|余额|鉴权|认证|权限/i.test(
    message,
  );
}

function parseJson(text: string): ChatCompletionResponse | null {
  try {
    return JSON.parse(text) as ChatCompletionResponse;
  } catch {
    return null;
  }
}

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function maskBaseUrl(baseUrl: string) {
  try {
    const url = new URL(baseUrl);
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "configured";
  }
}
