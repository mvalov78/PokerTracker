/**
 * OpenAI speech-to-text for Telegram voice and video messages.
 * Uses fetch so the bot does not need the OpenAI SDK.
 */

const OPENAI_TRANSCRIPTIONS_URL =
  "https://api.openai.com/v1/audio/transcriptions";
const TRANSCRIPTION_MODEL = "gpt-transcribe";

export async function transcribeAudio(params: {
  apiKey: string;
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}): Promise<string> {
  const form = new FormData();
  const payload = new Uint8Array(params.bytes);
  form.append(
    "file",
    new Blob([payload], { type: params.mimeType }),
    params.filename,
  );
  form.append("model", TRANSCRIPTION_MODEL);

  const response = await fetch(OPENAI_TRANSCRIPTIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: form,
  });

  const body = (await response.json()) as {
    text?: string;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      body.error?.message || `OpenAI transcription failed: ${response.status}`,
    );
  }

  return body.text?.trim() || "";
}
