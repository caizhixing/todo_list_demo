import { getPool } from "@/lib/db";
import type {
  Todo,
  TodoCreateInput,
  TodoPatch,
  TodoPriority,
  TodoQueryFilters,
} from "./types";
import { DEFAULT_TODO_PRIORITY } from "./validation";

/*
 * Repository（仓储）层：把「待办」这个业务概念翻译成 PostgreSQL 的 SQL 语句。
 *
 * 为什么要单独一层，而不是在页面或 API 里直接写 SQL？
 *   - 页面只关心展示，API 只关心 HTTP 请求和响应，SQL 只出现在这里；
 *   - 以后要加索引、换查询方式、写测试，都只需要看这个文件；
 *   - 所有用户输入都通过参数占位符（$1、$2）绑定，杜绝 SQL 注入。
 */

/** 数据库一行查询结果的样子：列名和迁移文件里的 snake_case 一致。 */
type TodoRow = {
  id: number;
  title: string;
  completed: boolean;
  priority: TodoPriority;
  /** 用 TO_CHAR(due_date, 'YYYY-MM-DD') 直接取日历字符串，避免 pg 转本地 Date 后跨时区少一天。 */
  due_date: string | null;
  created_at: Date;
  updated_at: Date;
};

/**
 * 所有查询都要用到的列投影。
 * 这是一个写死在代码里的常量，不是用户输入，所以可以放心拼进 SQL 字符串。
 */
const TODO_COLUMNS =
  "id, title, completed, priority, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, created_at, updated_at";

/**
 * 转义 LIKE / ILIKE 模式中的通配符（%、_、\），
 * 让用户搜索 "50%" 或 "todo_1" 时按字面匹配，而不是被当成 SQL 通配符。
 */
function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

/**
 * 把数据库的行转换成传给前端和页面的 Todo 对象。
 * 主要做两件事：snake_case → camelCase，以及 TIMESTAMPTZ 的 Date → ISO 字符串。
 */
function mapTodoRow(row: TodoRow): Todo {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    priority: row.priority,
    dueDate: row.due_date,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/**
 * 读取待办列表；支持按完成状态、优先级、标题关键词在数据库侧筛选。
 * 不传任何条件时返回全部待办。
 * 最新的排在最上面：先按创建时间倒序，创建时间相同时再按 id 倒序，保证顺序稳定。
 */
export async function listTodos(filters: TodoQueryFilters = {}): Promise<Todo[]> {
  const conditions: string[] = [];
  const values: unknown[] = [];

  if (filters.filter === "active") {
    conditions.push("completed = FALSE");
  } else if (filters.filter === "completed") {
    conditions.push("completed = TRUE");
  }

  if (filters.priority && filters.priority !== "all") {
    values.push(filters.priority);
    conditions.push(`priority = $${values.length}`);
  }

  const normalizedQuery = (filters.query ?? "").trim();

  if (normalizedQuery.length > 0) {
    values.push(`%${escapeLikePattern(normalizedQuery)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const result = await getPool().query<TodoRow>(
    `SELECT ${TODO_COLUMNS}
     FROM todos
     ${whereClause}
     ORDER BY created_at DESC, id DESC`,
    values,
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
 * $1 / $2 / $3 会被 pg 驱动安全地绑定，RETURNING 让数据库直接返回新行。
 */
export async function createTodo(input: TodoCreateInput): Promise<Todo> {
  const priority = input.priority ?? DEFAULT_TODO_PRIORITY;
  const dueDate = input.dueDate ?? null;

  const result = await getPool().query<TodoRow>(
    `INSERT INTO todos (title, priority, due_date)
     VALUES ($1, $2, $3::date)
     RETURNING ${TODO_COLUMNS}`,
    [input.title, priority, dueDate],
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
 * patch 里可能只包含部分字段（例如只改 priority 或把 dueDate 设为 null）。
 * 注意：判断字段是否提供一律用 !== undefined，因为 completed: false 和 dueDate: null 都是合法更新值。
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

  if (patch.priority !== undefined) {
    values.push(patch.priority);
    assignments.push(`priority = $${values.length}`);
  }

  if (patch.dueDate !== undefined) {
    values.push(patch.dueDate);
    assignments.push(`due_date = $${values.length}::date`);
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
