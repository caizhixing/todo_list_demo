import { redirect } from "next/navigation";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { getCurrentUser } from "@/features/auth/session";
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
 * 先通过服务端 Session Cookie 核验登录态；未登录直接 redirect("/login")，
 * 已登录则仅按 user.id 查询该用户自己的待办、分类和审计日志。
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
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const [initialTodos, initialCategories, initialActivityLogs, searchParams] = await Promise.all([
    listTodos(user.id),
    listCategories(user.id),
    listRecentActivityLogs(user.id, 6),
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
        <div className="header-right">
          <p className="today-chip">
            <CalendarIcon />
            <span>{todayLabel}</span>
          </p>
          <LogoutButton username={user.username} />
        </div>
      </header>

      <main className="main">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">今日待办清单</p>
          <h1 id="page-title" className="hero-title">
            把今天，
            <span className="hero-accent">一件件完成。</span>
          </h1>
          <p className="intro-copy">
            把脑海里的事放到这里，按分类、优先级和截止日期一件件推进。当前以{" "}
            <strong>@{user.username}</strong> 身份登录，所有待办与分类均按账号严格隔离。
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
