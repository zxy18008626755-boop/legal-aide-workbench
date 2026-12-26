import { ipcMain } from "electron";
import { RESOURCE_TABLES } from "@/shared/constants";
import type { ResourceDraft, ResourceTableName } from "@/shared/types";
import type { Repositories } from "@/db/repositories";

export function registerBusinessHandlers(repositories: Repositories) {
  ipcMain.handle("resources:list", (_event, table: ResourceTableName) => {
    assertResourceTable(table);
    return repositories.list(table);
  });

  ipcMain.handle("resources:upsert", (_event, table: ResourceTableName, record: ResourceDraft) => {
    assertResourceTable(table);
    return repositories.upsert(table, record);
  });

  ipcMain.handle("resources:remove", (_event, table: ResourceTableName, id: string) => {
    assertResourceTable(table);
    repositories.remove(table, id);
  });
}

function assertResourceTable(table: string): asserts table is ResourceTableName {
  if (!RESOURCE_TABLES.includes(table as ResourceTableName)) {
    throw new Error(`Unsupported resource table: ${table}`);
  }
}
