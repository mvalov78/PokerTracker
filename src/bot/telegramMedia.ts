/**
 * Helpers for Telegram voice, audio, and video messages.
 */

export type TelegramMediaKind = "voice" | "audio" | "video" | "video_note";

export interface TelegramMediaRef {
  kind: TelegramMediaKind;
  fileId: string;
  mimeType: string;
  filename: string;
  duration?: number;
  fileSize?: number;
  caption?: string;
  thumbnailFileId?: string;
}

interface TelegramMediaMessage {
  voice?: {
    file_id: string;
    mime_type?: string;
    duration?: number;
    file_size?: number;
  };
  audio?: {
    file_id: string;
    mime_type?: string;
    file_name?: string;
    duration?: number;
    file_size?: number;
  };
  video?: {
    file_id: string;
    mime_type?: string;
    file_name?: string;
    duration?: number;
    file_size?: number;
    thumbnail?: { file_id: string };
  };
  video_note?: {
    file_id: string;
    duration?: number;
    file_size?: number;
    thumbnail?: { file_id: string };
  };
  caption?: string;
}

export function getTelegramMedia(
  message: TelegramMediaMessage | undefined,
): TelegramMediaRef | null {
  if (!message) {
    return null;
  }

  if (message.voice) {
    return {
      kind: "voice",
      fileId: message.voice.file_id,
      mimeType: message.voice.mime_type || "audio/ogg",
      filename: "voice.ogg",
      duration: message.voice.duration,
      fileSize: message.voice.file_size,
    };
  }

  if (message.audio) {
    return {
      kind: "audio",
      fileId: message.audio.file_id,
      mimeType: message.audio.mime_type || "audio/mpeg",
      filename: message.audio.file_name || "audio.mp3",
      duration: message.audio.duration,
      fileSize: message.audio.file_size,
      caption: message.caption,
    };
  }

  if (message.video) {
    return {
      kind: "video",
      fileId: message.video.file_id,
      mimeType: message.video.mime_type || "video/mp4",
      filename: message.video.file_name || "video.mp4",
      duration: message.video.duration,
      fileSize: message.video.file_size,
      caption: message.caption,
      thumbnailFileId: message.video.thumbnail?.file_id,
    };
  }

  if (message.video_note) {
    return {
      kind: "video_note",
      fileId: message.video_note.file_id,
      mimeType: "video/mp4",
      filename: "video_note.mp4",
      duration: message.video_note.duration,
      fileSize: message.video_note.file_size,
      thumbnailFileId: message.video_note.thumbnail?.file_id,
    };
  }

  return null;
}

export async function downloadTelegramFile(
  telegram: {
    getFileLink: (fileId: string) => Promise<{ href: string } | URL>;
  },
  fileId: string,
): Promise<Uint8Array> {
  const link = await telegram.getFileLink(fileId);
  const href = typeof link === "string" ? link : link.href;
  const response = await fetch(href);
  if (!response.ok) {
    throw new Error("TELEGRAM_FILE_DOWNLOAD_FAILED");
  }
  return new Uint8Array(await response.arrayBuffer());
}

export function toImageDataUrl(bytes: Uint8Array, mimeType = "image/jpeg") {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}
