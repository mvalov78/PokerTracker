import { type NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase";
import { getSessionUserId } from "@/lib/tournamentAccess";

export async function GET(request: NextRequest) {
  try {
    const userId = await getSessionUserId(request);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Требуется авторизация" },
        { status: 401 },
      );
    }

    const supabase = createAdminClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Admin client not available" },
        { status: 500 },
      );
    }

    const { data: profile, error } = await supabase
      .from("profiles")
      .select("telegram_id")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Error checking Telegram status:", error);
      return NextResponse.json(
        {
          success: false,
          error: "Failed to check Telegram status",
        },
        { status: 500 },
      );
    }

    const isLinked = profile && profile.telegram_id !== null;

    return NextResponse.json({
      success: true,
      telegram: isLinked
        ? {
            telegramId: profile.telegram_id?.toString(),
            isLinked: true,
          }
        : null,
    });
  } catch (error) {
    console.error("Error in status API:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error",
      },
      { status: 500 },
    );
  }
}
