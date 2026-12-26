# Project Rules

本项目是本地单机版律师综合工作台，目标技术路线固定为 Electron + React + SQLite + 本地文件夹存储。

## 项目结构

- `src/main`：Electron 主进程代码，只在这里访问 Node、Electron、文件系统和系统能力。
- `src/main/ipc`：IPC handler 注册目录，负责把主进程能力暴露给 preload。
- `src/main/preload.ts`：通过 `window.legalAide` 向 renderer 暴露有限的 IPC API。
- `src/main/api-server.ts`：主进程内的 loopback HTTP API，供 renderer 的部分功能使用。
- `src/db/connection.ts`：SQLite 连接、PRAGMA 等初始化。
- `src/db/migrate.ts`：迁移执行器。
- `src/db/repositories`：唯一允许写业务 SQL 的目录。
- `src/renderer`：浏览器/React 侧入口和前端代码。
- `src/renderer/services`：renderer 侧业务逻辑和 IPC 调用封装。
- `src/routes`：页面路由，只负责 UI 组合、表单展示和调用 service/hook。
- `src/components`：可复用 UI 组件，不得访问数据库。
- `src/shared`：主进程、preload、renderer 共享的类型、常量和纯函数。
- `migrations`：SQLite 表结构迁移文件。

## 开发约束

- 禁止使用 Supabase、远程数据库、RLS、Supabase Auth 或 Supabase Storage。
- 本地单机版不使用密码登录系统；应用打开后直接进入工作台。
- 页面组件不得直接写 SQL，也不得直接访问 Electron IPC。
- Renderer 业务逻辑统一放在 `src/renderer/services`。
- 数据库访问统一放在 `src/db/repositories`。
- 主进程可以调用 repository；renderer 通过服务层调用 `window.legalAide` 暴露的 IPC API 或本地 HTTP API，不直接访问数据库。
- AI API Key 只允许在后端读取；renderer 不得直接读取 `.env` 或持有密钥，AI 调用统一走 `/api/ai/*` 后端接口。
- 新增业务表必须先新增 `migrations/*.sql`，再新增/调整 repository 和 shared type。
- 不要把旧的云端部署、Cloudflare Worker、TanStack Start SSR 重新引入项目。

## 数据库规则

- SQLite 只保存结构化业务数据、文件相对路径和文件元数据。
- SQLite 文件运行时默认位于 Electron `app.getPath("userData")` 下，文件名为 `legal-aide.sqlite`。
- 业务表主键使用字符串 UUID，由 repository 在插入时生成。
- 布尔值在 SQLite 中以 `INTEGER` 存储，repository 对外转换为 boolean。
- SQL 表名和字段名必须来自固定白名单配置，不能从页面输入直接拼接。
- 不在页面、组件、hook 外层临时拼 SQL；确有新增查询需求时新增 repository 方法。
- 删除记录时遵循 migration 中定义的外键规则，例如子表 `matter_id` 使用 `ON DELETE SET NULL`。
- 修改表结构必须新增迁移文件，不直接改已发布迁移。

## 文件存储规则

- PDF、Word、Excel、CSV 等文件本体必须复制到本地 `files` 目录。
- 数据库不得保存 Blob、Base64 或文件二进制内容。
- 数据库只保存文件相对路径、原始文件名、扩展名、MIME、大小等元数据。
- 文件路径使用 `local-file:` 前缀暴露给 renderer，例如 `local-file:files/2026-06-10/example.pdf`。
- 打开或定位文件必须通过主进程校验路径，禁止 renderer 直接访问任意本机路径。
- 文件导入统一走 `src/main/file-store.ts` 和 `src/main/ipc/file-handlers.ts`。

## 维护流程

1. 新功能先判断是否需要数据库字段或新表。
2. 需要数据库变更时，先写 `migrations`，再写 repository。
3. Renderer 新业务流程写在 `src/renderer/services`。
4. 页面只消费 service/hook 返回的数据，不直接关心 SQLite 或文件系统。
5. 修改后至少运行 `npm run typecheck` 和 `npm run build`。
6. 涉及 Electron 运行时能力时，手动运行 `npm run dev` 验证窗口能打开。

## 禁止事项

- 禁止新增 `@supabase/*`、`@tanstack/react-start`、Cloudflare Worker 运行依赖。
- 禁止在 `src/routes`、`src/components` 中出现 SQL 字符串。
- 禁止把上传文件保存进 SQLite。
- 禁止为了方便调试重新加入邮箱/密码登录门槛。
- 禁止绕过 preload 直接在 renderer 中启用 Node integration。
