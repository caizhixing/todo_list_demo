import { TodoApp } from "@/features/todos/TodoApp";
import {
  listCategories,
  listRecentActivityLogs,
} from "@/features/todos/categoryRepository";
import { CalendarIcon, CheckIcon } from "@/features/todos/icons";
import { listTodos } from "@/features/todos/todoRepository";
import {
  parseSearchQuery,
  parseTodoCategoryFilter,
  parseTodoFilter,
  parseTodoPriorityFilter,
} from "@/features/todos/validation";

/*
 * 首页（服务器组件）。
 *
 * 使用 Promise.all 并行读取待办列表（LEFT JOIN 分类）、全部分类、最近操作日志
 * 以及 Next.js 16 异步 searchParams，缩短首屏服务端响应时间。
 */

export const dynamic = "force-dynamic";

function getTodayLabel(now: Date): string {
  const date = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" }).format(now);
  const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" }).format(now);
  return `${date} · ${weekday}`;
}

function getTodayIso(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default async function HomePage(props: PageProps<"/">) {
  const [initialTodos, initialCategories, initialActivityLogs, searchParams] = await Promise.all([
    listTodos(),
    listCategories(),
    listRecentActivityLogs(6),
    props.searchParams,
  ]);

  const now = new Date();
  const todayLabel = getTodayLabel(now);
  const todayIso = getTodayIso(now);

  const initialFilter = parseTodoFilter(searchParams.filter);
  const initialPriority = parseTodoPriorityFilter(searchParams.priority);
  const initialCategory = parseTodoCategoryFilter(searchParams.category);
  const initialQuery = parseSearchQuery(searchParams.q);

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="brand" aria-label="Todo Local">
          <span className="brand-mark" aria-hidden="true">
            <CheckIcon />
          </span>
          <span className="brand-word">
            todo<span className="brand-dot">.</span>local
          </span>
        </div>
        <p className="today-chip">
          <CalendarIcon />
          <span>{todayLabel}</span>
        </p>
      </header>

      <main className="main">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">今日待办清单</p>
          <h1 id="page-title" className="hero-title">
            把今天，
            <span className="hero-accent">一件件完成。</span>
          </h1>
          <p className="intro-copy">
            把脑海里的事放到这里，按分类、优先级和截止日期一件件推进。数据保存在这台电脑的
            PostgreSQL 中——支持多表关联、事务批量清理与服务端实时检索。
          </p>
        </section>

        <TodoApp
          initialTodos={initialTodos}
          initialCategories={initialCategories}
          initialActivityLogs={initialActivityLogs}
          initialFilter={initialFilter}
          initialPriority={initialPriority}
          initialCategory={initialCategory}
          initialQuery={initialQuery}
          todayIso={todayIso}
        />
      </main>

      <footer className="site-footer">
        <span>Todo Local · 一份本地的全栈练习</span>
        <span>Next.js · TypeScript · PostgreSQL</span>
      </footer>
    </div>
  );
}
