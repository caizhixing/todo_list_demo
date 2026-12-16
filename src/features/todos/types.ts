/*
 * 「类型」是 TypeScript 的核心：先用 type 描述数据长什么样，
 * 编辑器就能在写错字段名时立刻提醒你。这个文件集中放待办功能用到的数据形状。
 */

/**
 * 一条待办在前端和 API 中统一使用的形状（camelCase 命名，符合 JavaScript 习惯）。
 * 数据库里对应的列名是 snake_case（created_at 等），由 todoRepository.ts 负责转换。
 */
export type Todo = {
  /** 数据库自动生成的唯一编号。 */
  id: number;
  /** 待办内容，已经去掉首尾空白，长度 1～100。 */
  title: string;
  /** true 表示已完成，false 表示还没做。 */
  completed: boolean;
  /** 创建时间，ISO 8601 格式的字符串，例如 "2026-12-15T13:00:00.000Z"。 */
  createdAt: string;
  /** 最后一次修改的时间，同样用 ISO 字符串跨网络传输。 */
  updatedAt: string;
};

/**
 * 列表筛选条件。用字符串字面量联合类型，而不是随便的 string：
 * TypeScript 会检查你只能写这三种值，switch / if 写错时会报错。
 */
export type TodoFilter = "all" | "active" | "completed";

/** 三种筛选各自有多少条待办，用于筛选按钮上的小数字。 */
export type TodoCounts = Record<TodoFilter, number>;

/**
 * 修改一条待办时可以提交的字段。
 * 两个字段都可选（?）：勾选完成状态时只传 completed，改标题时只传 title。
 */
export type TodoPatch = {
  title?: string;
  completed?: boolean;
};

/** GET /api/todos 成功时的响应体。 */
export type TodoListResponse = {
  todos: Todo[];
};

/** 新增或修改单条待办成功时的响应体。 */
export type TodoResponse = {
  todo: Todo;
};

/** 请求失败时，后端统一返回 { error: "中文提示" }。 */
export type ApiErrorResponse = {
  error: string;
};
