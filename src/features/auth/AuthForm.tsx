"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getTodoErrorMessage } from "@/features/todos/todoApi";
import { loginRequest, registerRequest } from "./authApi";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateAuthCredentials,
} from "./validation";

type AuthMode = "login" | "register";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const validation = validateAuthCredentials({ username, password });

    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (mode === "register") {
        await registerRequest(validation.username, validation.password);
      } else {
        await loginRequest(validation.username, validation.password);
      }

      // 登录/注册成功后服务端已下发 HttpOnly Cookie，跳转首页并刷新服务端数据。
      router.replace("/");
      router.refresh();
    } catch (error) {
      setErrorMessage(getTodoErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-heading">
      <div className="auth-tabs" role="tablist" aria-label="登录或注册">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          className={`auth-tab${mode === "login" ? " is-active" : ""}`}
          disabled={isSubmitting}
          onClick={() => {
            setMode("login");
            setErrorMessage(null);
          }}
        >
          登录账号
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          className={`auth-tab${mode === "register" ? " is-active" : ""}`}
          disabled={isSubmitting}
          onClick={() => {
            setMode("register");
            setErrorMessage(null);
          }}
        >
          注册新账号
        </button>
      </div>

      <h1 id="auth-heading" className="auth-title">
        {mode === "login" ? "欢迎回来" : "创建你的待办空间"}
      </h1>
      <p className="auth-subtitle">
        {mode === "login"
          ? "登录后即可查看和管理只属于你的待办清单与分类。"
          : "密码会经 scrypt 加盐哈希后保存；首位注册用户会自动继承本机已有待办。"}
      </p>

      <form className="auth-form" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
        <div className="auth-field">
          <label htmlFor="auth-username" className="auth-label">
            用户名
          </label>
          <input
            id="auth-username"
            name="username"
            type="text"
            className="auth-input"
            placeholder="3–32 位字母、数字或下划线"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              if (errorMessage !== null) {
                setErrorMessage(null);
              }
            }}
            minLength={USERNAME_MIN_LENGTH}
            maxLength={USERNAME_MAX_LENGTH}
            autoComplete="username"
            autoFocus
            disabled={isSubmitting}
          />
        </div>

        <div className="auth-field">
          <label htmlFor="auth-password" className="auth-label">
            密码
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            className="auth-input"
            placeholder={`至少 ${PASSWORD_MIN_LENGTH} 位字符`}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (errorMessage !== null) {
                setErrorMessage(null);
              }
            }}
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            disabled={isSubmitting}
          />
        </div>

        {errorMessage !== null ? (
          <p className="todo-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <button
          type="submit"
          className="button button-primary auth-submit"
          disabled={isSubmitting || username.trim().length === 0 || password.length === 0}
        >
          {isSubmitting
            ? mode === "login"
              ? "登录中…"
              : "注册中…"
            : mode === "login"
              ? "登录"
              : "注册并进入"}
        </button>
      </form>
    </section>
  );
}
