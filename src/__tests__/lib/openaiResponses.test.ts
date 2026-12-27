/**
 * Границы:
 * - нет OPENAI_API_KEY: конфиг пустой
 * - ключ есть, модель не задана: gpt-6-luna
 * - успешный ответ с output_text
 * - текст собирается из message.content, если output_text нет
 * - function_call без обязательных полей отбрасывается
 * - HTTP ошибка OpenAI пробрасывается с сообщением API
 * - запрос к Responses API поднимает max_output_tokens до 1800, чтобы длинные списки не обрезались
 */

import {
  createOpenAIResponse,
  extractFunctionCalls,
  extractOpenAIText,
  getOpenAIConfig,
} from "@/lib/openaiResponses";

describe("openaiResponses", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_MODEL;
    global.fetch = jest.fn();
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it("returns null when API key is missing", () => {
    expect(getOpenAIConfig()).toBeNull();
  });

  it("uses default model when OPENAI_MODEL is empty", () => {
    process.env.OPENAI_API_KEY = "sk-test";
    expect(getOpenAIConfig()).toEqual({
      apiKey: "sk-test",
      model: "gpt-6-luna",
    });
  });

  it("extracts output_text when present", () => {
    expect(
      extractOpenAIText({
        id: "resp_1",
        output_text: "  Последние турниры  ",
      }),
    ).toBe("Последние турниры");
  });

  it("extracts text from message content", () => {
    expect(
      extractOpenAIText({
        id: "resp_1",
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: "ROI 12%" }],
          },
        ],
      }),
    ).toBe("ROI 12%");
  });

  it("keeps only complete function calls", () => {
    expect(
      extractFunctionCalls({
        id: "resp_1",
        output: [
          { type: "function_call", name: "list_tournaments" },
          {
            type: "function_call",
            call_id: "call_1",
            name: "list_tournaments",
            arguments: "{}",
          },
        ],
      }),
    ).toEqual([
      {
        type: "function_call",
        call_id: "call_1",
        name: "list_tournaments",
        arguments: "{}",
      },
    ]);
  });

  it("requests enough output tokens for longer tournament lists", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ id: "resp_1", output_text: "ok" }),
    });

    await createOpenAIResponse({
      apiKey: "sk-test",
      model: "gpt-6-luna",
      instructions: "test",
      input: [],
      tools: [],
    });

    const body = JSON.parse(
      (global.fetch as jest.Mock).mock.calls[0][1].body as string,
    ) as { max_output_tokens: number; tool_choice: string };
    expect(body.max_output_tokens).toBe(1800);
    expect(body.tool_choice).toBe("auto");
  });

  it("can require a tool call for session tasks", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ id: "resp_1", output_text: "ok" }),
    });

    await createOpenAIResponse({
      apiKey: "sk-test",
      model: "gpt-6-luna",
      instructions: "test",
      input: [],
      tools: [],
      toolChoice: "required",
    });

    const body = JSON.parse(
      (global.fetch as jest.Mock).mock.calls[0][1].body as string,
    ) as { tool_choice: string };
    expect(body.tool_choice).toBe("required");
  });

  it("throws API error message on failed request", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: { message: "Invalid API key" } }),
    });

    await expect(
      createOpenAIResponse({
        apiKey: "bad",
        model: "gpt-6-luna",
        instructions: "test",
        input: [],
        tools: [],
      }),
    ).rejects.toThrow("Invalid API key");
  });
});
