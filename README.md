# medlib

Telegram bot that indexes posts from a private channel of medical study materials and lets channel members find them via button navigation and full-text search.

Stack: TypeScript · [grammY](https://grammy.dev) · Cloudflare Workers · D1 (SQLite + FTS5) · pnpm workspaces · Biome · Vitest.

Full specification: [SPEC.md](SPEC.md).

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Skeleton: monorepo, wrangler envs, `/health`, `/webhook`, `/start`, migrations, scripts | ✅ |
| 2 | Indexing channel posts, hashtags, import by forwarding | ⏳ |
| 3 | Access control and delivery | ⏳ |
| 4 | Catalog navigation | ⏳ |
| 5 | Search (FTS5) | ⏳ |
| 6 | Admin commands | ⏳ |

## Layout

```
apps/bot/          Cloudflare Worker with the bot
  src/             worker entry, bot, handlers, middleware, services, lib
  migrations/      D1 migrations
  scripts/         set-webhook, set-commands
  test/            vitest (runs inside workerd with a local D1)
packages/shared/   shared domain types (for the future Mini App)
```

## Setup from scratch

Requirements: Node 22+, pnpm, a Cloudflare account.

### 1. Install

```sh
pnpm install
```

### 2. Create bots

In [@BotFather](https://t.me/BotFather) create **two** bots: one for development, one for production. Save both tokens. Never use the production bot for development.

### 3. Create channels and get `CHANNEL_ID`

1. Create a private test channel (and use the real one for production).
2. Add the bot to the channel as an **administrator** (it needs this to receive posts and check membership).
3. Get the channel ID (`-100…`): forward any channel post to [@userinfobot](https://t.me/userinfobot) or [@getidsbot](https://t.me/getidsbot), or open the channel in Telegram Web — the URL contains `#-100…`.
4. Get your own user ID the same way; it goes into `ADMIN_IDS`.

### 4. Cloudflare

```sh
pnpm --filter @medlib/bot exec wrangler login
pnpm --filter @medlib/bot exec wrangler d1 create medlib-dev
pnpm --filter @medlib/bot exec wrangler d1 create medlib-prod
```

Put the printed `database_id`s and your `CHANNEL_ID` / `ADMIN_IDS` into `apps/bot/wrangler.toml` (`[env.dev]` and `[env.production]` sections).

### 5. Secrets

```sh
cd apps/bot
pnpm exec wrangler secret put BOT_TOKEN --env dev
pnpm exec wrangler secret put WEBHOOK_SECRET --env dev
pnpm exec wrangler secret put BOT_TOKEN --env production
pnpm exec wrangler secret put WEBHOOK_SECRET --env production
```

`WEBHOOK_SECRET` is any long random string (`openssl rand -hex 32`), different per environment. For local development copy `apps/bot/.dev.vars.example` to `apps/bot/.dev.vars` and fill in the **dev** bot values.

### 6. Migrations

```sh
pnpm db:migrate:local   # local wrangler dev database
pnpm db:migrate:dev     # remote dev D1
pnpm db:migrate:prod    # remote production D1
```

### 7. Deploy and register the webhook

```sh
pnpm deploy:dev
cd apps/bot
BOT_TOKEN=<dev token> WEBHOOK_SECRET=<dev secret> pnpm set-webhook https://medlib-bot-dev.<your-subdomain>.workers.dev
BOT_TOKEN=<dev token> ADMIN_IDS=<ids> pnpm set-commands
```

Same for production with `pnpm deploy:prod` and the production URL / token.

### Local development

```sh
pnpm dev                                          # wrangler dev on :8787
cloudflared tunnel --url http://localhost:8787    # in another terminal
cd apps/bot && BOT_TOKEN=<dev token> WEBHOOK_SECRET=<dev secret> pnpm set-webhook https://<tunnel>.trycloudflare.com
```

Logs: `pnpm --filter @medlib/bot exec wrangler tail --env dev`.

## Scripts

| Command | What |
|---|---|
| `pnpm test` | all tests (offline) |
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm dev` | local worker |
| `pnpm deploy:dev` / `pnpm deploy:prod` | deploy |
| `pnpm db:migrate:{local,dev,prod}` | apply D1 migrations |

## Notes

- FTS index `materials_fts` is contentless (`rowid = materials.id`) and is kept in sync by `services/materials.ts`, not by triggers.
- Tests use `@cloudflare/vitest-plugin` (the renamed successor of `@cloudflare/vitest-pool-workers` mentioned in the spec).
