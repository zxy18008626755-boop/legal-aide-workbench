import fs from "node:fs";
import { dialog, ipcMain, shell } from "electron";
import type { SqliteDatabase } from "@/db/connection";
import { createFullBackup } from "@/main/backup-service";
import { createBackupStateService } from "@/main/backup-state-service";
import type { BackupCreationResult, BackupResult } from "@/shared/types";

interface RegisterBackupHandlersOptions {
  db: SqliteDatabase;
  dataRoot: string;
  appVersion: string;
}

export function registerBackupHandlers({
  db,
  dataRoot,
  appVersion,
}: RegisterBackupHandlersOptions) {
  const backupState = createBackupStateService(dataRoot);
  let backupInProgress = false;
  let lastSuccessfulBackupResult: BackupResult | null = null;

  ipcMain.handle("backup:create", async () => {
    if (backupInProgress) {
      throw new Error("已有备份正在进行，请稍候。");
    }

    backupInProgress = true;
    try {
      const selection = await dialog.showOpenDialog({
        properties: ["openDirectory", "createDirectory"],
      });
      if (selection.canceled || selection.filePaths.length === 0) return null;

      const result = await createFullBackup({
        db,
        dataRoot,
        destinationRoot: selection.filePaths[0],
        appVersion,
      });
      lastSuccessfulBackupResult = result;
      let statusRemembered = true;
      try {
        await backupState.remember(result);
      } catch (error) {
        statusRemembered = false;
        console.error("Failed to remember the latest backup status.", error);
      }
      return { ...result, statusRemembered } satisfies BackupCreationResult;
    } finally {
      backupInProgress = false;
    }
  });

  ipcMain.handle("backup:status", () => backupState.readStatus());

  ipcMain.handle("backup:reveal", async (_event, backupPath: string) => {
    let manifestPath: string | null;
    if (lastSuccessfulBackupResult && backupPath === lastSuccessfulBackupResult.backupPath) {
      manifestPath = await backupState.resolveVerifiedResultManifest(lastSuccessfulBackupResult);
      if (!manifestPath) {
        throw new Error(
          "\u6b64\u5907\u4efd\u672a\u901a\u8fc7\u5b8c\u6574\u6027\u9a8c\u8bc1\uff0c\u65e0\u6cd5\u6253\u5f00\u5176\u4f4d\u7f6e\u3002",
        );
      }
    } else {
      manifestPath = await backupState.resolveRevealableManifest(backupPath);
      if (!manifestPath) {
        throw new Error("此备份未通过完整性验证，无法打开其位置。");
      }
    }

    const manifest = await fs.promises.stat(manifestPath).catch(() => null);
    if (!manifest?.isFile()) {
      throw new Error("备份清单不存在或不是常规文件，无法确认备份位置。");
    }

    shell.showItemInFolder(manifestPath);
  });
}
