import type { Todo, TodoCounts, TodoFilter } from "./types";

/*
 * selectors（选择器）= 根据现有数据计算出「要展示什么」的纯函数。
 * 它们不修改原数组、不发网络请求，因此容易理解和测试。
 * 把筛选、计数逻辑放在这里，组件只需要关心怎么显示。
 */

/** 按「全部 / 未完成 / 已完成」筛选。返回一个新数组，不会改动传入的 todos。 */
export function filterTodos(todos: readonly Todo[], filter: TodoFilter): Todo[] {
  if (filter === "active") {
    return todos.filter((todo) => !todo.completed);
  }

  if (filter === "completed") {
    return todos.filter((todo) => todo.completed);
  }

  // 返回副本而不是原数组，避免调用者不小心直接改到 React 的 state。
  return [...todos];
}

/** 计算三种筛选各有多少条，用于筛选按钮上的计数。 */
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
