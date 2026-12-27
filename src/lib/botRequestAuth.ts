import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export const BOT_TOKEN_HEADER = "x-bot-token";

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export function getConfiguredBotToken(): string | null {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || token === "mock-bot-token") {
    return null;
  }
  return token;
}

export function isTrustedBotRequest(request: NextRequest): boolean {
  const expected = getConfiguredBotToken();
  const provided = request.headers.get(BOT_TOKEN_HEADER);
  if (!expected || !provided) {
    return false;
  }
  return safeEqual(provided, expected);
}

export function isTrustedTelegramWebhook(request: NextRequest): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected) {
    return true;
  }

  const provided = request.headers.get("x-telegram-bot-api-secret-token");
  if (!provided) {
    return false;
  }
  return safeEqual(provided, expected);
}
