import { dialog, ipcMain, shell } from "electron";
import { makeLocalFileLink, type FileStore } from "@/main/file-store";
import type { Repositories } from "@/db/repositories";

export function registerFileHandlers(fileStore: FileStore, repositories: Repositories) {
  ipcMain.handle("files:import", async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile"],
      filters: [
        { name: "PDF / Word / Excel", extensions: ["pdf", "doc", "docx", "xls", "xlsx", "csv"] },
        { name: "All files", extensions: ["*"] },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) return null;

    const stored = fileStore.importFromPath(result.filePaths[0]);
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
  });

  ipcMain.handle("files:discard-imported", (_event, id: string) => {
    const asset = repositories.fileAssets.findById(id);
    if (!asset) return;
    const link = makeLocalFileLink(asset.relative_path);
    const isInUse = repositories.list("documents").some((document) => document.link === link);
    if (isInUse) throw new Error("该文件已经绑定到文档记录，不能作为未完成导入清理。");
    fileStore.remove(asset.relative_path);
    repositories.fileAssets.remove(id);
  });

  ipcMain.handle("files:open", async (_event, linkOrPath: string) => {
    const error = await shell.openPath(fileStore.resolve(linkOrPath));
    if (error) throw new Error(error);
  });

  ipcMain.handle("files:reveal", (_event, linkOrPath: string) => {
    shell.showItemInFolder(fileStore.resolve(linkOrPath));
  });
}
