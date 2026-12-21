# 业务决策记录

这里只记**需求没有写明、但用户能看到或感受到结果**的取舍，按业务问题索引。改需求或改行为之前先看这里，避免把有意为之的行为当成旧代码清掉。

日期均为 2026-12-15（第一版）。

| 编号 | 业务问题 | 当前结论 |
| --- | --- | --- |
| D-001 | 要不要单独再写一个 Express 后端？ | 只用一个 Next.js 应用，Route Handlers 就是 Node.js 后端 |
| D-002 | 需要登录和多个用户吗？ | 已在路线 C 升级为多用户注册/登录（`scrypt` + `HttpOnly` Session Cookie + 按 `user_id` 隔离） |
| D-003 | 一条待办的标题怎样才算合法？ | 去掉首尾空白后 1–100 个字符；前端和服务端都检查 |
| D-004 | 新待办放哪里？勾选完成后会跳到列表底部吗？ | 最新创建的在最上面；勾选完成不改变位置 |
| D-005 | 删除能不能撤销？ | 不能；先原地二选一确认，再真正删除 |
| D-006 | 筛选是在服务器查，还是浏览器查？ | 浏览器即时筛选 + 同步到 URL 查询参数；`GET /api/todos` 同时支持服务端筛选 |
| D-007 | 点击后马上改界面，还是等服务器确认？ | 等服务器确认成功才更新界面；期间禁用该条操作 |
| D-008 | 顶部日期由谁、按哪个时区生成？ | 服务器用 `zh-CN` 格式化；页面每次请求都读最新数据 |
| D-009 | 应用怎样拿到数据库密码？ | `db:setup` 随机生成应用密码并写入被忽略的 `.env.local`；不保存管理员密码 |
| D-010 | 请求失败或断网时怎么办？会不会自动重试？ | 不自动重试；显示中文错误，保留输入，由用户手动再试 |
| D-011 | 表结构变了怎么办？ | 按版本号顺序执行 `db/migrations/*.sql`，由 `schema_migrations` 表记录已应用版本 |
| D-012 | 优先级和截止日期怎么存、怎么避免时区错一天？ | 优先级默认 `medium`；截止日期存 PostgreSQL `DATE`，用 `TO_CHAR` 输出 `YYYY-MM-DD` |
| D-013 | 删除分类时，归属该分类的待办怎么办？ | 外键用 `ON DELETE SET NULL`，保留所有待办并自动变为「未分类」，并写审计日志 |
| D-014 | 批量清空已完成如何保证与操作日志一致？ | 用 `pool.connect()` 借单个连接包在 `BEGIN / COMMIT / ROLLBACK` 事务中原子执行 |
| D-015 | 连续打字搜索发服务端请求怎么防止旧响应覆盖新结果？ | 每次新输入由 `useEffect` 清理函数调用 `AbortController.abort()` 取消旧 `fetch`，并在 `todoApi.ts` 区分 `AbortError` 与真实断网 |
| D-016 | 密码与会话凭证怎么存储、怎么防越权（IDOR）？ | `node:crypto` 异步 `scrypt` 随机盐哈希 + `timingSafeEqual`；Cookie 存随机令牌，库里只存 SHA-256 摘要；全表 SQL 绑定 `user_id` 并校验跨表分类归属 |

## D-001 只用一个 Next.js 应用

- **背景**：用户给出的技术栈是 TypeScript + React/Next.js + Node.js + PostgreSQL，目标是简单、本地可运行的全栈练习。
- **决定**：前端页面和 JSON 接口都在同一个 Next.js 工程中；`src/app/api/todos/` 下的 Route Handlers 运行在 Node.js 运行时，直接通过 `pg` 访问 PostgreSQL。开发时只有 `npm run dev` 一个进程。
- **没有选**：再建一个 Express 服务。那样需要两个进程、处理跨域和两套配置，对这个规模没有带来用户可感知的好处。以后如果 API 要独立部署或供别的客户端使用，可以再拆出去，数据库访问集中在 `src/features/todos/todoRepository.ts`，拆分成本可控。
- **位置**：`src/app/api/todos/route.ts`、`src/app/api/todos/[id]/route.ts`、`src/lib/db.ts`。

## D-002 从单人本机演进为多用户隔离（路线 C 已升级）

- **背景**：第一版为了降低上手门槛刻意省略了登录；路线 C 补齐了完整的多用户认证与数据隔离。
- **决定**：所有待办、分类和审计日志按 `user_id` 严格隔离；未登录访问 `/` 重定向到 `/login`，未登录调用 `/api/todos/**` 或 `/api/categories/**` 一律返回 `401`。首位注册的本地用户会在注册事务中自动认领此前单人阶段留下的 `user_id IS NULL` 存量数据，避免旧练习数据丢失。
- **位置**：`db/migrations/004_add_users_and_sessions.sql`、`src/features/auth/`、`src/app/login/page.tsx`、`src/app/page.tsx`。

## D-003 标题规则：去空白、1–100 个字符

- **背景**：需要防止空待办、全空格待办和超长内容撑坏界面或数据库。
- **决定**：
  - 提交前去掉标题首尾的空格、换行和制表符，再把清理后的标题保存下来；只输入空白等于没输入。
  - 清理后长度必须为 1–100。浏览器端即时提示，服务端 API 再检查一次，数据库 `CHECK` 约束兜底。长度按 JavaScript 字符串的 `length` 计算（中文常用字算 1；少数 emoji 算 2，这是第一版的已知边界）。
  - 编辑时把标题改成和原来相同的文字，不发请求，直接退出编辑。
- **没有选**：允许空标题、把上限放到 500 字、或者只靠浏览器检查。长度上限是产品选择，不是技术限制，要改就同时改 `TODO_TITLE_MAX_LENGTH` 和 `db/schema.sql` 的约束并重新执行 `db:migrate`。
- **位置**：`src/features/todos/validation.ts`、`src/features/todos/TodoItem.tsx`、`db/schema.sql`。

## D-004 最新在前，完成不改变位置

- **背景**：默认的展示顺序会直接影响补一条待办后眼睛往哪找。
- **决定**：列表按「创建时间倒序，再按 id 倒序」排列，新待办出现在最上面。勾选完成不会把它移到底部，也不会改变它在清单中的位置。新增成功后自动把筛选切回「全部」，让刚写的条目马上可见；编辑后保留当前筛选。
- **没有选**：按创建时间正序、或者把已完成的自动沉底（用户会以为条目消失了，也容易误以为顺序随机）。
- **位置**：`src/features/todos/todoRepository.ts` 的 `ORDER BY`；`src/features/todos/TodoApp.tsx` 的新增和筛选状态。

## D-005 删除先确认，不提供撤销

- **背景**：删除是唯一无法通过编辑恢复数据的操作。
- **决定**：点删除图标后，在该行内展开「确定删除这条待办？…删除后无法恢复。」和「保留 / 确认删除」两个按钮；选「保留」或按 Esc 收起，不做任何修改。只有点「确认删除」且服务器返回成功后才从屏幕移除。已删除的数据**不能撤销**。
- **没有选**：点一下立即删除、弹浏览器 `confirm()`、或做回收站/软删除。原地确认适合这个条目数量和界面，浏览器弹窗破坏体验，回收站需要额外清理规则和页面。
- **位置**：`src/features/todos/TodoItem.tsx` 的 `handleConfirmDelete` / 确认区；`handleDelete` 在 `TodoApp.tsx`。

## D-006 筛选状态同步到 URL，服务端接口同步支持查询参数

- **背景**：路线 A 加入了标题关键词搜索与优先级筛选后，如果刷新页面就丢失筛选条件，体验和可分享性都会变差。
- **决定**：
  - 状态筛选（`filter`）、优先级筛选（`priority`）和搜索词（`q`）由 `page.tsx` 在服务端通过 `await props.searchParams` 解析初始值，在浏览器端用 `selectors.ts` 即时计算可见列表，并通过防抖后的 `router.replace(..., { scroll: false })` 同步到 URL 查询参数（默认项不写入 URL，保持 `/` 干净）。
  - 每个状态筛选旁的数字始终基于**全部待办**；同时 `GET /api/todos?filter=...&priority=...&q=...` 支持在数据库侧用参数化 SQL（`ILIKE ... ESCAPE '\'`）筛选，方便客户端或外部脚本按需调用。
- **位置**：`src/app/page.tsx`、`src/features/todos/TodoApp.tsx`、`src/features/todos/selectors.ts`、`src/app/api/todos/route.ts`。

## D-007 不在服务器确认前修改界面

- **背景**：乐观更新很快，但一旦服务器报错就要猜测怎么回滚，初学示例也更难读。
- **决定**：新增、勾选/取消、改名、删除都要等对应接口成功返回后才更新浏览器里的列表。请求期间把该待办或提交按钮标记为进行中，不能重复操作；屏幕上的列表始终代表最近一次服务端确认的数据。只有服务端已经成功、但浏览器没收到响应这种网络边界情况，用户再手动提交可能造成重复，这由 D-010 的「不自动重试」缓解。
- **没有选**：先改界面再后台保存、失败时自行回滚（反馈更快，但实现和解释成本更高）。
- **位置**：`src/features/todos/TodoApp.tsx` 的 `handleCreate` / `handleToggle` / `handleRename` / `handleDelete`，以及 `pendingIds`。

## D-008 日期由服务器生成，首页数据不缓存

- **背景**：如果在浏览器里格式化日期，服务器和浏览器可能因时区不同而渲染出不同文字；页面若被静态缓存，刚保存的待办可能不显示。
- **决定**：顶部日期在服务器组件 `page.tsx` 中按 `zh-CN` 生成，比如「12月15日 周二」，不写死年份；`dynamic = "force-dynamic"` 让首页每次请求都重新查数据库。顶部品牌写作 `todo.local`，是名字，不是一个可点击的网址。
- **没有选**：在浏览器组件里循环用 `new Date()`（容易踩水合差异），或者把首页做成构建时静态页面（会读到过期列表）。
- **位置**：`src/app/page.tsx` 的 `getTodayLabel` 与 `dynamic` 导出。

## D-009 应用账号、随机密码和数据库初始化

- **背景**：PostgreSQL 默认管理员 `postgres` 不能拿来给应用日常查询；把密码写在源码里也不合适。
- **决定**：
  - `npm run db:setup` 请用户输入安装时设置的管理员密码。该密码只保存在本次进程内存里，用来连接一次；**不写入磁盘、不打印**。
  - 应用使用普通账号 `todo_app` 和随机生成的密码，数据库也叫 `todo_app`；应用账号不是超级管理员。连接地址写入 `.env.local`，这个文件已在 `.gitignore` 中。
  - 在设置终端里隐藏输入（Windows 下通过 `.NET` 的隐藏输入实现）；没有交互式终端或设置了 `PGPASSWORD` 时走对应路径。
  - 重复运行会为已有账号换一个随机密码、更新 `.env.local`、保留数据库里的数据和表；不会清空待办。
- **没有选**：让应用直接用 `postgres` 账号、使用固定默认密码（如 `123456`）、把管理员密码存进 `.env.local`。如果忘记了应用密码，重新运行 `db:setup` 即可。
- **位置**：`scripts/db.mjs`、`.env.example`、`src/lib/db.ts`。

## D-010 失败时的反馈与降级约定

所有请求失败都**不会假装成功**，也不会自动重试。用户修正问题后自己再操作一次。

| 外部依赖 / 失败方式 | 用户看到什么、界面怎么表现 |
| --- | --- |
| PostgreSQL 在首页加载时不可用 | 显示整页 `error.tsx`：「暂时读不到待办」+ 解释 +「再试一次」按钮。**不会**显示容易误解的假「空清单」。数据库恢复后点按钮会重新拉取；开发模式下附带给开发者的错误详情。 |
| PostgreSQL 在新增、勾选、改名、删除时不可用，或接口返回 500 | 操作不会进入「已完成」状态；对应表单/条目下方出现 API 返回的中文错误。已输入的标题不会丢；删除确认失败时条目仍在。 |
| 浏览器连不上 Next.js 开发服务器（fetch 网络层抛错） | 提示「连接不到本地服务器。请确认终端里的 npm run dev 仍在运行，然后重试。」 |
| 浏览器拿到非 JSON 的错误响应（如代理返回 HTML） | 提示「请求失败（HTTP 状态码）。请稍后重试。」 |
| 浏览器端校验不通过 | 不发送请求。新增区或编辑区显示对应中文提示（如「请先写下要做什么。」「待办内容最多 100 个字。」）。 |
| 服务端校验不通过 | 返回 400 和 `{ error }`，前端显示该提示；请求体结构不对、JSON 解析失败同样返回 400。 |
| 待办已不存在 | PATCH / DELETE 返回 404，前端显示错误；刷新页面后它不再出现。 |
| 网络超时或响应丢失，但服务器其实已经写入 | 没有自动重试，也没有幂等键（见 D-007）；用户刷新后可能看到已经成功的条目。需要绝对避免重复时，再引入幂等键。 |

## D-011 表结构的演进方式（已升级为版本化增量迁移）

- **背景**：从第一版单表演进到新增 `priority` / `due_date` 列时，只靠 `CREATE TABLE IF NOT EXISTS` 无法更新已有旧表。
- **决定**：引入 `db/migrations/` 目录按文件名顺序存放增量 SQL（`001_initial_todos.sql`、`002_add_priority_and_due_date.sql`…），并在数据库建 `schema_migrations` 表记录已执行版本。`scripts/db.mjs` 在每个未执行迁移外单独包一层 `BEGIN / COMMIT / ROLLBACK` 事务；重复执行 `npm run db:migrate` 会自动跳过已应用版本。原 `db/schema.sql` 保留作初始快照参考。
- **没有选**：引入 Prisma / Drizzle 等重型迁移工具（保持 SQL 与事务机制透明可见）。
- **位置**：`db/migrations/`、`scripts/db.mjs`。

## D-012 优先级与截止日期的数据建模与校验

- **背景**：日历日期（如“2026-12-25 截止”）不是带时区的绝对时刻；若用 `pg` 默认解析 `DATE` 成 JS `Date` 再调用 `.toISOString()`，在东八区会出现“日期少一天”的经典时区 Bug。
- **决定**：
  - `priority` 使用 `TEXT NOT NULL DEFAULT 'medium'` + `CHECK (priority IN ('low', 'medium', 'high'))`，老数据自动获得默认值。
  - `due_date` 使用 PostgreSQL `DATE`（可为空），查询时统一用 `TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date` 输出纯日历字符串；应用层用 `Date.UTC` 反向核对年月日，拦截 `"2026-02-29"` 等无效日历日期并返回 `400`；`PATCH` 传 `dueDate: null` 或空字符串即可清除截止日期。
  - 是否逾期由 `page.tsx` 在服务端生成 `todayIso`（`YYYY-MM-DD`）下发，客户端纯函数 `isTodoOverdue` 只对「未完成且 `dueDate < todayIso`」标红，避免水合不一致。
- **位置**：`db/migrations/002_add_priority_and_due_date.sql`、`src/features/todos/validation.ts`、`src/features/todos/todoRepository.ts`、`src/features/todos/selectors.ts`。

## D-013 分类表、一对多外键与删除策略

- **背景**：路线 B 引入 `categories` 表并与 `todos` 建立一对多关系（`todos.category_id -> categories.id`）。
- **决定**：
  - 分类名称使用函数唯一索引 `LOWER(name)`，在数据库层防止大小写不同但同名的重复分类，Route Handler 捕获 PostgreSQL 错误码 `23505` 返回 `409 Conflict`。
  - `todos.category_id` 使用 `ON DELETE SET NULL` 而非 `CASCADE`：删除分类不会误删待办，只会把原关联待办置为未分类；提交不存在的 `categoryId` 时捕获外键错误码 `23503` 返回 `400`。
  - `INSERT / UPDATE` 使用 PostgreSQL 可写 CTE（`WITH inserted AS (...) SELECT ... LEFT JOIN categories`），单次数据库往返即可返回完整关联对象。
- **位置**：`db/migrations/003_add_categories_and_activity_logs.sql`、`src/features/todos/todoRepository.ts`、`src/features/todos/categoryRepository.ts`。

## D-014 显式事务与操作审计日志

- **背景**：批量「清空已完成」和「删除分类」涉及多条 SQL（删数据 + 写 `todo_activity_logs` 审计记录），不能用 `pool.query()` 分散执行。
- **决定**：通过 `const client = await getPool().connect()` 借出同一个数据库连接，依次执行 `BEGIN`、业务 SQL、写审计日志、`COMMIT`；异常时 `ROLLBACK`，`finally` 中必然调用 `client.release()` 归还连接。
- **位置**：`src/features/todos/todoRepository.ts`（`clearCompletedTodos`）、`src/features/todos/categoryRepository.ts`（`deleteCategory`）、`src/app/api/todos/clear-completed/route.ts`。

## D-015 服务端实时搜索与 `AbortController` 请求取消

- **背景**：用户在搜索框连续输入时，如果直接并发发多个 `GET /api/todos?q=...`，先发出的慢请求可能晚于后发出的快请求返回，导致旧结果覆盖新结果（竞态条件）。
- **决定**：搜索词非空时在 `useEffect` 内创建 `AbortController` 并将 `signal` 传给 `listTodosRequest`；下一次输入或卸载时清理函数调用 `controller.abort()` 取消过时请求（类比 Kotlin Flow 的 `collectLatest`）。`todoApi.ts` 显式用 `isAbortError` 放行 `AbortError`，不误报“连接不到本地服务器”；服务端请求未返回前先展示本地即时筛选避免界面闪烁。
- **位置**：`src/features/todos/todoApi.ts`、`src/features/todos/TodoApp.tsx`、`tests/todoApi.test.ts`。

## D-016 认证安全与防越权（IDOR）设计

- **背景**：多用户系统最容易踩的坑包括明文/弱哈希存密码、把令牌存进 `localStorage` 被 XSS 读取、用户名枚举，以及忘记校验外键归属导致的跨用户越权（IDOR）。
- **决定**：
  - 密码采用 Node.js 内置 `node:crypto` 的异步 `scrypt`（16 字节随机盐）派生存储，校验时使用 `timingSafeEqual` 防止时序侧信道；登录失败对「用户不存在」与「密码错误」统一返回 `401 用户名或密码错误`。
  - 会话采用 32 字节随机 Token 写入 `HttpOnly` + `SameSite=Lax` Cookie，PostgreSQL `sessions` 表只存 `SHA-256(token)`；登出时删除服务端会话行立即吊销。本机 HTTP 联调默认 `secure=false`，公网 HTTPS 部署必须配置环境变量 `COOKIE_SECURE=true`。
  - 防越权：每个业务仓储函数强制传入经服务端 Session 核验的 `userId`，所有 `SELECT / UPDATE / DELETE` 绑定 `user_id = $n`；写入 `categoryId` 前先核验该分类确实归属当前用户，阻止跨用户挂载他人分类；访问他人资源统一返回 `404` 而不泄露其存在性。
- **位置**：`src/features/auth/crypto.ts`、`src/features/auth/session.ts`、`src/features/todos/todoRepository.ts`、`src/features/todos/categoryRepository.ts`。
