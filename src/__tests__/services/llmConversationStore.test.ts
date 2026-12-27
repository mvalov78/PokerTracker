/**
 * Границы:
 * - нет admin client: пустая история, сохранение ничего не делает
 * - битые записи в preferences отбрасываются
 * - история обрезается до 20 сообщений
 * - слишком длинный текст усекается
 * - сохранение не затирает другие ключи preferences
 * - ошибка чтения не роняет загрузку
 */

import { createAdminClient } from "@/lib/supabase";
import {
  appendLlmHistory,
  loadLlmHistory,
  trimHistory,
} from "@/services/llmConversationStore";

jest.mock("@/lib/supabase", () => ({
  createAdminClient: jest.fn(),
}));

const mockCreateAdminClient = createAdminClient as jest.Mock;

function createProfilesClient(options: {
  preferences?: unknown;
  selectError?: unknown;
  updateError?: unknown;
}) {
  const updateEq = jest
    .fn()
    .mockResolvedValue({ error: options.updateError ?? null });
  const update = jest.fn(() => ({ eq: updateEq }));
  const selectSingle = jest.fn().mockResolvedValue({
    data: options.selectError
      ? null
      : { preferences: options.preferences ?? {} },
    error: options.selectError ?? null,
  });
  const selectEq = jest.fn(() => ({ single: selectSingle }));
  const select = jest.fn(() => ({ eq: selectEq }));
  const from = jest.fn(() => ({ select, update }));

  return { from, update, updateEq };
}

describe("llmConversationStore", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns empty history when admin client is missing", async () => {
    mockCreateAdminClient.mockReturnValue(null);
    await expect(loadLlmHistory("user-1")).resolves.toEqual([]);
  });

  it("loads valid turns and skips broken entries", async () => {
    const client = createProfilesClient({
      preferences: {
        currency: "USD",
        llmConversation: [
          { role: "user", content: "дай турниры" },
          { role: "system", content: "ignore" },
          { role: "assistant", content: "Вот турниры" },
          { role: "user" },
          "bad",
        ],
      },
    });
    mockCreateAdminClient.mockReturnValue(client);

    await expect(loadLlmHistory("user-1")).resolves.toEqual([
      { role: "user", content: "дай турниры" },
      { role: "assistant", content: "Вот турниры" },
    ]);
  });

  it("returns empty history when preferences cannot be read", async () => {
    const client = createProfilesClient({
      selectError: { message: "db down" },
    });
    mockCreateAdminClient.mockReturnValue(client);

    await expect(loadLlmHistory("user-1")).resolves.toEqual([]);
  });

  it("keeps only the last 20 messages", () => {
    const history = Array.from({ length: 24 }, (_, index) => ({
      role: (index % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
      content: `msg-${index}`,
    }));

    expect(trimHistory(history)).toHaveLength(20);
    expect(trimHistory(history)[0].content).toBe("msg-4");
  });

  it("appends a turn without wiping other preferences", async () => {
    const client = createProfilesClient({
      preferences: {
        currency: "USD",
        llmConversation: [{ role: "user", content: "привет" }],
      },
    });
    mockCreateAdminClient.mockReturnValue(client);

    await appendLlmHistory("user-1", "а ROI?", "ROI 12%");

    expect(client.update).toHaveBeenCalledWith({
      preferences: {
        currency: "USD",
        llmConversation: [
          { role: "user", content: "привет" },
          { role: "user", content: "а ROI?" },
          { role: "assistant", content: "ROI 12%" },
        ],
      },
    });
    expect(client.updateEq).toHaveBeenCalledWith("id", "user-1");
  });

  it("clips stored messages to 1500 characters", async () => {
    const client = createProfilesClient({ preferences: {} });
    mockCreateAdminClient.mockReturnValue(client);

    await appendLlmHistory("user-1", "q".repeat(1600), "a".repeat(1600));

    const saved = client.update.mock.calls[0][0].preferences.llmConversation;
    expect(saved[0].content).toHaveLength(1500);
    expect(saved[1].content).toHaveLength(1500);
  });
});
