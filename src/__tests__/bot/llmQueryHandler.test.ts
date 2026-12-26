/**
 * Границы:
 * - нет telegram id
 * - LLM не настроен
 * - профиль не найден
 * - успешный ответ
 * - ошибка сервиса даёт безопасное сообщение без деталей
 */

import { LlmQueryHandler } from "@/bot/handlers/llmQueryHandler";
import type { BotContext } from "@/bot/index";
import { getUserOrCreate } from "@/lib/supabase";
import { LlmQueryService } from "@/services/llmQueryService";
import { createMockBotContext } from "../mocks/telegraf";

jest.mock("@/lib/supabase", () => ({
  getUserOrCreate: jest.fn(),
}));

jest.mock("@/services/llmQueryService", () => ({
  LlmQueryService: {
    isConfigured: jest.fn(),
    answerQuestion: jest.fn(),
  },
}));

const mockGetUserOrCreate = getUserOrCreate as jest.Mock;
const mockIsConfigured = LlmQueryService.isConfigured as jest.Mock;
const mockAnswerQuestion = LlmQueryService.answerQuestion as jest.Mock;

describe("LlmQueryHandler", () => {
  let handler: LlmQueryHandler;

  beforeEach(() => {
    handler = new LlmQueryHandler();
    jest.clearAllMocks();
    mockIsConfigured.mockReturnValue(true);
  });

  it("asks to identify the user when telegram id is missing", async () => {
    const ctx = createMockBotContext();
    ctx.from = undefined;

    await handler.handle(ctx as unknown as BotContext, "дай турниры");

    expect(ctx.reply).toHaveBeenCalledWith(
      "Не удалось определить пользователя.",
    );
  });

  it("explains missing OpenAI config", async () => {
    mockIsConfigured.mockReturnValue(false);
    const ctx = createMockBotContext();

    await handler.handle(ctx as unknown as BotContext, "дай турниры");

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("OPENAI_API_KEY"),
    );
  });

  it("asks to link account when profile is missing", async () => {
    mockGetUserOrCreate.mockResolvedValue(null);
    const ctx = createMockBotContext();

    await handler.handle(ctx as unknown as BotContext, "дай турниры");

    expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining("/link"));
  });

  it("replies with the LLM answer", async () => {
    mockGetUserOrCreate.mockResolvedValue({ id: "user-1" });
    mockAnswerQuestion.mockResolvedValue("Последние турниры: Sunday Special");
    const ctx = createMockBotContext();

    await handler.handle(
      ctx as unknown as BotContext,
      "дай последние 10 турниров",
    );

    expect(mockAnswerQuestion).toHaveBeenCalledWith(
      "user-1",
      "дай последние 10 турниров",
    );
    expect(ctx.reply).toHaveBeenCalledWith("Последние турниры: Sunday Special");
  });

  it("hides internal errors from the user", async () => {
    mockGetUserOrCreate.mockResolvedValue({ id: "user-1" });
    mockAnswerQuestion.mockRejectedValue(new Error("socket hang up"));
    const ctx = createMockBotContext();

    await handler.handle(ctx as unknown as BotContext, "дай турниры");

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("Не получилось ответить"),
    );
    expect((ctx.reply as jest.Mock).mock.calls[0][0]).not.toContain(
      "socket hang up",
    );
  });
});
