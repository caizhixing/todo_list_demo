import { TodoApp } from "@/features/todos/TodoApp";
import { CalendarIcon, CheckIcon } from "@/features/todos/icons";
import { listTodos } from "@/features/todos/todoRepository";
import {
  parseSearchQuery,
  parseTodoFilter,
  parseTodoPriorityFilter,
} from "@/features/todos/validation";

/*
 * 首页（服务器组件）。
 *
 * 在 Next.js 里，app/page.tsx 默认是「服务器组件」：这段代码只在服务器上运行，
 * 不会被打包进浏览器。所以我们可以在这里安全地直接连接 PostgreSQL 读取待办，
 * 并通过 Next.js 16 的异步 props.searchParams 读取 URL 上的筛选和搜索条件。
 */

export const dynamic = "force-dynamic";

/** 生成右上角的「12月21日 · 星期一」。 */
function getTodayLabel(now: Date): string {
  const date = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" }).format(now);
  const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" }).format(now);
  return `${date} · ${weekday}`;
}

/**
 * 生成服务端当天的日历日期字符串（YYYY-MM-DD），传给客户端用于判断是否逾期。
 * 在服务端统一计算后下发，避免服务器与浏览器时区差异引发 React 水合不一致。
 */
function getTodayIso(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default async function HomePage(props: PageProps<"/">) {
  const [initialTodos, searchParams] = await Promise.all([
    listTodos(),
    props.searchParams,
  ]);

  const now = new Date();
  const todayLabel = getTodayLabel(now);
  const todayIso = getTodayIso(now);

  const initialFilter = parseTodoFilter(searchParams.filter);
  const initialPriority = parseTodoPriorityFilter(searchParams.priority);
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
            把脑海里的事放到这里，按优先级和截止日期一件件推进。数据保存在这台电脑的 PostgreSQL
            中——刷新不会丢，筛选条件也会同步保存在地址栏里。
          </p>
        </section>

        <TodoApp
          initialTodos={initialTodos}
          initialFilter={initialFilter}
          initialPriority={initialPriority}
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
