import { TodoApp } from "@/features/todos/TodoApp";
import { CheckIcon, CalendarIcon } from "@/features/todos/icons";
import { listTodos } from "@/features/todos/todoRepository";

/*
 * 首页（服务器组件）。
 *
 * 在 Next.js 里，app/page.tsx 默认是「服务器组件」：这段代码只在服务器上运行，
 * 不会被打包进浏览器。所以我们可以在这里安全地直接连接 PostgreSQL 读取待办。
 * 浏览器收到的是已经渲染好的 HTML，打开页面的第一眼就有完整内容，不需要等一堆 JavaScript。
 *
 * 执行顺序：
 *   1. 请求 / 时，Next.js 调用 HomePage；
 *   2. listTodos() 执行 SELECT 查询，拿到数据库里的待办；
 *   3. 把列表作为 initialTodos 交给客户端组件 <TodoApp />；
 *   4. TodoApp 在浏览器接管之后的点击、勾选、编辑、删除。
 *
 * 如果数据库连不上，listTodos() 会抛出错误，Next.js 会显示同目录下的 error.tsx。
 */

/*
 * 每次打开页面都重新查询数据库，不缓存结果。
 * （这个项目本来就没有开启 cacheComponents，Route 默认也是动态的；显式写出来是为了让意图更清楚，
 * 并避免以后有人开启缓存配置后读到旧数据。）
 */
export const dynamic = "force-dynamic";

/**
 * 生成右上角的「12月15日 · 星期二」。
 *
 * 为什么要在服务器上算好再传下去？如果服务器和浏览器所在的时区或时刻不同，
 * 同一段 new Date() 可能渲染出不同的日期，React 在「水合」时会警告内容不一致。
 * 把格式化后的字符串作为纯文本传下去，就完全没有这个问题。
 */
function getTodayLabel(now: Date): string {
  const date = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" }).format(now);
  const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" }).format(now);
  return `${date} · ${weekday}`;
}

export default async function HomePage() {
  const initialTodos = await listTodos();
  const todayLabel = getTodayLabel(new Date());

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
            把脑海里的事放到这里，一件一件去完成。数据保存在这台电脑的 PostgreSQL
            中——刷新不会丢，也不会离开你的电脑。
          </p>
        </section>

        <TodoApp initialTodos={initialTodos} />
      </main>

      <footer className="site-footer">
        <span>Todo Local · 一份本地的全栈练习</span>
        <span>Next.js · TypeScript · PostgreSQL</span>
      </footer>
    </div>
  );
}
