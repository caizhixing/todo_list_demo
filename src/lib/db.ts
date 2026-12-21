import { Pool } from "pg";

/*
 * 这个文件只有一个任务：创建并复用一个 PostgreSQL 连接池（Pool）。
 *
 * 你可以把连接池想象成一排已经接通的电话：
 *   - 每次查询不必重新拨号（重新建立 TCP 连接 + 身份验证），而是直接从池里借一条线路；
 *   - 用完后放回池中，等待下一次查询使用；
 *   - 查询结束后记得让数据库连接回到池里，所以这里只需要一个长期存在的 pool 对象。
 */

/**
 * 在开发环境里，Next.js 会因为你保存文件而「热更新」模块。
 * 如果每次热更新都 new 一个 Pool，旧连接没有被释放，时间长了数据库连接会被耗尽。
 * 把 pool 挂在 globalThis（Node.js 的全局对象）上，就能在模块重新加载后继续用同一个池。
 * 这是 Next.js 官方示例推荐的单例写法。
 */
type GlobalWithPool = typeof globalThis & {
  __todoPool?: Pool;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    /*
     * 这里不把密码写死在代码里。
     * 连接信息来自 .env.local 中的 DATABASE_URL；npm run db:setup 会自动帮你写好它。
     * 抛出清楚的错误，比让 pg 用默认的 localhost:5432 / 当前系统用户名乱猜更好排查。
     */
    throw new Error(
      "缺少 DATABASE_URL 环境变量。请先在项目根目录运行 `npm run db:setup`，或参考 .env.example 手动创建 .env.local。",
    );
  }

  return new Pool({
    connectionString,

    /** 最多同时保留 5 个连接。个人待办应用完全够用，也不会占用太多数据库资源。 */
    max: 5,

    /** 一个空闲连接闲置 30 秒后会被关闭，避免一直占着数据库。 */
    idleTimeoutMillis: 30_000,

    /** 如果 5 秒还连不上数据库（例如服务没启动），就尽快失败，而不是让页面一直转圈。 */
    connectionTimeoutMillis: 5_000,
  });
}

/**
 * 取得全局唯一的连接池。首次调用时创建，之后每次调用都返回同一个对象。
 * 例如 todoRepository.ts 里的每次查询都会调用 getPool().query(...)。
 */
export function getPool(): Pool {
  const globalForPool = globalThis as GlobalWithPool;

  if (!globalForPool.__todoPool) {
    const pool = createPool();

    /*
     * 数据库服务重启、网络中断时，池中空闲的连接可能会被服务端断开。
     * pg 会发出 'error' 事件；如果不监听，Node.js 可能会把它当成未处理错误而让进程崩溃。
     * 这里只记录日志——下一次查询时 pg 会自动建立新连接。
     */
    pool.on("error", (error: Error) => {
      console.error("PostgreSQL 连接池报告了一个空闲连接错误：", error.message);
    });

    globalForPool.__todoPool = pool;
  }

  return globalForPool.__todoPool;
}

/**
 * 提取 PostgreSQL 驱动错误码（例如 '23505' 唯一约束冲突、'23503' 外键约束冲突）。
 * 不是数据库错误时返回 null。
 */
export function getPgErrorCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;

    if (typeof code === "string") {
      return code;
    }
  }

  return null;
}
