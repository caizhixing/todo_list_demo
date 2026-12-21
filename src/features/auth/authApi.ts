import { TodoApiError } from "@/features/todos/todoApi";
import type { AuthResponse, AuthUser } from "./types";

/*
 * 浏览器端认证请求封装：注册、登录、退出登录。
 * 浏览器同源 fetch 会自动接收并携带 HttpOnly Cookie，前端 JS 不需要也不应该碰令牌。
 */

async function readAuthErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();

    if (typeof body === "object" && body !== null && "error" in body) {
      const message = (body as { error?: unknown }).error;
      if (typeof message === "string" && message.length > 0) {
        return message;
      }
    }
  } catch {
    // 非 JSON 响应走通用兜底文案。
  }

  return `请求失败（HTTP ${response.status}）。请稍后重试。`;
}

async function authRequest(url: string, init: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    throw new TodoApiError(
      "连接不到本地服务器。请确认终端里的 npm run dev 仍在运行，然后重试。",
      0,
    );
  }

  if (!response.ok) {
    throw new TodoApiError(await readAuthErrorMessage(response), response.status);
  }

  return response;
}

export async function registerRequest(username: string, password: string): Promise<AuthUser> {
  const response = await authRequest("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const data = (await response.json()) as AuthResponse;
  return data.user;
}

export async function loginRequest(username: string, password: string): Promise<AuthUser> {
  const response = await authRequest("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const data = (await response.json()) as AuthResponse;
  return data.user;
}

export async function logoutRequest(): Promise<void> {
  await authRequest("/api/auth/logout", { method: "POST" });
}
