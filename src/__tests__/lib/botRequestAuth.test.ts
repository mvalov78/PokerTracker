/**
 * Границы:
 * - токен бота не задан или равен mock: запрос не считается доверенным
 * - заголовок отсутствует или не совпадает: отказ
 * - заголовок совпадает с TELEGRAM_BOT_TOKEN: успех
 * - webhook secret не задан: проверка пропускается
 * - webhook secret задан: нужен точный заголовок Telegram
 */

import type { NextRequest } from "next/server";
import {
  isTrustedBotRequest,
  isTrustedTelegramWebhook,
} from "@/lib/botRequestAuth";

function requestWithHeaders(headers: Record<string, string>): NextRequest {
  return {
    headers: new Headers(headers),
  } as unknown as NextRequest;
}

describe("botRequestAuth", () => {
  const originalBotToken = process.env.TELEGRAM_BOT_TOKEN;
  const originalWebhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;

  afterEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = originalBotToken;
    process.env.TELEGRAM_WEBHOOK_SECRET = originalWebhookSecret;
  });

  it("rejects bot calls when the token is missing", () => {
    process.env.TELEGRAM_BOT_TOKEN = "";
    expect(
      isTrustedBotRequest(requestWithHeaders({ "x-bot-token": "secret" })),
    ).toBe(false);
  });

  it("rejects bot calls with a wrong token", () => {
    process.env.TELEGRAM_BOT_TOKEN = "real-token";
    expect(
      isTrustedBotRequest(requestWithHeaders({ "x-bot-token": "other-token" })),
    ).toBe(false);
  });

  it("accepts bot calls with the configured token", () => {
    process.env.TELEGRAM_BOT_TOKEN = "real-token";
    expect(
      isTrustedBotRequest(requestWithHeaders({ "x-bot-token": "real-token" })),
    ).toBe(true);
  });

  it("allows webhook calls when no secret is configured", () => {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    expect(isTrustedTelegramWebhook(requestWithHeaders({}))).toBe(true);
  });

  it("rejects webhook calls with a wrong secret", () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "hook-secret";
    expect(
      isTrustedTelegramWebhook(
        requestWithHeaders({
          "x-telegram-bot-api-secret-token": "wrong",
        }),
      ),
    ).toBe(false);
  });

  it("accepts webhook calls with the configured secret", () => {
    process.env.TELEGRAM_WEBHOOK_SECRET = "hook-secret";
    expect(
      isTrustedTelegramWebhook(
        requestWithHeaders({
          "x-telegram-bot-api-secret-token": "hook-secret",
        }),
      ),
    ).toBe(true);
  });
});
