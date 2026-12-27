import { createAdminClient } from "@/lib/supabase";
import { telegramProfileEmail } from "@/lib/telegramProfile";

type AdminClient = NonNullable<ReturnType<typeof createAdminClient>>;

export interface LinkTelegramResult {
  ok: boolean;
  status: number;
  error?: string;
  user?: { id: string; username: string };
}

async function isAutoTelegramProfile(
  admin: AdminClient,
  profileId: string,
  telegramId: number,
): Promise<boolean> {
  const { data, error } = await admin.auth.admin.getUserById(profileId);
  if (error || !data.user?.email) {
    return false;
  }
  return data.user.email === telegramProfileEmail(telegramId);
}

async function mergeAutoTelegramProfile(
  admin: AdminClient,
  fromUserId: string,
  toUserId: string,
): Promise<void> {
  const { error: tournamentError } = await admin
    .from("tournaments")
    .update({ user_id: toUserId })
    .eq("user_id", fromUserId);
  if (tournamentError) {
    throw tournamentError;
  }

  const { error: bankrollError } = await admin
    .from("bankroll_transactions")
    .update({ user_id: toUserId })
    .eq("user_id", fromUserId);
  if (bankrollError) {
    throw bankrollError;
  }

  const { data: sourceProfile } = await admin
    .from("profiles")
    .select("preferences")
    .eq("id", fromUserId)
    .single();
  const { data: targetProfile } = await admin
    .from("profiles")
    .select("preferences")
    .eq("id", toUserId)
    .single();

  const sourcePreferences =
    sourceProfile?.preferences && typeof sourceProfile.preferences === "object"
      ? sourceProfile.preferences
      : {};
  const targetPreferences =
    targetProfile?.preferences && typeof targetProfile.preferences === "object"
      ? targetProfile.preferences
      : {};

  if (
    sourcePreferences.llmConversation &&
    !targetPreferences.llmConversation
  ) {
    const { error: preferencesError } = await admin
      .from("profiles")
      .update({
        preferences: {
          ...targetPreferences,
          llmConversation: sourcePreferences.llmConversation,
        },
      })
      .eq("id", toUserId);
    if (preferencesError) {
      throw preferencesError;
    }
  }

  const { error: clearError } = await admin
    .from("profiles")
    .update({ telegram_id: null })
    .eq("id", fromUserId);
  if (clearError) {
    throw clearError;
  }
}

export async function linkTelegramAccount(
  telegramId: number,
  linkingCode: string,
): Promise<LinkTelegramResult> {
  const admin = createAdminClient();
  if (!admin) {
    return { ok: false, status: 500, error: "Admin client not available" };
  }

  const normalizedCode = linkingCode.toUpperCase();
  const { data: linkingData, error: linkingError } = await admin
    .from("telegram_linking_codes")
    .select("user_id, expires_at, is_used")
    .eq("linking_code", normalizedCode)
    .single();

  if (linkingError || !linkingData) {
    return { ok: false, status: 400, error: "Invalid linking code" };
  }

  if (new Date() > new Date(linkingData.expires_at)) {
    return { ok: false, status: 400, error: "Linking code has expired" };
  }

  if (linkingData.is_used) {
    return { ok: false, status: 400, error: "Linking code has already been used" };
  }

  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, username, telegram_id")
    .eq("id", linkingData.user_id)
    .single();

  if (!targetProfile) {
    return { ok: false, status: 400, error: "Target profile not found" };
  }

  if (
    targetProfile.telegram_id !== null &&
    Number(targetProfile.telegram_id) !== telegramId
  ) {
    return {
      ok: false,
      status: 400,
      error: "This web account is already linked to another Telegram user",
    };
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("telegram_id", telegramId)
    .maybeSingle();

  if (existingProfile && existingProfile.id !== targetProfile.id) {
    const autoCreated = await isAutoTelegramProfile(
      admin,
      existingProfile.id,
      telegramId,
    );
    if (!autoCreated) {
      return {
        ok: false,
        status: 400,
        error: "This Telegram account is already linked to another user",
      };
    }

    await mergeAutoTelegramProfile(admin, existingProfile.id, targetProfile.id);
  }

  if (Number(targetProfile.telegram_id) !== telegramId) {
    const { error: updateError } = await admin
      .from("profiles")
      .update({ telegram_id: telegramId })
      .eq("id", targetProfile.id);

    if (updateError) {
      return { ok: false, status: 500, error: "Failed to link accounts" };
    }
  }

  await admin
    .from("telegram_linking_codes")
    .update({ is_used: true })
    .eq("linking_code", normalizedCode);

  return {
    ok: true,
    status: 200,
    user: {
      id: targetProfile.id,
      username: targetProfile.username || "Unknown",
    },
  };
}
