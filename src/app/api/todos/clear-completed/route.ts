import { NextResponse } from "next/server";
import { clearCompletedTodos } from "@/features/todos/todoRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/todos/clear-completed：
 * 在单个数据库事务中删除所有已完成待办并写入 todo_activity_logs 审计记录。
 */
export async function POST() {
  try {
    const result = await clearCompletedTodos();
    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/todos/clear-completed 失败：", error);
    return NextResponse.json(
      { error: "清空已完成待办失败，本次操作已回滚，请确认 PostgreSQL 仍在运行。" },
      { status: 500 },
    );
  }
}
