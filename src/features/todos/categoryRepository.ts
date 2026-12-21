import { getPool } from "@/lib/db";
import type { ActivityLog, Category, CategoryColor, CategoryCreateInput } from "./types";
import { DEFAULT_CATEGORY_COLOR } from "./validation";

/*
 * 分类与操作日志仓储层（按 userId 严格隔离，防越权）。
 */

type CategoryRow = {
  id: number;
  name: string;
  color: CategoryColor;
  todo_count: number;
  created_at: Date;
};

type ActivityLogRow = {
  id: number;
  action: string;
  affected_count: number;
  summary: string;
  created_at: Date;
};

function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    todoCount: row.todo_count,
    createdAt: row.created_at.toISOString(),
  };
}

function mapActivityLogRow(row: ActivityLogRow): ActivityLog {
  return {
    id: row.id,
    action: row.action,
    affectedCount: row.affected_count,
    summary: row.summary,
    createdAt: row.created_at.toISOString(),
  };
}

/** 读取当前用户的全部分类，并聚合统计每个分类下当前的待办条数。 */
export async function listCategories(userId: number): Promise<Category[]> {
  const result = await getPool().query<CategoryRow>(
    `SELECT
       c.id,
       c.name,
       c.color,
       COUNT(t.id)::int AS todo_count,
       c.created_at
     FROM categories c
     LEFT JOIN todos t ON t.category_id = c.id AND t.user_id = c.user_id
     WHERE c.user_id = $1
     GROUP BY c.id
     ORDER BY c.created_at ASC, c.id ASC`,
    [userId],
  );

  return result.rows.map(mapCategoryRow);
}

/** 为当前用户新建一个分类。同一用户内同名（忽略大小写）会触发 23505 唯一约束冲突。 */
export async function createCategory(
  userId: number,
  input: CategoryCreateInput,
): Promise<Category> {
  const color = input.color ?? DEFAULT_CATEGORY_COLOR;

  const result = await getPool().query<Omit<CategoryRow, "todo_count">>(
    `INSERT INTO categories (user_id, name, color)
     VALUES ($1, $2, $3)
     RETURNING id, name, color, created_at`,
    [userId, input.name, color],
  );

  const row = result.rows[0];

  if (!row) {
    throw new Error("创建分类后，数据库没有返回新的一行。");
  }

  return {
    id: row.id,
    name: row.name,
    color: row.color,
    todoCount: 0,
    createdAt: row.created_at.toISOString(),
  };
}

/** 删除当前用户的分类并记录审计日志；不存在或属于他人时返回 deleted: false。 */
export async function deleteCategory(
  userId: number,
  id: number,
): Promise<{ deleted: boolean; log: ActivityLog | null }> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const countResult = await client.query<{ affected: number }>(
      "SELECT COUNT(*)::int AS affected FROM todos WHERE user_id = $1 AND category_id = $2",
      [userId, id],
    );
    const affectedCount = countResult.rows[0]?.affected ?? 0;

    const deletedResult = await client.query<{ id: number; name: string }>(
      "DELETE FROM categories WHERE id = $1 AND user_id = $2 RETURNING id, name",
      [id, userId],
    );

    const deletedCategory = deletedResult.rows[0];

    if (!deletedCategory) {
      await client.query("COMMIT");
      return { deleted: false, log: null };
    }

    const summary =
      affectedCount > 0
        ? `删除分类「${deletedCategory.name}」，${affectedCount} 条关联待办已保留为未分类`
        : `删除空分类「${deletedCategory.name}」`;

    const logResult = await client.query<ActivityLogRow>(
      `INSERT INTO todo_activity_logs (user_id, action, affected_count, summary)
       VALUES ($1, $2, $3, $4)
       RETURNING id, action, affected_count, summary, created_at`,
      [userId, "delete_category", affectedCount, summary],
    );

    await client.query("COMMIT");

    const logRow = logResult.rows[0];
    return {
      deleted: true,
      log: logRow ? mapActivityLogRow(logRow) : null,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** 读取当前用户最近的操作审计日志（最新在前）。 */
export async function listRecentActivityLogs(
  userId: number,
  limit = 6,
): Promise<ActivityLog[]> {
  const result = await getPool().query<ActivityLogRow>(
    `SELECT id, action, affected_count, summary, created_at
     FROM todo_activity_logs
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [userId, limit],
  );

  return result.rows.map(mapActivityLogRow);
}
