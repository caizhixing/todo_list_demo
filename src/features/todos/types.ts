/*
 * 「类型」是 TypeScript 的核心：先用 type 描述数据长什么样，
 * 编辑器就能在写错字段名时立刻提醒你。这个文件集中放待办与分类功能用到的数据形状。
 */

/**
 * 待办优先级：用字符串字面量联合约束为三个固定等级，
 * 与数据库约束 `CHECK (priority IN ('low', 'medium', 'high'))` 一一对应。
 */
export type TodoPriority = "low" | "medium" | "high";

/** 列表按优先级筛选时的选项："all" 表示不限优先级。 */
export type TodoPriorityFilter = "all" | TodoPriority;

/** 分类徽章色板：与 `categories.color` 的数据库约束一一对应。 */
export type CategoryColor = "terracotta" | "sage" | "slate" | "amber" | "sand";

/** 待办上附带的轻量分类信息（来自 `todos LEFT JOIN categories`）。 */
export type TodoCategory = {
  id: number;
  name: string;
  color: CategoryColor;
};

/** 分类列表项：包含每个分类下当前的待办数量（来自 `LEFT JOIN + GROUP BY`）。 */
export type Category = TodoCategory & {
  todoCount: number;
  createdAt: string;
};

/**
 * 按分类筛选时的选项：
 *   - "all"：全部分类；
 *   - "none"：仅未分类（category_id IS NULL）；
 *   - 正整数字符串（例如 "3"）：指定分类编号。
 */
export type TodoCategoryFilter = "all" | "none" | `${number}`;

/**
 * 一条待办在前端和 API 中统一使用的形状（camelCase 命名，符合 JavaScript 习惯）。
 * 数据库里对应的列名是 snake_case（created_at、due_date、category_id 等），由 todoRepository.ts 负责转换。
 */
export type Todo = {
  /** 数据库自动生成的唯一编号。 */
  id: number;
  /** 待办内容，已经去掉首尾空白，长度 1～100。 */
  title: string;
  /** true 表示已完成，false 表示还没做。 */
  completed: boolean;
  /** 优先级：低 / 中 / 高，默认 medium。 */
  priority: TodoPriority;
  /** 截止日期（日历日期 YYYY-MM-DD），未设置时为 null。 */
  dueDate: string | null;
  /** 外键关联的分类编号，未分类时为 null。 */
  categoryId: number | null;
  /** LEFT JOIN 查出的分类详情，未分类时为 null。 */
  category: TodoCategory | null;
  /** 创建时间，ISO 8601 格式的字符串，例如 "2026-12-15T13:00:00.000Z"。 */
  createdAt: string;
  /** 最后一次修改的时间，同样用 ISO 字符串跨网络传输。 */
  updatedAt: string;
};

/** 事务操作审计日志（例如批量清空已完成待办）。 */
export type ActivityLog = {
  id: number;
  action: string;
  affectedCount: number;
  summary: string;
  createdAt: string;
};

/** 列表完成状态筛选条件。 */
export type TodoFilter = "all" | "active" | "completed";

/** 三种筛选各自有多少条待办，用于筛选按钮上的小数字。 */
export type TodoCounts = Record<TodoFilter, number>;

/** 新增一条待办时提交的字段（priority、dueDate、categoryId 可选，后端会补默认值）。 */
export type TodoCreateInput = {
  title: string;
  priority?: TodoPriority;
  dueDate?: string | null;
  categoryId?: number | null;
};

/**
 * 修改一条待办时可以提交的字段。
 * 所有字段都可选（?）：清空截止日期传 dueDate: null，移出分类传 categoryId: null。
 */
export type TodoPatch = {
  title?: string;
  completed?: boolean;
  priority?: TodoPriority;
  dueDate?: string | null;
  categoryId?: number | null;
};

/** 新增分类时提交的字段。 */
export type CategoryCreateInput = {
  name: string;
  color?: CategoryColor;
};

/** 列表查询与 URL 同步使用的筛选条件。 */
export type TodoQueryFilters = {
  filter?: TodoFilter;
  priority?: TodoPriorityFilter;
  category?: TodoCategoryFilter;
  query?: string;
};

/** GET /api/todos 成功时的响应体。 */
export type TodoListResponse = {
  todos: Todo[];
};

/** 新增或修改单条待办成功时的响应体。 */
export type TodoResponse = {
  todo: Todo;
};

/** GET /api/categories 成功时的响应体。 */
export type CategoryListResponse = {
  categories: Category[];
};

/** POST /api/categories 成功时的响应体。 */
export type CategoryResponse = {
  category: Category;
};

/** POST /api/todos/clear-completed 成功时的响应体。 */
export type ClearCompletedResponse = {
  deletedCount: number;
  deletedIds: number[];
  log: ActivityLog | null;
};

/** 请求失败时，后端统一返回 { error: "中文提示" }。 */
export type ApiErrorResponse = {
  error: string;
};
