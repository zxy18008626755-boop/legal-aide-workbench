import { LOCAL_FILE_LINK_PREFIX } from "@/shared/constants";
import type { ImportedFile } from "@/shared/types";
import { getApiBaseUrl, requestJson, withApiToken } from "./api-client";

export function isLocalFileLink(value: string | null | undefined) {
  return !!value?.startsWith(LOCAL_FILE_LINK_PREFIX);
}

export async function importLocalFile() {
  const api = getElectronFileApi();
  if (api) {
    return api.importFile();
  }

  return importFileWithBrowserPicker();
}

export async function discardImportedFile(file: Pick<ImportedFile, "id">) {
  const api = getElectronFileApi();
  if (api) {
    await api.discardImportedFile(file.id);
    return;
  }

  await requestJson<void>(`/api/files/import/${encodeURIComponent(file.id)}`, {
    method: "DELETE",
  });
}

export async function openLocalFile(linkOrPath: string) {
  const api = getElectronFileApi();
  if (api) {
    await api.openFile(linkOrPath);
    return;
  }

  window.open(getArchivedFileContentUrl(linkOrPath, "inline"), "_blank", "noopener,noreferrer");
}

export async function revealLocalFile(linkOrPath: string) {
  const api = getElectronFileApi();
  if (api) {
    await api.revealFile(linkOrPath);
    return;
  }

  triggerBrowserDownload(linkOrPath);
}

function getElectronFileApi() {
  return window.legalAide?.files ?? null;
}

function getArchivedFileContentUrl(linkOrPath: string, disposition: "inline" | "attachment") {
  const params = new URLSearchParams({ link: linkOrPath, disposition });
  return withApiToken(`${getApiBaseUrl()}/api/files/content?${params.toString()}`);
}

function triggerBrowserDownload(linkOrPath: string) {
  const anchor = document.createElement("a");
  anchor.href = getArchivedFileContentUrl(linkOrPath, "attachment");
  anchor.target = "_blank";
  anchor.rel = "noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function importFileWithBrowserPicker() {
  return new Promise<ImportedFile | null>((resolve, reject) => {
    const input = document.createElement("input");
    let settled = false;
    input.type = "file";
    input.accept = ".pdf,.doc,.docx,.xls,.xlsx,.csv,*/*";
    input.style.display = "none";

    const cleanup = () => {
      settled = true;
      window.removeEventListener("focus", handleFocus);
      input.remove();
    };

    const handleFocus = () => {
      window.setTimeout(() => {
        if (settled || input.files?.length) return;
        cleanup();
        resolve(null);
      }, 300);
    };

    input.addEventListener("change", () => {
      const file = input.files?.[0];
      cleanup();
      if (!file) {
        resolve(null);
        return;
      }

      uploadBrowserFile(file).then(resolve).catch(reject);
    });

    document.body.appendChild(input);
    window.addEventListener("focus", handleFocus);
    input.click();
  });
}

async function uploadBrowserFile(file: File) {
  const dataBase64 = await fileToBase64(file);
  try {
    return await requestJson<ImportedFile>("/api/files/import", {
      method: "POST",
      body: JSON.stringify({
        name: file.name,
        type: file.type,
        dataBase64,
      }),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("接口不存在")) {
      throw new Error(
        "当前连接的本地后端还不是最新版，暂时不支持浏览器方式导入文件。请关闭现有系统窗口后重新启动；或在桌面版 Electron 窗口中导入文件。",
      );
    }
    throw error;
  }
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.includes(",") ? result.slice(result.indexOf(",") + 1) : result);
    };
    reader.onerror = () => reject(new Error("读取文件失败，请重新选择文件。"));
    reader.readAsDataURL(file);
  });
}
