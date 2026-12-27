import { BOT_TOKEN_HEADER } from "@/lib/botRequestAuth";

export function getBotApiUrl(): string {
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.VERCEL_URL ||
    "http://localhost:3000";

  if (appUrl.startsWith("http")) {
    return appUrl.replace(/\/$/, "");
  }

  return `https://${appUrl}`;
}

export function getBotApiHeaders(
  extra?: HeadersInit,
  includeJsonContentType = false,
): Headers {
  const headers = new Headers(extra);
  if (includeJsonContentType && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (token && token !== "mock-bot-token") {
    headers.set(BOT_TOKEN_HEADER, token);
  }

  return headers;
}

export async function botApiFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = getBotApiHeaders(init.headers, Boolean(init.body));
  const url = path.startsWith("http") ? path : `${getBotApiUrl()}${path}`;
  return fetch(url, { ...init, headers });
}
