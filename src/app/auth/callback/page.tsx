"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClientComponentClient } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Подтверждаем email...");

  useEffect(() => {
    const supabase = createClientComponentClient();

    const finish = async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session) {
        router.replace("/");
        return;
      }

      setMessage("Не удалось подтвердить email. Войдите ещё раз.");
      router.replace("/auth");
    };

    void finish();
  }, [router]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <p>{message}</p>
    </main>
  );
}
