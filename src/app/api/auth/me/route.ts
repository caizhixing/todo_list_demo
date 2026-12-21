import { NextResponse } from "next/server";
import { getCurrentUser } from "@/features/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/auth/me：核验当前 Cookie 并返回登录用户信息；未登录返回 401。 */
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "当前未登录。" }, { status: 401 });
    }

    return NextResponse.json({ user });
  } catch (error) {
    console.error("GET /api/auth/me 失败：", error);
    return NextResponse.json(
      { error: "检查登录状态失败，请确认 PostgreSQL 仍在运行。" },
      { status: 500 },
    );
  }
}
