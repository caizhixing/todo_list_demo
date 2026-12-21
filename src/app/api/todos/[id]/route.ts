import { NextResponse } from "next/server";
import { deleteTodo, updateTodo } from "@/features/todos/todoRepository";
import { parseTodoId, validateTodoPatch } from "@/features/todos/validation";

/*
 * 这是「单条」待办的接口，对应 URL /api/todos/:id（例如 /api/todos/7）。
 *
 * 方括号 [id] 是 Next.js 的动态路由写法：访问 /api/todos/7 时，id 就是 "7"。
 *   PATCH  /api/todos/7  → 修改（改标题或切换完成状态）
 *   DELETE /api/todos/7  → 删除
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * PATCH 的请求体可以包含 title、completed、priority、dueDate 中的任意一项或多项。
 * 成功返回 200 和 { todo: {...} }；待办不存在则返回 404。
 *
 * 第二个参数 ctx 的类型中 params 是一个 Promise（Next.js 16 的约定），
 * 所以必须写 await ctx.params 才能拿到 URL 里的 id。
 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/todos/[id]">,
) {
  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "待办编号不正确。" }, { status: 400 });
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

  const validation = validateTodoPatch(body);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const todo = await updateTodo(id, validation.patch);

    if (!todo) {
      // 404 Not Found：服务器上没有这个编号的待办（可能已在另一个标签页删掉了）。
      return NextResponse.json(
        { error: "这条待办不存在，可能已经被删除。" },
        { status: 404 },
      );
    }

    return NextResponse.json({ todo });
  } catch (error) {
    console.error("PATCH /api/todos/[id] 失败：", error);
    return NextResponse.json(
      { error: "更新待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}

/**
 * DELETE /api/todos/:id：删除一条待办。
 * 成功返回 204 No Content（表示成功，但没有正文），删除不存在的数据返回 404。
 * 这里第一个参数用 _request 表示「我们用不到它」，下划线是告诉 eslint 这是有意忽略的。
 */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/todos/[id]">,
) {
  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "待办编号不正确。" }, { status: 400 });
  }

  try {
    const wasDeleted = await deleteTodo(id);

    if (!wasDeleted) {
      return NextResponse.json(
        { error: "这条待办不存在，可能已经被删除。" },
        { status: 404 },
      );
    }

    // 204 响应不能带正文，所以用 new NextResponse(null, ...)，而不是 NextResponse.json()。
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/todos/[id] 失败：", error);
    return NextResponse.json(
      { error: "删除待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
