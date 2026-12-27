import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { isTrustedBotRequest } from "@/lib/botRequestAuth";
import { getUserOrCreate } from "@/lib/supabase";

export function normalizeTelegramId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }

  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return null;
}

export async function getSessionUserId(
  request: NextRequest,
): Promise<string | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  try {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies?.getAll?.() ?? [];
        },
        setAll() {
          // Route handlers only need to read the current session.
        },
      },
    });

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return null;
    }

    return data.user.id;
  } catch (error) {
    console.error("Failed to read tournament session:", error);
    return null;
  }
}

export async function getSessionAdminRole(
  request: NextRequest,
): Promise<{ userId: string; isAdmin: boolean } | null> {
  const userId = await getSessionUserId(request);
  if (!userId) {
    return null;
  }

  const { createAdminClient } = await import("@/lib/supabase");
  const supabase = createAdminClient();
  if (!supabase) {
    return { userId, isAdmin: false };
  }

  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .single();

  return { userId, isAdmin: data?.role === "admin" };
}

/**
 * Owner of tournament data for this request.
 * A signed-in web session always wins over query/body ids.
 * Without a session, a Telegram id is accepted only from the bot itself.
 */
export async function resolveTournamentActor(
  request: NextRequest,
  explicitUserId?: unknown,
): Promise<string | null> {
  const sessionUserId = await getSessionUserId(request);
  if (sessionUserId) {
    return sessionUserId;
  }

  if (!isTrustedBotRequest(request)) {
    return null;
  }

  const telegramId = normalizeTelegramId(explicitUserId);
  if (telegramId === null) {
    return null;
  }

  const profile = await getUserOrCreate(telegramId);
  return profile?.id ?? null;
}

export async function requireAdminSession(
  request: NextRequest,
): Promise<{ userId: string } | { error: string; status: number }> {
  const session = await getSessionAdminRole(request);
  if (!session) {
    return { error: "Требуется авторизация", status: 401 };
  }
  if (!session.isAdmin) {
    return { error: "Требуются права администратора", status: 403 };
  }
  return { userId: session.userId };
}

export function filterOwnedTournaments<T extends { user_id?: string | null }>(
  tournaments: T[] | null | undefined,
  ownerId: string,
): T[] {
  return (tournaments || []).filter((tournament) => tournament.user_id === ownerId);
}
