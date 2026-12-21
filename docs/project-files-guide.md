# 项目文件导览：每个文件是什么、干什么用

> 面向第一次打开这个项目的人。看完这份文档，你会知道根目录里那些 `ts`、`mjs`、`.env.*` 和一堆配置文件分别是什么，哪些可以改、哪些是自动生成的、哪些绝对不能外传。
>
> 第 3 节专门解释 npm、Next.js、ESLint 这些工具名，不写前端也能看懂；第 3.6 节有给 Android 开发者的类比，第 3.7 节解释 JSX。
>
> 想了解怎么运行、功能有哪些，看 [README](../README.md)；全部学习文档的分工和进阶清单见 [学习文档总目录](./README.md)；想打断点调试，看第 7 节。

这个项目是 **TypeScript + React 19 + Next.js 16 + PostgreSQL** 的单机待办应用，没有单独的 Express 后端，也没有 ORM 或 UI 框架。

## 1. 先看全局：根目录一览

```text
todo_list_demo/
├─ src/                      应用源码（页面、接口、业务逻辑、样式）
├─ db/schema.sql             数据库表结构（建表、约束、索引）
├─ scripts/db.mjs            数据库初始化 / 更新表结构的 Node 脚本
├─ docs/                     学习文档和截图
├─ node_modules/             npm install 装出来的第三方依赖（自动生成，不手改）
├─ .next/                    next dev / next build 的产物（自动生成，不手改）
│
├─ package.json              npm 项目清单：命令、依赖、Node 版本要求
├─ package-lock.json         npm 锁文件：把依赖版本精确钉死
├─ tsconfig.json             TypeScript 编译器配置
├─ next.config.ts            Next.js 配置
├─ eslint.config.mjs         ESLint 代码检查配置
├─ next-env.d.ts             Next.js 自动生成的类型声明（不手改）
├─ tsconfig.tsbuildinfo      TypeScript 增量编译缓存（自动生成，可删）
├─ .env.example              环境变量模板（占位符，可提交）
├─ .env.local                本机真实连接串，含密码（不提交、不外传）
├─ .gitignore                Git 忽略清单
├─ README.md                 项目说明书：功能、运行步骤、接口
├─ DECISIONS.md              需求未写明时做的业务取舍记录
└─ AGENTS.md                 给 AI 编程助手的项目规则，应用运行不读它
```

两个"看起来像配置、其实不是配置"的目录：

| 路径 | 是什么 | 能删吗 |
| --- | --- | --- |
| `node_modules/` | `npm install` 下载的第三方包（Next.js、React、pg、ESLint 等），体量最大，不是项目源码 | 能，删后重新 `npm install`；不要手改里面任何文件 |
| `.next/` | `next dev` 或 `next build` 生成的编译结果、缓存和类型文件 | 能，删后重新 `npm run dev` 或 `npm run build` 会再生成；不要手改 |

## 2. 按后缀认识项目里的文件

| 后缀 | 全称 / 含义 | 在本项目里做什么 | 例子 |
| --- | --- | --- | --- |
| `.ts` | TypeScript 源码（不含 JSX） | 类型、校验、SQL 访问、API 路由、配置 | `src/features/todos/todoRepository.ts`、`src/app/api/todos/route.ts`、`next.config.ts` |
| `.tsx` | TypeScript + JSX | React 组件，把界面写成类似 HTML 的 JSX | `src/app/page.tsx`、`src/features/todos/TodoApp.tsx` |
| `.d.ts` | TypeScript 类型声明，只描述类型、不产生运行时代码 | Next.js 自动生成的全局类型入口 | `next-env.d.ts` |
| `.mjs` | JavaScript，强制按 ES Module 加载 | 两个用 Node 直接运行/加载的脚本和配置 | `scripts/db.mjs`、`eslint.config.mjs` |
| `.json` | JSON 数据 / 配置 | npm 清单、锁文件、TypeScript 配置 | `package.json`、`package-lock.json`、`tsconfig.json` |
| `.tsbuildinfo` | TypeScript 增量编译缓存（内容也是 JSON） | 让 `tsc` 下次只检查改过的文件 | `tsconfig.tsbuildinfo` |
| `.sql` | SQL 语句 | 真正的建表脚本，会被 `db:setup` / `db:migrate` 执行 | `db/schema.sql` |
| `.css` | 样式表 | 整个界面的样式和响应式规则 | `src/app/globals.css` |
| `.svg` | 矢量图 | 浏览器标签页图标 | `src/app/icon.svg` |
| `.md` | Markdown 文档 | 说明、学习指南、决策记录 | `README.md`、`docs/*.md` |
| `.png` | 位图图片 | README 里的界面截图 | `docs/screenshot.png` |
| 无后缀 / 点开头 | 约定俗成的配置文件名 | Git 忽略规则、环境变量、环境变量模板 | `.gitignore`、`.env.local`、`.env.example` |

### 2.1 `.ts` 和 `.tsx`：项目里最多的文件

- **TypeScript 不是新语言，是"JavaScript + 类型检查"**。`: string`、`type Todo = ...` 这些类型在运行前会被擦掉，浏览器和 Node 最终执行的是 JavaScript；Next.js 负责转译。
- `.ts` 放逻辑：类型定义、校验函数、数据库查询、API 处理函数。
- `.tsx` 在 TypeScript 基础上多了 JSX 语法，用来写 React 组件（界面）。**只要文件里写了 `<div>` 这类 JSX，在 TypeScript 项目里后缀就必须是 `.tsx`**。
- **JSX 是写在 JavaScript/TypeScript 里的一种描述界面的语法扩展**：看起来像 HTML，但可以像 JS 一样用 `{}` 嵌变量和表达式。它不是 HTML 字符串，也不是模板引擎；Next.js 会在编译时把它转成 React 的 JavaScript 函数调用。详见 3.7 节。
- 类型错误不会让页面"跑不起来"那么直观，但 `npm run typecheck` 会报出来；编辑器里也会实时红线提示。

项目里所有 `.ts` / `.tsx` 文件按角色分：

| 文件 | 角色 |
| --- | --- |
| `src/app/layout.tsx` | 根布局：`<html lang="zh-CN">`、全局样式、页面标题等 metadata |
| `src/app/page.tsx` | 首页（服务器组件）：每次请求直接查数据库，把待办作为初始数据交给客户端组件 |
| `src/app/error.tsx` | 错误边界页：数据库读不到时显示中文错误和「再试一次」 |
| `src/app/api/todos/route.ts` | HTTP 接口：`GET /api/todos`（列表）、`POST /api/todos`（新增） |
| `src/app/api/todos/[id]/route.ts` | HTTP 接口：`PATCH /api/todos/:id`（改标题/完成状态）、`DELETE /api/todos/:id`（删除） |
| `src/features/todos/TodoApp.tsx` | 客户端"总管"：列表状态、筛选、正在保存的条目 |
| `src/features/todos/TodoComposer.tsx` | 新增待办的输入框和提交按钮 |
| `src/features/todos/TodoItem.tsx` | 单条待办：勾选、编辑标题、确认删除 |
| `src/features/todos/todoApi.ts` | 浏览器端 `fetch` 封装和中文网络错误提示 |
| `src/features/todos/todoRepository.ts` | 服务器端 SQL（参数化查询），读写 `todos` 表 |
| `src/features/todos/validation.ts` | 标题与请求体校验、id 解析（前端和服务端共用同一套规则） |
| `src/features/todos/selectors.ts` | 纯函数：按「全部 / 未完成 / 已完成」筛选和计数 |
| `src/features/todos/types.ts` | 共享 TypeScript 类型：`Todo`、`TodoFilter`、各种响应体 |
| `src/features/todos/icons.tsx` | 内联 SVG 图标组件（项目没用图标库） |
| `src/lib/db.ts` | PostgreSQL 连接池单例，读 `process.env.DATABASE_URL` |
| `next.config.ts` | Next.js 配置（见 2.4） |
| `next-env.d.ts` | 自动生成的类型声明（见 2.4） |

> 文件名 `page.tsx`、`layout.tsx`、`error.tsx`、`route.ts`、`[id]` 不是随便起的：**Next.js 按文件名约定把它们变成页面、布局、错误页和接口**。`[id]` 是动态路由占位符，不是真的叫 `[id]` 的目录。

### 2.2 `.mjs`：项目里只有两个，但身份不同

`.mjs` = JavaScript 的 ES Module 格式，关键词是 `import` / `export`，用 Node.js 可以直接运行，不需要 TypeScript 编译。项目里两个：

| 文件 | 身份 | 谁读它 / 怎么运行 |
| --- | --- | --- |
| `scripts/db.mjs` | 真正会被执行的 Node.js 命令行脚本 | `npm run db:setup` → `node scripts/db.mjs setup`；`npm run db:migrate` → `node scripts/db.mjs migrate` |
| `eslint.config.mjs` | ESLint 的配置（Flat Config） | `npm run lint` 时由 ESLint 加载，不参与网页运行 |

**为什么是 `.mjs` 而不是 `.js`？** `package.json` 里没有 `"type": "module"`，所以普通的 `.js` 会按 CommonJS 规则加载（`require`）；`.mjs` 明确告诉 Node"这个文件按 ES Module 加载"，于是可以直接写 `import` / `export`，并由 Node 直接执行。

`scripts/db.mjs` 做三件事（约 400 行，是整个项目的数据库准备入口）：

1. `setup`：用 PostgreSQL 管理员账号创建应用账号 `todo_app`、数据库 `todo_app`；
2. 随机生成应用密码，写入 `.env.local` 的 `DATABASE_URL`（管理员密码只留在内存中，不落盘）；
3. 执行 `db/schema.sql` 建表建索引。`migrate` 则读取已有的 `DATABASE_URL` 重新执行表结构，不删数据。

它和网页应用是**两个独立的运行入口**：网页由 Next.js 提供，它只提供 `package.json` 里的 `db:setup` / `db:migrate` 两个 npm 命令。

### 2.3 `.env` 家族：`.env.simple` 并不存在

项目根目录里和 `.env` 有关的只有两个文件，没有 `.env.simple`——你说的多半是 **`.env.example`**：

| 文件 | 是什么 | 有没有真实密码 | 要不要提交到 Git | 能不能手改 |
| --- | --- | --- | --- | --- |
| `.env.example` | **模板 / 示例**，只有占位符 | 没有，`DATABASE_URL` 里是"在这里换成你的密码" | 要，给新人看格式 | 可以改说明；但别把真实密码写进去 |
| `.env.local` | **本机实际配置**，`npm run db:setup` 首次初始化时自动生成 | 有，应用账号 `todo_app` 的随机密码 + 连接地址 | **绝对不要**，已被 `.gitignore` 忽略 | 一般不用手改；忘记密码时删掉它再重跑 `db:setup` 会生成新的 |

补充说明：

- `.env.local` 里目前只有一行 `DATABASE_URL=postgresql://todo_app:<随机密码>@127.0.0.1:5432/todo_app`。**本文和任何文档都不要抄出密码原文**。如果它被发给了别人或提交进了仓库，删掉 `.env.local` 后重新运行 `npm run db:setup` 会换一个新密码（已有待办数据保留）。
- 注意：只要 `.env.local` 里已有能连上的 `DATABASE_URL`，`npm run db:setup` 就只会检查连接并重跑表结构（和 `db:migrate` 一样），**不会**重新生成密码；要换密码必须先删掉 `.env.local`（或清掉对应的 `DATABASE_URL` 环境变量）。
- Next.js 启动时会自动把 `.env.local` 加载进 `process.env`；`src/lib/db.ts` 就是通过 `process.env.DATABASE_URL` 拿到连接串的。
- `scripts/db.mjs` 也会读取它：脚本用 Node 20.12+ 的 `process.loadEnvFile(".env.local")` 加载，不会覆盖你手动设置的终端环境变量。
- 还存在一组**只给 `db:setup` 用**的运行环境变量，通常临时写在终端里而不是存进 `.env.local`：`PGHOST` / `PGPORT`（默认 `localhost` / `5432`）、`PGADMIN_USER` / `PGADMIN_DATABASE`（默认 `postgres`）、`PGPASSWORD`（管理员密码，设置后不再交互询问）、`TODO_DB_USER` / `TODO_DB_NAME`（自定义应用账号/库名）。完整说明见 [README 的「环境变量」](../README.md#环境变量)。
- `.gitignore` 里写的是 `.env*` 全部忽略，再用 `!.env.example` 单独放行模板，所以以后新增 `.env.production` 之类也不会误提交。

### 2.4 根目录那些"配置文件"逐个说

| 文件 | 是什么 | 谁在用 | 什么时候会改它 |
| --- | --- | --- | --- |
| `package.json` | **npm 项目清单**：项目名、`scripts`（npm 命令），以及运行依赖和开发依赖 | npm、Next.js、Node | 加命令（如 `typecheck`）、加/升级依赖、改 Node 最低版本（`engines.node: ">=20.12.0"`） |
| `package-lock.json` | **依赖锁文件**：把每个依赖及它依赖的依赖锁到精确版本和下载地址，保证换台机器装出一模一样的结果 | npm | **不要手改**；由 `npm install` 自动更新；新机器上建议 `npm ci` |
| `tsconfig.json` | **TypeScript 编译器配置** | `tsc`、编辑器、Next.js | 改路径别名、严格程度、编译目标时。关键项：`strict: true`、`noEmit: true`、`jsx: "react-jsx"`、`moduleResolution: "bundler"`、`incremental: true`，以及 `paths` 把 `@/*` 映射到 `./src/*` |
| `next.config.ts` | **Next.js 配置**（用 TypeScript 写，Next 会读） | Next.js CLI | 目前只有 `serverExternalPackages: ["pg"]`，意思是"`pg` 这个数据库驱动运行时直接从 node_modules 加载，不要打进打包产物" |
| `eslint.config.mjs` | **ESLint 配置**（Flat Config） | `npm run lint` | 加/改代码检查规则时。当前在 Next.js 官方的 `core-web-vitals` 与 `typescript` 规则之上，忽略 `.next/**`、`out/**`、`build/**`、`next-env.d.ts` |
| `next-env.d.ts` | Next.js **自动生成**的 TypeScript 声明：引入 Next 的全局类型，并引用 `.next/dev/types/` 下的路由类型 | TypeScript / 编辑器 | **不要改**；由 `next dev` / `next build` / `next typegen` 重新生成。被 `.gitignore` 忽略，是它被删了、重新跑一次开发服务器就能恢复的原因 |
| `tsconfig.tsbuildinfo` | `tsconfig.json` 里 `incremental: true` 产生的**增量编译缓存** | `tsc`（`npm run typecheck`） | **不要改**；随时可删，下次类型检查会自动重建。已被 `.gitignore` 的 `*.tsbuildinfo` 忽略 |
| `.gitignore` | 告诉 Git 哪些文件**不跟踪** | Git | 增加新的生成物/临时目录时。目前忽略 `node_modules`、`.next`、`out`、`build`、`coverage`、`.env*`（放行 `.env.example`）、`*.tsbuildinfo`、`next-env.d.ts` 等 |
| `.env.example` / `.env.local` | 环境变量模板 / 本机真实配置 | Next.js、`scripts/db.mjs` | 见 2.3 |
| `README.md` | 项目说明书：功能、首次运行、命令、接口、项目结构、排错 | 人 | 改了功能/命令/接口后同步更新 |
| `DECISIONS.md` | **业务决策日志**：需求没写明但会影响用户感受的取舍（如"新待办放最上面""失败不自动重试"），按业务问题和编号 D-001… 索引 | 人（改行为之前先查） | 需求或行为决策变化时 |
| `AGENTS.md` | 给 **AI 编程助手**的规则说明（文件头部的 Next.js agent 规则块由 `next dev` 自动写入） | AI 工具 | 应用本身**不读它**，运行项目不需要它 |
| `docs/*.md`、`docs/screenshot.png` | 学习指南、语法入门和 README 截图 | 人 | 写文档时 |

另外还有一份**会被真正执行**的 `.sql`：

- `db/schema.sql` 不是"配置"，而是数据库结构脚本：创建 `todos` 表（`id`、`title`、`completed`、`created_at`、`updated_at`）和索引 `todos_created_at_id_idx`，并带 `CHECK` 约束兜底标题长度。里面全部是 `CREATE ... IF NOT EXISTS`，重复执行不会删数据。由 `npm run db:setup` / `npm run db:migrate` 执行；只改这个文件**不会**自动作用到已有数据库，改完要跑一次 `npm run db:migrate`。

## 3. 非前端开发也会遇到的工具名：npm、Next.js、ESLint 等

这一节给不写前端、但要把项目跑起来或读一读服务端代码的人。先记住一句话：**它们不在同一层，不是互相替代的关系。**

### 3.1 一张表先对号入座

| 名字 | 一句话定义 | 在本项目里做什么 | 给后端开发的粗略类比 |
| --- | --- | --- | --- |
| Node.js | 浏览器之外运行 JavaScript 的运行时 | 执行 `scripts/db.mjs`；承载 Next.js 的服务器端代码 | 像 JVM / 运行时；不是 npm，也不等于 Next.js |
| npm | 随 Node.js 安装的 JavaScript 生态包管理器，同时也是命令执行器 | `npm install` 装依赖；`npm run dev` 启动项目命令 | 装包像 Maven / Gradle；分发的包不限于 Node.js 服务端代码；`scripts` 只是命令别名，不是完整构建系统 |
| Next.js | 建立在 React 之上的全栈 Web 框架，命令名是 `next` | 页面路由、接口路由、服务端渲染、开发服务器、生产构建 | 职责像「Web 框架 + 前端打包器」的组合；本项目用它代替单独的 Express 后端 |
| React | 用组件描述界面的 UI 库（本项目用的是网页端 React） | `.tsx` 里的组件、点击事件、列表和筛选状态；配合 `react-dom` 渲染浏览器界面 | 可先类比 Compose 的 UI 层：声明式、状态驱动；但只管界面怎么随状态变化，不管数据库和 HTTP 路由；不是移动端的 React Native |
| TypeScript / `tsc` | 带静态类型的 JavaScript / 它的编译器命令 | `.ts`、`.tsx` 源码；`npm run typecheck` 里的类型检查 | 类型系统可类比 Kotlin；类型在运行时会被擦掉，`tsc --noEmit` 只检查、不产出 JS |
| ESLint | JavaScript / TypeScript 的静态检查器（linter） | `npm run lint` 按规则检查源码 | 更像 ktlint / detekt，不是编译器、测试框架或打包器 |
| `pg` / PostgreSQL | Node.js 的 PostgreSQL 驱动 / 独立运行的数据库服务 | `pg` 是 npm 依赖；PostgreSQL 真正保存 `todos` 表 | `pg` 像 JDBC 驱动；PostgreSQL 才是数据库本身 |

把最常用的启动命令拆开，就是下面这条链：

```text
npm run dev
  └─ npm 查 package.json 的 scripts.dev，实际执行：next dev
       └─ next 在 Node.js 上启动开发服务器，加载 src/app 下的页面和接口
            ├─ 页面由 React 组件渲染（.tsx）
            └─ 接口通过 pg 把 SQL 发给 PostgreSQL
ESLint 不在这条链上：只有 npm run lint 才会运行它。
```

### 3.2 npm：装依赖 + 跑命令

npm 主要做两件事：**按清单把第三方包安装到本地**，以及**执行 `package.json` 里声明好的脚本**。它自己不是编程语言，也不是后端服务。

**npm 不是只能给 Node.js 服务端做包管理。** 更准确地说，它是 JavaScript/TypeScript 生态的包管理器，命令行工具本身随 Node.js 安装、在 Node.js 上运行；它分发的包可以是浏览器里运行的界面库（如本项目的 `react`、`react-dom`），可以只在开发机上运行的命令行工具或类型声明（如 `eslint`、`typescript`），也可以是由 Next.js 统一编译打包的应用框架。它不能代替 Maven / Gradle / pip 去管理 Java、Python 等语言的库；个别 npm 包里可能附带编译好的原生二进制，那也只是供 JavaScript 工具链调用，不代表 npm 是通用的跨语言包管理器。

| 名字 | 谁生成 | 怎么理解 | 能不能手改 |
| --- | --- | --- | --- |
| `package.json` | 人写 | 项目清单：依赖哪些包、版本范围、`scripts` 命令、Node 最低版本 | 加命令、加依赖、改版本时改它 |
| `package-lock.json` | npm | 锁文件：记录上次实际解析到的精确版本和下载来源，保证换台机器装出一致结果 | **不要手改**；提交到 Git |
| `node_modules/` | npm | 下载并解压后的依赖本体，也包括 `next`、`eslint` 这些命令的可执行文件 | **不要手改**；不提交；删了可以重装 |

- `package.json` 里，`dependencies` 是项目用的库（`next`、`react`、`react-dom`、`pg`）；`devDependencies` 是开发和构建阶段用的工具（`eslint`、`eslint-config-next`、`typescript`、`@types/*` 类型声明）。正常执行 `npm install` 时两类都会装上。
- `npm install`（后面不跟包名）表示「按清单把缺的依赖装上」。`npm ci` 用于干净环境：严格按照锁文件装，要求锁文件和 `package.json` 对得上。项目已经装好依赖时，直接 `npm run dev` 即可，不需要每次先 install。
- `npm run <名字>` 会去 `package.json` 的 `scripts` 里找同名命令。例如 `"dev": "next dev"` 意味着 `npm run dev` 实际是在运行 `next dev`。npm 会把 `node_modules/.bin` 加到 PATH 里，所以**本机不需要全局安装 `next`**。
- `npm run` 不带名字会列出所有可用脚本。要把参数传给底层命令，用 `--` 分隔：`npm run dev -- -p 3001` 等于 `next dev -p 3001`。
- 平时说的 npm 也可能指公共包仓库 npm Registry；本文命令里的 npm 指命令行工具。npm 随 Node.js 一起安装，可分别用 `node -v`、`npm -v` 查看两个版本。
- 教程里还会见到 `npx`（npm 附带的包命令执行器），本项目没有用它。`npx next dev` 和这里的 `npm run dev` 最终调用的都是同一个 `next`；不要把 `npx` 当成另一种语言或框架。

### 3.3 Next.js：页面和接口都放在一个项目里

Next.js（常简称 Next，命令行里写作 `next`）是**运行在 Node.js 上的全栈 Web 框架**，不是新语言，也不是 Node.js 的替代品。它在 React 的界面能力之外，还负责路由、服务端渲染、开发服务器和生产构建。

在本项目里，它同时承担了通常所说的「前端」和「后端」：

| 位置 | 运行在哪里 | 干什么 |
| --- | --- | --- |
| `src/app/page.tsx` | 服务器（服务器组件） | 打开首页时直接调用 `listTodos()` 查数据库，把初始待办交给客户端组件；这段代码不会发到浏览器 |
| `src/features/todos/TodoApp.tsx` 等 | 浏览器（`"use client"` 客户端组件） | 处理输入、勾选、编辑、删除等交互，再通过 `fetch` 请求接口 |
| `src/app/api/todos/route.ts` | 服务器（Route Handler） | 同一个文件里导出的 `GET` / `POST` 就是 `GET /api/todos`、`POST /api/todos` 的处理函数 |
| `src/app/api/todos/[id]/route.ts` | 服务器（Route Handler） | 对应 `PATCH` / `DELETE /api/todos/:id`，`[id]` 是路径参数 |

所以本项目不需要再开一个 Express 后端：页面和 API 由同一条 `next dev`（或生产环境的 `next start`）提供。**「服务端组件在服务器上跑」不代表整个 Next.js 是后端框架**，它是前后端一体的框架；也不代表所有代码都在浏览器里，数据库密码和 SQL 只留在服务端。

几个 `next` 命令的分工（对应 `package.json` 的 scripts）：

| 命令 | 做什么 |
| --- | --- |
| `next dev` | 启动开发服务器，改源码后自动重新编译、刷新页面（热更新）；只用于开发 |
| `next build` | 生成优化后的生产版本，产物在 `.next/`；不是常驻服务 |
| `next start` | 用已有的构建产物启动生产服务器；执行前需要先 `next build` |
| `next typegen` | 只生成 Next 的路由类型，不做完整构建；本项目把它放在 `typecheck` 的第一步 |

补充：本项目用的 Next.js 16 已移除 `next lint`，`next build` 也不再自动执行 ESLint，所以 `lint` 脚本直接调用 `eslint`。终端里如果出现 `Turbopack`，它是 Next.js 16 默认使用的打包器（底层用 SWC 转译 TypeScript 和 JSX），不是另一个需要单独启动的服务。

### 3.4 ESLint：只检查代码，不运行代码

ESLint 是一个**静态检查器**：它读取源码、按规则报告可疑写法和不符合约定的写法，例如 React Hook 的使用问题、可疑的组件写法等。它**不会**启动页面、访问数据库或点击界面，也不能证明业务功能正确。

- `eslint.config.mjs` 是本项目的规则入口，采用新的 Flat Config 格式；里面引用了 Next.js 提供的两套规则 `eslint-config-next/core-web-vitals` 和 `eslint-config-next/typescript`，并忽略 `.next/**`、`out/**`、`build/**`、`next-env.d.ts` 这些生成物。
- `eslint` 是检查引擎；`eslint-config-next` 只是别人写好的一组规则包。`eslint.config.mjs` 才是本项目决定启用哪些规则的地方。
- `npm run lint` 实际执行 `eslint`。**ESLint 报错不等于页面起不来，ESLint 全过也不等于程序没 bug**：类型问题归 TypeScript（`npm run typecheck`），编译和打包归 `next build`，功能是否正确还得实际运行验证。
- 网上旧教程常见的 `.eslintrc.*` 文件写法、`next lint` 命令，本项目都不使用：这里用的是 `eslint.config.mjs`，并且直接调用 ESLint CLI。

### 3.5 其余几个名字，再各说一句

- **Node.js**：让 JavaScript 能在浏览器外运行。`scripts/db.mjs` 只依赖 Node.js 和 `pg`，不经过 Next.js、React、ESLint；只想读数据库脚本，不需要先学前端的任何东西。项目的 Node 最低版本写在 `package.json` 的 `engines.node`（`>=20.12.0`）。
- **TypeScript 和 `tsc`**：`.ts` / `.tsx` 最终会被 Next.js 转成 JavaScript 再运行，类型注解本身不会执行。`tsc` 来自 `typescript` 包，`npm run typecheck` 里的 `tsc --noEmit` 只做类型检查、不生成文件；前面的 `next typegen` 负责先补上 Next 路由的类型。`@types/node`、`@types/pg`、`@types/react` 等只是类型声明包，不是新功能或运行时库。
- **React**：这里的 React 是**网页端**的界面库，配合 `react-dom` 把组件渲染成浏览器里的页面，不是移动端的 React Native。React Native 是另一个用 React 的组件化思路写 iOS / Android 原生界面的框架，项目没有安装也没有使用它。React 是界面库，Next.js 是使用 React 的 Web 框架，两者也不是一回事：`useState` 这类客户端状态、组件和事件处理属于 React 的职责；路由、服务端渲染、构建和 API 端点属于 Next.js 的职责。
- **`pg` 和 PostgreSQL**：`pg` 是 npm 装的 JavaScript 驱动库，用来从 Node.js 连接数据库；PostgreSQL 是单独安装、单独运行的数据库服务。`npm run dev` **不会**顺便启动 PostgreSQL；数据库服务要先运行，连接地址从 `.env.local` 的 `DATABASE_URL` 读取。
- **Express**：另一个常听说的 Node.js Web 框架，本项目没有用它作后端；Next.js 的 Route Handler 已经承担了这里需要的 HTTP 接口。

### 3.6 给 Android 开发者的对照：React 和 Next.js 为什么都要有

一句话：**React 负责「界面按状态长什么样」，Next.js 负责「这个界面怎么变成一个能通过 URL 访问、能在服务器上查数据、还能提供 API 的完整 Web 应用」。** Next.js 内部就在用 React，两者不是二选一；React 也不是只有 Next.js 能用。

| 你熟悉的 Android 概念 | 本项目里相近的东西 | 可以这样理解 | 不能直接画等号 |
| --- | --- | --- | --- |
| Jetpack Compose 的 UI 层 | React + `react-dom`，`TodoApp.tsx` 里的组件、`useState`、点击事件 | 用组件声明界面；状态变了，界面跟着更新 | Compose 是 Android 原生 UI 工具包；React 是跨平台 UI 库，要配渲染器：网页用 `react-dom`，移动端才是 React Native（本项目没用） |
| Activity / Fragment + Jetpack Navigation 的页面组织 | Next.js 的 App Router：`src/app/page.tsx` 对应 `/`，文件夹和 `layout.tsx` 决定 URL 与页面结构 | 知道「哪段代码是哪个页面的入口」 | Web 用 URL 定位页面，没有 Android 的返回栈和 Activity 生命周期；`page.tsx` 是服务器组件，代码不会下发到浏览器 |
| Gradle / AGP 加 Android Studio 的运行按钮 | `next dev`、`next build`、`next start` 和 Turbopack | `dev` 是带热更新的开发运行；`build` 像打正式包；`start` 用构建产物启动服务 | Next.js 本身是 Web 框架，不只是构建工具；`next start` 是在服务器上常驻处理请求，不是安装并启动 APK |
| Ktor / Spring 的 Controller | `src/app/api/todos/route.ts` 里的 `GET` / `POST`；`[id]/route.ts` 里的 `PATCH` / `DELETE` | 导出哪个函数，就处理对应 HTTP 方法和 URL 的请求 | 这些接口和页面在同一个 Next.js 项目里，不需要另开一个服务；它们是同一个 Node.js 服务端里的代码 |
| Retrofit 这个「调用后端的客户端层」 | `src/features/todos/todoApi.ts` 里的 `fetch` 请求封装 | 把 URL、HTTP 方法、错误处理和返回类型集中收在一处 | Retrofit 是 JVM 上的客户端库；这里 `fetch` 跑在浏览器。Route Handler 是**服务端接口**，方向正好相反 |
| JDBC 驱动 | `pg` 这个 npm 包 | 都是「程序连数据库」的驱动 | `pg` 运行在 Node.js 里，是异步 API；PostgreSQL 仍是独立运行的数据库服务 |

**为什么不能只用 React？** React 本身提供的是界面能力：组件、JSX、props/state、事件处理和状态变化后的界面更新。一个真正能用的 Web 应用还需要：URL 路由、首屏 HTML 怎么来、服务器上怎么查数据、HTTP 接口放哪里、源码怎么编译打包、开发时谁来启动服务。这些 React 不负责，要另找工具组合（例如 React + Vite + React Router + Express）。Next.js 把这类职责打包成了一个框架，本项目选了它，于是页面、接口、开发和构建都在一个项目里。这和「Compose 只画 UI，但一个 App 还需要导航、网络和构建」有点像，只是 Next.js 覆盖的职责更多，并不是 Android 里某一个类的等价物。

在本项目里，Next.js 主要补了四类事情：

1. **路由**：根据 `src/app/` 的目录和文件名，把 `/`、`/api/todos` 等地址分给对应文件。
2. **服务器组件**：`src/app/page.tsx` 默认在服务器上运行，可以直接调 `listTodos()` 查库，再把数据交给客户端组件；数据库密码和 SQL 不会发到浏览器。
3. **服务端接口**：`src/app/api/todos/route.ts` 等文件提供 HTTP 接口，所以没有单独的 Express 后端。
4. **构建与运行**：`next dev` 提供开发服务器和热更新，`next build` 产出优化后的文件，Turbopack 负责编译打包。

拿「打开待办页」走一遍：

```text
浏览器访问 http://localhost:3000/
  └─ Next.js 按 App Router 找到 src/app/page.tsx，在服务器上执行它
       └─ 它调用 listTodos() → pg → PostgreSQL，拿到初始待办
            └─ 页面的首屏 HTML 返回到浏览器
                 └─ 浏览器加载 TodoApp.tsx 对应的客户端代码并接管交互
                      └─ 点击、输入由 React 的状态和事件处理负责
                           └─ 要写库时 fetch("/api/todos")
                                └─ Next.js 把请求交给 route.ts 里的 POST
                                     └─ 在服务器上执行 pg 查询，返回 JSON
```

最后提醒，类比是为了入门，别把 Android 的生命周期和线程模型照搬过来：

- 服务器组件、Route Handler 运行在**服务器上的 Node.js 进程**里，不是用户手机上的后台线程，也不是 Android 的 `Service`。
- React 的 `useState` 只借「状态驱动界面」这个思路对比 Compose 状态；它不是 `ViewModel`，浏览器刷新后这些临时状态会丢，真正要保留的数据由 PostgreSQL 保存。
- `next dev` 的「开发服务器 + 热更新」只是运行方式像 Android Studio 的运行按钮；网页不是 APK，Next.js 也不是 Android SDK。

### 3.7 JSX：把界面写成类似 HTML 的表达式

**JSX 是 JavaScript 的语法扩展**（名字来自 JavaScript XML），让开发者用类似 HTML 的写法描述界面。它不是 HTML、不是字符串模板，也不是独立语言；React 用 JSX 的返回值（React 元素）描述「此时界面应该是什么样」。本项目用 TypeScript，带 JSX 的文件后缀是 `.tsx`；只用 JavaScript 的 React 项目里常见 `.jsx`。

下面这段就来自本项目的筛选按钮：

```tsx
<button
  type="button"
  className={`filter-button${isActive ? " is-active" : ""}`}
  aria-pressed={isActive}
  onClick={() => setFilter(option.value)}
>
  {option.label}
  <span className="filter-count">{counts[option.value]}</span>
</button>
```

`button`、`span` 是界面元素的标签；`className`、`aria-pressed`、`onClick` 是写在元素上的属性；`{}` 里可以放 JS 表达式，例如变量、三元运算、模板字符串或事件处理函数。点击按钮时，`onClick` 里的函数会让筛选状态发生变化，React 再根据新状态算出界面，更新浏览器里的 DOM。

**它最终会变成普通的 JavaScript。** 例如你写：

```tsx
const view = <button className="save">保存</button>;
```

编译器（Next.js 的 Turbopack）会把它近似转成：

```js
const view = jsx("button", { className: "save", children: "保存" });
```

这里的 `jsx` 是 React 提供的运行时函数。浏览器不会直接执行 JSX 语法；`.tsx` 能变成浏览器认识的 JS，是构建工具做的工作。JSX 是对函数调用的语法糖，不是神秘的新运行环境。

写 JSX 时最常见的几条规则：

- **它像 HTML，但不等于 HTML**：CSS 类名写成 `className`，点击事件写成 `onClick`；标签必须闭合（`<img />`）；内联样式传对象（`style={{ width: 120 }}`）。`aria-*`、`data-*` 这类属性仍按原名写。
- **`{}` 里只能是表达式，不能直接写 `if` / `for` 语句**。条件渲染常用三元表达式 `condition ? <A /> : <B />` 或 `condition && <A />`；列表用 `items.map((item) => <li key={item.id}>{item.title}</li>)`，`key` 帮助 React 分辨列表里的每一项。
- **自定义组件和 HTML 标签区分大小写**：小写 `<div>` 是浏览器标签；大写 `<TodoItem />` 是 React 组件，会调用那个函数并拿到它返回的 JSX。
- **一个组件返回的 JSX 通常要有一个根节点**：要么外面包一层 `<div>`，要么用不会产生真实 DOM 的空标签 `<>...</>` 包起来（叫 Fragment）。

和 Android 对照：语法上它像 XML 布局，但逻辑和数据直接写在同一个表达式里，不需要 `findViewById`；用起来更接近 **Jetpack Compose 的声明式 UI**——都是「给什么状态，就描述对应界面」。不过 JSX 本身只是写法（语法糖），不提供导航、数据请求、状态管理或构建；这些分别由 React 和 Next.js 等负责。React 也并不强制用 JSX，直接调用 `jsx()` / `React.createElement()` 也能写界面，但这个项目统一使用 JSX。

## 4. 想改点什么，该打开哪个文件？

| 我想…… | 先看这个文件 | 相关命令 |
| --- | --- | --- |
| 启动网页开发服务器 | `package.json` 的 `scripts.dev` | `npm run dev` |
| 改待办界面 / 交互 | `src/features/todos/*.tsx`、`src/app/page.tsx` | 保存后热更新 |
| 改界面样式 | `src/app/globals.css` | — |
| 改接口路径或请求方法 | `src/app/api/todos/route.ts`、`src/app/api/todos/[id]/route.ts` | — |
| 改数据库表结构 | `db/schema.sql` | 改完 `npm run db:migrate`（或重新 `db:setup`） |
| 改数据库连接 | `.env.local`（推荐删掉它，让 `db:setup` 重新生成） | 重新 `npm run db:setup` |
| 改 `@/xxx` 路径别名 / TS 严格度 | `tsconfig.json` | `npm run typecheck` |
| 改 Next.js 打包行为 | `next.config.ts` | 重启 `npm run dev` |
| 加 / 改 ESLint 规则 | `eslint.config.mjs` | `npm run lint` |
| 加一个 npm 命令或依赖 | `package.json` | 改依赖后 `npm install` |
| 改业务规则 / 失败时怎么提示 | 先查 `DECISIONS.md` | 对应代码位置在每条决策末尾 |

`package.json` 里现有的命令（`npm run <name>`）：

| 命令 | 实际执行 | 作用 |
| --- | --- | --- |
| `dev` | `next dev` | 开发服务器（默认 `http://localhost:3000`） |
| `build` | `next build` | 生成生产版本到 `.next/` |
| `start` | `next start` | 运行已经 build 好的生产版本 |
| `lint` | `eslint` | 按 `eslint.config.mjs` 检查代码 |
| `typecheck` | `next typegen && tsc --noEmit` | 生成 Next 路由类型并做 TypeScript 类型检查 |
| `db:setup` | `node scripts/db.mjs setup` | 首次初始化：建账号/库、写 `.env.local`、建表；已有可用 `DATABASE_URL` 时只检查连接并重跑表结构 |
| `db:migrate` | `node scripts/db.mjs migrate` | 用已有的 `DATABASE_URL` 重新执行 `db/schema.sql`，不删数据 |

想单独看数据库脚本的用法：`node scripts/db.mjs --help`。

## 5. 容易混淆的几个点（速查）

| 问题 | 答案 |
| --- | --- |
| `.ts` 和 `.tsx` 的区别？ | 都是 TypeScript；文件里写了 JSX（React 界面标签）就必须用 `.tsx`，纯逻辑用 `.ts`。 |
| JSX 是什么？是 HTML 吗？ | 不是 HTML。JSX 是 JavaScript 的语法扩展，用类似 HTML 的写法描述 React 界面，可以用 `{}` 嵌入 JS 表达式；文件由 Next.js 编译成 React 的 JS 函数调用后才运行。详见第 3.7 节。 |
| 为什么是 `.mjs` 而不是 `.js`？ | `.mjs` 强制 ES Module（`import`/`export`），Node 可脱离 TypeScript 编译直接运行。项目没设 `"type": "module"`，普通 `.js` 会被当 CommonJS。 |
| npm 和 Node.js 是什么关系？ | Node.js 是 JavaScript 运行时；npm 是随它一起安装的包管理器和命令入口。`npm run dev` 不是一种编程语言，只是在用 npm 启动 `next dev`。 |
| npm 只能管理 Node.js 的包吗？ | 不是。npm 的命令行依赖 Node.js 运行，但它管理的是 JavaScript 生态的依赖，包括浏览器里运行的 `react`、开发时用的 `eslint` 和类型声明。它不能代替 Maven / Gradle / pip 管理 Java、Python 等语言的库。 |
| `next` 和 Next.js 是什么关系？ | 同一个东西的不同写法：Next.js 是框架名，`next` 是它安装到 `node_modules` 里的命令行名字，运行在 Node.js 上。 |
| Next.js 是不是只管前端？ | 不只是。这里的服务器组件和 HTTP 接口（Route Handler）也由 Next.js 提供，所以没有单独的 Express 后端服务。 |
| 这里的 React 是 React Native 吗？ | 不是。本项目用的是网页端 React + `react-dom`，由 Next.js 在浏览器和服务器上渲染 HTML；React Native 是另一个写移动端原生界面的框架，项目依赖里没有它。 |
| 有了 React，为什么还要 Next.js？ | React 是只管界面怎么随状态变化的库；URL 路由、服务器端查数据、HTTP 接口、打包和开发服务器由 Next.js 补齐，所以它不是 React 的替代品，而是在用 React。给 Android 开发者的对照见第 3.6 节。 |
| ESLint 报错会让页面起不来吗？ | ESLint 只做规则检查，不在启动链路上；本项目 Next.js 16 的 `next build` 也不会自动运行它。lint 不通过说明触发了规则，不等于页面无法运行；lint 通过也不能代替 typecheck、构建和实际运行。 |
| `npm install` 每次启动前都要跑吗？ | 不用。第一次取代码或依赖有变化后才需要；`npm run dev` 本身不装依赖。干净环境想按锁文件严格安装可用 `npm ci`。 |
| `next dev`、`next build`、`next start` 怎么选？ | 日常开发用 `dev`；`build` 生成生产构建；`start` 启动已经构建好的生产版本，执行前要先 `build`。 |
| `.env.simple` 在哪？ | 项目里没有。模板叫 `.env.example`；真实配置叫 `.env.local`。 |
| `.env.example` 可以直接改个名字用吗？ | 理论上复制为 `.env.local` 再填真实用户名/密码/库名即可，但项目推荐直接 `npm run db:setup` 自动生成。 |
| `.env.local` 可以发给别人 / 提交吗？ | 不行。里面有可用的数据库密码。`.gitignore` 已忽略；万一泄露，删掉 `.env.local` 后重跑 `npm run db:setup` 换密码（保留已有数据）。 |
| `next-env.d.ts` 和 `tsconfig.tsbuildinfo` 能删吗？ | 能。它们都是工具生成物，已被 `.gitignore` 忽略，工具会再生成；但不要手改内容。 |
| `package.json` 和 `package-lock.json` 都要提交吗？ | 一般都要：前者是"我要什么版本范围"，后者是"实际装到了哪个精确版本"。后者别手改，交给 npm。 |
| 改了 `db/schema.sql` 为什么没生效？ | 它不会自动执行。跑 `npm run db:migrate` 让表结构更新。 |
| `.next/`、`node_modules/` 是源码吗？ | 不是，是生成物/依赖，别手改；通常也不提交（见 `.gitignore`）。 |
| 行号旁点了红点，程序为什么没停下来？ | 红点只是断点标记；要用 **Debug（绿色小虫）** 启动对应配置，不能用绿色三角的 Run，并且要执行到那一行。详见第 7 节。 |

## 6. 读完可以做的两件事

1. 打开 `package.json`，对照第 4 节里的命令表，找到 `scripts` 里的每一项分别在做什么；再试着把 `npm run dev` 拆成「npm 读脚本 → next 启动 Node.js 服务器 → 页面和接口被加载」三步。
2. 打开 [README 的「一次操作是怎样走完的」](../README.md#一次操作是怎样走完的)，把 `TodoComposer.tsx` → `todoApi.ts` → `api/todos/route.ts` → `todoRepository.ts` → `lib/db.ts` 这条链路连起来，再回头看这张文件表，就能明白每层文件为什么存在。

## 7. 在 IntelliJ IDEA 里调试（给 Android Studio 用户）

Android Studio 和 IntelliJ IDEA 都是 IntelliJ 平台，断点、Step Over（F8）、Step Into（F7）、Step Out（Shift+F8）、Resume（F9）等默认操作基本相同。差别在于：**本项目同一份功能分在 Node.js 服务器和浏览器两端执行**，所以有两条调试配置。**只在行号旁点出红色圆点不够，必须用 Debug（绿色小虫）启动，而不是 Run（绿色三角）**；红点只是「执行到这里停下来」的标记。

在 IntelliJ 里打开 `Run → Edit Configurations…`，你的项目已经自动生成了这两条 Next.js 配置：

| 配置 | 启动什么 | 适合在哪类代码上打断点 |
| --- | --- | --- |
| `Next.js: server-side`（npm 配置） | 以调试方式运行 `npm run dev`（即 `next dev`），调试对象是 Node.js 服务器进程 | 服务器组件 `src/app/page.tsx`、接口 `src/app/api/todos/**/route.ts`、`todoRepository.ts` 的 SQL、被服务端调用到的校验函数等 |
| `Next.js: debug client-side`（JavaScript Debug 配置） | 启动调试浏览器并打开 `http://localhost:3000/`，调试对象是浏览器里的 JavaScript | `TodoApp.tsx` 里的点击/输入事件处理、`todoApi.ts` 里的 `fetch`、浏览器里触发的 `useState` 更新等 |

注意：`.tsx` 里有 `"use client"` 不代表所有代码只跑在浏览器——客户端组件首次生成首屏时也可能先在服务器预渲染。判断依据是「这次要停的代码究竟由哪一端执行」：查数据库、Route Handler 在服务器；点击事件、`fetch` 在浏览器。

### 7.1 调试服务端代码（先看这个）

1. 如果之前用 Run 或终端启动过开发服务器，先点工具栏的红色方块停掉，避免 3000 端口占用；终端里的 `npm run dev` 也要 `Ctrl+C` 停止。终端启动的进程不会自动连到 IntelliJ 调试器。
2. 在 IntelliJ 右上角的运行配置下拉框里选 **`Next.js: server-side`**。
3. 点旁边的**绿色小虫 Debug**，不是绿色三角 Run。默认快捷键 `Shift+F9`，也可以点菜单 `Run → Debug 'Next.js: server-side'`。等 `Debug` 工具窗口打开、控制台显示 Next.js 就绪。
4. 到浏览器访问 `http://localhost:3000/` 并做触发操作，让程序真正走到断点所在方法：打开/刷新首页会执行服务器组件；新增待办会触发 `POST /api/todos`，勾选会触发 `PATCH /api/todos/:id`。第一次访问某个路由时 Next.js 可能要先编译，稍等片刻。
5. 命中断点时编辑器会高亮那一行并弹出 `Debug` 工具窗口；在 `Variables` 看局部变量，在 `Frames` 看调用栈。之后 F8 单步跳过、F7 进方法、Shift+F8 出方法、F9 继续运行。

### 7.2 调试浏览器端代码

1. 先让服务端跑起来：可以按 7.1 用 Debug 启动 `Next.js: server-side`，也可以只 Run 它。开发服务器在跑，浏览器才打得开页面。
2. 回到运行配置下拉框，选 **`Next.js: debug client-side`**，再点**绿色小虫 Debug**。IntelliJ 会启动一个受调试器控制的浏览器并打开 `http://localhost:3000/`。
3. 在这个浏览器里操作待办（点击、输入、勾选），断点才会在浏览器端的 JavaScript 里命中。断点若在点击事件处理函数里，打开页面本身不会触发它，必须点击对应按钮。

例如 `TodoComposer.tsx` 第 24 行是组件函数体，组件每次渲染都会执行（首屏时也可能先在服务器预渲染），所以只在 `Next.js: server-side` 的 Debug 里打开页面也能停在这里。第 91–92 行在 `onChange={(event) => { ... }}` 的函数体里：渲染 JSX 时只是创建这个函数，并不会执行它；只有在浏览器里输入触发 `onChange` 时才执行。所以想在输入时停住，必须再用 `Next.js: debug client-side` 的绿色小虫启动调试浏览器，并在那个浏览器窗口里输入（普通 Chrome/Edge 标签页不会自动连上 IntelliJ 调试器）。

如果两边都想断：先用 Debug 启动 `Next.js: server-side` 并保持，再启动 Debug 的 `Next.js: debug client-side`，两个调试会话可以同时存在。

### 7.3 打了断点却没停，按顺序排查

1. **启动方式**：刚才是不是点了绿色三角 Run？Run 只是把程序跑起来，不连接调试器；要停掉再用绿色小虫 Debug 启动。
2. **调试目标**：服务器代码要用 `Next.js: server-side`；按钮事件、`fetch` 之类的浏览器代码要用 `Next.js: debug client-side`。选错一边不会命中对方的断点。
3. **代码没被执行到**：断点只会在实际执行那一行时停。确认已经打开对应页面、点了会触发该方法的按钮；首次访问路由稍等 Next.js 编译完成。
4. **旧进程占着端口**：控制台若提示 3000 端口被占用，先停掉所有旧的 Run 会话或终端里的 `npm run dev`，再用 Debug 启动。若把开发服务器换了端口，`Next.js: debug client-side` 配置里的 URL 也要对应修改。
5. **断点打在了 `scripts/db.mjs`**：这个脚本只在 `npm run db:setup` / `db:migrate` 时执行，`next dev` 不会运行它。在 `Run → Edit Configurations…` 新建一条 npm 配置，选用对应脚本，然后用绿色小虫 Debug 启动它即可。

### 7.4 运行配置下拉框里的四项分别干什么

IntelliJ 按类型把它们分成了 `JavaScript Debug` 和 `npm` 两组；它们是四个独立入口，不是必须按顺序执行的四个步骤。

| 配置 | 实际做什么 | 什么时候选它 | 需要绿色的 Debug 小虫吗？ |
| --- | --- | --- | --- |
| `Next.js: debug client-side` | **不启动开发服务器**；启动一个受调试器控制的浏览器，打开 `http://localhost:3000/`，把断点接到浏览器里的 JavaScript | 调试输入、点击事件、`useState` 引起的交互、浏览器里的 `fetch`。使用前要先用 `Next.js: server-side` 把服务器跑起来 | 要，点绿色小虫；绿色三角启动的浏览器不会连断点 |
| `Next.js: server-side` | 执行 `npm run dev`，即 `next dev`：启动带热更新的本地开发服务器。点绿色小虫时还会把 Node 调试器接到服务器进程 | 日常启动项目，以及调试 `page.tsx`、`route.ts`、`todoRepository.ts` 等服务器端代码；它不会自动打开浏览器 | 调试服务器代码时用；只想把网站跑起来可点绿色三角 Run |
| `build` | 执行 `npm run build`，即 `next build`：做一次生产构建，编译打包并检查 TypeScript，产出 `.next/`；命令完成就退出，既不常驻服务也不监听代码改动 | 部署前或想验证生产构建能否通过时用一次，不是日常启动页面的入口 | 不用。它不是运行站点，打断点没有意义 |
| `lint` | 执行 `npm run lint`，即 `eslint`：按 `eslint.config.mjs` 中的规则静态检查代码，报告问题后退出；不启动网站，也不替代 TypeScript 类型检查 | 改完代码后检查规范问题，提交前跑一次 | 不用。它只检查代码，不执行页面逻辑 |

一句话记：**`server-side` 和 `debug client-side` 是一对——前者跑服务器，后者开一个连着断点的浏览器窗口；`build` 和 `lint` 是干完活后的检查命令，跟打开页面无关。** 下拉框里没出现的 `typecheck`、`db:setup`、`db:migrate`、`start` 也都在 `package.json` 的 `scripts` 里，可用 `npm run 脚本名` 运行，需要时也可自己加一条 npm 配置。
