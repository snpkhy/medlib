import { webhookCallback } from "grammy";
import { createBot } from "./bot";
import { type Env, parseConfig } from "./env";

const SECRET_HEADER = "X-Telegram-Bot-Api-Secret-Token";

async function handleWebhook(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("method not allowed", { status: 405 });
  }
  const config = parseConfig(env);
  if (request.headers.get(SECRET_HEADER) !== config.webhookSecret) {
    return new Response("unauthorized", { status: 401 });
  }

  const bot = createBot(config, env.DB);
  const handle = webhookCallback(bot, "cloudflare-mod", {
    secretToken: config.webhookSecret,
  });
  try {
    return await handle(request);
  } catch (err) {
    // Always 200 for valid webhook requests so Telegram doesn't retry forever.
    console.error("webhook handler failed", err);
    return new Response("ok");
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/webhook") return handleWebhook(request, env);
    if (pathname === "/health" && request.method === "GET") return new Response("ok");
    // Later: if (pathname.startsWith("/api/")) return handleApi(request, env);

    return new Response("not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
