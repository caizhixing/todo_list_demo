import { cookies } from "next/headers";
import { getPool } from "@/lib/db";
import { generateSessionToken, hashSessionToken } from "./crypto";
import type { AuthUser } from "./types";

/*
 * 服务端 Session 管理（Cookie + PostgreSQL sessions 表）。
 *
 * 为什么选「服务端 Session + HttpOnly Cookie」而不是把 JWT 存进 localStorage？
 *   - HttpOnly Cookie 无法被浏览器端 JavaScript 读取，能有效缓解 XSS 窃取凭证；
 *   - SameSite=Lax 可防止大部分跨站请求伪造（CSRF）；
 *   - 会话记录在数据库里，登出时 DELETE sessions 立即吊销，不需要等令牌自然过期。
 */

export const SESSION_COOKIE_NAME = "todo_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 天

type SessionUserRow = {
  id: number;
  username: string;
  created_at: Date;
};

/**
 * 生产 HTTPS 环境应配置 COOKIE_SECURE=true 开启 Secure 标志；
 * 本机 http://localhost / http://127.0.0.1 调试时默认关闭，否则纯 HTTP 请求不会回传 Cookie。
 */
function isCookieSecure(): boolean {
  return process.env.COOKIE_SECURE === "true";
}

/** 为指定用户签发新会话，并写入 HttpOnly Cookie。 */
export async function createSession(userId: number): Promise<void> {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  await getPool().query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt],
  );

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isCookieSecure(),
    path: "/",
    expires: expiresAt,
    maxAge: SESSION_TTL_SECONDS,
  });
}

/**
 * 读取当前请求的 Cookie，核验服务端 sessions 表中是否存在且未过期，返回当前登录用户。
 * 未登录、Cookie 伪造或会话过期一律返回 null。
 */
export async function getCurrentUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const result = await getPool().query<SessionUserRow>(
    `SELECT u.id, u.username, u.created_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.expires_at > NOW()`,
    [tokenHash],
  );

  const row = result.rows[0];

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    createdAt: row.created_at.toISOString(),
  };
}

/** 销毁当前会话（数据库删除记录 + 清除浏览器 Cookie）。 */
export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (rawToken) {
    const tokenHash = hashSessionToken(rawToken);
    await getPool().query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
  }

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isCookieSecure(),
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}
