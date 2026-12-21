import { NextResponse } from "next/server";
import { deleteCategory } from "@/features/todos/categoryRepository";
import { parseTodoId } from "@/features/todos/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * DELETE /api/categories/:id：
 * 删除分类并记录审计日志；关联待办因外键 ON DELETE SET NULL 自动保留为「未分类」。
 */
export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/categories/[id]">,
) {
  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "分类编号不正确。" }, { status: 400 });
  }

  try {
    const result = await deleteCategory(id);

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
