import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  HardDriveDownload,
  RefreshCw,
} from "lucide-react";
import { SectionCard } from "@/components/page-bits";
import { getBackupFreshness } from "@/components/system-health/backup-freshness";
import { StatusPill } from "@/components/status-pill";
import { Button } from "@/components/ui/button";
import {
  createFullBackupFromDesktop,
  getBackupStatus,
  revealBackup,
} from "@/renderer/services/backup-service";
import type { BackupCreationResult, BackupResult, BackupStatus } from "@/shared/types";

export function BackupStatusPanel() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [creationResult, setCreationResult] = useState<BackupCreationResult | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const refreshRequestId = useRef(0);

  const refreshStatus = async (): Promise<BackupStatus | null> => {
    const requestId = ++refreshRequestId.current;
    setStatusLoading(true);
    try {
      const nextStatus = await getBackupStatus();
      if (requestId !== refreshRequestId.current) return null;
      setStatus(nextStatus);
      return nextStatus;
    } catch (nextError) {
      if (requestId !== refreshRequestId.current) return null;
      setError(nextError instanceof Error ? nextError.message : "无法核对最近备份，请稍后重试。");
      return null;
    } finally {
      if (requestId === refreshRequestId.current) setStatusLoading(false);
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  const createBackup = async () => {
    setCreating(true);
    setError("");
    try {
      const result = await createFullBackupFromDesktop();
      if (!result) return;
      setCreationResult(result);
      const refreshedStatus = await refreshStatus();
      if (refreshedStatus) {
        const keepCreationResult =
          !result.statusRemembered ||
          (refreshedStatus.state === "available" &&
            backupResultsMatch(refreshedStatus.result, result));
        if (!keepCreationResult) setCreationResult(null);
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "创建完整备份失败，请稍后重试。");
    } finally {
      setCreating(false);
    }
  };

  const availableResult = status?.state === "available" ? status.result : null;
  const successfulResult = creationResult ?? availableResult;
  const revealPath = successfulResult?.backupPath ?? null;

  const openBackupLocation = async () => {
    if (!revealPath) return;
    setError("");
    try {
      await revealBackup(revealPath);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "无法打开备份位置。");
    }
  };

  return (
    <div data-system-health="backup" aria-busy={statusLoading || creating} className="mt-5">
      <SectionCard
        title="完整备份"
        description="选择一个保存文件夹，系统会把当前数据库和全部归档文件一起复制过去。"
        actions={
          <Button onClick={createBackup} disabled={creating}>
            {creating ? <RefreshCw className="animate-spin" /> : <HardDriveDownload />}
            {creating ? "正在创建备份" : successfulResult ? "重新创建完整备份" : "创建完整备份"}
          </Button>
        }
      >
        <div role="status" aria-live="polite" aria-atomic="true" className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm leading-6 text-destructive"
            >
              {error}
            </div>
          )}

          {statusLoading && !creationResult ? (
            <p role="status" className="text-sm leading-6 text-muted-foreground">
              正在核对最近备份...
            </p>
          ) : creationResult ? (
            <CurrentBackupResult result={creationResult} onReveal={openBackupLocation} />
          ) : status?.state === "available" ? (
            <AvailableBackup result={status.result} onReveal={openBackupLocation} />
          ) : status?.state === "missing" ? (
            <MissingBackup result={status.result} />
          ) : status?.state === "invalid" ? (
            <InvalidBackup message={status.message} result={status.result} />
          ) : status?.state === "never" ? (
            <NeverBackedUp />
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">暂时无法读取最近备份状态。</p>
          )}
        </div>
      </SectionCard>
    </div>
  );
}

function CurrentBackupResult({
  result,
  onReveal,
}: {
  result: BackupCreationResult;
  onReveal: () => Promise<void>;
}) {
  return (
    <div className="space-y-4">
      {!result.statusRemembered && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          备份已经创建，但系统无法记住这次位置；下次启动后可能不显示。
        </div>
      )}
      <div className="flex items-start gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">完整备份已创建</p>
          <p className="mt-1 text-xs leading-5 opacity-80">
            当前数据已安全复制到您选择的位置，原数据没有被移动或修改。
          </p>
        </div>
      </div>
      <BackupDetails result={result} onReveal={onReveal} />
    </div>
  );
}

function AvailableBackup({
  result,
  onReveal,
}: {
  result: BackupResult;
  onReveal: () => Promise<void>;
}) {
  const freshness = getBackupFreshness(result.createdAt);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill tone={freshness.tone === "danger" ? "destructive" : freshness.tone}>
          {freshness.label}
        </StatusPill>
        <span className="text-sm text-muted-foreground">
          上次备份：{formatDateTime(result.createdAt)}
        </span>
      </div>
      <BackupDetails result={result} onReveal={onReveal} />
    </div>
  );
}

function MissingBackup({ result }: { result: BackupResult }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-sm font-semibold">上次备份已找不到</p>
          <p className="mt-1 text-xs leading-5">
            请确认备份文件夹是否被移动或删除；重新创建完整备份可恢复可用状态。
          </p>
        </div>
      </div>
      <BackupIdentification result={result} />
    </div>
  );
}

function InvalidBackup({ message, result }: { message: string; result?: BackupResult }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-destructive">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {result ? "上次备份未通过核验" : "上次备份记录无法确认"}
          </p>
          <p className="mt-1 break-words text-xs leading-5">{message}</p>
        </div>
      </div>
      {result && <BackupIdentification result={result} />}
    </div>
  );
}

function NeverBackedUp() {
  return (
    <div className="flex items-start gap-3 text-sm leading-6 text-muted-foreground">
      <HardDriveDownload className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
      <div>
        <p className="font-medium text-foreground">尚未记录完整备份</p>
        <p className="mt-1">
          备份会生成一个独立文件夹，里面包含数据库快照、归档文件、备份清单和恢复说明。
        </p>
      </div>
    </div>
  );
}

function BackupDetails({
  result,
  onReveal,
}: {
  result: BackupResult;
  onReveal: () => Promise<void>;
}) {
  return (
    <>
      <div className="grid overflow-hidden rounded-md border border-border bg-background/55 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <BackupMetric label="数据库" value={formatBytes(result.databaseBytes)} />
        <BackupMetric label="归档文件" value={`${result.archiveFileCount} 个归档文件`} />
        <BackupMetric label="备份总大小" value={formatBytes(result.totalBytes)} />
      </div>
      <div className="flex flex-wrap gap-3 border-t border-border/80 pt-4 sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground">保存位置</p>
          <p className="mt-1 break-all text-sm leading-6 text-foreground">{result.backupPath}</p>
        </div>
        <Button variant="outline" onClick={() => void onReveal()} className="shrink-0">
          <FolderOpen />
          打开备份位置
        </Button>
      </div>
    </>
  );
}

function BackupIdentification({ result }: { result: BackupResult }) {
  return (
    <div className="border-t border-border/80 pt-4">
      <p className="text-xs font-medium text-muted-foreground">上次记录时间</p>
      <p className="mt-1 text-sm leading-6 text-foreground">{formatDateTime(result.createdAt)}</p>
      <p className="mt-3 text-xs font-medium text-muted-foreground">上次记录位置</p>
      <p className="mt-1 break-all text-sm leading-6 text-foreground">{result.backupPath}</p>
    </div>
  );
}

function BackupMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 border-b border-border px-4 py-3 last:border-b-0 sm:border-b-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function formatBytes(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const unitIndex = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** unitIndex;
  const formatted = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: unitIndex === 0 ? 0 : 2,
    maximumFractionDigits: unitIndex === 0 ? 0 : 2,
  }).format(amount);
  return `${formatted} ${units[unitIndex]}`;
}

function backupResultsMatch(left: BackupResult, right: BackupResult) {
  return (
    left.backupPath === right.backupPath &&
    left.createdAt === right.createdAt &&
    left.databaseBytes === right.databaseBytes &&
    left.archiveFileCount === right.archiveFileCount &&
    left.archiveBytes === right.archiveBytes &&
    left.totalBytes === right.totalBytes
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
