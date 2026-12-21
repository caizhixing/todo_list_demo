import { NextResponse } from "next/server";
import { createTodo, listTodos } from "@/features/todos/todoRepository";
import {
  parseSearchQuery,
  parseTodoFilter,
  parseTodoPriorityFilter,
  validateTodoCreate,
} from "@/features/todos/validation";

/*
 * 这是「集合」资源 /api/todos 的后端接口（Route Handler）。
 * 文件名和路径一一对应：
 *   src/app/api/todos/route.ts  →  URL /api/todos
 *
 * 同一个文件里可以导出多个函数，函数名就是 HTTP 方法名：
 *   GET  /api/todos?filter=...&priority=...&q=...  → 读取待办（支持可选筛选参数）
 *   POST /api/todos                                → 新增一条待办
 *
 * 前端请求 → 这里校验 → todoRepository 写 SQL → PostgreSQL → 返回 JSON。
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/todos：返回 { todos: Todo[] }。
 * 支持可选查询参数：filter（all/active/completed）、priority（all/low/medium/high）、q（标题关键词）。
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const filter = parseTodoFilter(searchParams.get("filter"));
    const priority = parseTodoPriorityFilter(searchParams.get("priority"));
    const query = parseSearchQuery(searchParams.get("q"));

    const todos = await listTodos({ filter, priority, query });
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
 * 请求体：{ "title": "买牛奶", "priority"?: "low" | "medium" | "high", "dueDate"?: "YYYY-MM-DD" | null }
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
      { status: 400 },
    );
  }

  const validation = validateTodoCreate(body);

  if (!validation.ok) {
    // 校验失败是用户的输入问题，用 400；错误文案来自 validation.ts。
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const todo = await createTodo({
      title: validation.title,
      priority: validation.priority,
      dueDate: validation.dueDate,
    });
    return NextResponse.json({ todo }, { status: 201 });
  } catch (error) {
    console.error("POST /api/todos 失败：", error);
    return NextResponse.json(
      { error: "保存待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
