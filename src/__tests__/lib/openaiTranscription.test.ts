/**
 * Границы:
 * - успешная расшифровка возвращает текст
 * - пустой text становится пустой строкой
 * - HTTP ошибка OpenAI пробрасывается с сообщением API
 */

import { transcribeAudio } from "@/lib/openaiTranscription";

describe("transcribeAudio", () => {
  beforeEach(() => {
    global.fetch = jest.fn();
  });

  it("returns transcribed text", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({ text: "  дай последние турниры  " }),
    });

    await expect(
      transcribeAudio({
        apiKey: "sk-test",
        bytes: new Uint8Array([1, 2, 3]),
        filename: "voice.ogg",
        mimeType: "audio/ogg",
      }),
    ).resolves.toBe("дай последние турниры");
  });

  it("returns empty string when transcript is missing", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });

    await expect(
      transcribeAudio({
        apiKey: "sk-test",
        bytes: new Uint8Array([1]),
        filename: "voice.ogg",
        mimeType: "audio/ogg",
      }),
    ).resolves.toBe("");
  });

  it("throws API error message on failed transcription", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Invalid file" } }),
    });

    await expect(
      transcribeAudio({
        apiKey: "sk-test",
        bytes: new Uint8Array([1]),
        filename: "voice.ogg",
        mimeType: "audio/ogg",
      }),
    ).rejects.toThrow("Invalid file");
  });
});
