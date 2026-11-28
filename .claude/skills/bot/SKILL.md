---
name: bot
description: Work on the medlib Telegram bot (apps/bot, grammY on Cloudflare Workers with D1). Use when adding or changing a command, callback, handler, keyboard, bot text, environment variable, or database migration, or when building a phase from SPEC.md.
---

# Telegram bot

`SPEC.md` defines the bot in phases; each phase must leave the bot working. Read the phase you
are building before writing code, and do not build ahead of it.

## Where things go

| What                           | Where                                                   |
| ------------------------------ | ------------------------------------------------------- |
| Worker entry, webhook route    | `src/index.ts`                                          |
| Bot wiring                     | `src/bot.ts` (`createBot(config)`)                      |
| Commands and callbacks         | `src/handlers/<topic>.ts`, exporting `register<Topic>`  |
| Keyboards and small helpers    | `src/lib/`                                              |
| Database access                | `src/services/`                                         |
| Everything the user reads      | `src/texts.ts`, in Ukrainian                            |
| Environment and config         | `src/env.ts` (`Env`, `Config`, `parseConfig`)           |
| Schema changes                 | `migrations/NNNN_name.sql`                              |

## Rules

- **Handlers stay thin.** A handler reads the update, calls a service or helper, and replies.
  Queries and rules live in `src/services` and `src/lib` so they can be tested without Telegram.
- **Private chats only.** Register user-facing handlers on the `privateChats` composer in
  `bot.ts`. Its type is `Composer<ChatTypeContext<Context, "private">>`.
- **Always answer a callback query** (`ctx.answerCallbackQuery()`), or the button keeps spinning.
  Callback data is short and prefixed by area, like `m:help`; Telegram allows 64 bytes.
- **No text in handlers.** Add it to `texts.ts`.
- **The webhook always returns 200** once the secret header is valid, even when a handler
  throws; otherwise Telegram retries the same update. Do not change that.
- **A Worker has no memory between requests.** Keep state in D1, not in module variables.
- **New setting:** add it to `Env`, parse and validate it in `parseConfig`, add it to every
  environment in `wrangler.toml`, and cover it in `test/env.test.ts`. Secrets are never put in
  `wrangler.toml`.

## Database

- Never edit a migration that is already on `main`. Add the next numbered file.
- Use prepared statements with `.bind()`. Never build SQL by joining strings with user input.
- The search index `materials_fts` is contentless and is kept in sync by code in
  `src/services`, not by triggers.
- Apply locally with `pnpm db:migrate:local`. Remote migrations (`dev`, `prod`) are run by a
  person or by the deploy workflow, not by you unless asked.

## Check it

`pnpm check`. Tests run in the Workers runtime with a real local D1 (see the `testing` skill).
Do not call the real Telegram API from tests, and never use the production bot for development.
