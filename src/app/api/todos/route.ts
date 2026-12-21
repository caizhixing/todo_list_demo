import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";
import {
  CategoryOwnershipError,
  createTodo,
  listTodos,
} from "@/features/todos/todoRepository";
import {
  parseSearchQuery,
  parseTodoCategoryFilter,
  parseTodoFilter,
  parseTodoPriorityFilter,
  validateTodoCreate,
} from "@/features/todos/validation";
import { getPgErrorCode } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/todos：仅返回当前登录用户的待办。未登录返回 401。 */
export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录后再查看待办。" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const filter = parseTodoFilter(searchParams.get("filter"));
    const priority = parseTodoPriorityFilter(searchParams.get("priority"));
    const category = parseTodoCategoryFilter(searchParams.get("category"));
    const query = parseSearchQuery(searchParams.get("q"));

    const todos = await listTodos(user.id, { filter, priority, category, query });
    return NextResponse.json({ todos });
  } catch (error) {
    console.error("GET /api/todos 失败：", error);
    return NextResponse.json(
      { error: "读取待办失败，请确认 PostgreSQL 已启动并完成了数据库初始化。" },
      { status: 500 },
    );
  }
}

/** POST /api/todos：为当前登录用户新增一条待办。未登录返回 401。 */
export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求正文必须是合法的 JSON。" },
      { status: 400 },
    );
  }

  const validation = validateTodoCreate(body);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const todo = await createTodo(user.id, {
      title: validation.title,
      priority: validation.priority,
      dueDate: validation.dueDate,
      categoryId: validation.categoryId,
    });
    return NextResponse.json({ todo }, { status: 201 });
  } catch (error) {
    if (error instanceof CategoryOwnershipError || getPgErrorCode(error) === "23503") {
      return NextResponse.json(
        { error: "所选分类不存在或无权使用。请刷新后重试。" },
        { status: 400 },
      );
    }

    console.error("POST /api/todos 失败：", error);
    return NextResponse.json(
      { error: "保存待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
