/**
 * Границы:
 * - POST /api/bot/init без сессии отвечает 401 и не вызывает Telegram
 * - POST /api/bot/init с сессией игрока отвечает 403
 * - GET /api/bot/init без сессии остаётся доступным и читает getWebhookInfo
 * - GET /api/bot/init возвращает только success и URL webhook
 * - GET /api/bot/init не отдаёт env, БД, IP webhook и признак токена
 * - workflow после деплоя не вызывает POST /api/bot/init
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextRequest } from "next/server";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";
process.env.BOT_MODE = "webhook";
process.env.BOT_WEBHOOK_URL =
  "https://poker-tracker-ashy.vercel.app/api/telegram/webhook";

const mockGetAuthUser = jest.fn().mockResolvedValue({
  data: { user: null },
  error: null,
});

let mockProfileRole: string | null = null;

jest.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: () => mockGetAuthUser(),
    },
  }),
}));

jest.mock("@/lib/supabase", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: table === "profiles" ? { role: mockProfileRole } : null,
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

jest.mock("next/server", () => {
  const actual = jest.requireActual("next/server");
  return {
    ...actual,
    NextResponse: {
      json: (data: unknown, init?: { status?: number }) => ({
        status: init?.status || 200,
        json: async () => data,
      }),
    },
  };
});

jest.mock("@/services/botSettingsService", () => ({
  BotSettingsService: {
    getBotSettings: jest.fn().mockResolvedValue(null),
    updateSetting: jest.fn(),
    updateBotStatus: jest.fn(),
    updateLastUpdateTime: jest.fn(),
    incrementErrorCount: jest.fn(),
  },
}));

function createMockRequest(options: {
  method?: string;
  url?: string;
}): NextRequest {
  const { method = "GET", url = "http://localhost:3000" } = options;
  return {
    method,
    url,
    headers: new Headers(),
    cookies: { getAll: () => [] },
    json: async () => ({}),
  } as unknown as NextRequest;
}

describe("bot init auth", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockGetAuthUser.mockResolvedValue({ data: { user: null }, error: null });
    mockProfileRole = null;
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("rejects POST without a session", async () => {
    const { POST } = require("@/app/api/bot/init/route");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/bot/init",
      }),
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Требуется авторизация",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("rejects POST from a signed-in player", async () => {
    mockGetAuthUser.mockResolvedValue({
      data: { user: { id: "player-1" } },
      error: null,
    });
    mockProfileRole = "player";

    const { POST } = require("@/app/api/bot/init/route");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/bot/init",
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: "Требуются права администратора",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("allows GET without a session and reads Telegram webhook info", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      json: async () => ({
        ok: true,
        result: {
          url: "https://poker-tracker-ashy.vercel.app/api/telegram/webhook",
          pending_update_count: 0,
          ip_address: "64.29.17.67",
          last_error_message: "should-not-leak",
        },
      }),
    });

    const { GET } = require("@/app/api/bot/init/route");
    const response = await GET(
      createMockRequest({
        url: "http://localhost:3000/api/bot/init",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      success: true,
      telegram: {
        webhookInfo: {
          url: "https://poker-tracker-ashy.vercel.app/api/telegram/webhook",
        },
      },
    });
    expect(body.environment).toBeUndefined();
    expect(body.database).toBeUndefined();
    expect(body.recommendation).toBeUndefined();
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.telegram.org/bottest-bot-token/getWebhookInfo",
    );
  });

  it("keeps the deploy workflow from calling POST /api/bot/init", () => {
    const workflow = readFileSync(
      join(process.cwd(), ".github/workflows/deploy-and-init-bot.yml"),
      "utf8",
    );

    expect(workflow).toContain(
      "curl -sS https://poker-tracker-ashy.vercel.app/api/bot/init",
    );
    expect(workflow).toContain("getWebhookInfo");
    expect(workflow).not.toMatch(/curl[^\n]*-X POST[^\n]*\/api\/bot\/init/);
    expect(workflow).not.toMatch(/curl -X POST[^\n]*\/api\/bot\/init/);
  });
});
