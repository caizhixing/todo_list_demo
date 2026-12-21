import type {
  Todo,
  TodoCategoryFilter,
  TodoCounts,
  TodoFilter,
  TodoPriorityFilter,
} from "./types";

/*
 * selectors（选择器）= 根据现有数据计算出「要展示什么」的纯函数。
 * 它们不修改原数组、不发网络请求，因此容易理解和测试。
 */

export type FilterTodoOptions = {
  priority?: TodoPriorityFilter;
  category?: TodoCategoryFilter;
  query?: string;
};

/**
 * 按「完成状态 + 优先级 + 分类 + 标题关键词」组合筛选。
 * 返回一个新数组，不会改动传入的 todos。
 */
export function filterTodos(
  todos: readonly Todo[],
  filter: TodoFilter,
  options: FilterTodoOptions = {},
): Todo[] {
  const priorityFilter = options.priority ?? "all";
  const categoryFilter = options.category ?? "all";
  const normalizedQuery = (options.query ?? "").trim().toLowerCase();

  return todos.filter((todo) => {
    if (filter === "active" && todo.completed) {
      return false;
    }

    if (filter === "completed" && !todo.completed) {
      return false;
    }

    if (priorityFilter !== "all" && todo.priority !== priorityFilter) {
      return false;
    }

    if (categoryFilter === "none" && todo.categoryId !== null) {
      return false;
    }

    if (categoryFilter !== "all" && categoryFilter !== "none") {
      if (todo.categoryId !== Number(categoryFilter)) {
        return false;
      }
    }

    if (normalizedQuery.length > 0 && !todo.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }

    return true;
  });
}

/** 计算三种完成状态各有多少条，用于筛选按钮上的计数（始终基于全部待办）。 */
export function countTodos(todos: readonly Todo[]): TodoCounts {
  const completed = todos.reduce(
    (total, todo) => total + (todo.completed ? 1 : 0),
    0,
  );

  return {
    all: todos.length,
    active: todos.length - completed,
    completed,
  };
}

/**
 * 判断一条待办是否已逾期：仅对「未完成且设置了截止日期」的待办生效。
 * 因为 dueDate 和 todayIso 都是 YYYY-MM-DD 格式，按字典序比较与日历先后完全等价。
 */
export function isTodoOverdue(todo: Pick<Todo, "completed" | "dueDate">, todayIso: string): boolean {
  if (todo.completed || todo.dueDate === null) {
    return false;
  }

  return todo.dueDate < todayIso;
}
