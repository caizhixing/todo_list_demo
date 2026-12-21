"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { TodoComposer } from "./TodoComposer";
import { TodoItem } from "./TodoItem";
import { CheckIcon, CloseIcon, PlusIcon, SearchIcon } from "./icons";
import { countTodos, filterTodos } from "./selectors";
import {
  clearCompletedTodosRequest,
  createCategoryRequest,
  createTodoRequest,
  deleteCategoryRequest,
  deleteTodoRequest,
  getTodoErrorMessage,
  isAbortError,
  listTodosRequest,
  updateTodoRequest,
} from "./todoApi";
import type {
  ActivityLog,
  Category,
  CategoryColor,
  Todo,
  TodoCategoryFilter,
  TodoCreateInput,
  TodoFilter,
  TodoPatch,
  TodoPriorityFilter,
} from "./types";
import {
  CATEGORY_COLORS,
  CATEGORY_NAME_MAX_LENGTH,
  DEFAULT_CATEGORY_COLOR,
  TODO_SEARCH_MAX_LENGTH,
  validateCategoryName,
} from "./validation";

/*
 * TodoApp 是「会变化的那部分界面」的总管（客户端组件）。
 *
 * 路线 B 新增要点：
 *   1. 多表分类筛选、创建与删除（删除分类由数据库外键 ON DELETE SET NULL 保留待办）；
 *   2. 批量「清空已完成」调用后端显式事务接口，同步刷新最近操作审计日志；
 *   3. 输入搜索关键词时向 GET /api/todos 发服务端检索，并通过 AbortController 在每次
 *      新输入到来时取消上一次尚未返回的请求（类比 Kotlin Flow 的 collectLatest）。
 */

type TodoAppProps = {
  initialTodos: Todo[];
  initialCategories: Category[];
  initialActivityLogs: ActivityLog[];
  initialFilter: TodoFilter;
  initialPriority: TodoPriorityFilter;
  initialCategory: TodoCategoryFilter;
  initialQuery: string;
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

type ServerSearchState = {
  key: string;
  todos: Todo[];
  error: string | null;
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

const COLOR_LABELS: Record<CategoryColor, string> = {
  terracotta: "赤陶",
  sage: "鼠尾草绿",
  slate: "石板蓝",
  amber: "琥珀黄",
  sand: "暖沙色",
};

function buildSearchQueryString(
  filter: TodoFilter,
  priority: TodoPriorityFilter,
  category: TodoCategoryFilter,
  query: string,
): string {
  const params = new URLSearchParams();

  if (filter !== "all") {
    params.set("filter", filter);
  }

  if (priority !== "all") {
    params.set("priority", priority);
  }

  if (category !== "all") {
    params.set("category", category);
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

function formatLogTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function TodoApp({
  initialTodos,
  initialCategories,
  initialActivityLogs,
  initialFilter,
  initialPriority,
  initialCategory,
  initialQuery,
  todayIso,
}: TodoAppProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [todos, setTodos] = useState<Todo[]>(initialTodos);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(initialActivityLogs);

  const [filter, setFilter] = useState<TodoFilter>(initialFilter);
  const [priorityFilter, setPriorityFilter] = useState<TodoPriorityFilter>(initialPriority);
  const [categoryFilter, setCategoryFilter] = useState<TodoCategoryFilter>(initialCategory);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(() => new Set());

  // 服务端实时搜索结果（仅当搜索框非空时启用，并配合 AbortController 防竞态）。
  const [serverSearch, setServerSearch] = useState<ServerSearchState | null>(null);

  // 分类新建 / 删除交互状态
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState<CategoryColor>(DEFAULT_CATEGORY_COLOR);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<Category | null>(null);
  const [isDeletingCategory, setIsDeletingCategory] = useState(false);

  // 批量清空已完成交互状态
  const [isConfirmingClear, setIsConfirmingClear] = useState(false);
  const [isClearingCompleted, setIsClearingCompleted] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

  const lastSyncedQueryRef = useRef(
    buildSearchQueryString(initialFilter, initialPriority, initialCategory, initialQuery),
  );

  // 1. URL 状态同步（防抖 180ms）
  useEffect(() => {
    const nextQueryString = buildSearchQueryString(
      filter,
      priorityFilter,
      categoryFilter,
      searchQuery,
    );

    if (nextQueryString === lastSyncedQueryRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      lastSyncedQueryRef.current = nextQueryString;
      const nextUrl = nextQueryString.length > 0 ? `${pathname}?${nextQueryString}` : pathname;
      router.replace(nextUrl, { scroll: false });
    }, 180);

    return () => {
      window.clearTimeout(timer);
    };
  }, [categoryFilter, filter, pathname, priorityFilter, router, searchQuery]);

  // 2. 服务端关键词搜索 + AbortController 取消过时请求（类比 Kotlin Flow collectLatest）
  const trimmedSearchQuery = searchQuery.trim();
  const activeSearchKey =
    trimmedSearchQuery.length > 0
      ? buildSearchQueryString(filter, priorityFilter, categoryFilter, trimmedSearchQuery)
      : null;

  useEffect(() => {
    if (activeSearchKey === null) {
      return;
    }

    const controller = new AbortController();

    void listTodosRequest(
      {
        filter,
        priority: priorityFilter,
        category: categoryFilter,
        query: trimmedSearchQuery,
      },
      controller.signal,
    )
      .then((results) => {
        if (!controller.signal.aborted) {
          setServerSearch({ key: activeSearchKey, todos: results, error: null });
        }
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || controller.signal.aborted) {
          return;
        }
        setServerSearch({
          key: activeSearchKey,
          todos: [],
          error: getTodoErrorMessage(error),
        });
      });

    // 清理函数会在下一次输入变化或组件卸载时执行，主动取消尚未返回的旧请求。
    return () => {
      controller.abort();
    };
  }, [activeSearchKey, categoryFilter, filter, priorityFilter, trimmedSearchQuery]);

  const counts = countTodos(todos);

  // 实时计算每个分类下的待办数，确保增删改后分类计数立即同步。
  const categoryCountMap = new Map<number, number>();
  let uncategorizedCount = 0;

  for (const todo of todos) {
    if (todo.categoryId === null) {
      uncategorizedCount += 1;
    } else {
      categoryCountMap.set(todo.categoryId, (categoryCountMap.get(todo.categoryId) ?? 0) + 1);
    }
  }

  const isSearchingServer =
    activeSearchKey !== null && serverSearch?.key !== activeSearchKey;
  const searchError =
    activeSearchKey !== null && serverSearch?.key === activeSearchKey
      ? serverSearch.error
      : null;

  const localVisibleTodos = filterTodos(todos, filter, {
    priority: priorityFilter,
    category: categoryFilter,
    query: searchQuery,
  });

  // 搜索响应就绪且无错时展示服务端 SQL 检索结果；请求进行中先展示本地即时筛选结果避免闪烁。
  const visibleTodos =
    activeSearchKey !== null &&
    serverSearch?.key === activeSearchKey &&
    serverSearch.error === null
      ? serverSearch.todos
      : localVisibleTodos;

  const hasExtraFilter =
    priorityFilter !== "all" || categoryFilter !== "all" || trimmedSearchQuery.length > 0;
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

  function prependActivityLog(log: ActivityLog | null) {
    if (!log) {
      return;
    }
    setActivityLogs((current) => [log, ...current].slice(0, 6));
  }

  /** 新增待办：成功后插入顶部，并重置筛选与搜索，确保新条目立刻可见。 */
  async function handleCreate(input: TodoCreateInput): Promise<void> {
    const created = await createTodoRequest(input);

    setTodos((current) => [created, ...current]);
    setFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  }

  function handleToggle(id: number, completed: boolean): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, { completed });
      setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
      setServerSearch((current) =>
        current
          ? {
              ...current,
              todos: current.todos.map((todo) => (todo.id === id ? updated : todo)),
            }
          : null,
      );
    });
  }

  function handleUpdate(id: number, patch: TodoPatch): Promise<void> {
    return withPending(id, async () => {
      const updated = await updateTodoRequest(id, patch);
      setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
      setServerSearch((current) =>
        current
          ? {
              ...current,
              todos: current.todos.map((todo) => (todo.id === id ? updated : todo)),
            }
          : null,
      );
    });
  }

  function handleDelete(id: number): Promise<void> {
    return withPending(id, async () => {
      await deleteTodoRequest(id);
      setTodos((current) => current.filter((todo) => todo.id !== id));
      setServerSearch((current) =>
        current
          ? {
              ...current,
              todos: current.todos.filter((todo) => todo.id !== id),
            }
          : null,
      );
    });
  }

  /** 创建新分类：POST /api/categories（重名会返回 409）。 */
  async function handleCreateCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSavingCategory) {
      return;
    }

    const validation = validateCategoryName(newCategoryName);

    if (!validation.ok) {
      setCategoryError(validation.error);
      return;
    }

    setIsSavingCategory(true);
    setCategoryError(null);

    try {
      const created = await createCategoryRequest({
        name: validation.name,
        color: newCategoryColor,
      });
      setCategories((current) => [...current, created]);
      setNewCategoryName("");
      setNewCategoryColor(DEFAULT_CATEGORY_COLOR);
      setIsAddingCategory(false);
    } catch (error) {
      setCategoryError(getTodoErrorMessage(error));
    } finally {
      setIsSavingCategory(false);
    }
  }

  /** 删除分类：DELETE /api/categories/:id（外键 ON DELETE SET NULL 保留待办并变为未分类）。 */
  async function handleConfirmDeleteCategory() {
    if (!confirmDeleteCategory || isDeletingCategory) {
      return;
    }

    const targetId = confirmDeleteCategory.id;
    setIsDeletingCategory(true);
    setCategoryError(null);

    try {
      const { log } = await deleteCategoryRequest(targetId);
      setCategories((current) => current.filter((item) => item.id !== targetId));
      setTodos((current) =>
        current.map((todo) =>
          todo.categoryId === targetId
            ? { ...todo, categoryId: null, category: null }
            : todo,
        ),
      );
      setServerSearch((current) =>
        current
          ? {
              ...current,
              todos: current.todos.map((todo) =>
                todo.categoryId === targetId
                  ? { ...todo, categoryId: null, category: null }
                  : todo,
              ),
            }
          : null,
      );
      if (categoryFilter === `${targetId}`) {
        setCategoryFilter("all");
      }
      prependActivityLog(log);
      setConfirmDeleteCategory(null);
    } catch (error) {
      setCategoryError(getTodoErrorMessage(error));
    } finally {
      setIsDeletingCategory(false);
    }
  }

  /** 事务批量清空已完成：POST /api/todos/clear-completed。 */
  async function handleConfirmClearCompleted() {
    if (isClearingCompleted) {
      return;
    }

    setIsClearingCompleted(true);
    setBatchError(null);

    try {
      const result = await clearCompletedTodosRequest();
      const deletedSet = new Set(result.deletedIds);
      setTodos((current) => current.filter((todo) => !deletedSet.has(todo.id)));
      setServerSearch((current) =>
        current
          ? {
              ...current,
              todos: current.todos.filter((todo) => !deletedSet.has(todo.id)),
            }
          : null,
      );
      prependActivityLog(result.log);
      setIsConfirmingClear(false);
    } catch (error) {
      setBatchError(getTodoErrorMessage(error));
    } finally {
      setIsClearingCompleted(false);
    }
  }

  function resetFilters() {
    setFilter("all");
    setPriorityFilter("all");
    setCategoryFilter("all");
    setSearchQuery("");
  }

  const remainingLabel =
    counts.all === 0
      ? "等待第一件待办"
      : isSearchingServer
        ? "服务端检索中…"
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

      <TodoComposer categories={categories} onCreate={handleCreate} />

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

        <div className="todo-toolbar-right">
          <p className="todo-remaining" aria-live="polite">
            {remainingLabel}
          </p>
          {counts.completed > 0 && !isConfirmingClear ? (
            <button
              type="button"
              className="clear-completed-trigger"
              onClick={() => {
                setBatchError(null);
                setIsConfirmingClear(true);
              }}
            >
              清空已完成 ({counts.completed})
            </button>
          ) : null}
        </div>
      </div>

      {isConfirmingClear ? (
        <div className="batch-confirm" role="group" aria-label="确认清空已完成待办">
          <p className="batch-confirm-text">
            确定在一个事务中永久清空全部 <strong>{counts.completed}</strong> 条已完成待办，并记入操作日志？
          </p>
          <div className="batch-confirm-actions">
            <button
              type="button"
              className="button button-ghost button-small"
              disabled={isClearingCompleted}
              onClick={() => setIsConfirmingClear(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="button button-danger button-small"
              disabled={isClearingCompleted}
              onClick={() => void handleConfirmClearCompleted()}
            >
              {isClearingCompleted ? "清空中…" : "确认清空"}
            </button>
          </div>
        </div>
      ) : null}

      {batchError !== null ? (
        <p className="todo-error panel-error" role="alert">
          {batchError}
        </p>
      ) : null}

      <div className="todo-search-bar">
        <label className="search-field" htmlFor="todo-search-input">
          <span className="search-icon" aria-hidden="true">
            <SearchIcon width={16} height={16} />
          </span>
          <input
            id="todo-search-input"
            type="search"
            className="search-input"
            placeholder="服务端实时搜索待办标题…"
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

      {searchError !== null ? (
        <p className="todo-error panel-error" role="alert">
          服务端搜索失败：{searchError}（当前已回退为本地列表）
        </p>
      ) : null}

      <div className="category-bar">
        <div className="category-chips" role="group" aria-label="按分类筛选">
          <button
            type="button"
            className={`category-chip${categoryFilter === "all" ? " is-active" : ""}`}
            aria-pressed={categoryFilter === "all"}
            onClick={() => setCategoryFilter("all")}
          >
            全部分类
          </button>

          <button
            type="button"
            className={`category-chip${categoryFilter === "none" ? " is-active" : ""}`}
            aria-pressed={categoryFilter === "none"}
            onClick={() => setCategoryFilter("none")}
          >
            未分类
            <span className="category-chip-count">{uncategorizedCount}</span>
          </button>

          {categories.map((cat) => {
            const value: TodoCategoryFilter = `${cat.id}`;
            const isActive = categoryFilter === value;
            const count = categoryCountMap.get(cat.id) ?? 0;

            return (
              <span
                key={cat.id}
                className={`category-chip-group${isActive ? " is-active" : ""}`}
              >
                <button
                  type="button"
                  className={`category-chip has-delete${isActive ? " is-active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setCategoryFilter(value)}
                >
                  <span className={`category-dot is-${cat.color}`} aria-hidden="true" />
                  {cat.name}
                  <span className="category-chip-count">{count}</span>
                </button>
                <button
                  type="button"
                  className="category-chip-remove"
                  aria-label={`删除分类「${cat.name}」`}
                  title={`删除分类「${cat.name}」`}
                  onClick={() => {
                    setCategoryError(null);
                    setIsAddingCategory(false);
                    setConfirmDeleteCategory(cat);
                  }}
                >
                  <CloseIcon width={12} height={12} />
                </button>
              </span>
            );
          })}

          <button
            type="button"
            className="category-add-trigger"
            onClick={() => {
              setCategoryError(null);
              setConfirmDeleteCategory(null);
              setIsAddingCategory((open) => !open);
            }}
          >
            <PlusIcon width={13} height={13} />
            新分类
          </button>
        </div>

        {isAddingCategory ? (
          <form className="category-form" onSubmit={handleCreateCategory} noValidate>
            <label htmlFor="new-category-name" className="sr-only">
              新分类名称
            </label>
            <input
              id="new-category-name"
              type="text"
              className="category-form-input"
              placeholder="输入分类名（如 读书、健身）"
              value={newCategoryName}
              onChange={(event) => {
                setNewCategoryName(event.target.value);
                if (categoryError !== null) {
                  setCategoryError(null);
                }
              }}
              maxLength={CATEGORY_NAME_MAX_LENGTH}
              autoComplete="off"
              autoFocus
              disabled={isSavingCategory}
            />
            <div className="color-swatch-group" role="group" aria-label="选择分类颜色">
              {CATEGORY_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`color-swatch is-${color}${
                    newCategoryColor === color ? " is-selected" : ""
                  }`}
                  aria-label={COLOR_LABELS[color]}
                  aria-pressed={newCategoryColor === color}
                  title={COLOR_LABELS[color]}
                  disabled={isSavingCategory}
                  onClick={() => setNewCategoryColor(color)}
                />
              ))}
            </div>
            <button
              type="submit"
              className="button button-primary button-small"
              disabled={isSavingCategory || newCategoryName.trim().length === 0}
            >
              {isSavingCategory ? "创建中…" : "创建"}
            </button>
            <button
              type="button"
              className="button button-ghost button-small"
              disabled={isSavingCategory}
              onClick={() => {
                setIsAddingCategory(false);
                setCategoryError(null);
              }}
            >
              取消
            </button>
          </form>
        ) : null}

        {confirmDeleteCategory !== null ? (
          <div className="category-delete-confirm" role="group" aria-label="确认删除分类">
            <p className="batch-confirm-text">
              确定删除分类<strong>「{confirmDeleteCategory.name}」</strong>？原有待办不会被删除，会自动变为「未分类」。
            </p>
            <div className="batch-confirm-actions">
              <button
                type="button"
                className="button button-ghost button-small"
                disabled={isDeletingCategory}
                onClick={() => setConfirmDeleteCategory(null)}
              >
                保留
              </button>
              <button
                type="button"
                className="button button-danger button-small"
                disabled={isDeletingCategory}
                onClick={() => void handleConfirmDeleteCategory()}
              >
                {isDeletingCategory ? "删除中…" : "确认删除"}
              </button>
            </div>
          </div>
        ) : null}

        {categoryError !== null ? (
          <p className="todo-error category-error" role="alert">
            {categoryError}
          </p>
        ) : null}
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
              categories={categories}
              todayIso={todayIso}
              isPending={pendingIds.has(todo.id)}
              onToggle={handleToggle}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}

      {activityLogs.length > 0 ? (
        <details className="activity-drawer">
          <summary className="activity-summary">
            最近事务操作日志（{activityLogs.length} 条）
          </summary>
          <ul className="activity-list">
            {activityLogs.map((log) => (
              <li key={log.id} className="activity-item">
                <span className="activity-text">{log.summary}</span>
                <span className="activity-time">{formatLogTime(log.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <footer className="todo-card-footer">
        <span className="saved-note">
          <span className="saved-dot" aria-hidden="true" />
          数据保存在本机 PostgreSQL
        </span>
        <span>Enter 添加 · Esc 取消编辑 · 筛选同步 URL</span>
      </footer>
    </section>
  );
}
