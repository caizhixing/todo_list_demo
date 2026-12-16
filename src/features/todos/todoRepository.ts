import { getPool } from "@/lib/db";
import type { Todo, TodoPatch } from "./types";

/*
 * Repository（仓储）层：把「待办」这个业务概念翻译成 PostgreSQL 的 SQL 语句。
 *
 * 为什么要单独一层，而不是在页面或 API 里直接写 SQL？
 *   - 页面只关心展示，API 只关心 HTTP 请求和响应，SQL 只出现在这里；
 *   - 以后要加索引、换查询方式、写测试，都只需要看这个文件；
 *   - 所有 SQL 都使用参数占位符（$1、$2），不让用户输入直接拼进 SQL 字符串，
 *     这样可以防止 SQL 注入攻击——即使有人提交了带引号的恶意标题也只会被当成普通文字。
 */

/** 数据库一行查询结果的样子：列名和迁移文件里的 snake_case 一致，时间为 Date 对象。 */
type TodoRow = {
  id: number;
  title: string;
  completed: boolean;
  created_at: Date;
  updated_at: Date;
};

/**
 * 所有查询都要用到的列名列表。
 * 这是一个写死在代码里的常量，不是用户输入，所以可以放心拼进 SQL 字符串。
 */
const TODO_COLUMNS = "id, title, completed, created_at, updated_at";

/**
 * 把数据库的行转换成传给前端和页面的 Todo 对象。
 * 主要做两件事：snake_case → camelCase，以及 Date → ISO 字符串
 * （JSON 不认识 Date 对象，字符串才能通过 HTTP 响应发给浏览器）。
 */
function mapTodoRow(row: TodoRow): Todo {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/**
 * 读取全部待办。
 * 最新的排在最上面：先按创建时间倒序，创建时间相同时再按 id 倒序，保证顺序稳定。
 * 中文注释：DESC = descending = 降序（从大到小/从新到旧）。
 */
export async function listTodos(): Promise<Todo[]> {
  const result = await getPool().query<TodoRow>(
    `SELECT ${TODO_COLUMNS}
     FROM todos
     ORDER BY created_at DESC, id DESC`,
  );

  return result.rows.map(mapTodoRow);
}

/** 按 id 查找一条待办；找不到时返回 null。 */
export async function findTodoById(id: number): Promise<Todo | null> {
  const result = await getPool().query<TodoRow>(
    `SELECT ${TODO_COLUMNS}
     FROM todos
     WHERE id = $1`,
    [id],
  );

  const row = result.rows[0];
  return row ? mapTodoRow(row) : null;
}

/**
 * 新增一条待办。
 * $1 会被 pg 驱动安全地替换成参数数组里的第一个值，而不是直接拼接字符串。
 * RETURNING 让 INSERT 语句顺便把数据库生成的 id 和时间返回回来，
 * 这样前端马上就能拿到完整的 Todo，不必再发一次查询。
 */
export async function createTodo(title: string): Promise<Todo> {
  const result = await getPool().query<TodoRow>(
    `INSERT INTO todos (title)
     VALUES ($1)
     RETURNING ${TODO_COLUMNS}`,
    [title],
  );

  const row = result.rows[0];

  if (!row) {
    // 理论上 INSERT ... RETURNING 一定会返回一行；这里是为了满足严格类型检查。
    throw new Error("创建待办后，数据库没有返回新的一行。");
  }

  return mapTodoRow(row);
}

/**
 * 修改一条待办，返回修改后的 Todo；如果这条待办不存在则返回 null。
 *
 * patch 里可能只有 title，也可能只有 completed。
 * 所以这里动态地拼出 SET 子句：
 *   - assignments 存「列名 = $占位符」的片段；
 *   - values 存真正的参数值；
 *   - 占位符的编号就是参数在 values 数组里的位置（从 1 开始）。
 * 注意：我们拼的只是代码自己生成的占位符，用户提供的值始终放在 values 里。
 */
export async function updateTodo(id: number, patch: TodoPatch): Promise<Todo | null> {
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

  if (assignments.length === 0) {
    // API 层已经会拒绝空修改；这里做一层防御，直接返回当前数据。
    return findTodoById(id);
  }

  // 任何字段被修改时，都顺便把 updated_at 更新为数据库服务器的当前时间。
  assignments.push("updated_at = NOW()");

  values.push(id);
  const idPlaceholder = `$${values.length}`;

  const result = await getPool().query<TodoRow>(
    `UPDATE todos
     SET ${assignments.join(", ")}
     WHERE id = ${idPlaceholder}
     RETURNING ${TODO_COLUMNS}`,
    values,
  );

  const row = result.rows[0];
  return row ? mapTodoRow(row) : null;
}

/**
 * 永久删除一条待办。返回 true 表示确实删掉了一行，false 表示这个 id 本来就不存在。
 * rowCount 在 pg 的类型里可能是 null，所以用 ?? 0 兜底成数字 0。
 */
export async function deleteTodo(id: number): Promise<boolean> {
  const result = await getPool().query("DELETE FROM todos WHERE id = $1", [id]);
  return (result.rowCount ?? 0) > 0;
}
