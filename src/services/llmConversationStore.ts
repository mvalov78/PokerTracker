/**
 * Per-user LLM dialogue history stored in profiles.preferences.
 * Bot sessions expire after 24 hours, so conversation context lives on the profile.
 */

import { createAdminClient } from "@/lib/supabase";

export interface LlmConversationTurn {
  role: "user" | "assistant";
  content: string;
}

const PREFERENCES_KEY = "llmConversation";
const MAX_HISTORY_MESSAGES = 20;
const MAX_STORED_MESSAGE_LENGTH = 1500;

export async function loadLlmHistory(
  userId: string,
): Promise<LlmConversationTurn[]> {
  const preferences = await loadPreferences(userId);
  return normalizeHistory(preferences?.[PREFERENCES_KEY]);
}

export async function appendLlmHistory(
  userId: string,
  userText: string,
  assistantText: string,
): Promise<void> {
  const supabase = createAdminClient();
  if (!supabase) {
    return;
  }

  try {
    const preferences = await loadPreferences(userId);
    if (!preferences) {
      return;
    }
    const history = normalizeHistory(preferences[PREFERENCES_KEY]);
    const nextHistory = trimHistory([
      ...history,
      { role: "user", content: clipMessage(userText) },
      { role: "assistant", content: clipMessage(assistantText) },
    ]);

    const { error } = await supabase
      .from("profiles")
      .update({
        preferences: {
          ...preferences,
          [PREFERENCES_KEY]: nextHistory,
        },
      })
      .eq("id", userId);

    if (error) {
      console.error("[LlmConversation] Failed to save history:", error);
    }
  } catch (error) {
    console.error("[LlmConversation] Failed to save history:", error);
  }
}

export function trimHistory(
  history: LlmConversationTurn[],
): LlmConversationTurn[] {
  return history.slice(-MAX_HISTORY_MESSAGES);
}

function normalizeHistory(value: unknown): LlmConversationTurn[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return trimHistory(
    value.flatMap((item) => {
      if (!item || typeof item !== "object") {
        return [];
      }
      const role = (item as { role?: unknown }).role;
      const content = (item as { content?: unknown }).content;
      if (
        (role !== "user" && role !== "assistant") ||
        typeof content !== "string"
      ) {
        return [];
      }
      const clipped = clipMessage(content);
      return clipped ? [{ role, content: clipped }] : [];
    }),
  );
}

function clipMessage(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_STORED_MESSAGE_LENGTH) {
    return trimmed;
  }
  return trimmed.slice(0, MAX_STORED_MESSAGE_LENGTH);
}

async function loadPreferences(
  userId: string,
): Promise<Record<string, unknown> | null> {
  const supabase = createAdminClient();
  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("preferences")
      .eq("id", userId)
      .single();

    if (error || !data) {
      return null;
    }

    const preferences = data.preferences;
    if (
      preferences &&
      typeof preferences === "object" &&
      !Array.isArray(preferences)
    ) {
      return preferences as Record<string, unknown>;
    }
    return {};
  } catch (error) {
    console.error("[LlmConversation] Failed to load history:", error);
    return null;
  }
}
