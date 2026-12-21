import { NextResponse } from "next/server";
import { registerUser } from "@/features/auth/authRepository";
import { hashPassword } from "@/features/auth/crypto";
import { createSession } from "@/features/auth/session";
import { validateAuthCredentials } from "@/features/auth/validation";
import { getPgErrorCode } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/auth/register：注册新用户、签发 HttpOnly Session Cookie。重名返回 409。 */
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
    const passwordHash = await hashPassword(validation.password);
    const user = await registerUser(validation.username, passwordHash);
    await createSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    if (getPgErrorCode(error) === "23505") {
      return NextResponse.json(
        { error: `用户名「${validation.username}」已被注册，请换一个。` },
        { status: 409 },
      );
    }

    console.error("POST /api/auth/register 失败：", error);
    return NextResponse.json(
      { error: "注册失败，请确认 PostgreSQL 仍在运行，然后重试。" },
      { status: 500 },
    );
  }
}
