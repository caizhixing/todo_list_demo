import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";
import {
  CategoryOwnershipError,
  deleteTodo,
  updateTodo,
} from "@/features/todos/todoRepository";
import { parseTodoId, validateTodoPatch } from "@/features/todos/validation";
import { getPgErrorCode } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH /api/todos/:id：仅允许修改当前登录用户自己的待办（防越权）。 */
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/todos/[id]">,
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
  }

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
    const todo = await updateTodo(user.id, id, validation.patch);

    if (!todo) {
      return NextResponse.json(
        { error: "这条待办不存在，可能已经被删除。" },
        { status: 404 },
      );
    }

    return NextResponse.json({ todo });
  } catch (error) {
    if (error instanceof CategoryOwnershipError || getPgErrorCode(error) === "23503") {
      return NextResponse.json(
        { error: "所选分类不存在或无权使用。请刷新后重试。" },
        { status: 400 },
      );
    }

    console.error("PATCH /api/todos/[id] 失败：", error);
    return NextResponse.json(
      { error: "更新待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}

/** DELETE /api/todos/:id：仅允许删除当前登录用户自己的待办（防越权）。 */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/todos/[id]">,
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
  }

  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "待办编号不正确。" }, { status: 400 });
  }

  try {
    const wasDeleted = await deleteTodo(user.id, id);

    if (!wasDeleted) {
      return NextResponse.json(
        { error: "这条待办不存在，可能已经被删除。" },
        { status: 404 },
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("DELETE /api/todos/[id] 失败：", error);
    return NextResponse.json(
      { error: "删除待办失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
