# 从单表 Demo 到多用户全栈：路线 A / B / C 实战入门指南

> **这份文档干什么用**：前面几篇文档帮你看懂了第一版单表 Todo Local；本篇围绕项目刚刚落地的 **路线 A、路线 B、路线 C** 三次真实演进，带你用「看现象 → 追源码 → 动手实验 → 合书验收」的方式，把现代全栈最核心的工程能力吃透。
>
> **前置配合**：基础语法速查见 [TypeScript 语法快速入门](./typescript-syntax-quick-start.md)，配置文件和 IDEA 双端断点见 [项目文件导览](./project-files-guide.md)，全部文档分工见 [学习文档总目录](./README.md)。本文不再重复讲基础语法，只讲 **A / B / C 新引入的全栈机制与真实源码落点**。

---

## 先看全局：三次演进分别补齐了哪块拼图？

仓库里三次提交把一个单人单表玩具演进成了具备生产思维的多用户全栈应用。随时可以在终端用 `git show --stat <commit>` 回放任意一次改动涉及的全部文件：

| 路线 | 对应提交 | 新增业务功能 | 核心全栈能力 | Android / 后端心智对照 |
| --- | --- | --- | --- | --- |
| **路线 A** | `4a36478` | 优先级、截止日期、搜索筛选、URL 记忆 | 版本化增量 SQL 迁移、三层校验与 `DATE` 时区处理、Next.js 16 异步 `searchParams`、零依赖 `node:test` 单测 | Room `Migration(1, 2)` + `SavedStateHandle` + JUnit 纯函数单测 |
| **路线 B** | `e6d3c10` | 多表分类管理、清空已完成 + 审计日志、服务端实时搜索 | 一对多外键 `ON DELETE SET NULL`、`LEFT JOIN` / 可写 CTE / `GROUP BY`、`pool.connect()` 显式事务、`AbortController` 取消竞态 | 多表外键 + Room `@Transaction` + Kotlin Flow `collectLatest` |
| **路线 C** | `8a03442` | 多用户注册 / 登录 / 退出、数据完全隔离 | `node:crypto` 异步 `scrypt` 随机盐哈希、`HttpOnly` Session Cookie、全链路防越权（IDOR）与跨表归属核验 | 登录态 Token + 服务端鉴权拦截 + 多租户资源归属校验 |

### 推荐学习节奏（每条路线 40–60 分钟）

不要把整篇从头读到尾，按路线逐个击穿，每条路线走同一套 4 步循环：

1. **看现象**：启动 `npm run dev`，打开浏览器 + `F12 → Network`，亲手点一遍该路线新增的功能。
2. **追源码**：按文中列出的「文件 + 符号名」顺着 **数据库 → Repository → Route Handler → API 封装 → 页面/组件** 走一遍（想看运行时变量就按 [项目文件导览 §7](./project-files-guide.md#7-在-intellij-idea-里调试给-android-studio-用户) 挂双端断点）。
3. **做实验**：完成该路线的动手实验——尤其是故意发非法请求或越权请求，亲眼看到预期报错码。
4. **合书验收**：关掉文档，能口述答完每节末尾的 3 道验收题，再进下一条路线。

---

## 第一部分｜路线 A：表结构演进、URL 状态与自动化单测

> 回放命令：`git show --stat 4a36478`

第一版只有一个单表 `db/schema.sql`，刷新页面筛选就重置，也没有任何测试。路线 A 解决的是全栈开发进入第 2 周就会立刻遇到的四个现实问题：**已有表怎么安全加列？日期怎么不差一天？刷新怎么不丢筛选？逻辑变复杂后怎么回归验证？**

### 1.1 版本化增量迁移（从 `schema.sql` 到 `db/migrations/`）

只修改 `CREATE TABLE IF NOT EXISTS todos (...)` 并重新执行，**不会**给已经存在的旧表加上新列——数据库看到表已存在就直接跳过。真实项目必须采用按版本递增的增量迁移：

- **读源码**：
  - [db/migrations/001_initial_todos.sql](../db/migrations/001_initial_todos.sql)：第一版建表基准。
  - [db/migrations/002_add_priority_and_due_date.sql](../db/migrations/002_add_priority_and_due_date.sql)：用 `ALTER TABLE todos ADD COLUMN IF NOT EXISTS ...` 追加 `priority`（带默认值 `'medium'` 和 `CHECK` 约束）与 `due_date`（并建了只索引非空行的部分索引 `WHERE due_date IS NOT NULL`）。
  - [scripts/db.mjs](../scripts/db.mjs) 中的 `applyMigrations`：先建 `schema_migrations` 记录表，按文件名排序读取 `db/migrations/*.sql`，跳过已记录版本；每个新迁移在**单独事务**里执行 SQL 并插入版本号，中途失败整步回滚。
- **核心直觉**：和 Android Room 的 `Migration(from, to)` 思路完全一致——**迁移文件一旦应用过就不再修改旧文件，永远通过追加新编号文件向前演进**。

### 1.2 三层校验同步与 PostgreSQL `DATE` 时区坑

路线 A 新增了「优先级（低/中/高）」和「截止日期（如 `2026-12-25`）」，背后藏着两个全栈经典细节：

1. **为什么 `due_date` 用 `DATE` 而不是 `TIMESTAMPTZ`，还要在 SQL 里写 `TO_CHAR`？**
   - 截止日期是“日历日期”，不是带时区的绝对瞬间。
   - `pg` 驱动默认会把 PostgreSQL 的 `DATE` 列解析成 Node 进程本地零点的 JS `Date` 对象（例如东八区 `2026-12-25 00:00:00+08:00`）。如果你像 `created_at` 那样对它调用 `.toISOString()`，转成 UTC 后就会变成 **`2026-12-24T16:00:00.000Z`——日期凭空少了一天**！
   - 源码解法：看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `TODO_JOIN_COLUMNS`，直接在 SQL 里写 `TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date`，让数据库直接返回纯日历字符串 `"2026-12-25"` 或 `null`，彻底消灭跨时区漂移。
2. **为什么正则挡不住 `"2026-02-29"`？**
   - 看 [validation.ts](../src/features/todos/validation.ts) 中的 `validateDueDate`：先用正则检查 `YYYY-MM-DD` 格式，再用 `new Date(Date.UTC(year, month - 1, day))` 反向核对 `getUTCFullYear()` / `getUTCMonth()` / `getUTCDate()`。
   - JS 构造 `Date.UTC(2026, 1, 29)` 会自动进位成 3 月 1 日，反查不相等就能在应用层拦截非闰年 2 月 29 日并返回 `400`，避免把非法日期送进 PostgreSQL 触发 `500`。
3. **修改待办时如何区分“不改日期”和“清空日期”？**
   - 看 [types.ts](../src/features/todos/types.ts) 的 `TodoPatch` 和 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `updateTodo`：`dueDate?: string | null`。
   - `undefined`（没传这个键）表示不修改；`null`（显式传了 `"dueDate": null`）表示清空截止日期。所以 SQL 拼接判断必须写 `if (patch.dueDate !== undefined)`，绝对不能写 `if (patch.dueDate)`。

### 1.3 URL 作为状态源（类比 Android `SavedStateHandle`）

在 Web 应用里，**地址栏本身就是最好的轻量持久化容器**——刷新不丢状态，复制链接给别人还能直接打开同一个筛选视图：

- **读源码**：
  - **服务端首屏读取**：[src/app/page.tsx](../src/app/page.tsx) 的 `HomePage(props: PageProps<"/">)`。Next.js 16 中 `props.searchParams` 是 Promise，需要 `await` 读取；随后用 `parseTodoFilter` / `parseTodoPriorityFilter` / `parseSearchQuery` 把任何乱填的参数安全收敛回合法值。
  - **防 React 水合不一致**：`HomePage` 在服务端算好 `todayIso`（`YYYY-MM-DD`）通过 props 下发，[selectors.ts](../src/features/todos/selectors.ts) 的 `isTodoOverdue` 用它判断逾期——保证服务端渲染 HTML 和浏览器首次水合时的“已逾期”状态完全一致。
  - **客户端写回 URL**：[TodoApp.tsx](../src/features/todos/TodoApp.tsx) 用 `useRouter` + `usePathname`（来自 `next/navigation`）监听筛选变化，先用 `lastSyncedQueryRef` 跳过首次挂载时的冗余写入，再通过 180ms 防抖调用 `router.replace(nextUrl, { scroll: false })` 同步地址栏（不新增一堆无意义的浏览器后退记录，也不滚回顶部）。

### 1.4 零依赖 `node:test` 单元测试

把业务规则抽成纯函数（不依赖 React、不连数据库）的最大红利，就是**毫秒级自动化回归**：

- **读源码**：
  - [package.json](../package.json) 的 `"test": "node --test tests/*.test.ts"` 与 [tsconfig.json](../tsconfig.json) 的 `"allowImportingTsExtensions": true`：利用 Node 24 原生 TypeScript 类型擦除能力，零第三方测试框架即可直接运行 `.ts` 单测。
  - [tests/validation.test.ts](../tests/validation.test.ts) 与 [tests/selectors.test.ts](../tests/selectors.test.ts)：采用标准 AAA（准备 → 执行 → 断言）风格覆盖边界值。

### 路线 A 动手实验

1. **验证迁移幂等性**：在终端连续跑两次 `npm run db:migrate`，观察第二次输出“所有迁移已是最新”。思考：为什么不能手动去改已经跑过的 `002_*.sql`？
2. **验证 URL 状态与防抖**：在页面勾选「未完成」+「高」并在搜索框打字，观察浏览器地址栏变成 `/?filter=active&priority=high&q=...`，然后按 `F5` 刷新，确认筛选条件完全保留；再故意把地址栏改成 `/?filter=hacked&priority=p0` 回车，观察页面优雅回退到默认态而不是报错。
3. **验证单测与日历边界**：运行 `npm test`，再试着在 [tests/validation.test.ts](../tests/validation.test.ts) 里给 `validateDueDate` 加一条 `"2026-04-31"` 的用例并重跑 `npm test`。

### 路线 A 验收问题

1. 为什么给已有表加字段不能只改 `001_initial_todos.sql`？`schema_migrations` 表起什么作用？
2. 为什么数据库 `due_date` 列要配合 `TO_CHAR(..., 'YYYY-MM-DD')` 返回字符串，而不用 `Date.toISOString()`？
3. 为什么 `todayIso` 是在服务器组件 `page.tsx` 里算好再传给客户端，而不是在 `TodoItem.tsx` 里直接 `new Date()`？

---

## 第二部分｜路线 B：多表关联、显式事务与 `AbortController`

> 回放命令：`git show --stat e6d3c10`

真实后端极少只有一张表，真实前端也极少一次只发一个互不干扰的请求。路线 B 聚焦四项生产级核心能力：**外键与约束错误码、多表 `JOIN` 与可写 CTE、`pool.connect()` 显式事务、`AbortController` 取消竞态请求**。

### 2.1 一对多建模、删除策略与 PG 错误码映射

- **读源码**：[db/migrations/003_add_categories_and_activity_logs.sql](../db/migrations/003_add_categories_and_activity_logs.sql)
  - **`todos.category_id REFERENCES categories (id) ON DELETE SET NULL`**：删分类时不级联删待办（`CASCADE` 会误伤数据），而是自动把关联待办的 `category_id` 置空变成「未分类」。
  - **表达式唯一索引**：早期用 `LOWER(name)`（路线 C 中升级为 `(user_id, LOWER(name))`），由数据库从根源兜底大小写不敏感的重名检查——比“应用层先 `SELECT` 再 `INSERT`”更可靠，因为并发下先查后插会竞态穿透。
  - **把数据库错误码翻译成人话和正确的 HTTP 状态码**：看 [src/lib/db.ts](../src/lib/db.ts) 的 `getPgErrorCode`：
    - `23505`（唯一约束冲突）→ [api/categories/route.ts](../src/app/api/categories/route.ts) 返回 `409 Conflict`；
    - `23503`（外键约束冲突）→ [api/todos/route.ts](../src/app/api/todos/route.ts) 返回 `400 Bad Request`。
    - 切忌把业务约束冲突统统吞成 `500`。

### 2.2 三种真实项目天天写的 SQL 写法

- **`LEFT JOIN`（保留未分类待办）**：看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `listTodos`。因为 `category_id` 允许为 `NULL`，必须用 `LEFT JOIN categories`；如果误用 `INNER JOIN`，所有未分类待办都会凭空消失。
- **可写 CTE（一次往返完成写 + 关联查）**：看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `createTodo` 和 `updateTodo`：
  ```sql
  WITH updated AS (
    UPDATE todos SET ... WHERE ... RETURNING *
  )
  SELECT ... FROM updated t
  LEFT JOIN categories c ON c.id = t.category_id ...
  ```
  普通 `INSERT/UPDATE ... RETURNING` 不能直接 `JOIN` 其他表；用 `WITH ... AS (...)` 把更新结果临时命名后再 `LEFT JOIN`，一次网络往返就拿回前端需要的完整 `Todo`（含分类名和颜色）。
- **聚合计数（`LEFT JOIN + GROUP BY + COUNT`）**：看 [categoryRepository.ts](../src/features/todos/categoryRepository.ts) 的 `listCategories`，一条 SQL 算出全部分类及其各自的待办数量（`COUNT(t.id)::int`，注意 `COUNT(*)` 会把空分类误算成 `1`，必须数右表非空列 `t.id`！）。

### 2.3 `pool.connect()` 显式事务与连接归还纪律

当一个业务动作必须**同时成功或同时失败**（例如：删除已完成待办 **并且** 写入一条 `todo_activity_logs` 审计记录），就必须开启显式事务：

- **读源码**：[todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `clearCompletedTodos`、[categoryRepository.ts](../src/features/todos/categoryRepository.ts) 的 `deleteCategory`。
- **标准模板（背下来也不亏）**：
  ```ts
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // 在同一个 client 上执行多条 SQL
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release(); // 绝对不能漏！否则连接池 max:5 很快被耗尽卡死
  }
  ```
- **为什么不能直接用 `getPool().query("BEGIN")`？** 因为 `pool.query()` 每次都可能从连接池里随机借出不同的连接，`BEGIN` 在连接 1 上、`DELETE` 在连接 2 上，事务根本不起作用。

### 2.4 `AbortController` 取消竞态请求（类比 Kotlin Flow `collectLatest`）

搜索框连续敲入 `n` → `ne` → `nex` 时，发出了 3 个并发 `GET /api/todos?q=...`。网络耗时不稳定，第 1 个慢请求完全可能在第 3 个请求之后才返回，导致屏幕闪回旧结果。

- **读源码**：
  - [TodoApp.tsx](../src/features/todos/TodoApp.tsx)：在负责服务端搜索的 `useEffect` 里创建 `const controller = new AbortController()`，把 `controller.signal` 传给 `listTodosRequest`，并在 `return () => controller.abort()` 清理函数里主动取消上一次请求。
  - **React 19 状态派生技巧**：注意这个 `useEffect` 开头没有同步调用 `setIsLoading(true)`（React 19 ESLint 会警告同步 `setState` 引起多余级联渲染），而是用 `serverSearch: { key, todos, error }` 存响应结果，渲染期纯计算 `isSearchingServer = activeSearchKey !== null && serverSearch?.key !== activeSearchKey`，既优雅又无竞态。
  - **经典大坑（`AbortError` ≠ 断网）**：看 [todoApi.ts](../src/features/todos/todoApi.ts) 的 `request()` 与 `isAbortError()`。`fetch` 被 `abort()` 时会抛 `AbortError`，必须在 `catch` 里先放行它，否则每次打字取消旧请求都会在页面上闪一条红字「连接不到本地服务器」！看 [tests/todoApi.test.ts](../tests/todoApi.test.ts) 里的单测如何专门守住这条边界。

### 路线 B 动手实验

1. **亲眼看到 `(canceled)` 请求**：打开 `F12 → Network`（勾选 `Fetch/XHR`，可在 Throttling 选 `Slow 3G` 放大效果），在搜索框里快速连续输入 5 个字符，观察前几次 `GET /api/todos?q=...` 的状态变成红色的 `(canceled)`，只有最后一次返回 `200`。
2. **验证外键 `ON DELETE SET NULL` + 事务日志**：新建一个分类「临时测试」，往里面加一条待办并勾选完成；先删除「临时测试」分类，确认该待办没有消失而是变成「未分类」，再展开卡片底部「最近事务操作日志」看到删除分类记录；接着点「清空已完成」，确认已完成的条目被清空且审计日志新增一条记录。
3. **验证 `409 Conflict`**：尝试新建一个和已有分类同名的分类（例如 `工作`），在 Network 里观察响应状态码为 `409` 及中文提示。

### 路线 B 验收问题

1. 为什么多条 SQL 组成的事务必须用 `pool.connect()` 拿同一个 `client`，而不能连调几次 `pool.query()`？忘了 `client.release()` 会发生什么？
2. 聚合统计每个分类有多少条待办时，为什么写 `COUNT(t.id)` 而不是 `COUNT(*)`？
3. 在 `todoApi.ts` 里，如果不对 `AbortError` 做特殊处理，连续搜索时界面会出现什么 Bug？

---

## 第三部分｜路线 C：多用户认证、密码学基础与防越权（IDOR）

> 回放命令：`git show --stat 8a03442`

从本地单人工具变成真正能多用户使用的全栈系统，核心要回答两个安全问题：**① 认证（Authentication：你是谁？）**、**② 授权（Authorization：你只能碰自己的数据吗？）**。

### 3.1 密码学底线：绝不存明文，绝不用普通哈希

- **读源码**：[src/features/auth/crypto.ts](../src/features/auth/crypto.ts)
  - **为什么不用 SHA-256 直接哈希密码？** SHA-256 算得太快，GPU 每秒可暴力碰撞几十亿次；而且不加盐的话，相同密码哈希值一模一样（彩虹表直接反查）。
  - **正确做法（`hashPassword`）**：使用 Node 内置 `node:crypto` 的慢速抗暴力破解算法 **`scrypt`**（内存和计算成本高，且采用异步调用不阻塞 Node 事件循环）+ 每个密码独立的 16 字节随机盐，拼成 `scrypt$<saltHex>$<derivedHex>` 落库。
  - **常量时间比较（`verifyPassword`）**：用 `timingSafeEqual` 比较两个等长 Buffer，避免普通字符串 `===` 遇首字节不同就提前返回而泄露时间信息。
  - **防用户名枚举**：看 [src/app/api/auth/login/route.ts](../src/app/api/auth/login/route.ts)，无论用户不存在还是密码不对，一律返回相同的 `401` 和 `"用户名或密码错误。"`，不告诉攻击者哪些用户名已注册。

### 3.2 为什么选「`HttpOnly` Session Cookie + 数据库存哈希」？

- **读源码**：[src/features/auth/session.ts](../src/features/auth/session.ts)
  1. **防 XSS 盗凭证**：`httpOnly: true` 让浏览器端任何 JS（`document.cookie`）都读不到 `todo_session`，相比把 JWT 存进 `localStorage` 安全性高出一截。
  2. **防 CSRF**：`sameSite: "lax"` 阻止跨站恶意表单/脚本自动携带 Cookie 发起写请求。
  3. **可即时吊销**：登出时 [api/auth/logout/route.ts](../src/app/api/auth/logout/route.ts) 调用 `destroyCurrentSession()` 直接 `DELETE FROM sessions WHERE token_hash = $1`，旧 Cookie 哪怕被人提前截获也会立刻失效（返回 `401`）。
  4. **数据库只存 `SHA-256(token)`**：Cookie 发给浏览器的是 32 字节原始随机 Token，数据库 `sessions.token_hash` 只存它的 SHA-256 摘要——即使数据库备份泄露，攻击者也还原不出可直接登录的 Cookie。
  5. **Next.js 16 细节**：`cookies()` 是异步函数，必须 `const cookieStore = await cookies()`；公网 HTTPS 部署要设置 `COOKIE_SECURE=true` 开启 `Secure` 标志。

### 3.3 全链路防越权（IDOR 防护）与多租户迁移坑

**IDOR（不安全的直接对象引用）** 是全栈后端最高频的安全漏洞：接口检查了“你已登录”，却忘了检查“这条 `id=7` 的待办是不是你的”！

- **读源码**：
  - **表结构升级**：[db/migrations/004_add_users_and_sessions.sql](../db/migrations/004_add_users_and_sessions.sql) 给 `todos`、`categories`、`todo_activity_logs` 全部加上 `user_id`，并把分类唯一索引从全局 `LOWER(name)` 改为 `(user_id, LOWER(name))`——否则用户 A 建了「工作」，用户 B 就建不了「工作」！
  - **存量数据平滑认领**：看 [authRepository.ts](../src/features/auth/authRepository.ts) 的 `registerUser`，在注册事务里判断若是首位用户，则自动把 `user_id IS NULL` 的历史待办归入该用户，后续用户则初始化各自独立的 3 个默认分类。
  - **每条 SQL 强制绑定 `user_id`**：看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 与 [categoryRepository.ts](../src/features/todos/categoryRepository.ts)，所有函数签名第一位都是经服务端 Session 核验的 `userId`（**绝不信任前端请求体传来的 `userId`！**）。修改/删除他人资源时 `WHERE id = $1 AND user_id = $2` 命中 0 行，统一返回 `404` 而不泄露该 ID 是否存在。
  - **容易漏掉的跨表外键 IDOR**：看 `assertCategoryBelongsToUser`！用户 B 新增或编辑自己的待办时，如果故意把请求体里的 `categoryId` 改成用户 A 的分类 ID，数据库外键本身只检查“这个分类 ID 存在”，并不会拦住跨用户引用！所以必须在写入前查 `SELECT 1 FROM categories WHERE id = $1 AND user_id = $2`，否则抛出 `CategoryOwnershipError` 由路由返回 `400`。

### 3.4 页面重定向 vs 接口鉴权（双重防线）

- **页面守卫**（用户体验）：[src/app/page.tsx](../src/app/page.tsx) 在服务端先 `const user = await getCurrentUser()`，未登录直接 `redirect("/login")`；已登录访问 [src/app/login/page.tsx](../src/app/login/page.tsx) 则直接 `redirect("/")`。注意 `redirect()` 内部通过抛出特殊错误中断渲染，不能包在 `try/catch` 里。
- **接口守卫**（真正安全边界）：即便没打开浏览器页面、直接用 `curl` 调 `/api/todos` 或 `/api/categories`，每个 Route Handler 顶部都会核验 `getCurrentUser()`，未登录统一返回 `401`。**前端隐藏按钮或页面跳 `/login` 永远不是安全措施，接口层的服务端校验才是。**

### 路线 C 动手实验

1. **双账号隔离实测**：
   - 在普通浏览器窗口打开 `http://localhost:3000`，注册第一个账号（如 `alice`），你会看到之前本地的待办完整继承了进来；打开 `F12 → Application → Cookies`，确认能看到 `todo_session` 且 `HttpOnly` 列打着勾，再在 `Console` 里输入 `document.cookie`，确认读不到它！
   - 打开一个**无痕窗口**访问 `http://localhost:3000`，注册第二个账号（如 `bob`），确认 `bob` 只能看到空白清单和自己独立的 3 个默认分类。
2. **用 PowerShell 模拟未登录与越权请求**：
   ```powershell
   # 未登录直接调接口 → 必须返回 401
   curl.exe -i http://localhost:3000/api/todos
   ```
   接着在 `alice` 的 Network 里记下一条待办的 `id`，在 `bob` 的浏览器控制台里跑 `await fetch('/api/todos/<alice的id>', { method: 'DELETE' }).then(r => r.status)`，亲眼看到返回 **`404`** 并且 `alice` 那边刷新后待办安然无恙！
3. **验证退出即吊销**：点右上角「退出」，观察跳转回 `/login`，且用原来的 Cookie 无法再访问 `/api/auth/me`。

### 路线 C 验收问题

1. 为什么数据库里不直接存 Cookie 里的原始 Session Token，而要存它的 `SHA-256` 摘要？
2. 为什么即使给 `todos` 表加了 `user_id`，在 `createTodo` / `updateTodo` 里仍然还要额外写 `assertCategoryBelongsToUser`？
3. 为什么登录失败时，不应该分别提示“该用户名不存在”和“密码错误”？

---

## 第四部分｜毕业练手：不看参考，自己动手做 3 个小需求

把上面三套源码读通之后，挑下面任意一个需求自己从头到尾写一遍（建议每完成一个就运行 `npm test && npm run typecheck && npm run lint && npm run build` 并单独做一笔 git commit）：

| 练习题 | 综合训练能力 | 需要动到的文件（参考线索） |
| --- | --- | --- |
| **题 1：给待办增加可选「备注 `notes`」字段（最多 500 字）** | 路线 A 全套：新建 `005_*.sql` 迁移 → 类型 + 校验 + 单测 → SQL + API → 展开/编辑 UI | `db/migrations/005_*.sql`、`types.ts`、`validation.ts`、`todoRepository.ts`、`TodoComposer.tsx`、`TodoItem.tsx`、`tests/validation.test.ts` |
| **题 2：增加排序方式切换（最新创建 / 截止日期最近 / 优先级从高到低）并同步 URL `?sort=`** | 路线 A + B：URL 参数安全解析、SQL `ORDER BY`（思考 `due_date IS NULL` 怎么排在最后：`NULLS LAST`！）与前端纯函数同步 | `validation.ts`、`selectors.ts`、`todoRepository.ts`、`page.tsx`、`TodoApp.tsx` |
| **题 3：新增「修改密码」功能，并强制踢出该用户的其他登录会话** | 路线 B + C：`scrypt` 核验旧密码 + 哈希新密码 + 在一个 `pool.connect()` 事务中更新 `users.password_hash` 并删除 `sessions` 中其他会话记录 | `src/features/auth/crypto.ts`、`authRepository.ts`、`session.ts`、新建 `src/app/api/auth/password/route.ts` |

> 每完成一题，把踩过的真实坑按「场景 → 现象 → 根因 → 正确做法」记进 [学习文档总目录 §4](./README.md#4-实战踩坑与复盘记录)，那就是真正属于你自己的全栈经验库。
