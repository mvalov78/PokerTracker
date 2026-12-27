/**
 * Interprets free-form Telegram text for tournament edit and result modes.
 * The model only extracts fields; the bot applies them to the current session.
 */

import {
  createOpenAIResponse,
  extractFunctionCalls,
  extractOpenAIText,
  getOpenAIConfig,
  type OpenAIFunctionTool,
} from "@/lib/openaiResponses";

export interface TournamentDraft {
  name?: string;
  date?: string;
  buyin?: number;
  venue?: string;
}

export interface TournamentEditTask {
  cancel?: boolean;
  finish?: boolean;
  name?: string;
  date?: string;
  buyin?: number;
  venue?: string;
  message?: string;
}

export interface TournamentResultTask {
  cancel?: boolean;
  position?: number | null;
  payout?: number;
  message?: string;
}

const EDIT_TOOL: OpenAIFunctionTool = {
  type: "function",
  name: "update_tournament_draft",
  description:
    "Update the unsaved tournament draft, finish editing, or cancel. Use only fields the user asked to change.",
  strict: true,
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      cancel: { type: ["boolean", "null"] },
      finish: { type: ["boolean", "null"] },
      name: { type: ["string", "null"] },
      date: {
        type: ["string", "null"],
        description: "Date as DD.MM.YYYY, DD/MM/YYYY, or YYYY-MM-DD.",
      },
      buyin: { type: ["number", "null"] },
      venue: { type: ["string", "null"] },
      message: {
        type: ["string", "null"],
        description:
          "Short Russian confirmation or clarification for the user.",
      },
    },
    required: ["cancel", "finish", "name", "date", "buyin", "venue", "message"],
  },
};

const RESULT_TOOL: OpenAIFunctionTool = {
  type: "function",
  name: "submit_tournament_result",
  description:
    "Extract the result for the already selected tournament. Position may be null if the user only gave the payout.",
  strict: true,
  parameters: {
    type: "object",
    additionalProperties: false,
    properties: {
      cancel: { type: ["boolean", "null"] },
      position: { type: ["integer", "null"] },
      payout: { type: ["number", "null"] },
      message: {
        type: ["string", "null"],
        description: "Short Russian clarification if the result is incomplete.",
      },
    },
    required: ["cancel", "position", "payout", "message"],
  },
};

export async function interpretTournamentEdit(
  text: string,
  draft: TournamentDraft,
): Promise<TournamentEditTask> {
  const payload = await callSessionTool(
    `The user is editing an unsaved tournament draft.
Current draft: ${JSON.stringify(draft)}
Extract only the requested changes. If the user wants to save, set finish=true.
The venue field is called "серия" in Russian.
If the user wants to cancel, set cancel=true.
Do not invent values.`,
    text,
    EDIT_TOOL,
  );

  return {
    cancel: payload.cancel === true,
    finish: payload.finish === true,
    name: asOptionalString(payload.name),
    date: asOptionalString(payload.date),
    buyin: asOptionalNumber(payload.buyin),
    venue: asOptionalString(payload.venue),
    message: asOptionalString(payload.message),
  };
}

export async function interpretTournamentResult(
  text: string,
  tournamentId: string,
): Promise<TournamentResultTask> {
  const payload = await callSessionTool(
    `The user is entering a result for the already selected tournament ${tournamentId}.
Extract payout and optional position. If only the prize is given, leave position null.
If the user wants to cancel, set cancel=true.
Do not invent numbers.`,
    text,
    RESULT_TOOL,
  );

  return {
    cancel: payload.cancel === true,
    position:
      payload.position === null || payload.position === undefined
        ? null
        : asOptionalInteger(payload.position),
    payout: asOptionalNumber(payload.payout),
    message: asOptionalString(payload.message),
  };
}

async function callSessionTool(
  instructions: string,
  text: string,
  tool: OpenAIFunctionTool,
): Promise<Record<string, unknown>> {
  const config = getOpenAIConfig();
  if (!config) {
    throw new Error("LLM_NOT_CONFIGURED");
  }

  const response = await createOpenAIResponse({
    apiKey: config.apiKey,
    model: config.model,
    instructions,
    input: [{ role: "user", content: text }],
    tools: [tool],
    toolChoice: "required",
  });

  const call = extractFunctionCalls(response)[0];
  if (call) {
    return parseArgs(call.arguments);
  }

  return { message: extractOpenAIText(response) };
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to empty payload.
  }
  return {};
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return undefined;
  }
  return value;
}

function asOptionalInteger(value: unknown): number | undefined {
  const numberValue = asOptionalNumber(value);
  if (numberValue === undefined || !Number.isInteger(numberValue)) {
    return undefined;
  }
  return numberValue;
}

export function isStrictResultText(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && /^[\d\s|.,\-–—]+$/.test(trimmed);
}
