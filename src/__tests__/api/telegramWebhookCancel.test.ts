/**
 * Границы:
 * - /cancel во время регистрации доходит до handleTournamentRegistration
 * - /cancel не уходит в LLM
 * - /cancel без активного режима не вызывает обработчик регистрации
 */

jest.mock("node-fetch", () =>
  jest.fn(async () => ({
    ok: true,
    json: async () => ({
      ok: true,
      result: {
        id: 1,
        is_bot: true,
        first_name: "PokerTracker",
        username: "pokertracker_bot",
      },
    }),
    headers: { get: () => "application/json" },
  })),
);

const mockQueryHandle = jest.fn();
const mockHandleTournamentRegistration = jest.fn();
const mockHandleResultInput = jest.fn();
const mockHandleTournamentEdit = jest.fn();

jest.mock("@/bot/handlers/llmQueryHandler", () => {
  const actual = jest.requireActual("@/bot/handlers/llmQueryHandler");
  return {
    ...actual,
    LlmQueryHandler: jest.fn().mockImplementation(() => ({
      handle: mockQueryHandle,
    })),
  };
});

jest.mock("@/bot/handlers/llmMediaHandler", () => ({
  LlmMediaHandler: jest.fn().mockImplementation(() => ({
    handle: jest.fn(),
  })),
}));

jest.mock("@/bot/commands", () => ({
  BotCommands: jest.fn().mockImplementation(() => ({
    handleTournamentEdit: mockHandleTournamentEdit,
    handleResultInput: mockHandleResultInput,
    handleTournamentRegistration: mockHandleTournamentRegistration,
    cancelCurrentAction: jest.fn(
      async (ctx: { session?: { currentAction?: string } }) => {
        if (ctx.session?.currentAction === "register_tournament") {
          await mockHandleTournamentRegistration(ctx, "/cancel");
        }
      },
    ),
    start: jest.fn(),
    link: jest.fn(),
    help: jest.fn(),
    registerTournament: jest.fn(),
    addResult: jest.fn(),
    getStats: jest.fn(),
    listTournaments: jest.fn(),
    settings: jest.fn(),
    showCurrentVenue: jest.fn(),
    setCurrentVenue: jest.fn(),
    selectTournament: jest.fn(),
  })),
}));

jest.mock("@/bot/handlers/photoHandler", () => ({
  PhotoHandler: jest.fn().mockImplementation(() => ({
    handlePhoto: jest.fn(),
    handleDocumentAsPhoto: jest.fn(),
    cancelTournament: jest.fn(),
  })),
}));

const sessionState: { currentAction?: string } = {};

jest.mock("@/bot/middleware/sessionMiddleware", () => ({
  createSessionMiddleware:
    () => async (ctx: { session?: unknown }, next: () => Promise<void>) => {
      ctx.session = sessionState;
      await next();
    },
}));

jest.mock("@/lib/botRequestAuth", () => ({
  isTrustedTelegramWebhook: () => true,
}));

import type { NextRequest } from "next/server";
import { POST } from "@/app/api/telegram/webhook/route";

function telegramUpdate(text: string) {
  return {
    update_id: 1,
    message: {
      message_id: 10,
      date: 1,
      chat: { id: 123456789, type: "private" },
      from: {
        id: 123456789,
        is_bot: false,
        first_name: "Test",
        username: "testuser",
      },
      text,
    },
  };
}

async function postUpdate(update: unknown) {
  const request = {
    headers: new Headers(),
    json: async () => update,
  } as unknown as NextRequest;
  return POST(request);
}

describe("telegram webhook /cancel", () => {
  const originalToken = process.env.TELEGRAM_BOT_TOKEN;
  const originalResponseJson = (
    global.Response as unknown as { json?: unknown }
  ).json;

  beforeAll(() => {
    process.env.TELEGRAM_BOT_TOKEN = "123456:TESTTOKEN";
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
    process.env.TELEGRAM_BOT_TOKEN = originalToken;
    (global.Response as unknown as { json?: unknown }).json =
      originalResponseJson;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    sessionState.currentAction = undefined;
    mockQueryHandle.mockResolvedValue(undefined);
    mockHandleTournamentRegistration.mockResolvedValue(undefined);
    mockHandleResultInput.mockResolvedValue(undefined);
    mockHandleTournamentEdit.mockResolvedValue(undefined);
  });

  it("routes /cancel during registration to the registration handler", async () => {
    sessionState.currentAction = "register_tournament";

    const response = await postUpdate(telegramUpdate("/cancel"));

    expect(response.status).toBe(200);
    expect(mockHandleTournamentRegistration).toHaveBeenCalledWith(
      expect.anything(),
      "/cancel",
    );
    expect(mockQueryHandle).not.toHaveBeenCalled();
  });

  it("does not send /cancel to the LLM handler", async () => {
    const response = await postUpdate(telegramUpdate("/cancel"));

    expect(response.status).toBe(200);
    expect(mockQueryHandle).not.toHaveBeenCalled();
    expect(mockHandleTournamentRegistration).not.toHaveBeenCalled();
  });
});
