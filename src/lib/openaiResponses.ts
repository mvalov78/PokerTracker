/**
 * Minimal OpenAI Responses API client for server-side tool calling.
 * Uses fetch so the bot does not need the OpenAI SDK.
 */

export interface OpenAIFunctionTool {
  type: "function";
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  strict?: boolean;
}

export interface OpenAIFunctionCall {
  type: "function_call";
  call_id: string;
  name: string;
  arguments: string;
}

export interface OpenAIResponseOutputItem {
  type: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  content?: Array<{ type?: string; text?: string }>;
  [key: string]: unknown;
}

export interface OpenAIResponse {
  id: string;
  status?: string;
  output?: OpenAIResponseOutputItem[];
  output_text?: string;
  error?: { message?: string } | null;
}

export interface CreateOpenAIResponseParams {
  apiKey: string;
  model: string;
  instructions: string;
  input: unknown;
  tools: OpenAIFunctionTool[];
  toolChoice?: "auto" | "required";
}

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

export function getOpenAIConfig(): { apiKey: string; model: string } | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  return {
    apiKey,
    model: process.env.OPENAI_MODEL?.trim() || "gpt-6-luna",
  };
}

export async function createOpenAIResponse(
  params: CreateOpenAIResponseParams,
): Promise<OpenAIResponse> {
  const response = await fetch(OPENAI_RESPONSES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      instructions: params.instructions,
      input: params.input,
      tools: params.tools,
      tool_choice: params.toolChoice || "auto",
      store: false,
      reasoning: { effort: "none" },
      max_output_tokens: 1800,
    }),
  });

  const payload = (await response.json()) as OpenAIResponse & {
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      payload.error?.message || `OpenAI request failed: ${response.status}`,
    );
  }

  return payload;
}

export function extractOpenAIText(response: OpenAIResponse): string {
  if (response.output_text?.trim()) {
    return response.output_text.trim();
  }

  const chunks: string[] = [];
  for (const item of response.output || []) {
    if (item.type !== "message" || !item.content) {
      continue;
    }
    for (const part of item.content) {
      if (part.type === "output_text" && part.text) {
        chunks.push(part.text);
      }
    }
  }

  return chunks.join("\n").trim();
}

export function extractFunctionCalls(
  response: OpenAIResponse,
): OpenAIFunctionCall[] {
  return (response.output || []).flatMap((item) => {
    if (
      item.type !== "function_call" ||
      !item.call_id ||
      !item.name ||
      typeof item.arguments !== "string"
    ) {
      return [];
    }

    return [
      {
        type: "function_call" as const,
        call_id: item.call_id,
        name: item.name,
        arguments: item.arguments,
      },
    ];
  });
}
