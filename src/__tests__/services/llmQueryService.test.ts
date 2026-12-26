/**
 * Границы:
 * - нет ключа: LLM_NOT_CONFIGURED
 * - пустой вопрос и слишком длинный вопрос
 * - модель отвечает текстом без tools
 * - модель вызывает tool, сервис выполняет его от имени userId и возвращает финальный текст
 * - неизвестный tool не роняет весь ответ, ошибка уходит обратно модели
 * - слишком много раундов tool calling
 * - после лимита раундов модель ещё может ответить по уже полученным данным
 */

import { createOpenAIResponse } from "@/lib/openaiResponses";
import { LlmQueryService } from "@/services/llmQueryService";
import { executePokerQueryTool } from "@/services/pokerQueryTools";

jest.mock("@/lib/openaiResponses", () => ({
  getOpenAIConfig: jest.fn(),
  createOpenAIResponse: jest.fn(),
  extractOpenAIText: jest.requireActual("@/lib/openaiResponses")
    .extractOpenAIText,
  extractFunctionCalls: jest.requireActual("@/lib/openaiResponses")
    .extractFunctionCalls,
}));

jest.mock("@/services/pokerQueryTools", () => ({
  POKER_QUERY_TOOL_DEFINITIONS: [],
  executePokerQueryTool: jest.fn(),
}));

const { getOpenAIConfig } = jest.requireMock("@/lib/openaiResponses") as {
  getOpenAIConfig: jest.Mock;
};
const mockCreateOpenAIResponse = createOpenAIResponse as jest.Mock;
const mockExecutePokerQueryTool = executePokerQueryTool as jest.Mock;

describe("LlmQueryService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getOpenAIConfig.mockReturnValue({ apiKey: "sk-test", model: "gpt-6-luna" });
  });

  it("throws when OpenAI is not configured", async () => {
    getOpenAIConfig.mockReturnValue(null);
    await expect(
      LlmQueryService.answerQuestion("user-1", "дай турниры"),
    ).rejects.toThrow("LLM_NOT_CONFIGURED");
  });

  it("throws on empty question", async () => {
    await expect(
      LlmQueryService.answerQuestion("user-1", "   "),
    ).rejects.toThrow("EMPTY_QUESTION");
  });

  it("throws on too long question", async () => {
    await expect(
      LlmQueryService.answerQuestion("user-1", "a".repeat(501)),
    ).rejects.toThrow("QUESTION_TOO_LONG");
  });

  it("returns model text when no tools are needed", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output_text: "Готово",
      output: [],
    });

    await expect(
      LlmQueryService.answerQuestion("user-1", "привет"),
    ).resolves.toBe("Готово");
    expect(mockExecutePokerQueryTool).not.toHaveBeenCalled();
  });

  it("executes tools for the authenticated user and returns the final answer", async () => {
    mockCreateOpenAIResponse
      .mockResolvedValueOnce({
        id: "resp_1",
        output: [
          {
            type: "function_call",
            call_id: "call_1",
            name: "list_tournaments",
            arguments: JSON.stringify({ limit: 10 }),
          },
        ],
      })
      .mockResolvedValueOnce({
        id: "resp_2",
        output_text: "Вот последние 10 турниров",
        output: [],
      });
    mockExecutePokerQueryTool.mockResolvedValue({
      tournaments: [{ name: "Sunday Special" }],
    });

    await expect(
      LlmQueryService.answerQuestion("user-1", "дай последние 10 турниров"),
    ).resolves.toBe("Вот последние 10 турниров");

    expect(mockExecutePokerQueryTool).toHaveBeenCalledWith(
      "user-1",
      "list_tournaments",
      { limit: 10 },
    );
  });

  it("stops after too many tool rounds", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_loop",
      output: [
        {
          type: "function_call",
          call_id: "call_loop",
          name: "list_tournaments",
          arguments: "{}",
        },
      ],
    });
    mockExecutePokerQueryTool.mockResolvedValue({ tournaments: [] });

    await expect(
      LlmQueryService.answerQuestion("user-1", "дай турниры"),
    ).rejects.toThrow("TOO_MANY_TOOL_ROUNDS");
  });

  it("returns a final answer after the tool-round limit", async () => {
    const toolResponse = {
      id: "resp_loop",
      output: [
        {
          type: "function_call",
          call_id: "call_loop",
          name: "get_tournament_stats",
          arguments: "{}",
        },
      ],
    };
    for (let round = 0; round < 6; round++) {
      mockCreateOpenAIResponse.mockResolvedValueOnce(toolResponse);
    }
    mockCreateOpenAIResponse.mockResolvedValueOnce({
      id: "resp_final",
      output_text: "ROI сателлитов 12%",
      output: [],
    });
    mockExecutePokerQueryTool.mockResolvedValue({ roi: 12 });

    await expect(
      LlmQueryService.answerQuestion(
        "user-1",
        "проанализируй ROI всех сателлитов",
      ),
    ).resolves.toBe("ROI сателлитов 12%");
  });
});
