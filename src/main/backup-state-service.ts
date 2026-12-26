import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { BackupManifest, BackupResult, BackupStatus } from "@/shared/types";
import { readBackupArchive, verifySnapshot } from "./backup-service";

interface BackupReceipt extends BackupResult {
  formatVersion: 1;
}

export interface BackupStateService {
  remember(result: BackupResult): Promise<void>;
  readStatus(): Promise<BackupStatus>;
  resolveRevealableManifest(backupPath: string): Promise<string | null>;
  resolveVerifiedResultManifest(result: BackupResult): Promise<string | null>;
}

export interface BackupStateServiceOptions {
  writeReceipt?: (filePath: string, receipt: BackupReceipt) => Promise<void>;
}

export function createBackupStateService(
  dataRoot: string,
  options: BackupStateServiceOptions = {},
): BackupStateService {
  const receiptPath = path.join(dataRoot, "backup-state", "latest-success.json");
  const writeReceipt = options.writeReceipt ?? writeReceiptFile;

  return {
    async remember(result) {
      const validationError = validateBackupResult(result);
      if (validationError) throw new Error(validationError);

      const receipt: BackupReceipt = { formatVersion: 1, ...toBackupResult(result) };
      const partialPath = `${receiptPath}.partial-${randomUUID()}`;
      await fs.promises.mkdir(path.dirname(receiptPath), { recursive: true });

      try {
        await writeReceipt(partialPath, receipt);
        await fs.promises.rm(receiptPath, { force: true });
        await fs.promises.rename(partialPath, receiptPath);
      } catch (error) {
        await fs.promises.rm(partialPath, { force: true }).catch(() => undefined);
        throw error;
      }
    },

    async readStatus() {
      const receipt = await readReceipt(receiptPath);
      if (receipt.state === "missing") return { state: "never" };
      if (receipt.state === "invalid") return receipt;

      return validateStoredBackup(receipt.value);
    },

    async resolveRevealableManifest(backupPath) {
      const status = await this.readStatus();
      if (status.state !== "available") return null;

      try {
        const canonicalStoredPath = await fs.promises.realpath(status.result.backupPath);
        if (canonicalStoredPath !== path.resolve(backupPath)) return null;
        return path.join(canonicalStoredPath, "backup-manifest.json");
      } catch {
        return null;
      }
    },

    async resolveVerifiedResultManifest(result) {
      if (validateBackupResult(result)) return null;

      const status = await validateStoredBackup({
        formatVersion: 1,
        ...toBackupResult(result),
      });
      if (status.state !== "available") return null;

      try {
        const canonicalBackupPath = await fs.promises.realpath(status.result.backupPath);
        return path.join(canonicalBackupPath, "backup-manifest.json");
      } catch {
        return null;
      }
    },
  };
}

async function writeReceiptFile(filePath: string, receipt: BackupReceipt) {
  await fs.promises.writeFile(filePath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
}

async function readReceipt(
  receiptPath: string,
): Promise<
  | { state: "missing" }
  | { state: "invalid"; message: string }
  | { state: "valid"; value: BackupReceipt }
> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await fs.promises.readFile(receiptPath, "utf8"));
  } catch (error) {
    if (isMissingError(error)) return { state: "missing" };
    return { state: "invalid", message: "无法读取上次备份记录。" };
  }

  const receiptError = validateReceipt(parsed);
  if (receiptError) return { state: "invalid", message: receiptError };
  return { state: "valid", value: parsed as BackupReceipt };
}

async function validateStoredBackup(receipt: BackupReceipt): Promise<BackupStatus> {
  const result = toBackupResult(receipt);
  let canonicalBackupPath: string;
  try {
    canonicalBackupPath = await fs.promises.realpath(receipt.backupPath);
  } catch (error) {
    if (isMissingError(error)) return { state: "missing", result };
    return { state: "invalid", message: "无法访问备份文件夹，请检查保存位置。", result };
  }

  try {
    const backupStats = await fs.promises.stat(canonicalBackupPath);
    if (!backupStats.isDirectory()) return { state: "missing", result };
  } catch (error) {
    if (isMissingError(error)) return { state: "missing", result };
    return { state: "invalid", message: "无法查看备份文件夹，请检查保存位置。", result };
  }

  const manifestPath = path.join(canonicalBackupPath, "backup-manifest.json");
  let manifestText: string;
  try {
    const manifestStats = await fs.promises.lstat(manifestPath);
    if (!manifestStats.isFile()) {
      return { state: "invalid", message: "备份清单文件类型异常。", result };
    }
    manifestText = await fs.promises.readFile(manifestPath, "utf8");
  } catch (error) {
    const message = isMissingError(error)
      ? "备份缺少清单文件 backup-manifest.json。"
      : "无法读取备份清单文件。";
    return { state: "invalid", message, result };
  }

  let manifest: unknown;
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    return { state: "invalid", message: "备份清单文件格式有误。", result };
  }

  const manifestError = validateManifest(manifest, receipt);
  if (manifestError) return { state: "invalid", message: manifestError, result };

  const contentError = await verifyBackupContents(
    canonicalBackupPath,
    result,
    manifest as BackupManifest,
  );
  if (contentError) return { state: "invalid", message: contentError, result };
  return { state: "available", result };
}

async function verifyBackupContents(
  backupPath: string,
  result: BackupResult,
  manifest: BackupManifest,
): Promise<string | null> {
  const databasePath = path.join(backupPath, manifest.database.fileName);
  try {
    const stats = await fs.promises.lstat(databasePath);
    if (!stats.isFile() || stats.size !== result.databaseBytes) {
      return "备份数据库的文件类型或大小与清单不符。";
    }
    verifySnapshot(databasePath);
  } catch (error) {
    return isMissingError(error)
      ? "备份缺少数据库文件 legal-aide.sqlite。"
      : "备份数据库无法打开或未通过完整性检查。";
  }

  let archive: Map<string, number>;
  try {
    archive = await readBackupArchive(path.join(backupPath, manifest.archive.directory));
  } catch (error) {
    return isMissingError(error)
      ? "备份缺少归档文件夹 files 或其中的文件。"
      : "无法核对备份归档，请检查 files 文件夹。";
  }

  for (const [file, size] of Object.entries(manifest.archive.fileSizes ?? {})) {
    if (!archive.has(file)) return `备份缺少归档文件 files/${file}。`;
    if (archive.get(file) !== size) return `归档文件 files/${file} 的大小与清单不符。`;
  }

  const archiveBytes = [...archive.values()].reduce((total, size) => total + size, 0);
  if (archive.size !== result.archiveFileCount || archiveBytes !== result.archiveBytes) {
    return "备份归档的文件数量或总大小与清单不符。";
  }
  return null;
}

function validateReceipt(value: unknown): string | null {
  if (!isRecord(value) || value.formatVersion !== 1) {
    return "备份记录格式无法识别。";
  }
  return validateBackupResult(value);
}

function validateBackupResult(value: unknown): string | null {
  if (!isRecord(value)) return "备份记录格式有误。";
  if (typeof value.backupPath !== "string" || !path.isAbsolute(value.backupPath)) {
    return "备份记录的保存位置无效。";
  }
  if (!isIsoDate(value.createdAt)) return "备份记录的创建时间无效。";
  if (!isNonNegativeFiniteNumber(value.databaseBytes)) return "备份记录的数据库大小无效。";
  if (!isNonNegativeInteger(value.archiveFileCount)) return "备份记录的归档文件数量无效。";
  if (!isNonNegativeFiniteNumber(value.archiveBytes)) return "备份记录的归档文件大小无效。";
  if (!isNonNegativeFiniteNumber(value.totalBytes)) return "备份记录的总大小无效。";
  if (value.totalBytes !== value.databaseBytes + value.archiveBytes) {
    return "备份记录中的大小数据不一致。";
  }
  return null;
}

function validateManifest(value: unknown, receipt: BackupReceipt): string | null {
  if (!isRecord(value) || value.formatVersion !== 1) return "备份清单格式无法识别。";
  if (!isIsoDate(value.createdAt) || value.createdAt !== receipt.createdAt) {
    return "备份清单的创建时间与备份记录不符。";
  }
  if (!isRecord(value.database) || !isRecord(value.archive)) {
    return "备份清单缺少数据库或归档信息。";
  }
  if (value.database.fileName !== "legal-aide.sqlite" || value.database.quickCheck !== "ok") {
    return "备份清单中的数据库信息无效。";
  }
  if (value.archive.directory !== "files") return "备份清单中的归档目录无效。";
  if (
    !isNonNegativeFiniteNumber(value.database.size) ||
    !isNonNegativeInteger(value.archive.fileCount) ||
    !isNonNegativeFiniteNumber(value.archive.totalBytes) ||
    !isNonNegativeFiniteNumber(value.totalBytes)
  ) {
    return "备份清单中的文件数量或大小无效。";
  }
  if (value.totalBytes !== value.database.size + value.archive.totalBytes) {
    return "备份清单中的大小数据不一致。";
  }
  if (
    value.database.size !== receipt.databaseBytes ||
    value.archive.fileCount !== receipt.archiveFileCount ||
    value.archive.totalBytes !== receipt.archiveBytes ||
    value.totalBytes !== receipt.totalBytes
  ) {
    return "备份清单中的文件数量或大小与备份记录不符。";
  }

  const files = value.archive.fileSizes;
  if (
    files !== undefined &&
    (!isRecord(files) ||
      Object.keys(files).length !== receipt.archiveFileCount ||
      !Object.values(files).every(isNonNegativeInteger))
  ) {
    return "备份清单中的归档明细不完整。";
  }
  return null;
}

function toBackupResult(result: BackupResult): BackupResult {
  return {
    backupPath: result.backupPath,
    createdAt: result.createdAt,
    databaseBytes: result.databaseBytes,
    archiveFileCount: result.archiveFileCount,
    archiveBytes: result.archiveBytes,
    totalBytes: result.totalBytes,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isNonNegativeFiniteNumber(value) && Number.isInteger(value);
}

function isMissingError(error: unknown) {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}
