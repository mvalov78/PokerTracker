/**
 * Handles free-text Telegram questions through the LLM query service.
 */

import { Input } from "telegraf";
import { getUserOrCreate } from "@/lib/supabase";
import { LlmQueryService } from "@/services/llmQueryService";
import type { BotContext } from "../index";

const TELEGRAM_MESSAGE_LIMIT = 4000;

export function extractDirectLlmQuestion(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("#")) {
    return null;
  }
  return trimmed.replace(/^#+/, "").trim();
}

export class LlmQueryHandler {
  async handle(
    ctx: BotContext,
    text: string,
    options?: { imageDataUrl?: string },
  ): Promise<void> {
    const telegramId = ctx.from?.id;
    if (!telegramId) {
      await ctx.reply("Не удалось определить пользователя.");
      return;
    }

    if (!LlmQueryService.isConfigured()) {
      await ctx.reply(
        "Свободные запросы пока не настроены. Добавьте OPENAI_API_KEY или используйте /help.",
      );
      return;
    }

    try {
      await ctx.sendChatAction?.("typing");
    } catch {
      // Typing indicator is optional.
    }

    try {
      const profile = (await getUserOrCreate(
        telegramId,
        ctx.from?.username,
      )) as { id?: string } | null;
      if (!profile?.id) {
        await ctx.reply(
          "Не удалось найти ваш профиль. Свяжите аккаунт через /link.",
        );
        return;
      }

      const answer = await LlmQueryService.answerQuestion(
        profile.id,
        text,
        options,
      );
      await ctx.reply(truncateTelegramMessage(answer.text));
      for (const file of answer.files) {
        await ctx.replyWithDocument(
          Input.fromBuffer(file.buffer, file.filename),
        );
      }
    } catch (error) {
      console.error("[LlmQueryHandler] Failed to answer question:", error);
      await ctx.reply(mapLlmError(error));
    }
  }
}

function truncateTelegramMessage(text: string): string {
  if (text.length <= TELEGRAM_MESSAGE_LIMIT) {
    return text;
  }
  return `${text.slice(0, TELEGRAM_MESSAGE_LIMIT - 1)}…`;
}

function mapLlmError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message === "QUESTION_TOO_LONG") {
    return "Слишком длинный запрос. Сформулируйте короче, до 2000 символов.";
  }
  if (message === "EMPTY_QUESTION") {
    return "Напишите вопрос, например: дай последние 10 турниров.";
  }
  if (message === "LLM_NOT_CONFIGURED") {
    return "Свободные запросы пока не настроены. Используйте /help.";
  }
  return "Не получилось ответить на запрос. Попробуйте ещё раз или используйте /help.";
}
