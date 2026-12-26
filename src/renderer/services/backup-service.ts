import type { BackupCreationResult, BackupStatus } from "@/shared/types";

export async function createFullBackupFromDesktop(): Promise<BackupCreationResult | null> {
  const api = window.legalAide?.backup;
  if (!api) {
    throw new Error("完整备份只能在桌面版应用中创建。");
  }
  return api.create();
}

export async function getBackupStatus(): Promise<BackupStatus> {
  const api = window.legalAide?.backup;
  if (!api) {
    throw new Error("Backup status is available only in the desktop application.");
  }
  return api.status();
}

export async function revealBackup(backupPath: string): Promise<void> {
  const api = window.legalAide?.backup;
  if (!api) {
    throw new Error("无法打开备份位置，请使用桌面版应用。");
  }
  await api.reveal(backupPath);
}
