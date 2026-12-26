import type { AiChatRequest, AiChatResponse, AiRuntimeStatus } from "@/shared/types";
import { getApiBaseUrl, readErrorMessage } from "./api-client";

export async function getAiRuntimeStatus() {
  try {
    return await requestJson<AiRuntimeStatus>("/api/ai/status", { method: "GET" });
  } catch {
    return {
      configured: false,
      missing: ["后端 AI 接口不可用"],
    };
  }
}

export async function sendAiChat(request: AiChatRequest) {
  return requestJson<AiChatResponse>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

export async function sendAiAnalyze(request: AiChatRequest) {
  return requestJson<AiChatResponse>("/api/ai/analyze", {
    method: "POST",
    body: JSON.stringify(request),
  });
}

async function requestJson<T>(path: string, init: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50_000);

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...init.headers,
      },
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(readErrorMessage(data) || `后端 AI 接口请求失败：HTTP ${response.status}`);
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("模型服务请求超时，请稍后重试");
    }
    if (error instanceof TypeError) {
      throw new Error("后端 AI 接口不可用，请重启应用后再试");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
