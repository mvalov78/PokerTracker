/**
 * Границы:
 * - нет медиа
 * - LLM не настроен
 * - файл слишком большой
 * - запись длиннее 3 минут
 * - пустая расшифровка голосового
 * - голосовое уходит в LLM как текст
 * - видео передаёт caption, расшифровку и превью
 */

jest.mock("@/lib/openaiResponses", () => ({
  getOpenAIConfig: jest.fn(),
}));

jest.mock("@/lib/openaiTranscription", () => ({
  transcribeAudio: jest.fn(),
}));

jest.mock("@/bot/telegramMedia", () => {
  const actual = jest.requireActual("@/bot/telegramMedia");
  return {
    ...actual,
    downloadTelegramFile: jest.fn(),
  };
});

import { LlmMediaHandler } from "@/bot/handlers/llmMediaHandler";
import type { BotContext } from "@/bot/index";
import { downloadTelegramFile } from "@/bot/telegramMedia";
import { getOpenAIConfig } from "@/lib/openaiResponses";
import { transcribeAudio } from "@/lib/openaiTranscription";
import { createMockBotContext } from "../mocks/telegraf";

const mockGetOpenAIConfig = getOpenAIConfig as jest.Mock;
const mockTranscribeAudio = transcribeAudio as jest.Mock;
const mockDownloadTelegramFile = downloadTelegramFile as jest.Mock;

describe("LlmMediaHandler", () => {
  const llmQueryHandler = { handle: jest.fn() };
  let handler: LlmMediaHandler;

  beforeEach(() => {
    jest.clearAllMocks();
    handler = new LlmMediaHandler(llmQueryHandler as never);
    mockGetOpenAIConfig.mockReturnValue({
      apiKey: "sk-test",
      model: "gpt-6-luna",
    });
    mockDownloadTelegramFile.mockResolvedValue(new Uint8Array([1, 2, 3]));
    mockTranscribeAudio.mockResolvedValue("дай последние 10 турниров");
    llmQueryHandler.handle.mockResolvedValue(undefined);
  });

  it("rejects a message without media", async () => {
    const ctx = createMockBotContext();
    await handler.handle(ctx as unknown as BotContext);
    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("Не удалось прочитать"),
    );
  });

  it("explains missing OpenAI config", async () => {
    mockGetOpenAIConfig.mockReturnValue(null);
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 3, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("OPENAI_API_KEY"),
    );
  });

  it("rejects oversized files", async () => {
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: {
          file_id: "v1",
          duration: 3,
          file_size: 21 * 1024 * 1024,
        },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining("20 МБ"));
    expect(mockTranscribeAudio).not.toHaveBeenCalled();
  });

  it("rejects recordings longer than 3 minutes", async () => {
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 181, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(ctx.reply).toHaveBeenCalledWith(expect.stringContaining("3 минут"));
  });

  it("asks to retry when a voice message has no transcript", async () => {
    mockTranscribeAudio.mockResolvedValue("");
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 3, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(ctx.reply).toHaveBeenCalledWith(
      expect.stringContaining("Не удалось разобрать"),
    );
    expect(llmQueryHandler.handle).not.toHaveBeenCalled();
  });

  it("sends a voice transcript to the LLM handler", async () => {
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 3, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(llmQueryHandler.handle).toHaveBeenCalledWith(
      ctx,
      "Пользователь прислал голосовое сообщение. дай последние 10 турниров",
      { imageDataUrl: undefined },
    );
  });

  it("sends a transcribed result into the selected tournament session", async () => {
    const commands = {
      handleResultInput: jest.fn(),
      handleTournamentEdit: jest.fn(),
    };
    handler = new LlmMediaHandler(llmQueryHandler as never, commands as never);
    mockTranscribeAudio.mockResolvedValue("занял 12 место, выигрыш 400");
    const ctx = createMockBotContext({
      session: {
        currentAction: "add_result",
        tournamentData: { tournamentId: "selected-id" },
      },
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 3, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(commands.handleResultInput).toHaveBeenCalledWith(
      ctx,
      "занял 12 место, выигрыш 400",
    );
    expect(llmQueryHandler.handle).not.toHaveBeenCalled();
  });

  it("sends a transcribed edit into the tournament draft session", async () => {
    const commands = {
      handleResultInput: jest.fn(),
      handleTournamentEdit: jest.fn(),
    };
    handler = new LlmMediaHandler(llmQueryHandler as never, commands as never);
    mockTranscribeAudio.mockResolvedValue("поставь бай-ин 300");
    const ctx = createMockBotContext({
      session: {
        currentAction: "edit_tournament",
        tournamentData: { name: "Old Name", buyin: 100 },
      },
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        voice: { file_id: "v1", duration: 3, file_size: 1000 },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(commands.handleTournamentEdit).toHaveBeenCalledWith(
      ctx,
      "поставь бай-ин 300",
    );
    expect(llmQueryHandler.handle).not.toHaveBeenCalled();
  });

  it("sends video caption, transcript, and thumbnail to the LLM handler", async () => {
    mockDownloadTelegramFile
      .mockResolvedValueOnce(new Uint8Array([9, 9, 9]))
      .mockResolvedValueOnce(new Uint8Array([255, 216, 255]));
    const ctx = createMockBotContext({
      message: {
        ...createMockBotContext().message!,
        text: undefined,
        caption: "что на видео?",
        video: {
          file_id: "vid1",
          duration: 6,
          file_size: 2000,
          thumbnail: { file_id: "thumb-1" },
        },
      } as never,
    });

    await handler.handle(ctx as unknown as BotContext);

    expect(llmQueryHandler.handle).toHaveBeenCalledWith(
      ctx,
      "Пользователь прислал видео. что на видео?\nдай последние 10 турниров",
      {
        imageDataUrl: expect.stringContaining("data:image/jpeg;base64,"),
      },
    );
  });
});
