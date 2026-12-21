/*
 * 认证输入校验（纯函数，前后端共用，便于 node:test 单测）。
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;

export type UsernameValidationResult =
  | { ok: true; username: string }
  | { ok: false; error: string };

export function validateUsername(input: unknown): UsernameValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "用户名必须是字符串。" };
  }

  const username = input.trim();

  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `用户名长度需在 ${USERNAME_MIN_LENGTH}～${USERNAME_MAX_LENGTH} 个字符之间。`,
    };
  }

  if (!/^[A-Za-z0-9_]+$/.test(username)) {
    return { ok: false, error: "用户名只能包含英文字母、数字和下划线。" };
  }

  return { ok: true, username };
}

export type PasswordValidationResult =
  | { ok: true; password: string }
  | { ok: false; error: string };

/**
 * 校验密码长度：注意不对密码做 trim()，因为空格本身也可能是用户密码的一部分。
 */
export function validatePassword(input: unknown): PasswordValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "密码必须是字符串。" };
  }

  if (input.length < PASSWORD_MIN_LENGTH || input.length > PASSWORD_MAX_LENGTH) {
    return {
      ok: false,
      error: `密码长度需在 ${PASSWORD_MIN_LENGTH}～${PASSWORD_MAX_LENGTH} 个字符之间。`,
    };
  }

  return { ok: true, password: input };
}

export type CredentialsValidationResult =
  | { ok: true; username: string; password: string }
  | { ok: false; error: string };

export function validateAuthCredentials(input: unknown): CredentialsValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "请求体必须是一个 JSON 对象。" };
  }

  const record = input as Record<string, unknown>;
  const usernameResult = validateUsername(record.username);

  if (!usernameResult.ok) {
    return usernameResult;
  }

  const passwordResult = validatePassword(record.password);

  if (!passwordResult.ok) {
    return passwordResult;
  }

  return {
    ok: true,
    username: usernameResult.username,
    password: passwordResult.password,
  };
}
