/**
 * Границы:
 * - нет ключа: LLM_NOT_CONFIGURED
 * - правка черновика берёт только поля из tool call
 * - пустые строки и нечисла отбрасываются
 * - битый JSON аргументов не роняет разбор
 * - если tool не вызван, остаётся текстовое уточнение
 * - результат без места оставляет position=null
 * - дробное место отбрасывается
 * - строгий формат результата отличается от свободного текста
 * - session-вызов требует tool и не ходит в историю диалога
 */

import { createOpenAIResponse, getOpenAIConfig } from "@/lib/openaiResponses";
import {
  interpretTournamentEdit,
  interpretTournamentResult,
  isStrictResultText,
} from "@/services/llmSessionTaskService";

jest.mock("@/lib/openaiResponses", () => ({
  getOpenAIConfig: jest.fn(),
  createOpenAIResponse: jest.fn(),
  extractOpenAIText: jest.requireActual("@/lib/openaiResponses")
    .extractOpenAIText,
  extractFunctionCalls: jest.requireActual("@/lib/openaiResponses")
    .extractFunctionCalls,
}));

const mockGetOpenAIConfig = getOpenAIConfig as jest.Mock;
const mockCreateOpenAIResponse = createOpenAIResponse as jest.Mock;

describe("llmSessionTaskService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetOpenAIConfig.mockReturnValue({
      apiKey: "sk-test",
      model: "gpt-6-luna",
    });
  });

  it("throws when OpenAI is not configured", async () => {
    mockGetOpenAIConfig.mockReturnValue(null);

    await expect(
      interpretTournamentEdit("поставь бай-ин 300", { buyin: 100 }),
    ).rejects.toThrow("LLM_NOT_CONFIGURED");
  });

  it("extracts draft changes from the edit tool", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output: [
        {
          type: "function_call",
          call_id: "call_1",
          name: "update_tournament_draft",
          arguments: JSON.stringify({
            cancel: false,
            finish: false,
            name: "Sunday Special",
            date: "15.12.2024",
            buyin: 300,
            venue: "Aria",
            message: "Обновил черновик",
          }),
        },
      ],
    });

    await expect(
      interpretTournamentEdit("поставь бай-ин 300", {
        name: "Old",
        buyin: 100,
      }),
    ).resolves.toEqual({
      cancel: false,
      finish: false,
      name: "Sunday Special",
      date: "15.12.2024",
      buyin: 300,
      venue: "Aria",
      message: "Обновил черновик",
    });

    expect(mockCreateOpenAIResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        toolChoice: "required",
        tools: [expect.objectContaining({ name: "update_tournament_draft" })],
        instructions: expect.stringContaining(
          'The venue field is called "серия" in Russian.',
        ),
      }),
    );
  });

  it("drops empty strings and invalid numbers from the edit tool", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output: [
        {
          type: "function_call",
          call_id: "call_1",
          name: "update_tournament_draft",
          arguments: JSON.stringify({
            cancel: null,
            finish: true,
            name: "  ",
            date: null,
            buyin: "300",
            venue: null,
            message: "",
          }),
        },
      ],
    });

    await expect(interpretTournamentEdit("сохрани", {})).resolves.toEqual({
      cancel: false,
      finish: true,
      name: undefined,
      date: undefined,
      buyin: undefined,
      venue: undefined,
      message: undefined,
    });
  });

  it("returns a clarification when the model skips the tool", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output_text: "Уточните бай-ин",
    });

    await expect(
      interpretTournamentResult("ну там нормально сыграл", "t-1"),
    ).resolves.toEqual({
      cancel: false,
      position: null,
      payout: undefined,
      message: "Уточните бай-ин",
    });
  });

  it("keeps payout-only results without a position", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output: [
        {
          type: "function_call",
          call_id: "call_1",
          name: "submit_tournament_result",
          arguments: JSON.stringify({
            cancel: false,
            position: null,
            payout: 400,
            message: null,
          }),
        },
      ],
    });

    await expect(
      interpretTournamentResult("выигрыш 400", "selected-id"),
    ).resolves.toEqual({
      cancel: false,
      position: null,
      payout: 400,
      message: undefined,
    });

    const instructions = mockCreateOpenAIResponse.mock.calls[0][0]
      .instructions as string;
    expect(instructions).toContain("selected-id");
  });

  it("ignores broken tool arguments", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output: [
        {
          type: "function_call",
          call_id: "call_1",
          name: "submit_tournament_result",
          arguments: "{not-json",
        },
      ],
    });

    await expect(interpretTournamentResult("12 место", "t-1")).resolves.toEqual(
      {
        cancel: false,
        position: null,
        payout: undefined,
        message: undefined,
      },
    );
  });

  it("drops a non-integer position", async () => {
    mockCreateOpenAIResponse.mockResolvedValue({
      id: "resp_1",
      output: [
        {
          type: "function_call",
          call_id: "call_1",
          name: "submit_tournament_result",
          arguments: JSON.stringify({
            cancel: false,
            position: 12.5,
            payout: 400,
            message: null,
          }),
        },
      ],
    });

    await expect(
      interpretTournamentResult("примерно 12 место, 400", "t-1"),
    ).resolves.toEqual({
      cancel: false,
      position: undefined,
      payout: 400,
      message: undefined,
    });
  });

  it("treats numeric result formats as strict", () => {
    expect(isStrictResultText("2500")).toBe(true);
    expect(isStrictResultText("1 | 2500")).toBe(true);
    expect(isStrictResultText("15 - 0")).toBe(true);
    expect(isStrictResultText("1,2500")).toBe(true);
    expect(isStrictResultText("занял 12 место, выигрыш 400")).toBe(false);
  });
});
