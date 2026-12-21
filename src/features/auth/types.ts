/*
 * 认证与会话相关类型。
 * 注意：AuthUser 永远不包含 passwordHash，防止密码哈希意外泄露到响应或组件 props 中。
 */

export type AuthUser = {
  id: number;
  username: string;
  createdAt: string;
};

export type AuthResponse = {
  user: AuthUser;
};
