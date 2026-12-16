"use client";

import { useState } from "react";
import { TodoComposer } from "./TodoComposer";
import { TodoItem } from "./TodoItem";
import { CheckIcon } from "./icons";
import { countTodos, filterTodos } from "./selectors";
import { createTodoRequest, deleteTodoRequest, updateTodoRequest } from "./todoApi";
import type { Todo, TodoFilter } from "./types";

/*
 * TodoApp 是「会变化的那部分界面」的总管（客户端组件）。
 *
 * 整个页面的分工：
 *   src/app/page.tsx      服务器组件：每次打开页面时从 PostgreSQL 读出待办，把数据交给我们；
 *   TodoApp.tsx           客户端组件：记住「当前列表、当前筛选、哪些条目正在保存」这些会变的状态；
 *   TodoComposer.tsx      只负责新增输入的 UI；
 *   TodoItem.tsx          只负责一条待办的 UI（勾选、编辑、确认删除）。
 *
 * 为什么要拆成服务器组件和客户端组件？
 *   读取数据库的代码（含数据库密码）只能留在服务器上，绝不能打进浏览器。
 *   而点击、输入、等待请求这些交互，需要浏览器里的 useState 和事件处理。
 *
 * 数据怎么更新？每次增删改都先请求后端，等后端和 PostgreSQL 真的保存成功了，
 * 再用后端返回的数据更新屏幕上的列表。屏幕和数据库始终一致，即使请求失败，
 * 错误会显示在对应位置，原来显示的数据也不会被错误地改掉。
 */

type TodoAppProps = {
  /** 从服务器组件传来的初始待办列表（页面刚打开时数据库里的内容）。 */
  initialTodos: Todo[];
};

type FilterOption = {
  value: TodoFilter;
  label: string;
};

const FILTERS: readonly FilterOption[] = [
  { value: "all", label: "全部" },
  { value: "active", label: "未完成" },
  { value: "completed", label: "已完成" },
];

function getEmptyCopy(filter: TodoFilter, hasAnyTodo: boolean): { title: string; hint: string } {
  if (!hasAnyTodo) {
    return {
      title: "清单还是空的",
      hint: "在上面的输入框写下第一件想做的事，按 Enter 就能添加。",
    };
  }

  if (filter === "active") {
    return {
      title: "手头的事都做完了",
      hint: "所有待办都已完成。想继续的话，再添加一条新的吧。",
    };
  }

  if (filter === "completed") {
    return {
      title: "还没有已完成的事项",
      hint: "完成一项待办后，它会出现在这里。",
    };
  }

  // 「全部」筛选下，只要还有待办就一定至少显示一条；这里只是为了让函数在任何情况下都有返回值。
  return {
    title: "没有可显示的待办",
    hint: "换一个筛选条件试试看。",
  };
}

export function TodoApp({ initialTodos }: TodoAppProps) {
  const [todos, setTodos] = useState<Todo[]>(initialTodos);
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(() => new Set());

  const counts = countTodos(todos);
  const visibleTodos = filterTodos(todos, filter);

  /**
   * 给某一条待办加上「保存中」标记，并在操作结束（无论成功或失败）后移除它。
   * 这样这一条待办的所有按钮会暂时禁用，避免用户在等待时重复点击。
   * finally 保证即使请求出错，转圈状态也一定会结束。
   */
  async function withPending(id: number, action: () => Promise<void>): Promise<void> {
    setPendingIds((current) => new Set(current).add(id));

    try {
      await action();
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  /**
   * 新增：POST /api/todos。
   * 这个函数没有自己捕获错误，而是让 Promise 失败「冒泡」到 TodoComposer；
   * 输入区就在出错的地方旁边，由它显示错误最自然，也方便保留用户已经输入的标题。
   */
  async function handleCreate(title: string): Promise<void> {
    const created = await createTodoRequest(title);

    setTodos((current) => [created, ...current]);

    // 如果用户当时正停在「已完成」筛选，新待办是未完成的，会被筛选隐藏。
    // 自动切回「全部」，确保刚添加的内容马上可见。
    setFilter("all");
  }

  /** 勾选 / 取消勾选：PATCH /api/todos/:id，只提交 completed 字段。 */
  function handleToggle(id: number, completed: boolean): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, { completed });
      setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
    });
  }

  /** 保存新标题：PATCH /api/todos/:id，只提交 title 字段。 */
  function handleRename(id: number, title: string): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, { title });
      setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
    });
  }

  /** 确认删除：DELETE /api/todos/:id，成功后把这一条从屏幕上的列表里移除。 */
  function handleDelete(id: number): Promise<void> {
    return withPending(id, async () => {
      await deleteTodoRequest(id);
      setTodos((current) => current.filter((todo) => todo.id !== id));
    });
  }

  const remainingLabel =
    counts.all === 0
      ? "等待第一件待办"
      : counts.active === 0
        ? "全部完成了"
        : `还剩 ${counts.active} 件待完成`;

  const emptyCopy = getEmptyCopy(filter, counts.all > 0);

  return (
    <section className="todo-card" aria-labelledby="todo-list-heading">
      {/*
        这个标题视觉上不显示（sr-only = screen reader only，只给读屏软件看），
        作用是让页面的标题层级完整：h1 是页面大标题，h2 是「我的待办清单」。
      */}
      <h2 id="todo-list-heading" className="sr-only">
        我的待办清单
      </h2>

      <TodoComposer onCreate={handleCreate} />

      <div className="todo-toolbar">
        <div className="todo-filters" role="group" aria-label="按完成状态筛选待办">
          {FILTERS.map((option) => {
            const isActive = filter === option.value;

            return (
              <button
                key={option.value}
                type="button"
                className={`filter-button${isActive ? " is-active" : ""}`}
                // aria-pressed 告诉读屏软件这个切换按钮当前是否处于「按下」状态，
                // 不只是靠颜色或阴影来区分选中了哪个筛选。
                aria-pressed={isActive}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
                <span className="filter-count">{counts[option.value]}</span>
              </button>
            );
          })}
        </div>
        {/*
          aria-live="polite"：待办数量变化时，读屏软件会在当前朗读结束后轻声播报。
          不打断用户，但能让他们知道「刚刚的操作确实生效了」。
        */}
        <p className="todo-remaining" aria-live="polite">
          {remainingLabel}
        </p>
      </div>

      {visibleTodos.length === 0 ? (
        <div className="todo-empty">
          <div className="todo-empty-icon" aria-hidden="true">
            <CheckIcon width={28} height={28} />
          </div>
          <p className="todo-empty-title">{emptyCopy.title}</p>
          <p className="todo-empty-hint">{emptyCopy.hint}</p>
        </div>
      ) : (
        <ul className="todo-list">
          {visibleTodos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              isPending={pendingIds.has(todo.id)}
              onToggle={handleToggle}
              onRename={handleRename}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}

      <footer className="todo-card-footer">
        <span className="saved-note">
          <span className="saved-dot" aria-hidden="true" />
          数据保存在本机 PostgreSQL
        </span>
        <span>Enter 添加 · Esc 取消编辑</span>
      </footer>
    </section>
  );
}
