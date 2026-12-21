import { redirect } from "next/navigation";
import { AuthForm } from "@/features/auth/AuthForm";
import { getCurrentUser } from "@/features/auth/session";
import { CheckIcon } from "@/features/todos/icons";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/");
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="brand" aria-label="Todo Local">
          <span className="brand-mark" aria-hidden="true">
            <CheckIcon />
          </span>
          <span className="brand-word">
            todo<span className="brand-dot">.</span>local
          </span>
        </div>
      </header>

      <main className="main auth-main">
        <AuthForm />
      </main>

      <footer className="site-footer">
        <span>Todo Local · 多用户隔离与会话安全练习</span>
        <span>HttpOnly Session Cookie · scrypt</span>
      </footer>
    </div>
  );
}
