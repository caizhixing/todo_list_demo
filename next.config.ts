import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * pg 是 Node.js 的 PostgreSQL 驱动，它内部会读取一些配置文件、使用原生 Node 能力。
   * 告诉 Next.js「不要把这个包和页面代码打包在一起，运行时直接 require 即可」，
   * 可以避免打包器把数据库驱动改坏。
   *
   * 注：我们这条开发路线不使用 Cache Components，因此 page.tsx / route.ts 里的
   * `export const dynamic = "force-dynamic"` 才会生效——每次请求都重新读数据库。
   */
  serverExternalPackages: ["pg"],
};

export default nextConfig;
