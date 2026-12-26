import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { intakeDraftSubmissionSchema } from "@/lib/intake-persistence";
import { RESOURCE_TABLES } from "@/shared/constants";
import { callAiChat, AiServiceError, getAiStatus } from "@/main/ai-client";
import { createDefaultDailyMaximService, type DailyMaximService } from "@/main/daily-maxim-service";
import { auditDatabase, formatAuditReport } from "@/main/data-audit";
import { createHolidayCalendarService } from "@/main/holiday-calendar-service";
import { makeLocalFileLink, type FileStore, type StoredFile } from "@/main/file-store";
import {
  loadGlobalSearchSource,
  normalizeGlobalSearchQuery,
  searchGlobalRecords,
} from "@/main/global-search";
import type { Repositories } from "@/db/repositories";
import type {
  AttachLegalDocumentInput,
  AdvanceLegalStageInput,
  AiChatRequest,
  ImportedFile,
  ResourceDraft,
  ResourceTableName,
  SetLegalStageInput,
} from "@/shared/types";

const DEFAULT_API_PORT = 17645;
const API_TOKEN_HEADER = "x-legal-aide-api-token";

export interface ApiServer {
  url: string;
  close(): Promise<void>;
}

interface ApiServerOptions {
  diagnostics?: {
    dbPath: string;
    dataRoot: string;
  };
  dailyMaximService?: DailyMaximService;
  holidayCalendarService?: ReturnType<typeof createHolidayCalendarService>;
}

export function createApiServer(
  repositories: Repositories,
  fileStore: FileStore,
  apiToken: string,
  options: ApiServerOptions = {},
): Promise<ApiServer> {
  const dailyMaximService =
    options.dailyMaximService ?? createDefaultDailyMaximService(repositories.dailyMaxims);
  const holidayCalendarService = options.holidayCalendarService ?? createHolidayCalendarService();
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      void handleRequest(
        request,
        response,
        repositories,
        fileStore,
        apiToken,
        options,
        dailyMaximService,
        holidayCalendarService,
      );
    });

    server.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        server.listen(0, "127.0.0.1");
        return;
      }
      reject(error);
    });
    server.listen(DEFAULT_API_PORT, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("无法启动本地后端 API。"));
        return;
      }

      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((closeResolve, closeReject) => {
            server.close((error) => (error ? closeReject(error) : closeResolve()));
          }),
      });
    });
  });
}

async function handleRequest(
  request: http.IncomingMessage,
  response: http.ServerResponse,
  repositories: Repositories,
  fileStore: FileStore,
  apiToken: string,
  options: ApiServerOptions,
  dailyMaximService: DailyMaximService,
  holidayCalendarService: ReturnType<typeof createHolidayCalendarService>,
) {
  setCorsHeaders(request, response);

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  if (!isAuthorizedRequest(request, url, apiToken)) {
    sendJson(response, 401, { error: { message: "本地后端访问令牌无效或已过期，请重启应用。" } });
    return;
  }

  try {
    if (request.method === "GET" && url.pathname === "/api/search") {
      const query = normalizeGlobalSearchQuery(url.searchParams.get("q") ?? "");
      if (query.length < 2 || query.length > 100) {
        sendJson(response, 400, { error: { message: "搜索内容需要 2 至 100 个字符。" } });
        return;
      }

      const requestedLimit = Number(url.searchParams.get("limit") ?? 40);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(60, Math.max(1, Math.trunc(requestedLimit)))
        : 40;
      sendJson(
        response,
        200,
        searchGlobalRecords(loadGlobalSearchSource(repositories), query, limit),
      );
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/ai/status") {
      sendJson(response, 200, getAiStatus());
      return;
    }

    if (
      (request.method === "GET" && url.pathname === "/api/holidays") ||
      (request.method === "POST" && url.pathname === "/api/holidays/refresh")
    ) {
      const body = request.method === "POST" ? await readJson(request, 2_048) : null;
      const raw: unknown =
        request.method === "GET"
          ? url.searchParams.get("years")?.split(",").map(Number)
          : body && typeof body === "object" && "years" in body
            ? body.years
            : null;
      if (
        !Array.isArray(raw) ||
        !raw.length ||
        raw.length > 12 ||
        raw.some((year) => !Number.isInteger(year) || year < 2000 || year > 2100)
      ) {
        sendJson(response, 400, {
          error: { message: "节假日年份须为 2000 至 2100 年，每次最多查询 12 年。" },
        });
        return;
      }
      const years = [...new Set(raw as number[])].sort((a, b) => a - b);
      sendJson(
        response,
        200,
        request.method === "POST"
          ? await holidayCalendarService.refresh(years)
          : await holidayCalendarService.getSnapshot(years),
      );
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/daily-maxim") {
      sendJson(response, 200, await dailyMaximService.getToday());
      return;
    }

    if (
      request.method === "POST" &&
      (url.pathname === "/api/ai/chat" || url.pathname === "/api/ai/analyze")
    ) {
      const body = (await readJson(request)) as AiChatRequest;
      const result = await callAiChat(body);
      sendJson(response, 200, result);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/ai/intake/save") {
      const submission = intakeDraftSubmissionSchema.safeParse(await readJson(request));
      if (!submission.success) {
        sendJson(response, 400, { error: { message: "草稿格式无效，请重新拆解后保存。" } });
        return;
      }
      sendJson(response, 200, repositories.saveIntakeDraft(submission.data));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/todos/complete") {
      const body = (await readJson(request)) as { todoId?: unknown; draft?: ResourceDraft } | null;
      const draft = body?.draft;
      let completedId: string | null;
      if (
        draft &&
        body?.todoId === undefined &&
        typeof draft.title === "string" &&
        draft.title.trim() &&
        (draft.id === undefined || (typeof draft.id === "string" && draft.id.trim()))
      ) {
        completedId = repositories.saveCompletedTodo(draft);
      } else if (draft === undefined && typeof body?.todoId === "string" && body.todoId.trim()) {
        completedId = repositories.completeTodo(body.todoId);
      } else {
        sendJson(response, 400, { error: { message: "请选择要完成的任务。" } });
        return;
      }
      if (!completedId) {
        sendJson(response, 404, { error: { message: "任务已不存在，请刷新任务清单。" } });
        return;
      }
      sendJson(response, 200, completedId);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/files/import") {
      const body = (await readJson(request, 100 * 1024 * 1024)) as {
        name?: unknown;
        type?: unknown;
        dataBase64?: unknown;
      };
      const name = typeof body.name === "string" ? body.name : "";
      const dataBase64 = typeof body.dataBase64 === "string" ? body.dataBase64 : "";
      if (!name.trim() || !dataBase64) {
        throw new Error("导入文件参数不完整。");
      }

      const stored = fileStore.importFromBuffer(name, Buffer.from(dataBase64, "base64"));
      sendJson(response, 200, createImportedFileRecord(stored, repositories));
      return;
    }

    const importedFileMatch = url.pathname.match(/^\/api\/files\/import\/([^/]+)$/);
    if (request.method === "DELETE" && importedFileMatch) {
      discardImportedFile(decodeURIComponent(importedFileMatch[1]), repositories, fileStore);
      sendJson(response, 200, null);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/files/content") {
      const link = url.searchParams.get("link") ?? "";
      const disposition =
        url.searchParams.get("disposition") === "attachment" ? "attachment" : "inline";
      sendFile(response, fileStore.resolve(link), disposition);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/diagnostics/data-audit") {
      if (!options.diagnostics) {
        sendJson(response, 503, {
          error: { message: "Data audit diagnostics are not configured." },
        });
        return;
      }

      const report = auditDatabase(options.diagnostics);
      if (url.searchParams.get("format") === "markdown") {
        sendText(
          response,
          200,
          formatAuditReport(report, "markdown"),
          "text/markdown; charset=utf-8",
        );
        return;
      }

      sendJson(response, 200, report);
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/legal-deadlines/advance") {
      const body = (await readJson(request)) as AdvanceLegalStageInput;
      sendJson(response, 200, repositories.advanceLegalStage(body));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/legal-deadlines/set-current") {
      const body = (await readJson(request)) as SetLegalStageInput;
      sendJson(response, 200, repositories.setLegalStage(body));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/legal-deadlines/attach-document") {
      const body = (await readJson(request)) as AttachLegalDocumentInput;
      sendJson(response, 200, repositories.attachLegalDocument(body));
      return;
    }

    const resourceMatch = url.pathname.match(/^\/api\/resources\/([^/]+)(?:\/([^/]+))?$/);
    if (resourceMatch) {
      const table = decodeURIComponent(resourceMatch[1]);
      const id = resourceMatch[2] ? decodeURIComponent(resourceMatch[2]) : "";
      assertResourceTable(table);

      if (request.method === "GET" && !id) {
        sendJson(response, 200, repositories.list(table));
        return;
      }

      if (request.method === "POST" && !id) {
        const body = (await readJson(request)) as ResourceDraft;
        sendJson(response, 200, repositories.upsert(table, body));
        return;
      }

      if (request.method === "DELETE" && id) {
        repositories.remove(table, id);
        sendJson(response, 200, null);
        return;
      }
    }

    sendJson(response, 404, { error: { message: "接口不存在。" } });
  } catch (error) {
    const statusCode = error instanceof AiServiceError ? error.statusCode : 500;
    const message = error instanceof Error ? error.message : "后端接口处理失败。";
    sendJson(response, statusCode, { error: { message } });
  }
}

function createImportedFileRecord(stored: StoredFile, repositories: Repositories): ImportedFile {
  const asset = repositories.fileAssets.create({
    original_name: stored.originalName,
    stored_name: stored.storedName,
    relative_path: stored.relativePath,
    mime_type: stored.mimeType,
    extension: stored.extension,
    size: stored.size,
  });

  return {
    id: asset.id,
    name: stored.originalName,
    type: stored.extension || stored.mimeType,
    size: stored.size,
    relativePath: stored.relativePath,
    link: makeLocalFileLink(stored.relativePath),
  };
}

function discardImportedFile(id: string, repositories: Repositories, fileStore: FileStore) {
  const asset = repositories.fileAssets.findById(id);
  if (!asset) return;
  const link = makeLocalFileLink(asset.relative_path);
  const isInUse = repositories.list("documents").some((document) => document.link === link);
  if (isInUse) throw new Error("该文件已经绑定到文档记录，不能作为未完成导入清理。");
  fileStore.remove(asset.relative_path);
  repositories.fileAssets.remove(id);
}

function assertResourceTable(table: string): asserts table is ResourceTableName {
  if (!RESOURCE_TABLES.includes(table as ResourceTableName)) {
    throw new Error(`Unsupported resource table: ${table}`);
  }
}

function setCorsHeaders(request: http.IncomingMessage, response: http.ServerResponse) {
  const origin = request.headers.origin;
  if (origin && isAllowedCorsOrigin(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", `Content-Type, ${API_TOKEN_HEADER}`);
}

function isAllowedCorsOrigin(origin: string) {
  return origin === "null" || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin);
}

function isAuthorizedRequest(request: http.IncomingMessage, url: URL, apiToken: string) {
  const presentedToken = readPresentedToken(request, url);
  if (!presentedToken) return false;

  const expected = Buffer.from(apiToken);
  const actual = Buffer.from(presentedToken);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function readPresentedToken(request: http.IncomingMessage, url: URL) {
  const header = request.headers[API_TOKEN_HEADER];
  const headerValue = Array.isArray(header) ? header[0] : header;
  const queryValue = url.searchParams.get("apiToken") ?? undefined;
  return headerValue ?? queryValue;
}

function sendFile(
  response: http.ServerResponse,
  absolutePath: string,
  disposition: "inline" | "attachment",
) {
  if (!fs.existsSync(absolutePath)) {
    sendJson(response, 404, { error: { message: "文件不存在或已被移动。" } });
    return;
  }

  const fileName = path.basename(absolutePath);
  response.writeHead(200, {
    "Content-Type": inferMimeType(path.extname(absolutePath).replace(".", "").toLowerCase()),
    "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeRFC5987ValueChars(fileName)}`,
  });
  fs.createReadStream(absolutePath).pipe(response);
}

function sendJson(response: http.ServerResponse, statusCode: number, data: unknown) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

function sendText(
  response: http.ServerResponse,
  statusCode: number,
  text: string,
  contentType: string,
) {
  response.writeHead(statusCode, { "Content-Type": contentType });
  response.end(text);
}

function inferMimeType(extension: string) {
  const byExtension: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv; charset=utf-8",
    txt: "text/plain; charset=utf-8",
  };
  return byExtension[extension] ?? "application/octet-stream";
}

function encodeRFC5987ValueChars(value: string) {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function readJson(request: http.IncomingMessage, maxBodyLength = 1_000_000) {
  return new Promise<unknown>((resolve, reject) => {
    let body = "";

    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxBodyLength) {
        reject(new Error("请求内容过大。"));
        request.destroy();
      }
    });
    request.on("end", () => {
      if (!body.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("请求 JSON 格式不正确。"));
      }
    });
    request.on("error", reject);
  });
}
