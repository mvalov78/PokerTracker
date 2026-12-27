/**
 * Sends Telegram voice and video messages into the same LLM dialogue as text.
 */

import { getOpenAIConfig } from "@/lib/openaiResponses";
import { transcribeAudio } from "@/lib/openaiTranscription";
import type { BotCommands } from "../commands";
import type { BotContext } from "../index";
import {
  downloadTelegramFile,
  getTelegramMedia,
  toImageDataUrl,
} from "../telegramMedia";
import type { LlmQueryHandler } from "./llmQueryHandler";

const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
const MAX_MEDIA_DURATION_SECONDS = 180;

export class LlmMediaHandler {
  constructor(
    private readonly llmQueryHandler: LlmQueryHandler,
    private readonly commands?: BotCommands,
  ) {}

  async handle(ctx: BotContext): Promise<void> {
    const media = getTelegramMedia(
      ctx.message as Parameters<typeof getTelegramMedia>[0],
    );
    if (!media) {
      await ctx.reply("Не удалось прочитать голосовое или видео сообщение.");
      return;
    }

    if (!getOpenAIConfig()) {
      await ctx.reply(
        "Свободные запросы пока не настроены. Добавьте OPENAI_API_KEY или используйте /help.",
      );
      return;
    }

    if ((media.fileSize || 0) > MAX_MEDIA_BYTES) {
      await ctx.reply("Файл слишком большой. Пришлите сообщение до 20 МБ.");
      return;
    }

    if ((media.duration || 0) > MAX_MEDIA_DURATION_SECONDS) {
      await ctx.reply("Сообщение слишком длинное. Пришлите запись до 3 минут.");
      return;
    }

    try {
      await ctx.sendChatAction?.("typing");
    } catch {
      // Typing indicator is optional.
    }

    try {
      const config = getOpenAIConfig();
      if (!config) {
        throw new Error("LLM_NOT_CONFIGURED");
      }

      const bytes = await downloadTelegramFile(ctx.telegram, media.fileId);
      if (bytes.byteLength > MAX_MEDIA_BYTES) {
        await ctx.reply("Файл слишком большой. Пришлите сообщение до 20 МБ.");
        return;
      }

      const transcript = await transcribeAudio({
        apiKey: config.apiKey,
        bytes,
        filename: media.filename,
        mimeType: media.mimeType,
      });
      const imageDataUrl = await loadThumbnail(ctx, media.thumbnailFileId);
      const sessionAction = ctx.session?.currentAction;
      const sessionText = [media.caption?.trim(), transcript.trim()]
        .filter(Boolean)
        .join("\n");
      if (
        this.commands &&
        sessionText &&
        (sessionAction === "edit_tournament" || sessionAction === "add_result")
      ) {
        if (sessionAction === "edit_tournament") {
          await this.commands.handleTournamentEdit(ctx, sessionText);
        } else {
          await this.commands.handleResultInput(ctx, sessionText);
        }
        return;
      }

      const question = buildMediaQuestion(
        media.kind,
        transcript,
        media.caption,
      );

      if (!question && !imageDataUrl) {
        await ctx.reply(
          "Не удалось разобрать сообщение. Попробуйте ещё раз или напишите текстом.",
        );
        return;
      }

      await this.llmQueryHandler.handle(
        ctx,
        question || "Пользователь прислал видео без распознанной речи.",
        { imageDataUrl },
      );
    } catch (error) {
      console.error("[LlmMediaHandler] Failed to process media:", error);
      await ctx.reply(
        "Не получилось обработать голосовое или видео. Попробуйте ещё раз или напишите текстом.",
      );
    }
  }
}

function buildMediaQuestion(
  kind: string,
  transcript: string,
  caption?: string,
): string {
  const parts = [caption?.trim(), transcript.trim()].filter(
    (part): part is string => Boolean(part),
  );

  if (parts.length === 0) {
    return "";
  }

  const prefix =
    kind === "video" || kind === "video_note"
      ? "Пользователь прислал видео."
      : "Пользователь прислал голосовое сообщение.";
  return `${prefix} ${parts.join("\n")}`;
}

async function loadThumbnail(
  ctx: BotContext,
  thumbnailFileId?: string,
): Promise<string | undefined> {
  if (!thumbnailFileId) {
    return undefined;
  }

  try {
    const bytes = await downloadTelegramFile(ctx.telegram, thumbnailFileId);
    return toImageDataUrl(bytes);
  } catch (error) {
    console.error("[LlmMediaHandler] Failed to load video thumbnail:", error);
    return undefined;
  }
}
