import { getPool } from "@/lib/db";
import type { ActivityLog, Category, CategoryColor, CategoryCreateInput } from "./types";
import { DEFAULT_CATEGORY_COLOR } from "./validation";

/*
 * 分类与操作日志仓储层：
 *   - listCategories 演示 LEFT JOIN + GROUP BY + COUNT 聚合统计；
 *   - deleteCategory 演示外键 ON DELETE SET NULL + 显式事务写审计日志。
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

/** 读取全部分类，并聚合统计每个分类下当前的待办条数。 */
export async function listCategories(): Promise<Category[]> {
  const result = await getPool().query<CategoryRow>(
    `SELECT
       c.id,
       c.name,
       c.color,
       COUNT(t.id)::int AS todo_count,
       c.created_at
     FROM categories c
     LEFT JOIN todos t ON t.category_id = c.id
     GROUP BY c.id
     ORDER BY c.created_at ASC, c.id ASC`,
  );

  return result.rows.map(mapCategoryRow);
}

/** 新建一个分类。同名（忽略大小写）会触发唯一索引冲突（PG code = '23505'）。 */
export async function createCategory(input: CategoryCreateInput): Promise<Category> {
  const color = input.color ?? DEFAULT_CATEGORY_COLOR;

  const result = await getPool().query<Omit<CategoryRow, "todo_count">>(
    `INSERT INTO categories (name, color)
     VALUES ($1, $2)
     RETURNING id, name, color, created_at`,
    [input.name, color],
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

/**
 * 删除分类（在事务中删除分类并记录审计日志）。
 * 数据库外键 `ON DELETE SET NULL` 会自动把原属该分类的待办改为「未分类」，不会删除待办。
 */
export async function deleteCategory(
  id: number,
): Promise<{ deleted: boolean; log: ActivityLog | null }> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const countResult = await client.query<{ affected: number }>(
      "SELECT COUNT(*)::int AS affected FROM todos WHERE category_id = $1",
      [id],
    );
    const affectedCount = countResult.rows[0]?.affected ?? 0;

    const deletedResult = await client.query<{ id: number; name: string }>(
      "DELETE FROM categories WHERE id = $1 RETURNING id, name",
      [id],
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
      `INSERT INTO todo_activity_logs (action, affected_count, summary)
       VALUES ($1, $2, $3)
       RETURNING id, action, affected_count, summary, created_at`,
      ["delete_category", affectedCount, summary],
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

/** 读取最近的操作审计日志（最新在前）。 */
export async function listRecentActivityLogs(limit = 6): Promise<ActivityLog[]> {
  const result = await getPool().query<ActivityLogRow>(
    `SELECT id, action, affected_count, summary, created_at
     FROM todo_activity_logs
     ORDER BY created_at DESC, id DESC
     LIMIT $1`,
    [limit],
  );

  return result.rows.map(mapActivityLogRow);
}
