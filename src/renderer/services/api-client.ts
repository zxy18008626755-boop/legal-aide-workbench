const API_BASE_STORAGE_KEY = "legalAideApiBaseUrl";
const API_TOKEN_STORAGE_KEY = "legalAideApiToken";
const DEFAULT_API_BASE_URL = "http://127.0.0.1:17645";
const API_TOKEN_HEADER = "X-Legal-Aide-Api-Token";

export async function requestJson<T>(path: string, init: RequestInit): Promise<T> {
  const headers = createRequestHeaders(init.headers);
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(readErrorMessage(data) || `本地后端接口请求失败：HTTP ${response.status}`);
  }

  return data as T;
}

export async function requestText(path: string, init: RequestInit): Promise<string> {
  const headers = createRequestHeaders(init.headers);
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  const text = await response.text();
  if (!response.ok) {
    const data = parseJsonSafely(text);
    throw new Error(
      readErrorMessage(data) || text || `鏈湴鍚庣鎺ュ彛璇锋眰澶辫触锛欻TTP ${response.status}`,
    );
  }

  return text;
}

export function getApiBaseUrl() {
  syncApiSettingsFromSearch();

  const stored = window.localStorage.getItem(API_BASE_STORAGE_KEY);
  return (stored || DEFAULT_API_BASE_URL).replace(/\/+$/, "");
}

export function getApiToken() {
  syncApiSettingsFromSearch();
  return window.localStorage.getItem(API_TOKEN_STORAGE_KEY) || "";
}

export function withApiToken(url: string) {
  const token = getApiToken();
  if (!token) return url;

  const nextUrl = new URL(url, window.location.href);
  nextUrl.searchParams.set("apiToken", token);
  return nextUrl.toString();
}

export function readErrorMessage(data: unknown) {
  if (!data || typeof data !== "object") return "";
  const record = data as Record<string, unknown>;
  const error = record.error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as Record<string, unknown>).message ?? "");
  }
  if ("message" in record) {
    return String(record.message ?? "");
  }
  return "";
}

function createRequestHeaders(initHeaders: HeadersInit | undefined) {
  const headers = new Headers(initHeaders);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getApiToken();
  if (token) {
    headers.set(API_TOKEN_HEADER, token);
  }

  return headers;
}

function parseJsonSafely(text: string) {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function syncApiSettingsFromSearch() {
  const params = new URLSearchParams(window.location.search);
  const fromSearch = params.get("apiBaseUrl");
  const tokenFromSearch = params.get("apiToken");

  if (fromSearch) {
    window.localStorage.setItem(API_BASE_STORAGE_KEY, fromSearch.replace(/\/+$/, ""));
  }

  if (tokenFromSearch) {
    window.localStorage.setItem(API_TOKEN_STORAGE_KEY, tokenFromSearch);
  }
}
