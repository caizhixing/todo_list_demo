import { getPool } from "@/lib/db";
import type { AuthUser } from "./types";

/*
 * 用户仓储层：
 *   - registerUser 在单个显式事务中创建用户：若当前是首位本地用户且存在历史单人遗留数据
 *     （user_id IS NULL），自动认领进该用户；否则为新用户初始化默认的「工作 / 学习 / 生活」分类。
 *   - findUserWithPasswordByUsername 仅限登录接口内部使用，对外绝不暴露 passwordHash。
 */

type UserRow = {
  id: number;
  username: string;
  created_at: Date;
};

type UserWithPasswordRow = UserRow & {
  password_hash: string;
};

function mapUserRow(row: UserRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    createdAt: row.created_at.toISOString(),
  };
}

/**
 * 注册新用户（显式事务）。
 * 用户名重复（忽略大小写）会触发 PostgreSQL 唯一约束错误（code = '23505'）。
 */
export async function registerUser(username: string, passwordHash: string): Promise<AuthUser> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const userCountResult = await client.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM users",
    );
    const isFirstUser = (userCountResult.rows[0]?.total ?? 0) === 0;

    const insertedResult = await client.query<UserRow>(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username, created_at`,
      [username, passwordHash],
    );

    const userRow = insertedResult.rows[0];

    if (!userRow) {
      throw new Error("创建用户后，数据库没有返回新的一行。");
    }

    if (isFirstUser) {
      // 首位注册的本地用户自动认领路线 A/B 阶段的存量数据，避免老数据变成无人可见的孤儿行。
      await client.query("UPDATE categories SET user_id = $1 WHERE user_id IS NULL", [userRow.id]);
      await client.query("UPDATE todos SET user_id = $1 WHERE user_id IS NULL", [userRow.id]);
      await client.query("UPDATE todo_activity_logs SET user_id = $1 WHERE user_id IS NULL", [
        userRow.id,
      ]);
    }

    // 如果当前用户还没有任何分类，为其初始化默认分类。
    const categoryCountResult = await client.query<{ total: number }>(
      "SELECT COUNT(*)::int AS total FROM categories WHERE user_id = $1",
      [userRow.id],
    );

    if ((categoryCountResult.rows[0]?.total ?? 0) === 0) {
      await client.query(
        `INSERT INTO categories (user_id, name, color)
         VALUES
           ($1, '工作', 'terracotta'),
           ($1, '学习', 'slate'),
           ($1, '生活', 'sage')`,
        [userRow.id],
      );
    }

    await client.query("COMMIT");
    return mapUserRow(userRow);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** 按用户名（忽略大小写）查询用户及密码哈希，仅用于登录校验。 */
export async function findUserWithPasswordByUsername(
  username: string,
): Promise<{ user: AuthUser; passwordHash: string } | null> {
  const result = await getPool().query<UserWithPasswordRow>(
    `SELECT id, username, password_hash, created_at
     FROM users
     WHERE LOWER(username) = LOWER($1)`,
    [username],
  );

  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    user: mapUserRow(row),
    passwordHash: row.password_hash,
  };
}
