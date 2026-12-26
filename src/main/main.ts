import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, shell } from "electron";
import { openDatabase, type SqliteDatabase } from "@/db/connection";
import { runMigrations } from "@/db/migrate";
import { createRepositories } from "@/db/repositories";
import { createApiServer, type ApiServer } from "@/main/api-server";
import { FileStore } from "@/main/file-store";
import { registerBusinessHandlers } from "@/main/ipc/business-handlers";
import { registerBackupHandlers } from "@/main/ipc/backup-handlers";
import { registerFileHandlers } from "@/main/ipc/file-handlers";
import { resolveStableUserDataPath } from "@/main/user-data-path";
import { BRAND } from "@/shared/brand";
import { createHolidayCalendarService } from "@/main/holiday-calendar-service";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.setPath("userData", resolveStableUserDataPath(app.getPath("appData")));
app.setName(BRAND.name);

let mainWindow: BrowserWindow | null = null;
let apiServer: ApiServer | null = null;
let database: SqliteDatabase | null = null;
let holidayCalendarService: ReturnType<typeof createHolidayCalendarService> | null = null;
let shutdownStarted = false;
let shutdownFinished = false;
const apiToken = randomUUID();

function resolveMigrationsDir() {
  if (!app.isPackaged) {
    return path.join(process.cwd(), "migrations");
  }
  return path.join(process.resourcesPath, "migrations");
}

function resolveBrandIconPath() {
  if (!app.isPackaged) {
    return path.join(process.cwd(), "resources", "brand", "current", "icon.png");
  }
  return path.join(process.resourcesPath, "brand", "current", "icon.png");
}

function isAllowedExternalSource(value: string) {
  try {
    const target = new URL(value);
    return (
      target.protocol === "https:" &&
      target.port === "" &&
      target.username === "" &&
      target.password === "" &&
      ((target.hostname === "zh.wikisource.org" && target.pathname.startsWith("/wiki/")) ||
        target.hostname === "www.gov.cn" ||
        target.hostname === "big5.www.gov.cn")
    );
  } catch {
    return false;
  }
}

function createWindow(apiBaseUrl: string) {
  const year = Number(
    new Intl.DateTimeFormat("en", { timeZone: "Asia/Shanghai", year: "numeric" }).format(
      new Date(),
    ),
  );
  void holidayCalendarService?.refresh([year - 1, year, year + 1]).catch((error) => {
    console.error("Holiday refresh failed; saved arrangements remain available.", error);
  });
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: BRAND.windowTitle,
    icon: resolveBrandIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalSource(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    const rendererUrl = new URL(process.env.ELECTRON_RENDERER_URL);
    rendererUrl.searchParams.set("apiBaseUrl", apiBaseUrl);
    rendererUrl.searchParams.set("apiToken", apiToken);
    void mainWindow.loadURL(rendererUrl.toString());
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"), {
      query: { apiBaseUrl, apiToken },
    });
  }
}

app.whenReady().then(async () => {
  const dataRoot = app.getPath("userData");
  const dbPath = path.join(dataRoot, "legal-aide.sqlite");
  const db = openDatabase(dbPath);
  database = db;
  runMigrations(db, resolveMigrationsDir());

  const repositories = createRepositories(db);
  const fileStore = new FileStore(dataRoot);
  registerBusinessHandlers(repositories);
  registerFileHandlers(fileStore, repositories);
  registerBackupHandlers({ db, dataRoot, appVersion: app.getVersion() });
  holidayCalendarService = createHolidayCalendarService({
    cacheDir: path.join(dataRoot, "holiday-calendar"),
  });
  apiServer = await createApiServer(repositories, fileStore, apiToken, {
    diagnostics: { dbPath, dataRoot },
    holidayCalendarService,
  });

  createWindow(apiServer.url);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(apiServer?.url ?? "");
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", (event) => {
  if (shutdownFinished) return;
  event.preventDefault();
  if (shutdownStarted) return;

  shutdownStarted = true;
  void finishShutdown();
});

async function finishShutdown() {
  try {
    await apiServer?.close();
  } catch (error) {
    console.error("Failed to stop the local API during shutdown.", error);
  } finally {
    apiServer = null;
    database?.close();
    database = null;
    shutdownFinished = true;
    app.quit();
  }
}
