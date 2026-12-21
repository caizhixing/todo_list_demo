import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";
import { deleteCategory } from "@/features/todos/categoryRepository";
import { parseTodoId } from "@/features/todos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** DELETE /api/categories/:id：仅允许删除当前用户的分类（防越权）。 */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/categories/[id]">,
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
  }

  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "分类编号不正确。" }, { status: 400 });
  }

  try {
    const result = await deleteCategory(user.id, id);

    if (!result.deleted) {
      return NextResponse.json(
        { error: "这个分类不存在，可能已经被删除。" },
        { status: 404 },
      );
    }

    return NextResponse.json({ log: result.log });
  } catch (error) {
    console.error("DELETE /api/categories/[id] 失败：", error);
    return NextResponse.json(
      { error: "删除分类失败，本次操作已回滚，请确认 PostgreSQL 仍在运行。" },
      { status: 500 },
    );
  }
}
