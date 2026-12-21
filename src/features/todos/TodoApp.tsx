"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TodoComposer } from "./TodoComposer";
import { TodoItem } from "./TodoItem";
import { CheckIcon, CloseIcon, SearchIcon } from "./icons";
import { countTodos, filterTodos } from "./selectors";
import { createTodoRequest, deleteTodoRequest, updateTodoRequest } from "./todoApi";
import type {
  Todo,
  TodoCreateInput,
  TodoFilter,
  TodoPatch,
  TodoPriorityFilter,
} from "./types";
import { TODO_SEARCH_MAX_LENGTH } from "./validation";

/*
 * TodoApp 是「会变化的那部分界面」的总管（客户端组件）。
 *
 * 本阶段新增能力：
 *   - 支持按完成状态、优先级、标题关键词组合筛选；
 *   - 把当前筛选与搜索条件同步到 URL 查询参数（?filter=...&priority=...&q=...），
 *     刷新页面或复制链接时能完整恢复视图（类似 Android 的 SavedStateHandle）。
 */

type TodoAppProps = {
  /** 从服务器组件传来的初始待办列表（页面刚打开时数据库里的内容）。 */
  initialTodos: Todo[];
  /** 从 URL 查询参数解析出的初始状态筛选。 */
  initialFilter: TodoFilter;
  /** 从 URL 查询参数解析出的初始优先级筛选。 */
  initialPriority: TodoPriorityFilter;
  /** 从 URL 查询参数解析出的初始搜索词。 */
  initialQuery: string;
  /** 服务端生成的当天日期（YYYY-MM-DD），用于统一判断截止日期是否逾期。 */
  todayIso: string;
};

type FilterOption = {
  value: TodoFilter;
  label: string;
};

type PriorityFilterOption = {
  value: TodoPriorityFilter;
  label: string;
};

const FILTERS: readonly FilterOption[] = [
  { value: "all", label: "全部" },
  { value: "active", label: "未完成" },
  { value: "completed", label: "已完成" },
];

const PRIORITY_FILTERS: readonly PriorityFilterOption[] = [
  { value: "all", label: "全部优先级" },
  { value: "high", label: "高" },
  { value: "medium", label: "中" },
  { value: "low", label: "低" },
];

/** 把非默认值的筛选条件组装成查询字符串；全为默认值时返回空串，保持 URL 干净。 */
function buildSearchQueryString(
  filter: TodoFilter,
  priority: TodoPriorityFilter,
  query: string,
): string {
  const params = new URLSearchParams();

  if (filter !== "all") {
    params.set("filter", filter);
  }

  if (priority !== "all") {
    params.set("priority", priority);
  }

  const trimmedQuery = query.trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  }

  return params.toString();
}

function getEmptyCopy(
  filter: TodoFilter,
  hasAnyTodo: boolean,
  hasExtraFilter: boolean,
): { title: string; hint: string } {
  if (!hasAnyTodo) {
    return {
      title: "清单还是空的",
      hint: "在上面的输入框写下第一件想做的事，按 Enter 就能添加。",
    };
  }

  if (hasExtraFilter) {
    return {
      title: "没有匹配的待办",
      hint: "换个关键词或重置筛选条件，就能看到其他待办。",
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

  return {
    title: "没有可显示的待办",
    hint: "换一个筛选条件试试看。",
  };
}

export function TodoApp({
  initialTodos,
  initialFilter,
  initialPriority,
  initialQuery,
  todayIso,
}: TodoAppProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [todos, setTodos] = useState<Todo[]>(initialTodos);
  const [filter, setFilter] = useState<TodoFilter>(initialFilter);
  const [priorityFilter, setPriorityFilter] = useState<TodoPriorityFilter>(initialPriority);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(() => new Set());

  // 记住最近一次已同步到地址栏的查询串，避免首次挂载时多触发一次无意义的 router.replace。
  const lastSyncedQueryRef = useRef(
    buildSearchQueryString(initialFilter, initialPriority, initialQuery),
  );

  useEffect(() => {
    const nextQueryString = buildSearchQueryString(filter, priorityFilter, searchQuery);

    if (nextQueryString === lastSyncedQueryRef.current) {
      return;
    }

    // 轻微防抖：连续打字搜索时合并 URL 写入，减少不必要的路由替换，同时保留即时筛选手感。
    const timer = window.setTimeout(() => {
      lastSyncedQueryRef.current = nextQueryString;
      const nextUrl = nextQueryString.length > 0 ? `${pathname}?${nextQueryString}` : pathname;
      router.replace(nextUrl, { scroll: false });
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [filter, pathname, priorityFilter, router, searchQuery]);

  const counts = countTodos(todos);
  const visibleTodos = filterTodos(todos, filter, {
    priority: priorityFilter,
    query: searchQuery,
  });

  const hasExtraFilter = priorityFilter !== "all" || searchQuery.trim().length > 0;
  const hasAnyActiveFilter = filter !== "all" || hasExtraFilter;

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

  /** 新增待办：成功后插入顶部，并重置筛选与搜索，确保新条目立刻可见。 */
  async function handleCreate(input: TodoCreateInput): Promise<void> {
    const created = await createTodoRequest(input);

    setTodos((current) => [created, ...current]);
    setFilter("all");
    setPriorityFilter("all");
    setSearchQuery("");
  }

  /** 勾选 / 取消勾选：PATCH /api/todos/:id，只提交 completed 字段。 */
  function handleToggle(id: number, completed: boolean): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, { completed });
      setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
    });
  }

  /** 更新标题、优先级或截止日期：PATCH /api/todos/:id，只提交改动过的字段。 */
  function handleUpdate(id: number, patch: TodoPatch): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, patch);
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

  function resetFilters() {
    setFilter("all");
    setPriorityFilter("all");
    setSearchQuery("");
  }

  const remainingLabel =
    counts.all === 0
      ? "等待第一件待办"
      : hasExtraFilter
        ? `当前匹配 ${visibleTodos.length} / ${counts.all} 条`
        : counts.active === 0
          ? "全部完成了"
          : `还剩 ${counts.active} 件待完成`;

  const emptyCopy = getEmptyCopy(filter, counts.all > 0, hasExtraFilter);

  return (
    <section className="todo-card" aria-labelledby="todo-list-heading">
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
                aria-pressed={isActive}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
                <span className="filter-count">{counts[option.value]}</span>
              </button>
            );
          })}
        </div>

        <p className="todo-remaining" aria-live="polite">
          {remainingLabel}
        </p>
      </div>

      <div className="todo-search-bar">
        <label className="search-field" htmlFor="todo-search-input">
          <span className="search-icon" aria-hidden="true">
            <SearchIcon width={16} height={16} />
          </span>
          <input
            id="todo-search-input"
            type="search"
            className="search-input"
            placeholder="搜索待办标题…"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            maxLength={TODO_SEARCH_MAX_LENGTH}
            autoComplete="off"
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="清空搜索关键词"
              title="清空搜索"
            >
              <CloseIcon width={14} height={14} />
            </button>
          ) : null}
        </label>

        <div className="priority-filters" role="group" aria-label="按优先级筛选">
          {PRIORITY_FILTERS.map((option) => {
            const isActive = priorityFilter === option.value;

            return (
              <button
                key={option.value}
                type="button"
                className={`priority-chip${isActive ? " is-active" : ""}${
                  option.value !== "all" ? ` is-${option.value}` : ""
                }`}
                aria-pressed={isActive}
                onClick={() => setPriorityFilter(option.value)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {visibleTodos.length === 0 ? (
        <div className="todo-empty">
          <div className="todo-empty-icon" aria-hidden="true">
            <CheckIcon width={28} height={28} />
          </div>
          <p className="todo-empty-title">{emptyCopy.title}</p>
          <p className="todo-empty-hint">{emptyCopy.hint}</p>
          {hasAnyActiveFilter && counts.all > 0 ? (
            <button
              type="button"
              className="button button-ghost button-small todo-empty-reset"
              onClick={resetFilters}
            >
              重置筛选条件
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="todo-list">
          {visibleTodos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              todayIso={todayIso}
              isPending={pendingIds.has(todo.id)}
              onToggle={handleToggle}
              onUpdate={handleUpdate}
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
        <span>Enter 添加 · Esc 取消编辑 · 筛选状态同步 URL</span>
      </footer>
    </section>
  );
}
