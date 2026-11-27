/**
 * Registers the Telegram webhook for the selected environment.
 *
 * Usage:
 *   BOT_TOKEN=... WEBHOOK_SECRET=... pnpm set-webhook https://<worker-or-tunnel-host>
 */
const ALLOWED_UPDATES = ["message", "callback_query", "channel_post", "edited_channel_post"];

async function main(): Promise<void> {
  const token = process.env.BOT_TOKEN;
  const secret = process.env.WEBHOOK_SECRET;
  const baseUrl = process.argv[2];
  if (!token || !secret || !baseUrl) {
    console.error("Usage: BOT_TOKEN=... WEBHOOK_SECRET=... pnpm set-webhook <base-url>");
    process.exit(1);
  }

  const url = `${baseUrl.replace(/\/+$/, "")}/webhook`;
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url,
      secret_token: secret,
      allowed_updates: ALLOWED_UPDATES,
      drop_pending_updates: true,
    }),
  });
  const body = await res.json();
  console.log(url, body);
  if (!res.ok) process.exit(1);
}

await main();
