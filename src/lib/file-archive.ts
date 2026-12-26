import {
  importLocalFile,
  isLocalFileLink,
  openLocalFile,
  revealLocalFile,
} from "@/renderer/services/file-service";

export const ARCHIVE_LINK_PREFIX = "local-file:";

export const isArchiveLink = isLocalFileLink;

export async function saveFileToArchive() {
  const imported = await importLocalFile();
  if (!imported) return null;
  return imported;
}

export async function openArchivedFile(link: string) {
  await openLocalFile(link);
}

export async function downloadArchivedFile(link: string) {
  await revealLocalFile(link);
}

export function formatFileSize(size: number | null | undefined) {
  if (!size) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
