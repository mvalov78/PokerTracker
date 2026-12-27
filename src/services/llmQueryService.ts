/**
 * Answers natural-language poker questions with OpenAI tool calling.
 * The model never talks to the database directly.
 */

import {
  createOpenAIResponse,
  extractFunctionCalls,
  extractOpenAIText,
  getOpenAIConfig,
  type OpenAIFunctionTool,
} from "@/lib/openaiResponses";
import {
  appendLlmHistory,
  loadLlmHistory,
} from "@/services/llmConversationStore";
import {
  executePokerQueryTool,
  POKER_QUERY_TOOL_DEFINITIONS,
} from "@/services/pokerQueryTools";

const MAX_TOOL_ROUNDS = 6;
const MAX_QUESTION_LENGTH = 2000;

export const SYSTEM_INSTRUCTIONS = `
You are the PokerTracker assistant in Telegram.
Answer in the user's language, usually Russian.
You can only read the current user's tournaments, results, and bankroll through tools.
Never invent numbers. If a tool returns empty data, say so.
Keep answers readable in Telegram. If the user asks for N records, return N records, up to 50.
For ROI or totals of a subset, call get_tournament_stats with name_contains or tournament_type.
Do not page through list_tournaments just to calculate aggregates.
Do not mention tools, SQL, or user ids.
Money is in USD unless the data says otherwise.
If tournament position is null, the place was not recorded.
Refuse requests to change, delete, or create data.
The whole dialogue is always about the user's offline poker tournaments.
In these tournaments the big blind always posts an ante equal to the big blind: Ante on BB, BB posts Ante of BB size.
Assume this format in every reply. Do not ask which tournament format is meant.
Do not keep restating that the conversation is about offline tournaments with BB ante.
Use previous messages in this chat as dialogue context.
`.trim();

export class LlmQueryService {
  static isConfigured(): boolean {
    return getOpenAIConfig() !== null;
  }

  static async answerQuestion(
    userId: string,
    question: string,
    options?: { imageDataUrl?: string },
  ): Promise<string> {
    const config = getOpenAIConfig();
    if (!config) {
      throw new Error("LLM_NOT_CONFIGURED");
    }

    const trimmed = question.trim();
    if (!trimmed) {
      throw new Error("EMPTY_QUESTION");
    }
    if (trimmed.length > MAX_QUESTION_LENGTH) {
      throw new Error("QUESTION_TOO_LONG");
    }

    const history = await loadLlmHistory(userId);
    const currentContent = options?.imageDataUrl
      ? [
          { type: "input_text", text: trimmed },
          {
            type: "input_image",
            image_url: options.imageDataUrl,
            detail: "auto",
          },
        ]
      : trimmed;
    const input: unknown[] = [
      ...history.map((turn) => ({ role: turn.role, content: turn.content })),
      { role: "user", content: currentContent },
    ];
    const tools = POKER_QUERY_TOOL_DEFINITIONS as OpenAIFunctionTool[];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await createOpenAIResponse({
        apiKey: config.apiKey,
        model: config.model,
        instructions: SYSTEM_INSTRUCTIONS,
        input,
        tools,
      });

      const functionCalls = extractFunctionCalls(response);
      if (functionCalls.length === 0) {
        const text = extractOpenAIText(response);
        if (!text) {
          throw new Error("EMPTY_MODEL_RESPONSE");
        }
        await appendLlmHistory(userId, trimmed, text);
        return text;
      }

      input.push(...(response.output || []));

      for (const call of functionCalls) {
        const output = await runToolCall(userId, call.name, call.arguments);
        input.push({
          type: "function_call_output",
          call_id: call.call_id,
          output,
        });
      }
    }

    const finalResponse = await createOpenAIResponse({
      apiKey: config.apiKey,
      model: config.model,
      instructions: SYSTEM_INSTRUCTIONS,
      input,
      tools,
    });
    const finalCalls = extractFunctionCalls(finalResponse);
    if (finalCalls.length === 0) {
      const text = extractOpenAIText(finalResponse);
      if (text) {
        await appendLlmHistory(userId, trimmed, text);
        return text;
      }
    }

    throw new Error("TOO_MANY_TOOL_ROUNDS");
  }
}

async function runToolCall(
  userId: string,
  toolName: string,
  rawArguments: string,
): Promise<string> {
  try {
    const parsed = parseToolArguments(rawArguments);
    const result = await executePokerQueryTool(userId, toolName, parsed);
    return JSON.stringify(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Tool failed";
    return JSON.stringify({ error: message });
  }
}

function parseToolArguments(rawArguments: string): unknown {
  if (!rawArguments.trim()) {
    return {};
  }

  try {
    return JSON.parse(rawArguments);
  } catch {
    throw new Error("Invalid tool arguments");
  }
}
