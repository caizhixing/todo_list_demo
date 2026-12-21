# 从单表 Demo 到多用户全栈：路线 A / B / C 实战深度入门指南

> **写给谁**：已经读通第一版单表 Todo Local（知道 React 组件、Route Handler、`pg` 基础查询怎么串起来）的 Android / Kotlin 工程师，现在想沿着项目真实落地的 **路线 A、路线 B、路线 C** 三次演进，把现代 Web 全栈最核心的数据演进、关系 SQL、事务、前端并发控制与认证安全体系彻底吃透。
>
> **怎么配合其他文档**：基础 TS / JS 语法查 [TypeScript 语法快速入门](./typescript-syntax-quick-start.md)，配置文件和 IntelliJ IDEA 双端断点查 [项目文件导览](./project-files-guide.md)，第一版单表链路见 [从 Kotlin/Android 到全栈：代码导读](./android-fullstack-guide.md)，全部文档边界见 [学习文档总目录](./README.md)。本文**不重复讲基础语法**，而是深入剖析 A / B / C 的**真实源码、设计取舍、正反例对照、攻防实验与自测题**。

---

## 目录

- [全局地图：三次演进架构与 ER 关系](#overview)
- [第一部分｜路线 A：表结构演进、URL 状态与零依赖单测](#route-a)
  - [1.1 为什么真实项目不能只靠 `schema.sql`：版本化增量迁移](#a-migrations)
  - [1.2 `DATE` vs `TIMESTAMPTZ`、三层校验与“时区少一天”大坑](#a-dates)
  - [1.3 URL 作为状态源：Next.js 16 异步 `searchParams`、防抖同步与水合一致性](#a-url)
  - [1.4 零依赖 `node:test` 单元测试体系](#a-tests)
  - [1.5 路线 A 动手实验（4 个）](#a-labs)
  - [1.6 路线 A 验收自测（5 题，含折叠答案）](#a-quiz)
- [第二部分｜路线 B：关系建模、`JOIN`、显式事务与 `AbortController`](#route-b)
  - [2.1 一对多建模、外键删除策略与 PostgreSQL 错误码翻译](#b-fk)
  - [2.2 三大实战 SQL 模式：`LEFT JOIN`、可写 CTE、`GROUP BY + COUNT`](#b-sql)
  - [2.3 应用层显式事务与连接池泄漏事故](#b-tx)
  - [2.4 服务端实时搜索、`AbortController` 取消竞态与 React 19 状态派生](#b-abort)
  - [2.5 路线 B 动手实验（4 个）](#b-labs)
  - [2.6 路线 B 验收自测（5 题，含折叠答案）](#b-quiz)
- [第三部分｜路线 C：多用户认证、密码学、`HttpOnly` Session 与防越权（IDOR）](#route-c)
  - [3.1 认证与授权全景时序图](#c-flow)
  - [3.2 密码存储底线：异步 `scrypt` + 随机盐 + `timingSafeEqual`](#c-crypto)
  - [3.3 `HttpOnly` Session Cookie vs `localStorage` JWT 深度对比](#c-session)
  - [3.4 全链路防越权（IDOR）与多租户迁移的两大暗坑](#c-idor)
  - [3.5 页面守卫 `redirect` vs 接口守卫 `401`（双重防线）](#c-guards)
  - [3.6 路线 C 动手实验（4 个安全攻防实验）](#c-labs)
  - [3.7 路线 C 验收自测（5 题，含折叠答案）](#c-quiz)
- [第四部分｜毕业练手：3 个独立全栈改造蓝图](#capstone)
- [第五部分｜从本地练习到公网生产：还差哪 6 块拼图？](#production-gap)

---

<a id="overview"></a>
## 全局地图：三次演进架构与 ER 关系

### 1. 三次提交如何把一个玩具项目变成完整全栈

在项目根目录的 PowerShell 中，你可以随时用 `git show --stat <commit>` 查看每一条路线改动了哪些文件，或用 `git diff <旧commit>..<新commit> -- <文件路径>` 看单个文件是怎么演进的：

```text
v0 单表 CRUD（79e2e01）
  └─ 只有 todos 一张表、无迁移版本、筛选放内存、0 测试、无登录
        │
        ▼ 路线 A（4a36478）：可演进的数据 + 可恢复的界面 + 可回归的测试
          ├─ db/migrations/001 + 002 + schema_migrations 跟踪表
          ├─ priority / due_date（DATE + TO_CHAR 防时区偏移 + Date.UTC 真实日历校验）
          ├─ 搜索 / 优先级筛选 + Next.js 16 异步 searchParams + 防抖同步 URL
          └─ Node 24 原生 node:test 零依赖单测
        │
        ▼ 路线 B（e6d3c10）：多表关系 + 原子事务 + 并发请求防竞态
          ├─ db/migrations/003：categories 表 + todos.category_id 外键 + todo_activity_logs
          ├─ LEFT JOIN + 可写 CTE（单次往返）+ LEFT JOIN GROUP BY COUNT 聚合
          ├─ pool.connect() 显式事务（清空已完成 & 删分类同时记审计日志）
          └─ 服务端实时搜索 + AbortController 取消过时请求 + React 19 状态派生
        │
        ▼ 路线 C（8a03442）：身份认证 + 会话安全 + 多租户防越权
          ├─ db/migrations/004：users + sessions + 全业务表 user_id + 分租户唯一索引
          ├─ node:crypto 异步 scrypt 随机盐哈希 + timingSafeEqual
          ├─ HttpOnly / SameSite=Lax Cookie + 数据库只存 SHA-256(token)
          └─ 页面 redirect("/login") + 全接口 401 + 全 SQL user_id 隔离 + 跨表分类归属校验
```

### 2. 当前数据库 5 张表的 ER 关系图

```text
┌──────────────────────────────┐
│            users             │
│──────────────────────────────│
│ PK  id                       │
│ UQ  LOWER(username)          │
│     password_hash (scrypt$)  │
│     created_at               │
└──────┬──────────┬─────────┬──┘
       │ 1:N      │ 1:N     │ 1:N (ON DELETE CASCADE)
       ▼          │         ▼
┌──────────────┐  │  ┌──────────────────────────────┐
│   sessions   │  │  │          categories          │
│──────────────│  │  │──────────────────────────────│
│ PK  id       │  │  │ PK  id                       │
│ FK  user_id  │  │  │ FK  user_id                  │
│ UQ  token_hash  │  │ UQ  (user_id, LOWER(name))   │
│     expires_at  │  │     color (CHECK 5 色)        │
└──────────────┘  │  └──────────────┬───────────────┘
                  │                 │ 1:N (ON DELETE SET NULL)
                  ▼                 ▼
       ┌────────────────────────────────────┐
       │               todos                │
       │────────────────────────────────────│
       │ PK  id                             │
       │ FK  user_id      (CASCADE)         │
       │ FK  category_id  (SET NULL, 可空)   │
       │     title        (CHECK 1..100)    │
       │     completed    (BOOLEAN)         │
       │     priority     (low/medium/high) │
       │     due_date     (DATE, 可空)       │
       │     created_at / updated_at        │
       └────────────────────────────────────┘

┌───────────────────────────────────────────┐
│            todo_activity_logs             │
│───────────────────────────────────────────│
│ PK  id                                    │
│ FK  user_id (ON DELETE CASCADE)           │
│     action / affected_count / summary     │
│     created_at                            │
└───────────────────────────────────────────┘
（另有一张元数据表 schema_migrations 记录已执行的迁移文件名）
```

### 3. 给 Android 工程师的 10 个核心心智对照

类比帮你 10 秒建立直觉，“关键差异”帮你避开照搬 Android 经验踩坑：

| Android / Kotlin 已知模型 | 本项目 A / B / C 对应实现 | 关键差异（千万别照搬） |
| --- | --- | --- |
| Room `Migration(1, 2)` | `db/migrations/00N_*.sql` + `schema_migrations` | 不靠注解生成表，SQL 手写且显式 `BEGIN/COMMIT`；老库直接跳过已执行文件名 |
| `LocalDate` vs `Instant` | PostgreSQL `DATE`（`TO_CHAR`）vs `TIMESTAMPTZ` | JS 没有原生 `LocalDate`，`pg` 会把 `DATE` 转成本地零点 `Date`，直接 `.toISOString()` 会差一天 |
| `SavedStateHandle` | URL 查询参数 `?filter=&priority=&category=&q=` | Web URL 不只抗刷新，还能复制分享给别人直接打开同一视图，且服务端首屏就能读到 |
| JUnit 纯函数单测 | Node 24 原生 `node:test` + `node:assert/strict` | 零第三方框架；依赖 `import type` 擦除与 `allowImportingTsExtensions` 直接跑 `.ts` |
| Room `@Relation` / 外键 | `LEFT JOIN` + 可写 CTE + `ON DELETE SET NULL` | PostgreSQL 错误码 `23505`/`23503` 需要自己在 API 层翻译成 `409`/`400` |
| Room `@Transaction` | `const client = await getPool().connect()` + `BEGIN/COMMIT` | 绝不能用 `pool.query("BEGIN")`；必须在 `finally` 调用 `client.release()` 否则耗尽连接池 |
| Kotlin Flow `collectLatest` | `useEffect` 清理函数里的 `AbortController.abort()` | `fetch` 被取消会抛 `AbortError`，必须在请求封装里放行，不能当断网报错 |
| Retrofit `Interceptor` 塞 Token | 浏览器自动管理 `HttpOnly` Cookie | 前端 JS 故意**读不到** Cookie（防 XSS）；浏览器同源请求自动带 Cookie |
| 客户端本地 `SharedPreferences` | PostgreSQL `sessions` 表 + `SHA-256(token)` | 会话状态留在服务端数据库，退出登录立即 `DELETE` 吊销，不靠客户端自己删本地缓存 |
| 登录页拦截（导航守卫） | `page.tsx` 的 `redirect("/login")` + 所有 API 的 `401` | 页面跳转只是体验防线；真正安全防线在每个 `/api/**` 的 `getCurrentUser()` 和每条 SQL 的 `AND user_id = $n` |

### 4. 建议学习方法（每条路线 60–90 分钟）

不要试图一口气读完三部分。按 **路线 A → 路线 B → 路线 C** 的顺序，每条路线严格走完 4 步：
1. **先用眼睛看**：跑 `npm run dev`，打开 `F12 → Network` 和 `Application → Cookies`，点一遍该路线的功能。
2. **对照源码拆代码**：打开文里提到的源码文件，对照这里的逐段解析看明白为什么每行都这么写（建议在 IDEA 里给服务端和客户端各打 1 个断点单步走一次）。
3. **亲手做完实验**：不要只看实验步骤，实际在浏览器 / PowerShell 敲一遍，看到 `400`、`409`、`(canceled)`、`401`、`404` 才算真正记住。
4. **合上文档答自测题**：先自己口述答案，再展开 `<details>` 核对遗漏点。

---

<a id="route-a"></a>
## 第一部分｜路线 A：表结构演进、URL 状态与零依赖单测

> 回放提交：`git show --stat 4a36478`

第一版 Todo Local 能跑，但它有 4 个“玩具特征”：表结构写死在一个 `schema.sql` 里、只有标题和完成态、刷新页面筛选就丢、没有任何自动化测试。路线 A 一次性解决这四个问题。

<a id="a-migrations"></a>
### 1.1 为什么真实项目不能只靠 `schema.sql`：版本化增量迁移

#### 问题：为什么改 `CREATE TABLE IF NOT EXISTS` 没用？

假设第一版已经执行过 `CREATE TABLE IF NOT EXISTS todos (id ..., title ..., completed ...)`。现在你要给待办加 `priority` 和 `due_date`。如果你只是把新列加回 `CREATE TABLE IF NOT EXISTS todos (...)` 再跑一次：
- PostgreSQL 发现 `todos` 表已经存在，**整条 `CREATE TABLE` 会被直接跳过**，旧表一列都不会多；
- 你不能 `DROP TABLE todos` 重建，因为那会把用户的存量待办全部清空！

#### 解法：迁移记录表 + 编号递增 SQL 文件

看仓库现在的组织方式：
- [db/migrations/001_initial_todos.sql](../db/migrations/001_initial_todos.sql)：第一版建表基准（保留 `IF NOT EXISTS` 让已有旧库也能平滑纳入管理）。
- [db/migrations/002_add_priority_and_due_date.sql](../db/migrations/002_add_priority_and_due_date.sql)：第二版增量升级。
- [scripts/db.mjs](../scripts/db.mjs) 里的 `applyMigrations(client)`：核心迁移引擎。

先看 `002_add_priority_and_due_date.sql` 里的三个关键设计：

```sql
ALTER TABLE todos
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS due_date DATE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'todos_priority_check'
  ) THEN
    ALTER TABLE todos
      ADD CONSTRAINT todos_priority_check
      CHECK (priority IN ('low', 'medium', 'high'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS todos_due_date_idx
  ON todos (due_date)
  WHERE due_date IS NOT NULL;
```

逐段看门道：
1. **`NOT NULL DEFAULT 'medium'`**：给已有数据的表加非空列，**必须提供 `DEFAULT`**。PostgreSQL 11+ 对常量默认值能毫秒级完成元数据变更，老行自动读到 `'medium'`，不需要全表锁表重写。
2. **`DO $$ ... pg_constraint ... $$`**：PostgreSQL 的 `ALTER TABLE ADD CONSTRAINT` 本身没有 `IF NOT EXISTS` 语法，所以用匿名 PL/pgSQL 块先查系统目录 `pg_constraint`，保证即使被重放也不会因为约束重名报错。
3. **部分索引（Partial Index，`WHERE due_date IS NOT NULL`）**：很多待办根本不设截止日期，如果给整列建普通索引，大量 `NULL` 行也会占索引页。部分索引只索引有截止日期的行，体积更小、维护更快。

再看 [scripts/db.mjs](../scripts/db.mjs) 中 `applyMigrations` 的核心流程：

```text
npm run db:migrate
  ├─ 1. CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at ...)
  ├─ 2. 读取 db/migrations/*.sql 并按字典序排序（001 → 002 → 003 → 004）
  ├─ 3. SELECT version FROM schema_migrations → 放入 Set
  └─ 4. 对每个不在 Set 里的迁移文件：
          BEGIN
            执行该文件 SQL
            INSERT INTO schema_migrations (version) VALUES ($1)
          COMMIT  （任一步失败则 ROLLBACK，不会出现“表改了一半但没记版本”或“记了版本但表没改”）
```

> **实战真坑复盘（路线 A 联调时亲手抓到的 `23505`）**：
> 路线 A E2E 测试第一次跑 `POST /api/todos` 时，PostgreSQL 突然报 `code: '23505', 键 (id)=(22) 已存在`。
> **根因**：`id INTEGER GENERATED BY DEFAULT AS IDENTITY` 允许你用客户端工具手动带 `id` 插入行，但手动指定 `id` 不会推进底层的自增序列 `todos_id_seq`；当程序下次不带 `id` 插入时，序列生成了已经被占用的旧号 `22`。
> **标准修复 SQL**（同步序列到 `MAX(id) + 1`）：
> ```sql
> SELECT setval(pg_get_serial_sequence('todos', 'id'), COALESCE((SELECT MAX(id) FROM todos), 0) + 1, false);
> ```

---

<a id="a-dates"></a>
### 1.2 `DATE` vs `TIMESTAMPTZ`、三层校验与“时区少一天”大坑

#### 为什么“截止日期”绝对不能走 `Date.toISOString()`？

对比两种完全不同的时间语义：
- `created_at` / `updated_at` 是**绝对时刻**（Instant）：全球同一秒发生，存 `TIMESTAMPTZ`，传 ISO 8601 字符串 `"2026-12-21T12:30:00.000Z"`。
- `due_date` 是**日历日期**（Calendar Date）：比如“12 月 25 日截止”，没有时分秒概念，存 PostgreSQL `DATE`。

如果直接 `SELECT due_date FROM todos`，在东八区（`UTC+8`）的 Windows 本机上会发生下面这场“灾难”：

```text
PostgreSQL 存的值：2026-12-25 (DATE)
  ↓ pg 驱动默认把 OID 1082 (DATE) 解析为 Node 进程本地时区零点
JS Date 对象：2026-12-25 00:00:00 GMT+0800
  ↓ 你像处理 created_at 一样调用 row.due_date.toISOString()
UTC 字符串："2026-12-24T16:00:00.000Z"
  ↓ 截取前 10 位给前端显示
屏幕上显示：2026-12-24  ← 凭空少了一天！！
```

**本项目的正例解法**（见 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `TODO_JOIN_COLUMNS`）：

```sql
TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date
```

让 PostgreSQL 直接在数据库侧把 `DATE` 格式化成纯文本 `"2026-12-25"`（空值仍为 `null`），`pg` 驱动原样返回 `string | null`，全程不经过 JS `Date` 的时区换算，彻底根治跨时区错一天问题。写入时用 `$3::date` 显式转换。

#### 为什么日期校验不能只写正则？

看 [validation.ts](../src/features/todos/validation.ts) 中的 `validateDueDate`：

```ts
const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
// 仅靠正则，下面这些都会通过，然后打到 PostgreSQL 触发 500：
//   "2026-13-01"（13月）
//   "2026-02-29"（2026 不是闰年）
//   "2026-04-31"（4月没有31号）

const date = new Date(Date.UTC(year, month - 1, day));
if (
  date.getUTCFullYear() !== year ||
  date.getUTCMonth() !== month - 1 ||
  date.getUTCDate() !== day
) {
  return { ok: false, error: "截止日期不是有效的日历日期。" };
}
```

**原理**：JavaScript 的 `Date.UTC(2026, 1, 29)` 不会抛异常，而是悄悄顺延成 `2026-03-01`（`month` 变成了 `2`，`day` 变成了 `1`）。反查一次年月日是否原样相等，就能零依赖识别闰年（`2024-02-29` 通过，`2026-02-29` 拦截返回 `400`）。

#### `PATCH` 的三态语义：`undefined` vs `null` vs 字符串

在 [types.ts](../src/features/todos/types.ts) 里：

```ts
export type TodoPatch = {
  title?: string;
  completed?: boolean;
  priority?: TodoPriority;
  dueDate?: string | null; // ← 关键：? 表示可省略，| null 表示可显式清空
  categoryId?: number | null;
};
```

| 前端发来的 JSON | 业务含义 | `patch.dueDate` 的值 |
| --- | --- | --- |
| `{ "title": "新标题" }` | 只改标题，**不动**截止日期 | `undefined` |
| `{ "dueDate": null }` | **清空**截止日期 | `null` |
| `{ "dueDate": "2026-12-31" }` | 把截止日期改为 12 月 31 日 | `"2026-12-31"` |

因此在 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `updateTodo` 里：
- **反例（会出 Bug）**：`if (patch.dueDate)` —— 当用户传 `{ "dueDate": null }` 想清除日期时，`null` 是假值，分支直接被跳过，永远清不掉！
- **正例**：`if (patch.dueDate !== undefined)` —— 只有键不存在时跳过；传 `null` 会把 `null` 推入 `values` 执行 `SET due_date = $1::date`，成功置空。

同样，[TodoItem.tsx](../src/features/todos/TodoItem.tsx) 的 `handleSave` 会逐字段比对草稿和原值，**只把真正发生变化的字段放进 `patch`**；若一个字段都没变，直接退出编辑不发网络请求。

#### 顺带一个 SQL 细节：为什么 `ILIKE` 搜索要转义 `%` 和 `_`？

看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `escapeLikePattern`：

```ts
function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}
// SQL 中配合：t.title ILIKE $n ESCAPE '\'
```

在 SQL `LIKE / ILIKE` 中，`%` 匹配任意长度字符、`_` 匹配任意单个字符。如果不做转义，用户搜索 `"50%"` 会变成 `%50%%`，意外命中 `"买 50 个苹果"`；搜索 `"_"` 会命中所有包含至少 1 个字符的待办！注意参数化查询 `$n` 防的是 **SQL 注入**，不负责转义 `LIKE` 通配符，两者各管一摊。

---

<a id="a-url"></a>
### 1.3 URL 作为状态源：Next.js 16 异步 `searchParams`、防抖同步与水合一致性

#### 完整双端数据流

```text
场景 1：用户打开或刷新 /?filter=active&priority=high&q=SQL
  浏览器 GET /?filter=active&priority=high&q=SQL
    → src/app/page.tsx（Server Component）
        ├─ const [..., searchParams] = await Promise.all([..., props.searchParams])
        ├─ parseTodoFilter / parseTodoPriorityFilter / parseSearchQuery 安全解析（非法值回退默认）
        ├─ getTodayIso(new Date()) 在服务端生成当天 YYYY-MM-DD
        └─ 传给 <TodoApp initialFilter="active" initialPriority="high" initialQuery="SQL" todayIso="2026-12-21" />
    → 浏览器收到已经按筛选渲染好的首屏 HTML → 水合接管

场景 2：用户在页面上修改筛选或打字搜索
  setFilter / setPriorityFilter / setSearchQuery（界面立刻响应）
    → useEffect 对比 nextQueryString !== lastSyncedQueryRef.current
    → 180ms 防抖后执行 router.replace("/?filter=active&q=SQL", { scroll: false })
    → 地址栏实时更新，但不会往浏览器历史栈里塞 20 条打字记录，也不会滚回页面顶部
```

#### 四个值得记住的工程细节

1. **Next.js 16 的 `PageProps<"/">`**（见 [src/app/page.tsx](../src/app/page.tsx)）：
   - `PageProps` 是 `next typegen` 生成的全局类型助手，无需手动 `import`。
   - Next.js 15/16 中 `props.searchParams` 是 **Promise**，必须 `await props.searchParams`；且同名重复参数（例如 `?filter=active&filter=completed`）会解析成 `string[]`，所以 [validation.ts](../src/features/todos/validation.ts) 用 `getSingleParam` 统一取首个值，防止直接 `.trim()` 报错。
2. **为什么用 `router.replace` 而不是 `router.push`？**
   - 如果用 `push`，每切一次筛选或改一次搜索词都会往浏览器历史记录压入一条，用户点一次浏览器「后退」回不到上一页，而是要在自己的筛选历史里退十几次。`replace` 原地更新地址栏，体验更自然。
3. **为什么 `lastSyncedQueryRef` 很重要？**
   - 组件首次挂载时，状态本来就是从当前 URL 的 `searchParams` 来的；如果不记录初始查询串直接进 `useEffect`，首屏加载完 180ms 后会白白多触发一次无意义的 `router.replace`。
4. **为什么 `todayIso` 在服务端算好再下发，而不在 `TodoItem` 里 `new Date()`？**
   - 假设服务器按 UTC 时区跑、浏览器在东八区，或者用户恰好在 23:59:59 请求页面、00:00:01 在浏览器水合：服务端算出“今天是 21 号（未逾期）”，浏览器算出“今天是 22 号（已逾期）”，React 水合时会发现 DOM 文本不一致而报 Hydration Mismatch 警告。统一由服务端算好 `todayIso` 作为纯字符串 props 传下去，两端永远一致。

---

<a id="a-tests"></a>
### 1.4 零依赖 `node:test` 单元测试体系

看 [package.json](../package.json) 和 [tsconfig.json](../tsconfig.json)：
- `package.json`：`"test": "node --test tests/*.test.ts"`
- `tsconfig.json`：`"noEmit": true` + `"allowImportingTsExtensions": true`

为什么不需要装 Jest 或 Vitest 就能直接测 TypeScript？
- 本机 Node v24 原生内置了 **`node:test`**（测试运行器）、**`node:assert/strict`**（严格断言库）以及 **Type Stripping**（原生擦除 `.ts` 中的类型注解直接执行）。
- `validation.ts` 和 `selectors.ts` 只使用 `import type` 导入类型（运行前会被直接擦掉），本身是纯函数、不依赖 React 或 PostgreSQL，所以测试文件直接 `import { ... } from "../src/features/todos/validation.ts"` 就能在 **100 多毫秒** 内跑完全部用例。
- 提示：运行 `npm test` 时看到的 `MODULE_TYPELESS_PACKAGE_JSON` 警告是因为 `package.json` 没设 `"type": "module"`，Node 检测到 `import` 语法后自动切到 ESM 解析，属于无害提示（这也是之前根目录脚本用 `.mjs` 后缀的原因）。

---

<a id="a-labs"></a>
### 1.5 路线 A 动手实验

1. **实验 A1｜验证增量迁移幂等性**：
   ```powershell
   npm run db:migrate
   ```
   观察终端输出“所有迁移已是最新（共 4 个）”。思考：为什么不能把新字段直接改回 `001_initial_todos.sql`？
2. **实验 A2｜体验 URL 状态记忆与非法参数兜底**：
   - 启动 `npm run dev` 并登录后，点选「未完成」+「高」，在搜索框输入任意关键词，观察地址栏实时变成 `/?filter=active&priority=high&q=...`。
   - 按 `F5` 刷新整页，确认所有筛选和搜索框内容原样恢复。
   - 手动把地址栏改成 `http://localhost:3000/?filter=invalid&priority=p99&category=abc` 回车，确认页面安全回退到默认态而不是崩溃。
3. **实验 A3｜绕过前端向 API 发“伪合法日期”**：
   - 在已登录浏览器的 `F12 → Console` 里执行：
   ```js
   await fetch("/api/todos", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ title: "测试伪日期", dueDate: "2026-02-29" }),
   }).then(async (r) => ({ status: r.status, body: await r.json() }));
   ```
   预期返回 `{ status: 400, body: { error: "截止日期不是有效的日历日期。" } }`。再把日期改成 `"2026-12-25"` 发一次，检查返回的 `todo.dueDate` 严格等于 `"2026-12-25"`（没有少一天！）。
4. **实验 A4｜写一条自己的单测**：
   - 打开 [tests/validation.test.ts](../tests/validation.test.ts)，在 `validateDueDate` 用例里加一行 `assert.equal(validateDueDate("2026-04-31").ok, false);`，执行 `npm test` 感受 150ms 反馈循环。

---

<a id="a-quiz"></a>
### 1.6 路线 A 验收自测

1. 给已有数据的 `todos` 表新增列时，为什么修改 `CREATE TABLE IF NOT EXISTS` 无效？`applyMigrations` 为什么要在每个迁移文件外单独包 `BEGIN / COMMIT`？
2. 为什么不能对 `pg` 返回的 `DATE` 列调用 `.toISOString()`？本项目怎么解决？
3. 在 `PATCH /api/todos/:id` 中，后端怎么区分“用户不想改 `dueDate`”和“用户想把 `dueDate` 清空”？如果把 `updateTodo` 里的判断误写成 `if (patch.dueDate)` 会发生什么？
4. 如果用户在输入框搜索 `"100%"`，为什么只用参数化查询 `$1` 还不够，还要调用 `escapeLikePattern`？
5. 为什么 `TodoApp` 同步 URL 用的是 `router.replace(..., { scroll: false })` 而不是 `router.push(...)`？

<details>
<summary>点击展开路线 A 参考答案</summary>

1. `CREATE TABLE IF NOT EXISTS` 在表已存在时会整条跳过，不会新增列；必须通过追加新的编号迁移文件用 `ALTER TABLE` 演进。每个迁移包在独立事务里，是为了让“执行 DDL SQL”和“向 `schema_migrations` 写入版本号”原子生效，中途报错整体 `ROLLBACK`，不会留下改了一半的表或错误的迁移记录。
2. `pg` 默认把 PostgreSQL `DATE` 解析为本地时区 00:00:00 的 JS `Date`；在东八区调用 `.toISOString()` 转 UTC 会变成前一天的 `16:00:00Z`，导致日期少一天。本项目在 SQL 中用 `TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date` 直接返回纯日历字符串，全程不经过时区换算。
3. 未提供该字段时 `patch.dueDate` 是 `undefined`；显式清除时请求体传 `{ "dueDate": null }`，`patch.dueDate` 是 `null`。如果误写成 `if (patch.dueDate)`，`null` 是假值会跳过更新分支，导致用户永远无法清除截止日期；必须写 `if (patch.dueDate !== undefined)`。
4. 参数化查询 `$1` 只防止 SQL 注入（输入不会被解析为 SQL 语句），但值里的 `%` 和 `_` 在 `ILIKE` 中仍会被当作通配符。必须用 `escapeLikePattern` 转义 `\`、`%`、`_` 并配合 `ESCAPE '\'`，才能按字面搜索 `"100%"`。
5. `router.push` 会把每一次筛选/搜索变化都压入浏览器历史栈，导致点「后退」要退无数次才能离开页面；`router.replace` 原地替换当前历史项，且 `{ scroll: false }` 防止切换筛选时页面突然跳回顶部。

</details>

---

<a id="route-b"></a>
## 第二部分｜路线 B：关系建模、`JOIN`、显式事务与 `AbortController`

> 回放提交：`git show --stat e6d3c10`

单表 Demo 只能练语法；真正进入后端与前端深水区，一定会撞上四个硬骨头：**表与表的外键关系怎么选删除策略？多表查询怎么避免 N+1 次查库？多条写 SQL 怎么保证原子性？高频异步搜索怎么避免旧响应覆盖新结果？**

<a id="b-fk"></a>
### 2.1 一对多建模、外键删除策略与 PostgreSQL 错误码翻译

看 [db/migrations/003_add_categories_and_activity_logs.sql](../db/migrations/003_add_categories_and_activity_logs.sql)：

```sql
ALTER TABLE todos
  ADD COLUMN IF NOT EXISTS category_id INTEGER
  REFERENCES categories (id)
  ON DELETE SET NULL;
```

#### 三种外键 `ON DELETE` 策略怎么选？

| 策略 | 删除父表行（例如删「工作」分类）时会发生什么 | 本项目用在哪个关系 |
| --- | --- | --- |
| **`ON DELETE SET NULL`** | 子表保留，`todos.category_id` 自动变为 `NULL`（未分类） | `todos.category_id → categories.id`（用户删分类绝不该连带销毁待办！） |
| **`ON DELETE CASCADE`** | 自动级联删除子表所有关联行 | `sessions.user_id → users.id`、`todos.user_id → users.id`（注销账号时连带清掉会话和私有数据） |
| **`ON DELETE RESTRICT`（默认）** | 只要还有待办引用该分类，数据库直接拒绝删除并抛 `23503` | 财务账单/强约束主数据常用，这里对个人待办太繁琐，未选用 |

#### 为什么防重名一定要靠数据库唯一索引，而不是先 `SELECT` 再 `INSERT`？

```text
没有唯一索引，靠应用层“先查后插”时的并发穿透：
  请求 1：SELECT ... WHERE LOWER(name) = '工作'  → 0 行（觉得不重名）
  请求 2：SELECT ... WHERE LOWER(name) = '工作'  → 0 行（也觉得不重名）
  请求 1：INSERT INTO categories ('工作')        → 成功
  请求 2：INSERT INTO categories ('工作')        → 也成功！！库里出现两条「工作」
```

有了数据库层的表达式唯一索引（路线 B 是 `LOWER(name)`，路线 C 升级为 `(user_id, LOWER(name))`）：两条并发请求同时 `INSERT` 时，PostgreSQL 内部锁保证只有一条成功，另一条必然抛 **`code = '23505'`**。

#### 把数据库错误码翻译成语义化的 HTTP 状态码

看 [src/lib/db.ts](../src/lib/db.ts) 的 `getPgErrorCode(error)` 和各路由的捕获：

| PostgreSQL 错误码 | 含义 | 本项目对应场景 | 返回的 HTTP 状态码 |
| --- | --- | --- | --- |
| `23505` | `unique_violation`（唯一约束冲突） | 分类重名、注册用户名重复 | **`409 Conflict`** |
| `23503` | `foreign_key_violation`（外键不存在） | 提交了已删除的 `categoryId` | **`400 Bad Request`** |
| 其他未知数据库异常 | 连接断开、磁盘满、SQL 语法错等 | 数据库宕机等 | **`500 Internal Server Error`**（只打服务端日志，不泄露内部堆栈） |

---

<a id="b-sql"></a>
### 2.2 三大实战 SQL 模式：`LEFT JOIN`、可写 CTE、`GROUP BY + COUNT`

#### 模式 1：`LEFT JOIN` vs `INNER JOIN`

看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `listTodos`：

```sql
SELECT
  t.id, t.title, t.completed, t.priority,
  TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date,
  t.category_id, c.name AS category_name, c.color AS category_color,
  t.created_at, t.updated_at
FROM todos t
LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id
WHERE t.user_id = $1 ...
```

- **为什么不能用 `INNER JOIN`？** `INNER JOIN` 只保留两表都匹配的行，所有 `category_id IS NULL`（未分类）的待办都会被过滤掉！`LEFT JOIN` 保证左表 `todos` 全部保留，没匹配到分类时 `category_name` 和 `category_color` 为 `null`，交由 `mapTodoRow` 组装成 `category: null`。
- **对比 N+1 查询**：如果先查 50 条待办，再循环 50 次 `SELECT * FROM categories WHERE id = ...`，就是典型的 N+1 性能灾难；`LEFT JOIN` 一次往返全部带回。

#### 模式 2：可写 CTE（Writable CTE）——写完顺带 `JOIN` 一次往返

普通 SQL 里 `INSERT INTO todos ... RETURNING *` 只能返回 `todos` 表自身的列（只有 `category_id`，没有分类的 `name` 和 `color`）。PostgreSQL 支持把写语句放进 `WITH`（公共表表达式，CTE），外层直接拿它去 `LEFT JOIN`：

```sql
WITH updated AS (
  UPDATE todos
  SET category_id = $1, updated_at = NOW()
  WHERE id = $2 AND user_id = $3
  RETURNING *
)
SELECT t.id, ..., c.name AS category_name, c.color AS category_color, ...
FROM updated t
LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id
```

这样做既省掉第二次数据库查询（少一次网络 RTT），又天然保证了返回的数据与刚才写入的是同一份原子快照。见 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的 `createTodo` 和 `updateTodo`。

#### 模式 3：`LEFT JOIN + GROUP BY + COUNT(t.id)::int` 聚合统计

看 [categoryRepository.ts](../src/features/todos/categoryRepository.ts) 的 `listCategories`：

```sql
SELECT
  c.id, c.name, c.color,
  COUNT(t.id)::int AS todo_count,
  c.created_at
FROM categories c
LEFT JOIN todos t ON t.category_id = c.id AND t.user_id = c.user_id
WHERE c.user_id = $1
GROUP BY c.id
ORDER BY c.created_at ASC, c.id ASC
```

这里有**两个新手必踩的 SQL 坑**：
1. **`COUNT(t.id)` 不能写成 `COUNT(*)`**：当「生活」分类下有 0 条待办时，`LEFT JOIN` 仍然会产出 1 行（右表列全为 `NULL`）。`COUNT(*)` 会数出 `1`（大错特错！），而 `COUNT(t.id)` 只数非 `NULL` 的 `t.id`，正确得出 `0`。
2. **为什么要写 `::int`？** PostgreSQL 的 `COUNT()` 返回类型是 `BIGINT`（64 位整数），超出 JS `number` 的安全整数范围，所以 `pg` 驱动默认把 `BIGINT` 解析成 **字符串 `"3"`**！加上 `::int` 显式转成 32 位整数，前端拿到的 `todoCount` 才是真正的 `number`。

---

<a id="b-tx"></a>
### 2.3 应用层显式事务与连接池泄漏事故

点击「清空已完成」时，后端需要做两件事：① `DELETE FROM todos WHERE user_id = $1 AND completed = TRUE`；② `INSERT INTO todo_activity_logs ...` 记下审计日志。如果第 1 步成功了、第 2 步数据库刚好报错，就会出现“待办被删了但审计日志没记”的不一致状态。

#### 反例 vs 正例

```text
✗ 错误写法（事务完全失效）：
  await pool.query("BEGIN");          // 可能借到连接 #1
  await pool.query("DELETE ...");     // 可能借到连接 #2（不在事务里，直接自动提交！）
  await pool.query("INSERT log ..."); // 可能借到连接 #3
  await pool.query("COMMIT");         // 回到连接 #1 提交了一个空事务

✓ 正确写法（见 todoRepository.ts 的 clearCompletedTodos）：
  const client = await getPool().connect(); // 独占借出连接 #1
  try {
    await client.query("BEGIN");
    const deleted = await client.query("DELETE ... RETURNING id, title", [userId]);
    if (deletedCount > 0) {
      await client.query("INSERT INTO todo_activity_logs ...", [...]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release(); // 无论成功还是抛错，都必须把连接 #1 归还给连接池！
  }
```

> **如果不写 `finally { client.release(); }` 会怎样？**
> 看 [src/lib/db.ts](../src/lib/db.ts)：本项目的连接池配置是 `max: 5`、`connectionTimeoutMillis: 5_000`。一旦某条异常路径漏掉了 `client.release()`，那个连接就永久“失踪”了；漏 5 次之后连接池彻底枯竭，**整个网站所有接口都会卡住 5 秒然后全面报 500**！

---

<a id="b-abort"></a>
### 2.4 服务端实时搜索、`AbortController` 取消竞态与 React 19 状态派生

#### 什么是异步请求竞态（Race Condition）？

```text
没有 AbortController 时，用户快速连续敲入 "n" → "nex"：
  t = 0ms   输入 "n"   → 发请求 #1：GET /api/todos?q=n     （返回多、慢，耗时 600ms）
  t = 80ms  输入 "nex" → 发请求 #2：GET /api/todos?q=nex   （命中少、快，耗时 60ms）
  t = 140ms 请求 #2 返回 → 屏幕正确显示匹配 "nex" 的 1 条待办
  t = 600ms 请求 #1 才姗姗来迟 → 覆盖 state！输入框里明明写着 "nex"，屏幕却显示 "n" 的 15 条结果！
```

Android / Kotlin 工程师用 Flow 的 **`collectLatest`** 解决它；在浏览器与 Node.js 标准 Web API 里，对应武器就是 **`AbortController`**。

#### 三层配合拆解

1. **发起与取消（[TodoApp.tsx](../src/features/todos/TodoApp.tsx)）**：
   ```ts
   useEffect(() => {
     if (activeSearchKey === null) return;
     const controller = new AbortController();

     void listTodosRequest({ filter, priority: priorityFilter, category: categoryFilter, query: trimmedSearchQuery }, controller.signal)
       .then((results) => {
         if (!controller.signal.aborted) {
           setServerSearch({ key: activeSearchKey, todos: results, error: null });
         }
       })
       .catch((error: unknown) => {
         if (isAbortError(error) || controller.signal.aborted) return; // 主动取消，静默忽略
         setServerSearch({ key: activeSearchKey, todos: [], error: getTodoErrorMessage(error) });
       });

     return () => {
       controller.abort(); // 下次输入变化或组件卸载时，立刻中止上一次在途 fetch！
     };
   }, [activeSearchKey, categoryFilter, filter, priorityFilter, trimmedSearchQuery]);
   ```
2. **React 19 的无同步 `setState` 派生技巧**：
   - 你可能习惯在 `useEffect` 第一行写 `setIsSearching(true)`，但在 React 19 + `eslint-config-next` 的 `react-hooks/set-state-in-effect` 规则下这是反模式（会触发多余同步重渲染）。
   - 本项目把 `activeSearchKey`（本次请求的完整查询签名）存进 `serverSearch.key`，渲染期纯计算：
     `const isSearchingServer = activeSearchKey !== null && serverSearch?.key !== activeSearchKey;`
   - 效果更妙：**在服务端响应回来之前，屏幕先展示本地纯函数即时筛选结果（零白屏、零闪烁），同时右上角轻提示“服务端检索中…”，响应回来后无缝切换到 PostgreSQL `ILIKE` 权威结果**！
3. **关键防坑：`AbortError` 不能误报成“连接不到本地服务器”**（[todoApi.ts](../src/features/todos/todoApi.ts)）：
   ```ts
   try {
     response = await fetch(url, init);
   } catch (error) {
     // 如果漏掉下面这 3 行，每次打字取消旧请求都会落入 catch，弹出红色断网提示！
     if (isAbortError(error) || init.signal?.aborted) {
       throw error;
     }
     throw new TodoApiError("连接不到本地服务器……", 0);
   }
   ```
   看 [tests/todoApi.test.ts](../tests/todoApi.test.ts)：我们专门通过 mock `globalThis.fetch` 写了两条单测，一条验证 `controller.abort()` 必须原样抛出 `AbortError`（绝不能变成 `TodoApiError`），另一条验证真正的 `TypeError("fetch failed")` 才包装成 `TodoApiError(status = 0)`。

---

<a id="b-labs"></a>
### 2.5 路线 B 动手实验

1. **实验 B1｜在 Chrome DevTools 里亲眼抓到 `(canceled)`**：
   - 打开 `F12 → Network`，筛选 `Fetch/XHR`，把网络节流临时切到 **`Slow 3G`**（让请求变慢以便观察）。
   - 在搜索框里快速连续打字 `a` → `ab` → `abc` → `abcd`。
   - 观察 Network 面板：前 3 条 `GET /api/todos?q=...` 状态栏全部变成红色 **`(canceled)`**，只有最后一条 `?q=abcd` 返回 `200`，且页面上**不会**闪现断网错误！（测完记得把节流切回 `No throttling`。）
2. **实验 B2｜亲测外键 `ON DELETE SET NULL` 与事务日志**：
   - 点 `+ 新分类` 创建一个「实验分类」（选琥珀黄），给这个分类新增 1 条待办。
   - 点「实验分类」芯片右侧的 `×` 并确认删除。
   - 验证两件事：① 刚才那条待办**还在列表里**，分类徽章消失（切到「未分类」能找到它）；② 展开卡片底部的「最近事务操作日志」，看到一条带精确影响条数的删除分类日志。
3. **实验 B3｜触发 `409 Conflict` 与 `400` 外键错误**：
   - 尝试新建一个已存在的分类名（例如 `工作`），在 Network 里查看 `POST /api/categories` 返回 **`409`**。
   - 在已登录浏览器 `Console` 里发一条不存在的 `categoryId`：
   ```js
   await fetch("/api/todos", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ title: "测试坏外键", categoryId: 999999 }),
   }).then(async (r) => ({ status: r.status, body: await r.json() }));
   ```
   预期返回 `400`（`"所选分类不存在或无权使用。请刷新后重试。"`），而不是 `500`。
4. **实验 B4｜体验「清空已完成」原子事务**：
   - 新建一条临时测试待办并勾选完成 → 点工具栏「清空已完成」并确认 → 展开底部「最近事务操作日志」核对记录，再刷新页面确认待办已彻底删库且日志已持久化。

---

<a id="b-quiz"></a>
### 2.6 路线 B 验收自测

1. 为什么删除分类选 `ON DELETE SET NULL` 而不是 `ON DELETE CASCADE`？哪种表关系更适合 `ON DELETE CASCADE`？
2. 为什么防止分类重名要在数据库建唯一索引，而不能只靠代码里“先 `SELECT` 检查再 `INSERT`”？
3. 在 `listCategories` 中，为什么写成 `COUNT(t.id)::int` 而不是 `COUNT(*)`？去掉 `::int` 在 JS 里会拿到什么类型？
4. 为什么不能连续调用 `pool.query("BEGIN")`、`pool.query("DELETE ...")`、`pool.query("COMMIT")` 来做事务？忘记 `client.release()` 的直接后果是什么？
5. 在 `TodoApp` 连续输入搜索词时，`AbortController` 是怎么和 `useEffect` 配合工作的？如果 `todoApi.ts` 没有 `isAbortError` 判断会发生什么？

<details>
<summary>点击展开路线 B 参考答案</summary>

1. 分类只是待办的标签/归类，用户删掉分类并不希望丢失里面的待办内容，所以用 `ON DELETE SET NULL` 保留待办并自动变成未分类。而像 `sessions.user_id → users.id` 这种从属生命周期完全绑定父记录的关系，适合用 `ON DELETE CASCADE` 随主记录一起清理。
2. 应用层“先查后插”不是原子操作，两个并发请求可能同时查到 0 行然后双双插入成功，产生脏数据。数据库唯一索引由存储引擎加锁裁决，必然只有一个成功、另一个抛 `23505`，后端捕获后返回 `409 Conflict` 即可。
3. 因为用的是 `LEFT JOIN`，0 条待办的空分类在结果集中仍占 1 行（右表 `t.id` 为 `NULL`）；`COUNT(*)` 会把空分类误算成 `1`，`COUNT(t.id)` 忽略 `NULL` 才能正确算成 `0`。PostgreSQL `COUNT` 默认返回 `BIGINT`，`pg` 驱动会把它转成 `string`（例如 `"0"`），加 `::int` 才会拿到真正的 JS `number`。
4. `pool.query()` 每次都可能从连接池随机取出不同连接，导致 `BEGIN` 和后续 SQL 不在同一个数据库连接里，事务完全失效；必须用 `pool.connect()` 借出单个 `client`。漏掉 `finally { client.release(); }` 会导致连接泄漏，连接池 `max: 5` 很快耗尽，后续所有请求超时报 `500`。
5. 每次 `activeSearchKey` 变化时，React 先执行上一次 `useEffect` 返回的清理函数 `controller.abort()`，取消旧的在途 `fetch`，再创建新的 `AbortController` 发新请求。如果 `todoApi.ts` 的 `catch` 不先放行 `AbortError`，每次取消旧请求都会被包装成 `TodoApiError("连接不到本地服务器")`，导致页面每敲一个字就报错。

</details>

---

<a id="route-c"></a>
## 第三部分｜路线 C：多用户认证、密码学、`HttpOnly` Session 与防越权（IDOR）

> 回放提交：`git show --stat 8a03442`

前两步让你具备了做一个好用本地工具的能力；路线 C 跨过的是**能不能开放给多人使用**的安全门槛。全栈安全有两个绝不能混淆的词：
- **认证（Authentication / AuthN）**：证明“你是谁”（注册、登录、Cookie 核验会话）。
- **授权（Authorization / AuthZ）**：核验“你有没有权限操作这条资源”（全链路 `user_id` 隔离与防越权）。

<a id="c-flow"></a>
### 3.1 认证与授权全景时序图

```text
浏览器（用户 alice）                  Next.js 服务端（Node.js）                   PostgreSQL
       │                                        │                                      │
       │── POST /api/auth/register ────────────▶│                                      │
       │   { username, password }               │── hashPassword (异步 scrypt + 随机盐) │
       │                                        │── BEGIN ────────────────────────────▶│
       │                                        │   INSERT users / 认领存量或建默认分类   │
       │                                        │   COMMIT ───────────────────────────▶│
       │                                        │── rawToken = randomBytes(32)         │
       │                                        │── tokenHash = SHA-256(rawToken)      │
       │                                        │── INSERT sessions (token_hash) ─────▶│
       │◀── 201 { user } ───────────────────────│                                      │
       │    Set-Cookie: todo_session=<rawToken>; HttpOnly; SameSite=Lax; Path=/        │
       │                                        │                                      │
       │   （此后任何同源请求，浏览器自动带上 Cookie，前端 JS 完全碰不到 rawToken）           │
       │                                        │                                      │
       │── PATCH /api/todos/15 ────────────────▶│                                      │
       │   Cookie: todo_session=<rawToken>      │── getCurrentUser():                  │
       │   { title: "改名", categoryId: 99 }     │     SHA-256(cookie) 查 sessions JOIN users
       │                                        │     未命中/过期 → 401                 │
       │                                        │── assertCategoryBelongsToUser(user.id, 99)
       │                                        │     不属于 alice → 400（拦住跨表 IDOR）│
       │                                        │── UPDATE todos WHERE id=15 AND user_id=alice.id
       │                                        │     0 行（属于 bob 或不存在）→ 404     │
       │◀── 200 { todo } ───────────────────────│                                      │
       │                                        │                                      │
       │── POST /api/auth/logout ──────────────▶│── DELETE sessions WHERE token_hash=$1▶│
       │◀── 204 + 过期空 Cookie ─────────────────│   （旧令牌瞬间在服务端作废）             │
```

---

<a id="c-crypto"></a>
### 3.2 密码存储底线：异步 `scrypt` + 随机盐 + `timingSafeEqual`

看 [src/features/auth/crypto.ts](../src/features/auth/crypto.ts)：

#### 为什么密码存储必须同时满足这四条？

| 方案 | 安全性 | 问题在哪里 |
| --- | --- | --- |
| 明文存库 | 灾难 | 拖库或日志误打直接全军覆没 |
| `MD5` / `SHA-256(password)` | 极弱 | 计算太快（GPU 每秒数十亿次）；相同密码哈希相同，彩虹表秒破 |
| `SHA-256(salt + password)` | 仍不够 | 防住了彩虹表，但依然太快，离线 GPU 暴力字典破解毫无压力 |
| **本项目：异步 `scrypt` + 16 字节随机盐 + `timingSafeEqual`** | **生产级** | 故意消耗 CPU + 内存拖慢离线暴力破解；每人每密码独立随机盐；常量时间比对防时序侧信道 |

重点看三个容易忽略的代码细节：
1. **为什么不用 `scryptSync` 而要自己包成异步 `scryptAsync`？**
   - `scrypt` 设计上就是要耗时约 30–80ms 来拖慢攻击者。Node.js 的 JS 主线程是单线程事件循环：如果用同步 `scryptSync`，每次登录都会把整个服务器彻底冻结几十毫秒，20 个并发登录就能卡死全站！异步 `scrypt` 会把重计算交给 libuv 后台线程池，主线程照常处理其他请求。
2. **为什么用 `timingSafeEqual` 而不是 `actualHex === expectedHex`？**
   - 普通字符串比较 `===` 一旦发现第 1 个字符不相等就立刻返回 `false`，比较耗时与“前几个字节匹配”微弱相关，理论上可被统计测量（时序侧信道攻击）。`timingSafeEqual(bufA, bufB)` 始终把所有字节逐位异或完再返回结果，耗时恒定（注意调用前必须先校验两 Buffer 长度一致，否则 Node 会抛 `RangeError`）。
3. **为什么 [validation.ts](../src/features/auth/validation.ts) 的 `validatePassword` 不调用 `.trim()`？**
   - 用户名去掉首尾空白是防手滑；但密码允许首尾空格（例如短语密码 `" my secret "`），擅自 `trim()` 会破坏用户真实密码。
4. **防用户名枚举（[api/auth/login/route.ts](../src/app/api/auth/login/route.ts)）**：
   - 找不到用户时返回 `401 "用户名或密码错误。"`；密码不匹配时**也返回完全相同的** `401 "用户名或密码错误。"`。绝不返回“该用户不存在”，否则攻击者可以批量扫接口探测谁注册了你的系统。

---

<a id="c-session"></a>
### 3.3 `HttpOnly` Session Cookie vs `localStorage` JWT 深度对比

很多初学者教程喜欢教“登录返回 JWT，前端存 `localStorage`，每次 `fetch` 手动塞 `Authorization: Bearer ...`”。为什么本项目刻意选了 **服务端 Session + `HttpOnly` Cookie**？

| 维度 | `localStorage` 存 JWT | 服务端 Session + `HttpOnly` Cookie（本项目） |
| --- | --- | --- |
| **遇到 XSS 注入脚本时** | 任意第三方脚本一行 `localStorage.getItem("token")` 直接偷走凭证 | `HttpOnly` 禁止所有 JS 读取 Cookie（`document.cookie` 看不到它），显著缩小攻击面 |
| **退出登录 / 强制踢下线** | JWT 一旦签发在过期前天然有效，要吊销还得自己维护黑名单 | 直接 `DELETE FROM sessions WHERE token_hash = $1`，**毫秒级立即作废** |
| **数据库泄露会话表时** | 无状态不存表（但如果签名密钥泄露则可伪造任意用户令牌） | 本项目 `sessions` 表只存 `SHA-256(rawToken)`，拖库也还原不出可登录的原始 Cookie |
| **前端代码复杂度** | 每个 `fetch` 都要手动读存刷新 Header | 浏览器同源请求自动接收与携带，[todoApi.ts](../src/features/todos/todoApi.ts) **一行代码都不用改**！ |
| **CSRF 风险** | 不自动携带，免疫传统 CSRF | 必须配合 `SameSite=Lax`（本项目已配），跨站表单/AJAX 不会携带 Cookie |

#### `Set-Cookie` 里的 `COOKIE_SECURE` 为什么做成环境变量？

看 [src/features/auth/session.ts](../src/features/auth/session.ts)：

```ts
cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.COOKIE_SECURE === "true",
  path: "/",
  expires: expiresAt,
  maxAge: SESSION_TTL_SECONDS,
});
```

这是路线 C 实战中特别真实的工程细节：
- 线上 HTTPS 生产环境**必须**带上 `Secure` 标志（防止 Cookie 在明文 HTTP 上裸奔），所以部署时配置 `COOKIE_SECURE=true`；
- 但如果你在本机跑 `npm run build && npm run start` 走的是 `http://127.0.0.1:3000`（纯 HTTP），如果代码写死 `secure: process.env.NODE_ENV === "production"`，非浏览器 HTTP 客户端（PowerShell / curl）甚至部分本地环境就不会回传 Cookie，导致怎么登录都还是未登录！改成显式开关 `COOKIE_SECURE=true` 既不牺牲生产安全性，也让本地生产构建验证丝滑跑通。

---

<a id="c-idor"></a>
### 3.4 全链路防越权（IDOR）与多租户迁移的两大暗坑

把单人应用改造成多用户系统时，90% 的 bug 和安全漏洞出在这两个地方：

#### 暗坑 1：忘了把全局唯一索引升级成按用户唯一 + 历史存量数据变孤儿

1. **索引升级**（[db/migrations/004_add_users_and_sessions.sql](../db/migrations/004_add_users_and_sessions.sql)）：
   - 路线 B 建的是全局 `CREATE UNIQUE INDEX categories_name_lower_unique_idx ON categories (LOWER(name))`。
   - 如果路线 C 只加了 `user_id` 列却忘了删旧索引，那么 `alice` 有了「工作」分类后，`bob` 永远无法创建自己的「工作」分类！所以必须 `DROP INDEX` 后重建 `(user_id, LOWER(name))`。
2. **存量数据平滑认领**（[authRepository.ts](../src/features/auth/authRepository.ts) 的 `registerUser`）：
   - 路线 A/B 期间本地库里已经有 20 条待办，迁移 `004` 加上 `user_id` 列后，这些老行的 `user_id` 是 `NULL`。
   - `registerUser` 在注册事务里检查：如果当前 `users` 表原本是空的（你是首位注册的本地用户），就顺手执行 `UPDATE todos/categories/todo_activity_logs SET user_id = $1 WHERE user_id IS NULL` 把历史数据全部无缝归属给你；从第 2 个用户开始，每人只拿到完全独立的 3 个默认分类和空白清单。

#### 暗坑 2：两种 IDOR（越权）——单表越权 & 隐蔽的跨表外键越权

**铁律**：后端接口**永远只认 `const user = await getCurrentUser()` 拿到的 `user.id`**，绝不接收前端请求体里传来的 `userId`！

- **单表直接越权（已堵死）**：
  - 假设用户 B 猜出用户 A 有一条 `id = 27` 的待办，直接发 `DELETE /api/todos/27` 或 `PATCH /api/todos/27`。
  - 看 [todoRepository.ts](../src/features/todos/todoRepository.ts)：SQL 永远带着 **`WHERE id = $1 AND user_id = $2`**。对用户 B 来说命中 0 行，接口统一返回 **`404`**（注意：返回 `404` 而不是 `403`，这样连“`id = 27` 这条待办到底存不存在”都不会泄露给攻击者！）。
- **极其隐蔽的跨表外键越权（很多人会漏！）**：
  - 假设用户 A 有一个私密分类 `id = 6`（叫「跳槽计划」）。用户 B 虽然改不了用户 A 的待办，但如果用户 B 给**自己**新建待办时故意传 `{ "title": "试探", "categoryId": 6 }` 会怎样？
  - PostgreSQL 的外键 `REFERENCES categories(id)` 只管“`6` 在 `categories` 表里存在”，**它不知道 `6` 属于谁**！如果后端不做归属校验，不仅写入会成功，而且随后 `LEFT JOIN` 甚至可能把用户 A 的私密分类名「跳槽计划」泄露到用户 B 的响应里！
  - 看 [todoRepository.ts](../src/features/todos/todoRepository.ts) 的双保险：
    1. 写入前：`createTodo` 与 `updateTodo` 强制先执行 `assertCategoryBelongsToUser(userId, categoryId)`（查 `SELECT 1 FROM categories WHERE id = $1 AND user_id = $2`），不归属当前用户直接抛 `CategoryOwnershipError`，路由层返回 `400`；
    2. 读取时：`LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id` 再加一层同租户关联保险。

---

<a id="c-guards"></a>
### 3.5 页面守卫 `redirect` vs 接口守卫 `401`（双重防线）

- **页面守卫（给人类用户看）**：
  - [src/app/page.tsx](../src/app/page.tsx) 顶部：`const user = await getCurrentUser(); if (!user) { redirect("/login"); }`
  - [src/app/login/page.tsx](../src/app/login/page.tsx) 顶部：`const user = await getCurrentUser(); if (user) { redirect("/"); }`
  - **Next.js 关键陷阱**：`redirect()` 不是普通 `return`，它在内部通过抛出一个特殊的 `NEXT_REDIRECT` 错误来中断组件树渲染。**千万不要把 `redirect()` 写进 `try { ... } catch (e) { ... }`**，否则你自己的 `catch` 会把它当普通异常吞掉导致重定向失效！
- **接口守卫（防绕过页面的直接 HTTP 调用）**：
  - `/api/todos`、`/api/todos/[id]`、`/api/todos/clear-completed`、`/api/categories`、`/api/categories/[id]` 每一个 Route Handler 入口第一件事都是 `getCurrentUser()`，为 `null` 立刻返回 `401`。
  - 记住：**前端隐藏按钮、页面跳转 `/login` 只是 UI 礼貌，不是安全；接口层 + 数据库 SQL 的归属校验才是真正的安全。**

---

<a id="c-labs"></a>
### 3.6 路线 C 动手实验（4 个安全攻防实战）

1. **实验 C1｜验证 `HttpOnly` Cookie 真的防住了 JS 读取**：
   - 运行 `npm run dev`，打开 `http://localhost:3000`，会自动跳转到 `/login`。
   - 切到「注册新账号」注册你的第一个账号（例如 `alice`），确认跳转首页后看到了右上角 `@alice` 和继承过来的历史待办。
   - 打开 `F12 → Application → Cookies → http://localhost:3000`，能看到 `todo_session`，且 **`HttpOnly` 列打勾、`SameSite` 为 `Lax`**。
   - 切到 `F12 → Console`，输入 `document.cookie` 回车——你会发现**返回空字符串（看不到 `todo_session`）**！这就是 `HttpOnly` 防 XSS 窃取会话的实际效果。
2. **实验 C2｜偷看数据库里真实存了什么（理解 `scrypt$` 与 `token_hash`）**：
   在项目根目录 PowerShell 里跑一段只读查询（不暴露你的任何明文密码）：
   ```powershell
   @'
   process.loadEnvFile('.env.local');
   const { Client } = await import('pg');
   const c = new Client({ connectionString: process.env.DATABASE_URL });
   await c.connect();
   console.log('USERS:', (await c.query('SELECT id, username, LEFT(password_hash, 28) AS hash_prefix FROM users')).rows);
   console.log('SESSIONS:', (await c.query('SELECT id, user_id, LEFT(token_hash, 16) AS token_hash_prefix, expires_at FROM sessions')).rows);
   await c.end();
   '@ | node --input-type=module
   ```
   对比 `F12 → Application → Cookies` 里的 `todo_session` 值和数据库里的 `token_hash_prefix`：你会看到两者完全不同，数据库里存的只是 SHA-256 摘要，密码则是 `scrypt$...`！
3. **实验 C3｜双窗口模拟跨用户越权攻击（IDOR 攻防演练）**：
   - 在 `alice` 的普通窗口，打开 `F12 → Network`，记下 `alice` 某条待办的 `id`（设为 `A_TODO_ID`）和某个分类的 `id`（设为 `A_CAT_ID`）。
   - 打开一个**浏览器无痕窗口**访问 `http://localhost:3000`，注册第二个账号 `bob`——确认 `bob` 列表完全为空，看不到 `alice` 的任何待办。
   - 在 `bob` 的无痕窗口打开 `F12 → Console`，依次发动 3 次越权攻击（把下面两个数字换成刚才记下的 ID）：
   ```js
   // 攻击 1：尝试删掉 alice 的待办 → 预期 404
   await fetch("/api/todos/A_TODO_ID", { method: "DELETE" }).then((r) => r.status);

   // 攻击 2：尝试篡改 alice 的待办标题 → 预期 404
   await fetch("/api/todos/A_TODO_ID", {
     method: "PATCH",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ title: "被bob篡改" }),
   }).then((r) => r.status);

   // 攻击 3：尝试给自己的新待办挂载 alice 的分类 ID → 预期 400
   await fetch("/api/todos", {
     method: "POST",
     headers: { "Content-Type": "application/json" },
     body: JSON.stringify({ title: "跨表越权测试", categoryId: A_CAT_ID }),
   }).then(async (r) => ({ status: r.status, body: await r.json() }));
   ```
   回到 `alice` 窗口按 `F5` 刷新，确认待办毫发无损！
4. **实验 C4｜验证退出即吊销与未登录拦截**：
   - 在 PowerShell 直接调接口（不带任何 Cookie）：
   ```powershell
   curl.exe -i http://localhost:3000/api/todos
   curl.exe -i http://localhost:3000/
   ```
   确认 `/api/todos` 返回 **`401`**，`/` 返回 **`307 Temporary Redirect`** 指向 `/login`。

---

<a id="c-quiz"></a>
### 3.7 路线 C 验收自测

1. 为什么不能用 `SHA-256` 直接哈希用户密码，而要用异步 `scrypt` + 随机盐？为什么不能用同步 `scryptSync`？
2. 为什么说把 Session Token 放 `HttpOnly` Cookie 比把 JWT 放 `localStorage` 更安全？为什么数据库里只存 `SHA-256(token)` 而不直接存原始 Token？
3. 为什么登录失败时，不能针对“用户名不存在”和“密码错误”给出两条不同的报错文案？
4. 假设某次需求你在 `updateTodo` 里忘记了 `AND user_id = $2`，或者在 `createTodo` 里忘记了 `assertCategoryBelongsToUser`，攻击者分别能做到什么破坏？
5. 为什么 `src/app/page.tsx` 里有了 `if (!user) redirect("/login")`，所有 `/api/todos/**` 和 `/api/categories/**` 接口里仍然必须重复调用 `getCurrentUser()` 并返回 `401`？

<details>
<summary>点击展开路线 C 参考答案</summary>

1. `SHA-256` 是高速摘要算法，GPU 离线每秒可尝试几十亿次字典碰撞；`scrypt` 故意提高计算和内存开销来极大拖慢暴力破解，独立随机盐让相同密码生成完全不同的哈希，彻底废掉彩虹表。不用 `scryptSync` 是因为 Node.js 主线程是单线程事件循环，同步耗时计算会阻塞整台服务器响应其他请求；异步 `scrypt` 交由底层线程池执行。
2. `HttpOnly` 让浏览器 JS 无法读取凭证（`document.cookie` 不可见），遇到 XSS 漏洞时攻击者拿不到原始令牌，且配合数据库 `sessions` 表可在退出登录时立即吊销。数据库只存 `SHA-256(token)` 属于纵深防御：万一数据库备份或只读权限泄露，攻击者拿到哈希值也无法反推出浏览器要发的原始 Cookie。
3. 如果区分提示，攻击者就能写脚本批量提交邮箱/用户名，根据报错文案枚举出系统里的真实注册账号清单（用户名枚举漏洞），为后续撞库和社工攻击提供靶子。
4. 漏掉 `AND user_id = $2` 会导致直接 IDOR：任何已登录用户只需遍历 `id=1,2,3...` 就能任意篡改或删除全站所有用户的待办。漏掉 `assertCategoryBelongsToUser` 会导致跨表外键 IDOR：用户 B 能把用户 A 的分类 ID 挂到自己的待办上（数据库外键只查 ID 存在，不查归属），甚至可能借由 `LEFT JOIN` 读出他人私密分类名。
5. `page.tsx` 只管人类用浏览器打开页面时的跳转；攻击者完全可以绕过页面，直接用 `curl` / 脚本向 `/api/todos` 或 `/api/categories` 发 HTTP 请求。每个 API 路由独立的 `getCurrentUser()` + `401` 才是真正的后端信任边界。

</details>

---

<a id="capstone"></a>
## 第四部分｜毕业练手：3 个独立全栈改造蓝图

看懂别人写的代码只是半程；下面 3 道题分别把 **A / B / C** 的核心套路串起来，建议你**不让 AI 代写**，自己按蓝图从数据库改到界面并写单测，每题做完跑 `npm test && npm run typecheck && npm run lint && npm run build` 后提交一笔自己的 commit。

### 练手题 1：给待办增加可选「备注 `notes`」字段（巩固路线 A）

- **业务规则**：备注可为空（`null`），非空时去掉首尾空白最多 500 字；编辑时可清空（传 `null` 或空串）。
- **改造清单**：
  1. 新建 `db/migrations/005_add_todo_notes.sql`：`ALTER TABLE todos ADD COLUMN IF NOT EXISTS notes TEXT;` + `CHECK (notes IS NULL OR CHAR_LENGTH(notes) <= 500)`，运行 `npm run db:migrate`。
  2. [types.ts](../src/features/todos/types.ts)：给 `Todo`、`TodoCreateInput`、`TodoPatch` 补上 `notes`。
  3. [validation.ts](../src/features/todos/validation.ts)：新增 `validateTodoNotes(input: unknown)`，接入 `validateTodoCreate` 与 `validateTodoPatch`。
  4. [todoRepository.ts](../src/features/todos/todoRepository.ts) 与 API 路由：`TODO_JOIN_COLUMNS`、`createTodo`、`updateTodo` 接入 `notes`。
  5. UI：[TodoComposer.tsx](../src/features/todos/TodoComposer.tsx) 和 [TodoItem.tsx](../src/features/todos/TodoItem.tsx) 增加折叠备注输入/展示区（`<textarea>`）。
  6. 测试：[tests/validation.test.ts](../tests/validation.test.ts) 补齐 `null`、空串、500 字边界、501 字拒收 4 条用例。

### 练手题 2：增加排序切换（最新创建 / 截止日期最近 / 优先级从高到低）并同步 URL `?sort=`（巩固路线 A + B）

- **业务规则**：支持 `created`（默认）、`due`、`priority` 三种排序；刷新页面保留排序；没有截止日期的待办在按截止日期排序时排在最后（不能排在最前面！）。
- **关键知识点提示**：
  - PostgreSQL 按截止日期升序且空值置后：`ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC, t.id DESC`。
  - PostgreSQL 按优先级高到低：`ORDER BY CASE t.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC, t.created_at DESC`（注意不能直接按字母 `priority DESC`，因为 `'medium' > 'low' > 'high'`！）。
  - URL 校验：`parseTodoSort` 只接受白名单三个值，非法值回退 `"created"`，**绝不能把用户传来的字符串直接拼进 `ORDER BY`**（那会造成 SQL 注入！）。
  - 在 [selectors.ts](../src/features/todos/selectors.ts) 里实现同口径的前端纯函数 `sortTodos` 并写单测。

### 练手题 3：新增「修改密码」功能并强制踢出其他设备会话（巩固路线 B + C）

- **业务规则**：已登录用户输入「当前密码」和「新密码」，校验当前密码通过后更新 `users.password_hash`，同时**删除该用户在 `sessions` 表里的其他所有会话**（仅保留当前这一次登录），防止旧设备继续访问。
- **关键知识点提示**：
  1. 在 [session.ts](../src/features/auth/session.ts) 里增加一个获取当前请求 `tokenHash` 的辅助函数。
  2. 新建 `POST /api/auth/password`：先 `getCurrentUser()`（未登录 `401`）→ 校验新旧密码 → `verifyPassword` 核验当前密码（错则返回 `400`）→ `hashPassword(newPassword)` 生成新哈希。
  3. 在 [authRepository.ts](../src/features/auth/authRepository.ts) 用 **`pool.connect()` 显式事务**原子执行：
     - `UPDATE users SET password_hash = $1 WHERE id = $2`
     - `DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2`
  4. 验收方法：开普通窗口 + 无痕窗口同时登录同一个账号，在普通窗口改密后，切到无痕窗口刷新，观察它立刻被踢回 `/login`！

---

<a id="production-gap"></a>
## 第五部分｜从本地练习到公网生产：还差哪 6 块拼图？

走完 A / B / C 后，你已经掌握了全栈研发 80% 的日常核心模式。如果以后要把自己做的全栈项目真正部署上线供真实用户使用，对照这张清单补齐剩余 6 项即可：

1. **HTTPS + `COOKIE_SECURE=true`**：线上必须挂反向代理（Nginx / Cloudflare / Vercel）终止 TLS，并把 `COOKIE_SECURE=true` 配进环境变量，防止会话 Cookie 在公网明文传输。
2. **登录与注册限流（Rate Limiting）**：目前 `/api/auth/login` 还没有按 IP / 用户名限制每分钟尝试次数；线上应加滑动窗口限流（Redis 或网关层）防暴力撞库与 DoS 拖垮 `scrypt` CPU。
3. **过期会话清理**：`sessions` 表里过期的行虽然已被 `expires_at > NOW()` 逻辑排除，但长期运行仍会越积越多，需要定时任务（Cron）定期执行 `DELETE FROM sessions WHERE expires_at <= NOW()`。
4. **生产模式错误收敛与可观测性**：实际运行一次 `npm run build && npm run start` 并临时停掉 PostgreSQL，观察 [src/app/error.tsx](../src/app/error.tsx)——在生产模式下，Next.js 会隐藏服务端原始 `error.message` 而只给一个 `digest` 编号，避免把数据库地址或表结构泄漏给公网用户；排查时靠 `digest` 去服务端结构化日志（如 Pino + 请求 ID）反查。
5. **Next.js Server Actions vs Route Handler 的取舍**：本项目为了把 HTTP 动词、状态码、JSON 和 `fetch` 讲透，全程使用 Route Handler；在纯 Next.js 内部表单场景下，还可以对比学习 `"use server"` 的 Server Actions + `revalidatePath`，明白两者各自的适用边界（要给移动端 App / 第三方客户端复用接口时，Route Handler 更合适）。
6. **自动化集成测试与 CI**：目前已有纯函数与密码学单测（`npm test`）；团队协作项目通常还会再配一个独立测试库（`todo_app_test`）在 GitHub Actions 里自动跑迁移 + API 集成测试 + `typecheck` + `lint` + `build`。

> 每次自己动手做完上面的一道练手题或踩到一个新坑，记得回 [学习文档总目录 §4](./README.md#4-实战踩坑与复盘记录) 写 3 行复盘，过半年回头看会非常有成就感。
