import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { LOCAL_FILE_LINK_PREFIX } from "@/shared/constants";

export interface StoredFile {
  originalName: string;
  storedName: string;
  relativePath: string;
  mimeType: string;
  extension: string;
  size: number;
}

export class FileStore {
  private readonly filesRoot: string;

  constructor(private readonly dataRoot: string) {
    this.filesRoot = path.join(dataRoot, "files");
    fs.mkdirSync(this.filesRoot, { recursive: true });
  }

  importFromPath(sourcePath: string): StoredFile {
    const originalName = path.basename(sourcePath);
    return this.writeStoredFile(originalName, fs.readFileSync(sourcePath));
  }

  importFromBuffer(originalName: string, buffer: Buffer): StoredFile {
    return this.writeStoredFile(originalName, buffer);
  }

  private writeStoredFile(originalName: string, buffer: Buffer): StoredFile {
    const safeOriginalName = path.basename(originalName || "imported-file");
    const extension = path.extname(safeOriginalName).replace(".", "").toLowerCase();
    const storedName = `${randomUUID()}${extension ? `.${extension}` : ""}`;
    const dateFolder = new Date().toISOString().slice(0, 10);
    const relativePath = toPosixPath(path.join("files", dateFolder, storedName));
    const targetPath = path.join(this.dataRoot, relativePath);

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, buffer);

    const stats = fs.statSync(targetPath);
    return {
      originalName: safeOriginalName,
      storedName,
      relativePath,
      mimeType: inferMimeType(extension),
      extension,
      size: stats.size,
    };
  }

  resolve(linkOrPath: string) {
    const relativePath = linkOrPath.startsWith(LOCAL_FILE_LINK_PREFIX)
      ? linkOrPath.slice(LOCAL_FILE_LINK_PREFIX.length)
      : linkOrPath;
    const normalizedRelativePath = toPosixPath(relativePath).replace(/^\/+/, "");
    const absolutePath = path.resolve(this.dataRoot, normalizedRelativePath);
    const allowedRoot = path.resolve(this.filesRoot);

    if (absolutePath !== allowedRoot && !absolutePath.startsWith(`${allowedRoot}${path.sep}`)) {
      throw new Error("Invalid local file path");
    }

    return absolutePath;
  }

  remove(linkOrPath: string) {
    const absolutePath = this.resolve(linkOrPath);
    if (!fs.existsSync(absolutePath)) return;
    if (!fs.statSync(absolutePath).isFile()) {
      throw new Error("Only archived files can be removed");
    }
    fs.unlinkSync(absolutePath);
  }
}

export function makeLocalFileLink(relativePath: string) {
  return `${LOCAL_FILE_LINK_PREFIX}${toPosixPath(relativePath)}`;
}

function toPosixPath(value: string) {
  return value.replace(/\\/g, "/");
}

function inferMimeType(extension: string) {
  const byExtension: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
    txt: "text/plain",
  };
  return byExtension[extension] ?? "application/octet-stream";
}
