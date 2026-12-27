/**
 * Границы:
 * - voice/audio/video/video_note распознаются
 * - обычный текст не считается медиа
 * - caption и thumbnail сохраняются
 */

import { getTelegramMedia } from "@/bot/telegramMedia";

describe("getTelegramMedia", () => {
  it("reads a voice message", () => {
    expect(
      getTelegramMedia({
        voice: { file_id: "v1", duration: 4, file_size: 1200 },
      }),
    ).toEqual({
      kind: "voice",
      fileId: "v1",
      mimeType: "audio/ogg",
      filename: "voice.ogg",
      duration: 4,
      fileSize: 1200,
    });
  });

  it("reads a video note with thumbnail", () => {
    expect(
      getTelegramMedia({
        video_note: {
          file_id: "n1",
          duration: 8,
          thumbnail: { file_id: "thumb-1" },
        },
      }),
    ).toMatchObject({
      kind: "video_note",
      fileId: "n1",
      thumbnailFileId: "thumb-1",
    });
  });

  it("returns null for a text message", () => {
    expect(getTelegramMedia({ caption: "привет" })).toBeNull();
  });
});
