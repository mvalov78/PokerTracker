import { type NextRequest, NextResponse } from "next/server";
import { isTrustedBotRequest } from "@/lib/botRequestAuth";
import { normalizeTelegramId } from "@/lib/tournamentAccess";
import { linkTelegramAccount } from "@/services/telegramLinkService";

export async function POST(request: NextRequest) {
  try {
    if (!isTrustedBotRequest(request)) {
      return NextResponse.json(
        { success: false, error: "Требуется авторизация бота" },
        { status: 401 },
      );
    }

    const { telegramId, linkingCode } = await request.json();
    const normalizedTelegramId = normalizeTelegramId(telegramId);

    if (!normalizedTelegramId || !linkingCode) {
      return NextResponse.json(
        {
          success: false,
          error: "Telegram ID and linking code are required",
        },
        { status: 400 },
      );
    }

    const result = await linkTelegramAccount(
      normalizedTelegramId,
      String(linkingCode),
    );

    if (!result.ok) {
      return NextResponse.json(
        { success: false, error: result.error },
        { status: result.status },
      );
    }

    return NextResponse.json({
      success: true,
      user: result.user,
    });
  } catch (error) {
    console.error("Error in link API:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Internal server error",
      },
      { status: 500 },
    );
  }
}
