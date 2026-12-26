import { contextBridge, ipcRenderer } from "electron";
import type { LegalAideApi, ResourceDraft, ResourceTableName } from "@/shared/types";

const api: LegalAideApi = {
  resources: {
    list: (table) => ipcRenderer.invoke("resources:list", table),
    upsert: (table: ResourceTableName, record: ResourceDraft) =>
      ipcRenderer.invoke("resources:upsert", table, record),
    remove: (table: ResourceTableName, id: string) =>
      ipcRenderer.invoke("resources:remove", table, id),
  },
  files: {
    importFile: () => ipcRenderer.invoke("files:import"),
    discardImportedFile: (id: string) => ipcRenderer.invoke("files:discard-imported", id),
    openFile: (linkOrPath: string) => ipcRenderer.invoke("files:open", linkOrPath),
    revealFile: (linkOrPath: string) => ipcRenderer.invoke("files:reveal", linkOrPath),
  },
  backup: {
    create: () => ipcRenderer.invoke("backup:create"),
    status: () => ipcRenderer.invoke("backup:status"),
    reveal: (backupPath: string) => ipcRenderer.invoke("backup:reveal", backupPath),
  },
};

contextBridge.exposeInMainWorld("legalAide", api);
