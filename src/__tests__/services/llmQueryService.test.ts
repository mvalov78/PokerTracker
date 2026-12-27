/**
 * Границы:
 * - нет ключа: LLM_NOT_CONFIGURED
 * - пустой вопрос и слишком длинный вопрос
 * - модель отвечает текстом без tools
 * - модель вызывает tool, сервис выполняет его от имени userId и возвращает финальный текст
 * - неизвестный tool не роняет весь ответ, ошибка уходит обратно модели
 * - слишком много раундов tool calling
 * - после лимита раундов модель ещё может ответить по уже полученным данным
 * - предыдущие реплики пользователя передаются в следующий запрос
 * - успешный ответ сохраняется в историю
 * - системный промпт фиксирует офлайн-турниры с Ante на BB
 * - ошибка модели не записывает ход в историю
 * - превью видео передаётся модели вместе с вопросом
 * - export_report собирает файл на сервере и возвращает его вместе с текстом
 * - больше двух файлов за один ответ не создаётся
 */

import { createOpenAIResponse } from "@/lib/openaiResponses";
import {
  appendLlmHistory,
  loadLlmHistory,
} from "@/services/llmConversationStore";
import {
  LlmQueryService,
  SYSTEM_INSTRUCTIONS,
} from "@/services/llmQueryService";
import { executeLlmExport } from "@/services/llmReportService";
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

jest.mock("@/services/llmReportService", () => ({
  executeLlmExport: jest.fn(),
}));

jest.mock("@/services/llmConversationStore", () => ({
  loadLlmHistory: jest.fn(),
  appendLlmHistory: jest.fn(),
}));

const { getOpenAIConfig } = jest.requireMock("@/lib/openaiResponses") as {
  getOpenAIConfig: jest.Mock;
};
const mockCreateOpenAIResponse = createOpenAIResponse as jest.Mock;
const mockExecutePokerQueryTool = executePokerQueryTool as jest.Mock;
const mockExecuteLlmExport = executeLlmExport as jest.Mock;
const mockLoadLlmHistory = loadLlmHistory as jest.Mock;
const mockAppendLlmHistory = appendLlmHistory as jest.Mock;

describe("LlmQueryService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getOpenAIConfig.mockReturnValue({ apiKey: "sk-test", model: "gpt-6-luna" });
    mockLoadLlmHistory.mockResolvedValue([]);
    mockAppendLlmHistory.mockResolvedValue(undefined);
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
      LlmQueryService.answerQuestion("user-1", "a".repeat(2001)),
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
    ).resolves.toEqual({ text: "Готово", files: [] });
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
    ).resolves.toEqual({ text: "Вот последние 10 турниров", files: [] });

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
    ).resolves.toEqual({ text: "ROI сателлитов 12%", files: [] });
  });

  it("sends previous dialogue turns with the new question", async () => {
    mockLoadLlmHistory.mockResolvedValue([
      { role: "user", content: "дай последние 10 турниров" },
      { role: "assistant", content: "Вот последние 10 турниров" },
    ]);
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output_text: "ROI этих турниров 8%",
      output: [],
    });

    await expect(
      LlmQueryService.answerQuestion("user-1", "а какой у них ROI?"),
    ).resolves.toEqual({ text: "ROI этих турниров 8%", files: [] });

    expect(mockCreateOpenAIResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        input: [
          { role: "user", content: "дай последние 10 турниров" },
          { role: "assistant", content: "Вот последние 10 турниров" },
          { role: "user", content: "а какой у них ROI?" },
        ],
      }),
    );
    expect(mockAppendLlmHistory).toHaveBeenCalledWith(
      "user-1",
      "а какой у них ROI?",
      "ROI этих турниров 8%",
    );
  });

  it("pins the system prompt to offline tournaments with ante on BB", () => {
    expect(SYSTEM_INSTRUCTIONS).toContain("offline poker tournaments");
    expect(SYSTEM_INSTRUCTIONS).toContain("Ante on BB");
    expect(SYSTEM_INSTRUCTIONS).toContain(
      "Do not keep restating that the conversation is about offline tournaments",
    );
  });

  it("names the venue field серия in Russian replies", () => {
    expect(SYSTEM_INSTRUCTIONS).toContain('call the venue field "серия"');
  });

  it("sends a video thumbnail together with the question", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output_text: "На видео стол",
      output: [],
    });

    await LlmQueryService.answerQuestion("user-1", "что на видео?", {
      imageDataUrl: "data:image/jpeg;base64,abc",
    });

    expect(mockCreateOpenAIResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        input: [
          {
            role: "user",
            content: [
              { type: "input_text", text: "что на видео?" },
              {
                type: "input_image",
                image_url: "data:image/jpeg;base64,abc",
                detail: "auto",
              },
            ],
          },
        ],
      }),
    );
  });

  it("returns a generated file after export_report", async () => {
    const file = {
      filename: "tournaments.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from("xlsx"),
    };
    mockCreateOpenAIResponse
      .mockResolvedValueOnce({
        id: "resp_1",
        output: [
          {
            type: "function_call",
            call_id: "call_export",
            name: "export_report",
            arguments: JSON.stringify({
              format: "xlsx",
              report: "tournaments",
            }),
          },
        ],
      })
      .mockResolvedValueOnce({
        id: "resp_2",
        output_text: "Прикладываю таблицу турниров",
        output: [],
      });
    mockExecuteLlmExport.mockResolvedValue({
      summary: {
        exported: true,
        filename: "tournaments.xlsx",
        format: "xlsx",
        report: "tournaments",
        rows: 10,
      },
      file,
    });

    await expect(
      LlmQueryService.answerQuestion("user-1", "выгрузи турниры в excel"),
    ).resolves.toEqual({
      text: "Прикладываю таблицу турниров",
      files: [file],
    });
    expect(mockExecuteLlmExport).toHaveBeenCalledWith("user-1", {
      format: "xlsx",
      report: "tournaments",
    });
    expect(mockAppendLlmHistory).toHaveBeenCalledWith(
      "user-1",
      "выгрузи турниры в excel",
      "Прикладываю таблицу турниров\nФайлы: tournaments.xlsx",
    );
  });

  it("does not save history when the model fails", async () => {
    mockCreateOpenAIResponse.mockRejectedValue(new Error("socket hang up"));

    await expect(
      LlmQueryService.answerQuestion("user-1", "дай турниры"),
    ).rejects.toThrow("socket hang up");
    expect(mockAppendLlmHistory).not.toHaveBeenCalled();
  });
});
