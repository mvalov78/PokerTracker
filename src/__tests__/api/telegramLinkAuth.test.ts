/**
 * Границы:
 * - generate-code, unlink и status без сессии отвечают 401
 * - link без токена бота отвечает 401
 * - link с токеном бота вызывает сервис связывания
 */

import type { NextRequest } from "next/server";

const originalResponseJson = (
  global.Response as unknown as { json?: unknown }
).json;

beforeAll(() => {
  (
    global.Response as unknown as {
      json: (data: unknown, init?: { status?: number }) => unknown;
    }
  ).json = (data, init) => ({
    status: init?.status || 200,
    json: async () => data,
  });
});

afterAll(() => {
  (global.Response as unknown as { json?: unknown }).json = originalResponseJson;
});

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";

const mockGetAuthUser = jest.fn().mockResolvedValue({
  data: { user: null },
  error: null,
});

jest.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: {
      getUser: () => mockGetAuthUser(),
    },
  }),
}));

jest.mock("@/lib/supabase", () => ({
  createAdminClient: () => ({
    from: () => ({
      delete: () => ({ eq: async () => ({ error: null }) }),
      insert: async () => ({ error: null }),
      update: () => ({ eq: async () => ({ error: null }) }),
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { telegram_id: null }, error: null }),
        }),
      }),
    }),
  }),
}));

jest.mock("@/services/telegramLinkService", () => ({
  linkTelegramAccount: jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    user: { id: "web-user", username: "web" },
  }),
}));

function createMockRequest(options: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  body?: unknown;
}): NextRequest {
  const { method = "GET", url = "http://localhost:3000", headers = {}, body } =
    options;
  return {
    method,
    url,
    headers: new Headers(headers),
    cookies: { getAll: () => [] },
    json: async () => body,
  } as unknown as NextRequest;
}

describe("telegram linking auth", () => {
  beforeEach(() => {
    mockGetAuthUser.mockResolvedValue({ data: { user: null }, error: null });
  });

  it("rejects generate-code without a session", async () => {
    const { POST } = require("@/app/api/telegram/generate-code/route");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/telegram/generate-code",
        body: { userId: "someone-else" },
      }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects unlink without a session", async () => {
    const { POST } = require("@/app/api/telegram/unlink/route");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/telegram/unlink",
        body: { userId: "someone-else" },
      }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects status without a session", async () => {
    const { GET } = require("@/app/api/telegram/status/route");
    const response = await GET(
      createMockRequest({
        url: "http://localhost:3000/api/telegram/status?userId=someone-else",
      }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects link without the bot token", async () => {
    const { POST } = require("@/app/api/telegram/link/route");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/telegram/link",
        body: { telegramId: "1001", linkingCode: "CODE1234" },
      }),
    );
    expect(response.status).toBe(401);
  });

  it("links when the bot token is present", async () => {
    const { POST } = require("@/app/api/telegram/link/route");
    const { linkTelegramAccount } = require("@/services/telegramLinkService");
    const response = await POST(
      createMockRequest({
        method: "POST",
        url: "http://localhost:3000/api/telegram/link",
        headers: { "x-bot-token": "test-bot-token" },
        body: { telegramId: "1001", linkingCode: "CODE1234" },
      }),
    );
    expect(response.status).toBe(200);
    expect(linkTelegramAccount).toHaveBeenCalledWith(1001, "CODE1234");
  });
});
