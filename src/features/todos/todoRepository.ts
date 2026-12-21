import { getPool } from "@/lib/db";
import type {
  ActivityLog,
  CategoryColor,
  ClearCompletedResponse,
  Todo,
  TodoCreateInput,
  TodoPatch,
  TodoPriority,
  TodoQueryFilters,
} from "./types";
import { DEFAULT_TODO_PRIORITY } from "./validation";

/*
 * Repository（仓储）层：把「待办」业务操作翻译成 PostgreSQL SQL。
 *
 * 路线 C 安全边界（防越权 / IDOR）：
 *   - 所有读写方法都强制接收已由服务端 Session 核验的 `userId`，
 *     每条 SELECT / UPDATE / DELETE 都绑定 `user_id = $n`；
 *   - 关联分类（categoryId）在写入前校验该分类确实归属于同一 userId，
 *     防止用户 B 通过构造请求把用户 A 的分类 ID 挂到自己的待办上。
 */

/** 尝试引用不存在或不属于当前用户的分类时抛出，由路由层转为 400。 */
export class CategoryOwnershipError extends Error {
  constructor(message = "所选分类不存在或无权使用。") {
    super(message);
    this.name = "CategoryOwnershipError";
  }
}

type TodoRow = {
  id: number;
  title: string;
  completed: boolean;
  priority: TodoPriority;
  due_date: string | null;
  category_id: number | null;
  category_name: string | null;
  category_color: CategoryColor | null;
  created_at: Date;
  updated_at: Date;
};

type ActivityLogRow = {
  id: number;
  action: string;
  affected_count: number;
  summary: string;
  created_at: Date;
};

const TODO_JOIN_COLUMNS = `
  t.id,
  t.title,
  t.completed,
  t.priority,
  TO_CHAR(t.due_date, 'YYYY-MM-DD') AS due_date,
  t.category_id,
  c.name AS category_name,
  c.color AS category_color,
  t.created_at,
  t.updated_at
`;

function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function mapTodoRow(row: TodoRow): Todo {
  const category =
    row.category_id !== null && row.category_name !== null && row.category_color !== null
      ? {
          id: row.category_id,
          name: row.category_name,
          color: row.category_color,
        }
      : null;

  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    priority: row.priority,
    dueDate: row.due_date,
    categoryId: row.category_id,
    category,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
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

async function assertCategoryBelongsToUser(userId: number, categoryId: number): Promise<void> {
  const check = await getPool().query(
    "SELECT 1 FROM categories WHERE id = $1 AND user_id = $2",
    [categoryId, userId],
  );

  if ((check.rowCount ?? 0) === 0) {
    throw new CategoryOwnershipError();
  }
}

/** 读取当前用户的待办列表（LEFT JOIN 当前用户的分类）。 */
export async function listTodos(
  userId: number,
  filters: TodoQueryFilters = {},
): Promise<Todo[]> {
  const conditions: string[] = ["t.user_id = $1"];
  const values: unknown[] = [userId];

  if (filters.filter === "active") {
    conditions.push("t.completed = FALSE");
  } else if (filters.filter === "completed") {
    conditions.push("t.completed = TRUE");
  }

  if (filters.priority && filters.priority !== "all") {
    values.push(filters.priority);
    conditions.push(`t.priority = $${values.length}`);
  }

  if (filters.category === "none") {
    conditions.push("t.category_id IS NULL");
  } else if (filters.category && filters.category !== "all") {
    values.push(Number(filters.category));
    conditions.push(`t.category_id = $${values.length}`);
  }

  const normalizedQuery = (filters.query ?? "").trim();

  if (normalizedQuery.length > 0) {
    values.push(`%${escapeLikePattern(normalizedQuery)}%`);
    conditions.push(`t.title ILIKE $${values.length} ESCAPE '\\'`);
  }

  const result = await getPool().query<TodoRow>(
    `SELECT ${TODO_JOIN_COLUMNS}
     FROM todos t
     LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY t.created_at DESC, t.id DESC`,
    values,
  );

  return result.rows.map(mapTodoRow);
}

/** 按 id 查找当前用户的单条待办；不存在或属于他人时返回 null。 */
export async function findTodoById(userId: number, id: number): Promise<Todo | null> {
  const result = await getPool().query<TodoRow>(
    `SELECT ${TODO_JOIN_COLUMNS}
     FROM todos t
     LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id
     WHERE t.id = $1 AND t.user_id = $2`,
    [id, userId],
  );

  const row = result.rows[0];
  return row ? mapTodoRow(row) : null;
}

/** 新增一条归属当前用户的待办；若指定了 categoryId 会先校验归属权。 */
export async function createTodo(userId: number, input: TodoCreateInput): Promise<Todo> {
  const priority = input.priority ?? DEFAULT_TODO_PRIORITY;
  const dueDate = input.dueDate ?? null;
  const categoryId = input.categoryId ?? null;

  if (categoryId !== null) {
    await assertCategoryBelongsToUser(userId, categoryId);
  }

  const result = await getPool().query<TodoRow>(
    `WITH inserted AS (
       INSERT INTO todos (user_id, title, priority, due_date, category_id)
       VALUES ($1, $2, $3, $4::date, $5)
       RETURNING *
     )
     SELECT ${TODO_JOIN_COLUMNS}
     FROM inserted t
     LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id`,
    [userId, input.title, priority, dueDate, categoryId],
  );

  const row = result.rows[0];

  if (!row) {
    throw new Error("创建待办后，数据库没有返回新的一行。");
  }

  return mapTodoRow(row);
}

/** 修改当前用户的单条待办；记录不存在或属于他人时返回 null（不泄露他人资源存在性）。 */
export async function updateTodo(
  userId: number,
  id: number,
  patch: TodoPatch,
): Promise<Todo | null> {
  if (patch.categoryId !== undefined && patch.categoryId !== null) {
    await assertCategoryBelongsToUser(userId, patch.categoryId);
  }

  const assignments: string[] = [];
  const values: unknown[] = [];

  if (patch.title !== undefined) {
    values.push(patch.title);
    assignments.push(`title = $${values.length}`);
  }

  if (patch.completed !== undefined) {
    values.push(patch.completed);
    assignments.push(`completed = $${values.length}`);
  }

  if (patch.priority !== undefined) {
    values.push(patch.priority);
    assignments.push(`priority = $${values.length}`);
  }

  if (patch.dueDate !== undefined) {
    values.push(patch.dueDate);
    assignments.push(`due_date = $${values.length}::date`);
  }

  if (patch.categoryId !== undefined) {
    values.push(patch.categoryId);
    assignments.push(`category_id = $${values.length}`);
  }

  if (assignments.length === 0) {
    return findTodoById(userId, id);
  }

  assignments.push("updated_at = NOW()");

  values.push(id);
  const idPlaceholder = `$${values.length}`;

  values.push(userId);
  const userIdPlaceholder = `$${values.length}`;

  const result = await getPool().query<TodoRow>(
    `WITH updated AS (
       UPDATE todos
       SET ${assignments.join(", ")}
       WHERE id = ${idPlaceholder} AND user_id = ${userIdPlaceholder}
       RETURNING *
     )
     SELECT ${TODO_JOIN_COLUMNS}
     FROM updated t
     LEFT JOIN categories c ON c.id = t.category_id AND c.user_id = t.user_id`,
    values,
  );

  const row = result.rows[0];
  return row ? mapTodoRow(row) : null;
}

/** 删除当前用户的单条待办；不存在或属于他人时返回 false。 */
export async function deleteTodo(userId: number, id: number): Promise<boolean> {
  const result = await getPool().query(
    "DELETE FROM todos WHERE id = $1 AND user_id = $2",
    [id, userId],
  );
  return (result.rowCount ?? 0) > 0;
}

/** 仅清空「当前用户」的已完成待办，并在同一事务中记录该用户的操作审计日志。 */
export async function clearCompletedTodos(userId: number): Promise<ClearCompletedResponse> {
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    const deletedResult = await client.query<{ id: number; title: string }>(
      `DELETE FROM todos
       WHERE user_id = $1 AND completed = TRUE
       RETURNING id, title`,
      [userId],
    );

    const deletedIds = deletedResult.rows.map((row) => row.id);
    const deletedCount = deletedIds.length;

    if (deletedCount === 0) {
      await client.query("COMMIT");
      return { deletedCount: 0, deletedIds: [], log: null };
    }

    const previewTitles = deletedResult.rows
      .slice(0, 2)
      .map((row) => `「${row.title}」`)
      .join("、");
    const suffix = deletedCount > 2 ? ` 等 ${deletedCount} 条` : "";
    const summary = `清空已完成待办：共清理 ${deletedCount} 条（${previewTitles}${suffix}）`;

    const logResult = await client.query<ActivityLogRow>(
      `INSERT INTO todo_activity_logs (user_id, action, affected_count, summary)
       VALUES ($1, $2, $3, $4)
       RETURNING id, action, affected_count, summary, created_at`,
      [userId, "clear_completed", deletedCount, summary],
    );

    await client.query("COMMIT");

    const logRow = logResult.rows[0];
    return {
      deletedCount,
      deletedIds,
      log: logRow ? mapActivityLogRow(logRow) : null,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
