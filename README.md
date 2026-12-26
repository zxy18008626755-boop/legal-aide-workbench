# 律师综合工作台账系统（本地单机版）

这是一个面向律师个人或小团队的本地工作台账系统，用于管理项目/案件、工作日志、法律时限、待办事项、文书成果、风险事项、沟通记录和费用报销。

当前架构为 Electron + React + SQLite + 本地文件夹存储。应用不使用 Supabase，也不使用邮箱/密码登录系统。

## 技术栈

- Electron
- React 19
- TypeScript
- Vite / electron-vite
- TanStack Router
- TanStack Query
- SQLite / better-sqlite3
- Tailwind CSS v4
- Radix UI / shadcn 风格组件
- lucide-react 图标

## 本地数据位置

运行时数据默认保存在 Electron `app.getPath("userData")` 目录：

- SQLite：`legal-aide.sqlite`
- 文件本体：`files/`

数据库只保存结构化业务数据、文件相对路径和文件元数据。PDF、Word、Excel、CSV 等文件本体保存在本地 `files` 目录。

## 目录约定

- `src/main`：Electron 主进程。
- `src/main/ipc`：IPC handler。
- `src/db/repositories`：数据库访问层，唯一允许写业务 SQL 的目录。
- `src/renderer/services`：renderer 侧业务逻辑。
- `src/routes`：页面组件，不直接写 SQL。
- `src/shared`：共享类型和常量。
- `migrations`：SQLite 数据库迁移。

详细维护规则见 `PROJECT_RULES.md`。

## 启动

```bash
npm install
npm run dev
```

如果 Electron 二进制下载失败，可在 PowerShell 中使用镜像后再安装：

```powershell
$env:ELECTRON_MIRROR='https://npmmirror.com/mirrors/electron/'
npm install
```

## 构建

```bash
npm run typecheck
npm run build
```

## AI 配置

在 `.env` 中配置 DeepSeek / OpenAI-compatible 接口：

```env
AI_PROVIDER=deepseek
AI_BASE_URL=https://api.deepseek.com
AI_API_KEY=你的 DeepSeek Key
AI_MODEL=deepseek-chat
```

可用 `npm run verify:ai` 测试接口是否可调用。AI Key 只由后端读取，前端统一请求 `/api/ai/chat` 和 `/api/ai/analyze`，不直接接触密钥。

## 开发约束

- 不使用 Supabase。
- 不恢复密码登录系统。
- 页面组件不得直接写 SQL。
- 数据库访问统一放在 `src/db/repositories`。
- 业务逻辑统一放在 `src/renderer/services`。
- 文件本体不得进入 SQLite。
- 数据库表结构变更必须通过 `migrations` 管理。
