"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { logoutRequest } from "./authApi";

type LogoutButtonProps = {
  username: string;
};

export function LogoutButton({ username }: LogoutButtonProps) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);

    try {
      await logoutRequest();
      router.replace("/login");
      router.refresh();
    } catch {
      setIsLoggingOut(false);
    }
  }

  return (
    <div className="user-pill">
      <span className="user-name">@{username}</span>
      <button
        type="button"
        className="logout-button"
        disabled={isLoggingOut}
        onClick={() => void handleLogout()}
      >
        {isLoggingOut ? "退出中…" : "退出"}
      </button>
    </div>
  );
}
