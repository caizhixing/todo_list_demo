import { NextResponse } from "next/server";
import { destroyCurrentSession } from "@/features/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/auth/logout：销毁服务端会话并清除 Cookie。 */
export async function POST() {
  try {
    await destroyCurrentSession();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("POST /api/auth/logout 失败：", error);
    return NextResponse.json(
      { error: "退出登录失败，请稍后重试。" },
      { status: 500 },
    );
  }
}
