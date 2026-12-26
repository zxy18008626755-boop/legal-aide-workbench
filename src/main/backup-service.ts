import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import BetterSqlite3 from "better-sqlite3";
import type { SqliteDatabase } from "@/db/connection";
import { BRAND } from "@/shared/brand";
import type { BackupManifest, BackupResult } from "@/shared/types";

type CopyArchive = (sourceRoot: string, targetRoot: string) => Promise<void>;

export interface CreateFullBackupOptions {
  db: SqliteDatabase;
  dataRoot: string;
  destinationRoot: string;
  appVersion: string;
  now?: Date;
  copyArchive?: CopyArchive;
}

export async function createFullBackup({
  db,
  dataRoot,
  destinationRoot,
  appVersion,
  now = new Date(),
  copyArchive = copyArchiveDirectory,
}: CreateFullBackupOptions): Promise<BackupResult> {
  const requestedDestinationPath = path.resolve(destinationRoot);
  const sourceArchivePath = path.resolve(dataRoot, "files");
  await assertDestinationDirectory(requestedDestinationPath);
  const destinationPath = await fs.promises.realpath(requestedDestinationPath);
  const canonicalSourceArchivePath = await realpathIfExists(sourceArchivePath);

  if (isPathInside(canonicalSourceArchivePath, destinationPath)) {
    throw new Error("备份位置不能选在系统归档文件夹内部，请选择其他文件夹。");
  }

  const createdAt = now.toISOString();
  const finalPath = await findAvailableBackupPath(destinationPath, formatBackupName(now));
  const partialPath = `${finalPath}.partial-${randomUUID()}`;

  await fs.promises.mkdir(partialPath);

  try {
    const databasePath = path.join(partialPath, "legal-aide.sqlite");
    await db.backup(databasePath);
    const quickCheck = verifySnapshot(databasePath);
    const databaseBytes = (await fs.promises.stat(databasePath)).size;

    const archivePath = path.join(partialPath, "files");
    await copyArchive(sourceArchivePath, archivePath);
    const fileSizes = await readBackupArchive(archivePath);
    const archiveBytes = [...fileSizes.values()].reduce((total, size) => total + size, 0);
    const totalBytes = databaseBytes + archiveBytes;
    const manifest: BackupManifest = {
      formatVersion: 1,
      createdAt,
      appVersion,
      database: {
        fileName: "legal-aide.sqlite",
        size: databaseBytes,
        quickCheck,
      },
      archive: {
        directory: "files",
        fileCount: fileSizes.size,
        totalBytes: archiveBytes,
        fileSizes: Object.fromEntries(fileSizes),
      },
      totalBytes,
    };

    await Promise.all([
      fs.promises.writeFile(
        path.join(partialPath, "backup-manifest.json"),
        `${JSON.stringify(manifest, null, 2)}\n`,
        "utf8",
      ),
      fs.promises.writeFile(path.join(partialPath, "恢复说明.txt"), recoveryInstructions(), "utf8"),
    ]);

    await assertRequiredBackupEntries(partialPath);
    await fs.promises.rename(partialPath, finalPath);

    return {
      backupPath: finalPath,
      createdAt,
      databaseBytes,
      archiveFileCount: fileSizes.size,
      archiveBytes,
      totalBytes,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    try {
      await fs.promises.rm(partialPath, { recursive: true, force: true });
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error ? cleanupError.message : String(cleanupError);
      throw new Error(
        `完整备份失败：${message}；临时目录清理失败，请手动删除 ${partialPath}（${cleanupMessage}）。`,
      );
    }
    throw new Error(`完整备份失败：${message}`);
  }
}

async function assertDestinationDirectory(destinationRoot: string) {
  let stats: fs.Stats;
  try {
    stats = await fs.promises.stat(destinationRoot);
  } catch {
    throw new Error("所选备份位置不存在或无法访问，请重新选择。");
  }
  if (!stats.isDirectory()) {
    throw new Error("所选备份位置不是文件夹，请重新选择。");
  }
}

async function findAvailableBackupPath(destinationRoot: string, baseName: string) {
  for (let suffix = 1; suffix < 10_000; suffix += 1) {
    const name = suffix === 1 ? baseName : `${baseName}-${suffix}`;
    const candidate = path.join(destinationRoot, name);
    if (!(await pathExists(candidate))) return candidate;
  }
  throw new Error("同一时间的备份目录过多，请稍后重试。");
}

function formatBackupName(now: Date) {
  const parts = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ];
  return `${BRAND.backupDisplayName}-${parts.join("")}`;
}

export function verifySnapshot(databasePath: string): "ok" {
  const snapshot = new BetterSqlite3(databasePath, { readonly: true, fileMustExist: true });
  try {
    const result = snapshot.pragma("quick_check", { simple: true });
    if (result !== "ok") {
      throw new Error(`数据库快照完整性检查未通过：${String(result)}`);
    }
    return "ok";
  } finally {
    snapshot.close();
  }
}

async function copyArchiveDirectory(sourceRoot: string, targetRoot: string) {
  await fs.promises.mkdir(targetRoot, { recursive: true });

  if (!(await pathExists(sourceRoot))) return;

  const sourceStats = await fs.promises.stat(sourceRoot);
  if (!sourceStats.isDirectory()) {
    throw new Error("系统归档路径不是文件夹，无法创建完整备份。");
  }

  await copyDirectoryEntries(sourceRoot, targetRoot);
}

async function copyDirectoryEntries(sourceRoot: string, targetRoot: string): Promise<void> {
  const entries = await fs.promises.readdir(sourceRoot, { withFileTypes: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceRoot, entry.name);
    const targetPath = path.join(targetRoot, entry.name);

    if (entry.isSymbolicLink()) {
      throw new Error(`归档目录包含不支持的符号链接：${entry.name}`);
    }
    if (entry.isDirectory()) {
      await fs.promises.mkdir(targetPath);
      await copyDirectoryEntries(sourcePath, targetPath);
      continue;
    }
    if (!entry.isFile()) {
      throw new Error(`归档目录包含不支持的文件类型：${entry.name}`);
    }

    await fs.promises.copyFile(sourcePath, targetPath);
  }
}

export async function readBackupArchive(archivePath: string) {
  const stats = await fs.promises.lstat(archivePath);
  if (!stats.isDirectory()) throw new Error("备份归档路径不是文件夹。");

  const sizes = new Map<string, number>();
  const entries = await fs.promises.readdir(archivePath, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const filePath = path.join(entry.parentPath, entry.name);
    const relativePath = path.relative(archivePath, filePath).split(path.sep).join("/");
    if (!entry.isFile()) throw new Error(`归档类型异常：${relativePath}。`);
    sizes.set(relativePath, (await fs.promises.stat(filePath)).size);
  }
  return sizes;
}

async function assertRequiredBackupEntries(backupPath: string) {
  for (const relativePath of [
    "legal-aide.sqlite",
    "files",
    "backup-manifest.json",
    "恢复说明.txt",
  ]) {
    if (!(await pathExists(path.join(backupPath, relativePath)))) {
      throw new Error(`备份缺少必要内容：${relativePath}`);
    }
  }
}

function recoveryInstructions() {
  return [
    `${BRAND.backupDisplayName}恢复说明`,
    "",
    "1. 本目录包含数据库快照和全部归档文件，请不要单独移动或删除内部文件。",
    "2. 恢复前，请先完整复制一份当前正在使用的数据。",
    "3. 当前版本尚未提供一键恢复。需要恢复时，请先关闭应用，再由维护人员根据 backup-manifest.json 处理。",
    "4. 不要在应用运行时直接覆盖 legal-aide.sqlite，以免损坏数据。",
    "",
  ].join("\n");
}

function isPathInside(parentPath: string, childPath: string) {
  const relative = path.relative(parentPath, childPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function pathExists(candidate: string) {
  try {
    await fs.promises.access(candidate);
    return true;
  } catch {
    return false;
  }
}

async function realpathIfExists(candidate: string) {
  try {
    return await fs.promises.realpath(candidate);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return candidate;
    throw error;
  }
}
