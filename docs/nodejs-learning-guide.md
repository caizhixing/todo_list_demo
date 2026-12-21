# 从 Todo Local 学 Node.js：当前项目源码阅读指南

**如果你今天只有半小时：先跑项目，添加一条待办，在 F12 的 Network 里找到 `POST /api/todos`，再打开它对应的 `POST` 函数和 SQL。** 先追完一条数据，不要从目录第一行读到最后一行，也不用先把 Node.js、React 和 Next.js 教程都学完。

本文适合有其他语言开发经验、刚接触 JavaScript / Node.js 的读者。启动配置细节见 [README](../README.md)，全部文档分工与进阶清单见 [学习文档总目录](./README.md)，这里重点讲**从哪里跳到哪里、每一步应该看懂什么**。

## 1. 先分清：什么是 Node.js，什么是 Next.js？

| 名词 | 在本项目里做什么 | 第一次在哪里看 |
| --- | --- | --- |
| JavaScript / TypeScript | JavaScript 是实际执行的语言；TypeScript 增加类型检查。`.ts` 多是逻辑，`.tsx` 可以写 JSX 界面。 | [`types.ts`](../src/features/todos/types.ts)、[`TodoApp.tsx`](../src/features/todos/TodoApp.tsx) |
| Node.js | 浏览器之外的 JavaScript 运行时。它运行数据库脚本，也为这个项目的 Next.js 后端提供运行环境。 | [`scripts/db.mjs`](../scripts/db.mjs)、[`src/lib/db.ts`](../src/lib/db.ts) |
| npm | 管理依赖，也执行项目声明的命令。`npm run dev` 实际执行 `next dev`。 | [`package.json`](../package.json) 的 `scripts`、`engines` 和 `dependencies` |
| Next.js | 规定文件如何变成页面和 HTTP 接口，并把服务端与客户端代码组织在一个项目里。这里使用 App Router，没有另起一个 Express 服务。 | [`page.tsx`](../src/app/page.tsx)、[`api/todos/route.ts`](../src/app/api/todos/route.ts) |
| React | 把状态渲染成界面，处理输入、点击和列表更新。 | [`TodoApp.tsx`](../src/features/todos/TodoApp.tsx) 的 `useState` 和事件处理函数 |
| `pg` / PostgreSQL | `pg` 是 Node.js 调用数据库的驱动；PostgreSQL 是真正存数据、执行 SQL 的服务。 | [`todoRepository.ts`](../src/features/todos/todoRepository.ts)、[`db/schema.sql`](../db/schema.sql) |

[`package.json`](../package.json) 声明 Node.js `>=20.12.0`、Next.js `16.5.1`、React `19.3.1`。`@/` 不是 npm 包名：[`tsconfig.json`](../tsconfig.json) 把 `@/*` 映射到 `./src/*`，例如 `@/lib/db` 就是 [`src/lib/db.ts`](../src/lib/db.ts)。

如果你熟悉 Kotlin / Android，可以用这几个近似类比快速定位，不必强行一一对应：React 的 `useState` 类似 Compose 的 `remember { mutableStateOf(...) }`；`await` 都涉及异步等待，但 JavaScript 的 `Promise` 不是 Kotlin 的协程作用域；`todoRepository` 像数据访问入口，实际执行的是 SQL，而不是调用 Room 自动生成的 DAO。

## 2. 第一次运行：同时打开页面、Network 和终端

在项目根目录的 PowerShell 中执行：

```powershell
node -v
npm -v
```

- Node.js 要满足项目最低版本。如果依赖已经装好，不用重装；新克隆且有锁文件时可用 `npm ci` 安装。
- 确认 PostgreSQL 已启动。未配置过本地数据库时，用 `npm run db:setup`，按提示输入**安装 PostgreSQL 时的管理员密码**。应用日常使用的是单独的数据库账号，不是管理员账号。已有可用配置时跳过这步；不要把真实连接串放进笔记或截图。
- 执行 `npm run dev`，打开终端打印的地址。下面用默认的 `http://localhost:3000` 举例，端口不同时改用实际端口。

先做三件事：**刷新首页 → 新增一条测试待办 → 切换一次筛选**。打开 F12 → Network，新增时看 `POST /api/todos`，切换筛选时确认没有新的 Todo API 请求。终端里看服务器日志，浏览器里看请求和交互，这是两处不同的观察点。

## 3. 第一遍：只追三条路径

### 路径 A：打开首页，待办从哪里来？

```text
浏览器 GET /
  → src/app/page.tsx：HomePage（服务器组件）
  → todoRepository.listTodos() → getPool().query(...) → PostgreSQL SELECT
  → HomePage 把结果作为 initialTodos 传给 TodoApp
  → TodoApp 用 useState(initialTodos) 初始化列表，浏览器接管后续交互
```

1. 打开 [`page.tsx` 的 `HomePage`](../src/app/page.tsx#L41-L43)，找到 `await listTodos()`，再看 [`<TodoApp initialTodos={initialTodos} />`](../src/app/page.tsx#L75)。这里的 `dynamic = "force-dynamic"` 表达的是按请求动态渲染，不把待办列表当静态页面固化。
2. 跳到 [`todoRepository.ts` 的 `listTodos`](../src/features/todos/todoRepository.ts#L49-L57)。SQL 按 `created_at DESC, id DESC` 排序，再把每行交给 [`mapTodoRow`](../src/features/todos/todoRepository.ts#L34-L42)：例如，数据库列 `created_at` 转成 API 字段 `createdAt`，驱动返回的 `Date` 转成 ISO 字符串。
3. 跳到 [`TodoApp` 的状态定义](../src/features/todos/TodoApp.tsx#L74-L80)。`initialTodos` 是当前组件实例的初始快照，不会自己订阅数据库；后续交互通过 `setTodos` 更新列表。`"use client"` 标记的是客户端交互的模块边界，不等于首次 HTML 完全由浏览器生成。

**验收问题：刷新首页时，为什么 Network 没有单独的 `GET /api/todos`，页面却有数据？** 因为 `HomePage` 在服务端直接调用 `listTodos()`。独立的 [`GET /api/todos`](../src/app/api/todos/route.ts#L29-L42) 也复用这个仓储函数，但不参与首页首次加载；浏览器封装的 [`listTodosRequest`](../src/features/todos/todoApi.ts#L82-L87) 目前没有被页面调用。可在地址栏单独打开 `/api/todos` 看 `{ "todos": [...] }`。

### 路径 B：点「添加待办」，标题怎么进数据库？

| 顺序 | 打开文件，找这个符号 | 这一层做的事 |
| --- | --- | --- |
| 1 | [`TodoComposer.tsx` → `handleSubmit`](../src/features/todos/TodoComposer.tsx#L29-L62) | 阻止表单默认刷新，用 `validateTodoTitle` 校验和去首尾空白，`await onCreate(title)`；成功后清空输入，失败时保留。 |
| 2 | [`TodoApp.tsx` → `handleCreate`](../src/features/todos/TodoApp.tsx#L106-L114) | 父组件把它作为 `onCreate` 传给输入框。函数等待接口返回新待办，然后把它放到列表顶部，并把筛选切回「全部」。 |
| 3 | [`todoApi.ts` → `createTodoRequest`](../src/features/todos/todoApi.ts#L89-L99) | 在浏览器中调用 `fetch` 的统一封装发 `POST /api/todos`，将 `{ title }` 转成 JSON 字符串。 |
| 4 | [`api/todos/route.ts` → `POST`](../src/app/api/todos/route.ts#L49-L82) | Next.js 在 Node.js 端调用它。解析 JSON、从 `unknown` 检查字段、再次校验标题，调用仓储；成功回 `201` 和 `{ todo }`。 |
| 5 | [`todoRepository.ts` → `createTodo`](../src/features/todos/todoRepository.ts#L78-L94) → [`db.ts` → `getPool`](../src/lib/db.ts#L54-L73) | 用 `INSERT ... VALUES ($1) RETURNING ...` 保存，`[title]` 单独作为参数传入。数据库生成编号和时间并返回新行，不需要额外 `SELECT`。 |

在 Network 里展开那条 POST：**Payload** 是发送的标题，**Status Code** 应是 `201`，**Response** 是包含 `id`、`title`、`completed`、`createdAt`、`updatedAt` 的 `{ todo }`。对着 [`types.ts` 的 `Todo`](../src/features/todos/types.ts#L10-L21) 看一遍，再刷新首页：重新读库还能看到这条，才是持久化与 React 内存状态的区别。

**读到这里重点理解三件事：**

- **谁有数据库访问能力？** Node.js 服务端的页面、路由和仓储有。浏览器通过 HTTP 访问 API，不导入 `pg`，也拿不到 `DATABASE_URL`。
- **为什么两次校验？** 浏览器校验是为了即时反馈；服务器必须独立判断外部输入，即使调用方没有经过表单。[`validateTodoTitle`](../src/features/todos/validation.ts#L16-L43) 用 `ok: true/false` 区分两种结果。`as TodoResponse` 只告诉 TypeScript 怎样看待数据，并不会在运行时验证真实的 JSON。
- **为什么等响应再改界面？** 项目不做乐观更新：界面用服务器返回的对象更新，接口失败不会先改列表。浏览器 `fetch` 遇到 HTTP `400`、`500` 不会仅因为状态码就抛错，所以 [`request`](../src/features/todos/todoApi.ts#L61-L80) 还要检查 `response.ok`；连接不上的错误则走 `catch`。

### 路径 C：勾选、改名、删除、筛选，哪一个会发请求？

| 操作 | 先看 UI | 再看服务端或派生逻辑 |
| --- | --- | --- |
| 勾选完成 / 取消完成 | [`TodoItem.handleToggle`](../src/features/todos/TodoItem.tsx#L38-L50) 把 `!todo.completed` 传给 [`TodoApp.handleToggle`](../src/features/todos/TodoApp.tsx#L116-L122)。 | `PATCH /api/todos/7` 示例正文 `{ "completed": true }` → [`PATCH` 路由](../src/app/api/todos/%5Bid%5D/route.ts#L23-L70) → [`updateTodo`](../src/features/todos/todoRepository.ts#L106-L141) → `200 { todo }`，只替换该条数据。 |
| 编辑标题 | [`TodoItem.handleSave`](../src/features/todos/TodoItem.tsx#L66-L96) 校验草稿，和原值相同就不发请求；否则交给 [`TodoApp.handleRename`](../src/features/todos/TodoApp.tsx#L124-L130)。 | 同一个 `PATCH` 路由，正文改成 `{ "title": "新标题" }`。仓储只更新传入的字段，并设置 `updated_at = NOW()`。 |
| 确认删除 | [`TodoItem.handleConfirmDelete`](../src/features/todos/TodoItem.tsx#L105-L120) → [`TodoApp.handleDelete`](../src/features/todos/TodoApp.tsx#L132-L138)。单点删除图标只是打开确认状态。 | [`DELETE` 路由](../src/app/api/todos/%5Bid%5D/route.ts#L77-L107) 成功返回 `204`、没有正文；[`deleteTodoRequest`](../src/features/todos/todoApi.ts#L113-L116) 不调用 `response.json()`，父组件成功后才移除该条。 |
| 切换筛选 | [`TodoApp.tsx` 的筛选按钮](../src/features/todos/TodoApp.tsx#L161-L181) 只改 `filter`。 | [`selectors.ts`](../src/features/todos/selectors.ts) 用现有 `todos` 计算可见列表和全部类别计数；没有 HTTP 请求，也没有 SQL。 |

再读两个容易卡住的点：

- [`[id]/route.ts`](../src/app/api/todos/%5Bid%5D/route.ts#L23-L31) 的 `[id]` 是动态路由占位，不是实际 URL 的一部分。这个项目的 Next.js 版本里，`ctx.params` 是 Promise，要用 `await ctx.params` 取到字符串，再由 [`parseTodoId`](../src/features/todos/validation.ts#L62-L74) 转成合法正整数。
- [`withPending`](../src/features/todos/TodoApp.tsx#L87-L99) 用 `Set` 记住正在保存的待办编号；`try/finally` 保证成功或失败都清理该编号。界面的「保存中」和「已经保存成功」是两个不同的状态。

## 4. 第二遍：想专攻 Node.js，就读这两个文件

### 先看服务端连接池：[`src/lib/db.ts`](../src/lib/db.ts)

- `process.env.DATABASE_URL`：从运行环境取配置；应用服务器由 Next.js 加载环境文件。公开的配置写法看 [`.env.example`](../.env.example)，不需要查看或分享真实密码。
- `new Pool(...)` / `getPool().query(...)`：应用长期运行，会反复查库；连接池管理和复用连接。这里把池挂在当前运行环境的 `globalThis` 上，避免开发热更新时反复创建。它不是整个机器或多个进程共享的单例。
- `pool.on("error", ...)`：认识 Node.js 常见的事件监听写法。这个监听器记录空闲连接错误；**正在执行的某次查询**出错仍由调用链上的 `try/catch` 或错误边界处理。

### 再看纯 Node.js 命令行脚本：[`scripts/db.mjs`](../scripts/db.mjs)

这个文件由 `node` 直接运行，不经过浏览器、React 或 Next.js。**不从第一行读到第 403 行，按下列顺序跳转：**

| 阅读顺序 | 看什么 | 能学到的 Node.js 知识 |
| --- | --- | --- |
| 1 | [`main()` 和文件末尾](../scripts/db.mjs#L370-L403)：先区分帮助、已有连接和首次初始化。 | CLI 入口、异步错误、`process.exitCode`。已有 `DATABASE_URL` 时，`setup` 和 `migrate` 都会直接用该连接执行建表 SQL；`migrate` 没有连接配置就报错。 |
| 2 | [文件开头的 imports 和常量](../scripts/db.mjs#L22-L36)：找 `node:fs`、`node:path`、`node:crypto`、`import.meta.url`、`process.argv[2]`。 | `.mjs` 使用 ES Modules；`node:` 开头的是 Node 内置模块；命令行参数决定 `setup` / `migrate` 模式。 |
| 3 | [`loadProjectEnv`](../scripts/db.mjs#L107-L122) 和 [`initialSetup`](../scripts/db.mjs#L269-L368)。 | 独立脚本用 `process.loadEnvFile` 读取本地配置；首次用管理员准备应用账号/库，生成应用密码并保存连接配置。 |
| 4 | [`migrateWithUrl` → `applySchema`](../scripts/db.mjs#L124-L156)。 | 一次性的脚本用 `pg.Client` 并在 `finally` 关闭；同一个连接内执行 `BEGIN` / `COMMIT`，失败则尝试 `ROLLBACK`。对照 Web 应用为什么用 `Pool`。 |

**不用碰数据库也能先练：**在项目根目录执行下面的命令，第一条看 CLI 参数和输出；第二条先预测输出顺序，再运行。它会先打印 `sync`，再打印 `promise`：当前同步代码先执行，Promise 的 `.then` 回调稍后执行。

```powershell
node scripts/db.mjs --help
node -e "Promise.resolve('promise').then(console.log); console.log('sync')"
```

补看 [`db/schema.sql`](../db/schema.sql#L9-L27) 的主键、默认值、`CHECK`、索引。这里的 `db:migrate` 只是重放现有建表 SQL，不是完整的迁移系统。**给已有表加列时，只修改 `CREATE TABLE IF NOT EXISTS` 再运行 `db:migrate` 不会更新旧表**，需要另写显式迁移。第一遍读完前不必尝试改表。

## 5. 边读边验证：三个小练习

### 练习 1：给自己画 5 个箭头（不改代码）

任选一条测试待办，跟踪从勾选到数据库更新的调用链，记下：**触发函数 → HTTP 方法和路径 → 路由函数 → SQL 函数 → 界面何时更新**。然后从「全部」切到「已完成」，指出哪一步只在浏览器发生。能独立找到 [`updateTodo`](../src/features/todos/todoRepository.ts#L106-L141) 和 [`filterTodos`](../src/features/todos/selectors.ts#L9-L21)，就完成了第一遍阅读。

### 练习 2：用 PowerShell 验证 HTTP，不依赖 React 表单

仅对自己运行的本地练习实例操作。下面第一条只读；第二条故意传空白标题，按源码预期返回 `400`，不会新增记录。`curl.exe -i` 会显示状态和响应头；如果终端端口不是 3000，先改地址。

```powershell
$base = 'http://localhost:3000'
Invoke-RestMethod "$base/api/todos"
curl.exe -i -X POST "$base/api/todos" -H 'Content-Type: application/json' --data '{"title":"   "}'
```

若当前 PowerShell 没有把 JSON 内的引号原样传给 `curl.exe`，可用下面的等价写法。`Invoke-RestMethod` 遇到 `400` 会作为终端错误显示，这是预期结果。

```powershell
$body = @{ title = '   ' } | ConvertTo-Json -Compress
Invoke-RestMethod -Method Post -Uri "$base/api/todos" -ContentType 'application/json' -Body $body
```

回到 [`POST` 路由](../src/app/api/todos/route.ts#L49-L74) 对照：`400` 的正文应该是 `{"error":"请先写下要做什么。"}`；如果看到「请求正文必须是合法的 JSON」，走的是 **JSON 解析失败**分支，还没进入标题校验。两者状态码相同，但出错位置不同。

### 练习 3：做一个不碰数据库的小改动（可选）

在自己的练习分支，让页面默认显示「未完成」。先在 [`TodoApp`](../src/features/todos/TodoApp.tsx#L74-L80) 找到初始 `filter`，试着只改这一处。然后验证：刷新后默认只显示未完成；切换「全部」仍能看到所有项；新增成功后仍切回「全部」（因为 [`handleCreate`](../src/features/todos/TodoApp.tsx#L106-L114) 是另一个决策点）。最后运行 `npm run typecheck`。这个练习的重点是区分「初始值」和「事件后的状态」，不是修改产品默认行为。

### 出现问题时去哪里看？

| 现象 | 优先看哪里 |
| --- | --- |
| 点击后 Network 没有 POST | 先看按钮是否可用、表单是否通过 [`handleSubmit`](../src/features/todos/TodoComposer.tsx#L29-L44) 的校验。切换筛选没有请求则是预期行为。 |
| HTTP `400` / `404` | `400` 看请求结构、标题、状态字段、id；`404` 先核对 URL，如果命中了单条路由，再看该合法 id 是否确实存在。打开 Network 的 Response 看具体文案。 |
| HTTP `500` 或首页显示「暂时读不到待办」 | 看 `npm run dev` 的终端，再查 PostgreSQL 服务、连接配置和表是否存在。首页渲染失败走 [`error.tsx`](../src/app/error.tsx#L35-L64)；API 报错则由对应 Route Handler 返回 `{ error }`。 |
| 想看变量，而不只是看源代码 | 浏览器断点放到 `handleSubmit` / `handleCreate` / `createTodoRequest`；要调试 `POST` 或仓储则附加到 Node.js 开发进程，或者先读开发终端日志。 |

## 6. 学习顺序：先补当前代码用得上的知识

| 阶段 | 学到什么就够用 | 用当前项目验收 |
| --- | --- | --- |
| 第 1 次：30 分钟 | `import/export`、数组和对象、`async/await`、HTTP 的方法、状态码和 JSON。 | 能解释刷新首页和添加待办为什么走两条不同的路径。 |
| 第 2 次：45 分钟 | Node.js 的 `process`、ES Modules、文件读取、环境变量；SQL 的 `SELECT` / `INSERT` / `UPDATE` / `DELETE`、参数绑定。 | 能说出连接配置从哪里来、为什么 `INSERT` 用 `RETURNING`、脚本和 Web 应用为什么分别用 `Client` / `Pool`。 |
| 第 3 次：45 分钟 | React 的 props、事件、`useState`；Next.js 的服务端/客户端边界、文件路由；TypeScript 的 `unknown`、可选字段和类型收窄。 | 能独立追完 `PATCH`，解释修改标题时为什么不需要传 `completed`，以及为什么类型定义不能代替服务器校验。 |

第一遍可以先略过 CSS、SVG、字体、`layout.tsx` 的页面外壳、安装脚本里的密码输入细节，以及 Express、ORM 和部署。若目标是**更扎实地学 Node.js 本身**，读懂本项目后再补事件循环、`node:http`、`node:fs/promises`、流和 `node:test`；可以在独立练习目录用 `node:http` 写一个返回固定 JSON 的 `GET /health`，对比 Next.js 帮你接管了哪些路由和响应工作。不必改造当前项目来学这些基础。

**参考入口：**[Node.js 官方入门](https://nodejs.org/en/learn/getting-started/introduction-to-nodejs) · [TypeScript：类型收窄](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) · [React：State](https://react.dev/learn/state-a-components-memory) · 安装依赖后查看当前版本附带的 [Next.js：Server and Client Components](../node_modules/next/dist/docs/app/getting-started/server-and-client-components.md) 和 [Route Handlers](../node_modules/next/dist/docs/app/getting-started/route-handlers.md)。想了解为什么这样取舍，再看 [项目决策记录](../DECISIONS.md) 的 D-001、D-006、D-007。
