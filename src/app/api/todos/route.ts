import { NextResponse } from "next/server";
import { createTodo, listTodos } from "@/features/todos/todoRepository";
import { isRecord, validateTodoTitle } from "@/features/todos/validation";

/*
 * 这是「集合」资源 /api/todos 的后端接口（Route Handler）。
 * 文件名和路径一一对应：
 *   src/app/api/todos/route.ts  →  URL /api/todos
 *
 * 同一个文件里可以导出多个函数，函数名就是 HTTP 方法名：
 *   GET  /api/todos  → 读取全部待办
 *   POST /api/todos  → 新增一条待办
 *
 * 前端请求 → 这里校验 → todoRepository 写 SQL → PostgreSQL → 返回 JSON。
 */

/*
 * 告诉 Next.js 这段代码运行在 Node.js 环境（而不是 Edge 等环境），
 * 这样 pg 驱动才能正常使用 Node 的网络和文件系统能力。
 */
export const runtime = "nodejs";

/*
 * 每次请求都重新执行，绝不把某一次的待办列表缓存起来。
 * 否则新增一条待办后再读，可能还拿到旧列表。
 */
export const dynamic = "force-dynamic";

/** GET /api/todos：返回 { todos: Todo[] }。这个接口也可以用浏览器直接访问查看结果。 */
export async function GET() {
  try {
    const todos = await listTodos();
    return NextResponse.json({ todos });
  } catch (error) {
    // 完整的错误只打印在运行 npm run dev 的终端里，方便开发者排查。
    console.error("GET /api/todos 失败：", error);
    return NextResponse.json(
      { error: "读取待办失败，请确认 PostgreSQL 已启动并完成了数据库初始化。" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/todos：新增一条待办。
 * 请求体：{ "title": "买牛奶" }
 * 成功：状态码 201 Created，响应 { todo: {...} }
 */
export async function POST(request: Request) {
  let body: unknown;

  try {
    // request.json() 解析请求正文。如果正文不是合法 JSON，会抛错，我们返回 400。
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求正文必须是合法的 JSON。" },
      { status: 400 }, // 400 Bad Request：客户端发来的内容有问题
    );
  }

  // 只有 body 是一个对象时才有 title 字段可读；否则给它 undefined，让校验函数统一处理。
  const rawTitle = isRecord(body) ? body.title : undefined;
  const validation = validateTodoTitle(rawTitle);

  if (!validation.ok) {
    // 校验失败是用户的输入问题，用 400；错误文案来自 validation.ts。
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    // 注意传给数据库的是 validation.title：首尾空格已经被去掉的干净版本。
    const todo = await createTodo(validation.title);
    return NextResponse.json({ todo }, { status: 201 });
  } catch (error) {
    console.error("POST /api/todos 失败：", error);
    return NextResponse.json(
      { error: "保存待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 }, // 500 Internal Server Error：服务端自己出了问题
    );
  }
}
