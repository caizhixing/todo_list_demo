import { NextResponse } from "next/server";
import { findUserWithPasswordByUsername } from "@/features/auth/authRepository";
import { verifyPassword } from "@/features/auth/crypto";
import { createSession } from "@/features/auth/session";
import { validateAuthCredentials } from "@/features/auth/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/login：校验用户名与密码并签发 HttpOnly Session Cookie。
 * 无论「用户不存在」还是「密码不对」均返回统一的 401 文案，防止用户名枚举。
 */
export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求正文必须是合法的 JSON。" },
      { status: 400 },
    );
  }

  const validation = validateAuthCredentials(body);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const found = await findUserWithPasswordByUsername(validation.username);

    if (!found) {
      return NextResponse.json({ error: "用户名或密码错误。" }, { status: 401 });
    }

    const valid = await verifyPassword(validation.password, found.passwordHash);

    if (!valid) {
      return NextResponse.json({ error: "用户名或密码错误。" }, { status: 401 });
    }

    await createSession(found.user.id);
    return NextResponse.json({ user: found.user });
  } catch (error) {
    console.error("POST /api/auth/login 失败：", error);
    return NextResponse.json(
      { error: "登录失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
