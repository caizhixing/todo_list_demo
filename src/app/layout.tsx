import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Todo Local · 把今天一件件完成",
  description:
    "一个用 Next.js、TypeScript 和 PostgreSQL 搭建的本机待办清单。写下一件事，做完，划掉。",
};

/*
 * layout.tsx 是「所有页面共用的外壳」。
 * 这里只放全局样式和 <html> / <body> 骨架；真正的页面内容会作为 children 传进来。
 * 例如访问 / 时，children 就是 src/app/page.tsx 渲染出来的内容。
 */
type RootLayoutProps = {
  children: ReactNode;
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
