"use client";

import { useEffect } from "react";
import { AlertIcon } from "@/features/todos/icons";

/*
 * error.tsx 是 Next.js 的「错误边界」：
 * 如果首页在读取数据库时抛出错误（最常见的原因：PostgreSQL 服务没启动、连接密码不对），
 * Next.js 不会把整页变成白屏或一大段英文堆栈，而是显示这个文件里的中文页面。
 *
 * 它必须是客户端组件（"use client"），因为错误边界需要在浏览器里捕获并重新渲染。
 *
 * Next.js 16 会传入两个 props：
 *   error：发生了什么错误；
 *   retry：重新渲染出错的页面（会重新请求数据）。用户修好数据库后点「再试一次」就能恢复。
 */

type ErrorPageProps = {
  error: unknown;
  retry: () => void;
};

function getErrorText(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.length > 0) {
    return error;
  }

  return "没有更多错误信息。";
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    // 把完整错误写到浏览器控制台（F12 → Console），方便开发者排查。
    console.error("首页读取待办失败：", error);
  }, [error]);

  return (
    <main className="status-page">
      <div className="status-card">
        <div className="status-icon" aria-hidden="true">
          <AlertIcon width={28} height={28} />
        </div>
        <h1 className="status-title">暂时读不到待办</h1>
        <p className="status-copy">
          页面需要连接本机的 PostgreSQL 数据库。请确认数据库服务已经启动，并且项目里的{" "}
          <code className="status-code">.env.local</code> 中{" "}
          <code className="status-code">DATABASE_URL</code> 的密码是正确的。
        </p>
        <div className="status-actions">
          <button type="button" className="button button-primary" onClick={() => retry()}>
            再试一次
          </button>
        </div>
        <details className="status-details">
          <summary>给开发者的错误信息</summary>
          <pre>{getErrorText(error)}</pre>
        </details>
        <p className="status-footnote">
          还没初始化数据库？在项目目录运行一次 <code className="status-code">npm run db:setup</code>。
        </p>
      </div>
    </main>
  );
}
