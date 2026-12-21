import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";
import { clearCompletedTodos } from "@/features/todos/todoRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/todos/clear-completed：在事务中清空当前用户的已完成待办并写审计日志。 */
export async function POST() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录后再操作。" }, { status: 401 });
    }

    const result = await clearCompletedTodos(user.id);
    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/todos/clear-completed 失败：", error);
    return NextResponse.json(
      { error: "清空已完成待办失败，本次操作已回滚，请确认 PostgreSQL 仍在运行。" },
      { status: 500 },
    );
  }
}
