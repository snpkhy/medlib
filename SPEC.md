# medlib — Telegram bot for finding study materials

> Implementation spec. Code, comments and commits are in English; user-facing bot texts are in Ukrainian.

## 1. Overview

There is a **private Telegram channel** with study materials for medical university students (lectures, study guides, tests, etc.). We need a **Telegram bot** that:

1. automatically indexes every new channel post into a database (metadata only, not the files themselves);
2. lets channel members find materials via button navigation (course → subject → type → materials) and full-text search;
3. delivers the selected material to the user's chat with the bot (as a copy of the channel post);
4. serves **only members of the private channel**.

Files stay in Telegram. The DB stores only `message_id`, `file_id` and metadata.

### Key Telegram Bot API limitation

The Bot API **cannot read channel history**. The bot only receives new posts (`channel_post`) from the moment it was added to the channel as an admin. Therefore:

- indexing happens in real time on `channel_post` / `edited_channel_post`;
- old posts are imported manually: an admin forwards them to the bot (see §7.3);
- the bot **does not see** post deletions in the channel (see §7.4).

## 2. Goals and non-goals

**Goals (MVP):**

- indexing new posts and parsing hashtags into structured fields;
- inline-button navigation with pagination;
- full-text search (FTS5);
- material delivery via `copyMessage`;
- channel membership check;
- admin commands for importing and fixing metadata.

**Non-goals (for now):**

- Telegram Mini App (a separate later phase, but the repo structure and API must allow for it);
- searching inside file contents (OCR / PDF text extraction);
- storing files outside Telegram;
- multi-channel support.

## 3. Stack

| What              | With                                       |
| ----------------- | ------------------------------------------ |
| Language          | TypeScript (`strict: true`)                |
| Bot framework     | [grammY](https://grammy.dev)               |
| Runtime / hosting | Cloudflare Workers (free plan)             |
| Database          | Cloudflare D1 (SQLite) + FTS5              |
| Package manager   | pnpm (workspaces)                          |
| Deploy / CLI      | wrangler                                   |
| Tests             | vitest + `@cloudflare/vitest-pool-workers` |
| Lint / format     | Biome                                      |

**Free plan limits to keep in mind:** 10 ms CPU per request (time spent waiting on network/DB does not count), 100k requests per day, 50 subrequests per request. No heavy processing in the worker.

## 4. Repository structure

```
medlib/
├── apps/
│   └── bot/
│       ├── src/
│       │   ├── index.ts            # Worker entry: routing (/webhook, /health, later /api/*)
│       │   ├── bot.ts              # Bot creation, handler registration
│       │   ├── env.ts              # Env type + validation
│       │   ├── handlers/
│       │   │   ├── channel.ts      # channel_post, edited_channel_post
│       │   │   ├── start.ts
│       │   │   ├── browse.ts       # button navigation
│       │   │   ├── search.ts
│       │   │   ├── delivery.ts     # sending a material
│       │   │   ├── access.ts       # channel membership check
│       │   │   └── admin.ts
│       │   ├── middleware/
│       │   │   └── admin.ts
│       │   ├── services/
│       │   │   ├── materials.ts    # materials repository
│       │   │   ├── subjects.ts
│       │   │   └── membership.ts   # getChatMember + cache
│       │   ├── lib/
│       │   │   ├── hashtags.ts     # hashtag parser → metadata
│       │   │   ├── callback.ts     # callback_data codec (≤ 64 bytes)
│       │   │   └── keyboards.ts
│       │   └── texts.ts            # all Ukrainian bot texts
│       ├── migrations/
│       │   ├── 0001_init.sql
│       │   └── 0002_seed_subjects.sql
│       ├── test/
│       ├── scripts/
│       │   ├── set-webhook.ts
│       │   └── set-commands.ts
│       ├── wrangler.toml
│       └── package.json
├── packages/
│   └── shared/                     # shared types (Material, Subject, MaterialType) — for the future Mini App
├── pnpm-workspace.yaml
├── biome.json
├── tsconfig.base.json
└── README.md
```

## 5. Configuration

### 5.1 Environments

`wrangler.toml` defines two environments: **dev** (test bot + test channel + separate D1) and **production**. Never use the production bot for development.

### 5.2 Variables

| Name                     | Kind       | Description                                                                                     |
| ------------------------ | ---------- | ----------------------------------------------------------------------------------------------- |
| `BOT_TOKEN`              | secret     | bot token from @BotFather                                                                       |
| `WEBHOOK_SECRET`         | secret     | webhook `secret_token`, checked against the `X-Telegram-Bot-Api-Secret-Token` header            |
| `CHANNEL_ID`             | var        | private channel ID (`-100…`)                                                                    |
| `ADMIN_IDS`              | var        | comma-separated Telegram user IDs of admins                                                     |
| `PROTECT_CONTENT`        | var        | `"true"` / `"false"` — whether to pass `protect_content` on delivery (blocks forwarding/saving) |
| `MEMBERSHIP_TTL_SECONDS` | var        | membership cache TTL, default `3600`                                                            |
| `CHANNEL_INVITE_URL`     | var        | optional `https://t.me/…` invite link; non-members get a join button                            |
| `DB`                     | D1 binding | database                                                                                        |

Secrets are set with `wrangler secret put`. `.dev.vars` is in `.gitignore`; the repo contains `.dev.vars.example`.

## 6. Data model (D1)

```sql
-- 0001_init.sql

CREATE TABLE subjects (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,          -- 'anatomy'
  name       TEXT NOT NULL,                 -- 'Анатомія' (display name, Ukrainian)
  aliases    TEXT NOT NULL DEFAULT '[]',    -- JSON array of hashtags without '#', lowercase: ["анатомія","анат"]
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE materials (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id       INTEGER NOT NULL UNIQUE,  -- post ID in the channel
  media_group_id   TEXT,                     -- for albums
  file_id          TEXT,
  file_unique_id   TEXT,
  file_name        TEXT,
  mime_type        TEXT,
  file_size        INTEGER,
  title            TEXT,                     -- file_name or first line of text
  caption          TEXT,                     -- caption/text with hashtags stripped
  subject_id       INTEGER REFERENCES subjects(id),
  course           INTEGER,                  -- 1..6
  type             TEXT,                     -- see §7.2
  tags             TEXT NOT NULL DEFAULT '[]', -- JSON array of unrecognized hashtags
  is_hidden        INTEGER NOT NULL DEFAULT 0, -- hidden by an admin
  is_deleted       INTEGER NOT NULL DEFAULT 0, -- post is gone from the channel
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_materials_browse ON materials (course, subject_id, type) WHERE is_hidden = 0 AND is_deleted = 0;
CREATE INDEX idx_materials_media_group ON materials (media_group_id);

CREATE TABLE membership_cache (
  user_id    INTEGER PRIMARY KEY,
  is_member  INTEGER NOT NULL,
  checked_at INTEGER NOT NULL               -- unix seconds
);

-- Full-text search
CREATE VIRTUAL TABLE materials_fts USING fts5(
  title, caption, tags, subject_name,
  content='',                               -- contentless, kept in sync by triggers/code
  tokenize = 'unicode61 remove_diacritics 2'
);

-- 0003_materials_has_hashtags.sql

ALTER TABLE materials ADD COLUMN has_hashtags INTEGER NOT NULL DEFAULT 0; -- the album copies this post's metadata
ALTER TABLE materials ADD COLUMN import_group_id TEXT;                    -- links the items of a forwarded album
CREATE INDEX idx_materials_import_group ON materials (import_group_id);
```

Keep `materials_fts` in sync either in the `materials.ts` service on insert/update/delete (rowid = `materials.id`) or via triggers. Pick one approach and document it.

`0002_seed_subjects.sql` — initial subject list (anatomy, histology, physiology, biochemistry, pharmacology, pathophysiology, microbiology, Latin, etc.) with Ukrainian names and aliases. The list is easy to extend via an admin command.

## 7. Functionality

### 7.1 Indexing channel posts

- `channel_post` handler: ignore anything where `chat.id !== CHANNEL_ID`.
- Take the file from `document`, `photo` (largest size), `video`, `audio`; text-only posts are indexed too (`file_id = NULL`). GIF (`animation`) posts are skipped.
- `title` = `file_name`, otherwise the first non-empty line of caption/text (truncated to 120 chars).
- Parse hashtags from `caption_entities` / `entities` of type `hashtag` (not with a regex over the text) → §7.2.
- Store `caption` with hashtags stripped.
- Upsert by `message_id` (`INSERT … ON CONFLICT(message_id) DO UPDATE`).
- **Albums:** each album item arrives as a separate update with the same `media_group_id`; the caption is usually only on the first item. If an album item has no hashtags, inherit `subject_id`, `course`, `type`, `tags` from the stored item with the same `media_group_id` that has hashtags and the lowest `message_id` (items with their own hashtags keep theirs); if the caption with hashtags arrives later, update the whole album.
- `edited_channel_post` → re-parse and update.
- If a post cannot be stored, tell the admins its `message_id`: the webhook still answers 200, so Telegram does not resend it, and an admin forwards it (§7.3).

### 7.2 Hashtag convention

The parser `lib/hashtags.ts` is a pure function fully covered by tests. Hashtags are normalized to lowercase. The channel uses Ukrainian hashtags.

| Field   | Format                                        | Examples                                                                                               |
| ------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| course  | `#1курс` … `#6курс`, also `#курс1`            | `#2курс`                                                                                               |
| type    | fixed set                                     | `#лекція`, `#методичка`, `#тести`, `#презентація`, `#практична`, `#конспект`, `#підручник`, `#питання` |
| subject | matches `subjects.slug` or `subjects.aliases` | `#анатомія`, `#фарма`                                                                                  |
| other   | anything unrecognized → `tags`                | `#модуль2`, `#крок`                                                                                    |

The type map (`лекція` → `lecture`, `методичка` → `study_guide`, `тести` → `tests`, `презентація` → `presentation`, `практична` → `practical`, `конспект` → `notes`, `підручник` → `textbook`, `питання` → `questions`) lives in code; the DB stores the English key in `type`.

If no subject is found after parsing, the post is still indexed, and the bot notifies admins: "Post #{message_id} has no subject" with a button leading to the admin action (see §7.6). Album posts are not reported, because the hashtags may arrive with a later item; `/untagged` lists them.

### 7.3 Importing old posts

An admin **forwards** channel posts to the bot (one at a time or in batches). For a message with `forward_origin.type === "channel"` and `forward_origin.chat.id === CHANNEL_ID`, the bot uses `forward_origin.message_id` as `message_id` and indexes it exactly as in §7.1. It replies with a short confirmation (aggregate to avoid spam: one reply per batch if feasible, or a 👍 reaction on each message).

Forwards from non-admins import nothing.

### 7.4 Deleted posts

If `copyMessage` fails because the message is not found, mark the material `is_deleted = 1` and tell the user the material is no longer available. Additionally there is an admin command `/delete <message_id>`.

### 7.5 User interface

All texts live in `texts.ts`. Language: Ukrainian, short, with moderate emoji use.

**Commands:** `/start`, `/search <query>`, `/help`.

**`/start`** — greeting + main menu (inline):

- 📚 Каталог (Catalog)
- 🔍 Пошук (Search)
- ❓ Допомога (Help)

**Catalog (navigation):** Course → Subject (only subjects that have materials for that course) → Type (only existing ones) → material list.

- List: 8 materials per page, each a button with `title` (truncated to ~40 chars) and a type emoji; navigation "◀️ / ▶️", "⬅️ Назад" (Back), "🏠 Меню" (Menu).
- Navigation edits the same message (`editMessageText`) instead of sending new ones.
- Materials without a course are shown under a separate "Без курсу" (No course) item.

**Search:**

- `/search <query>` or any plain text message in a private chat (not a command) = search query.
- FTS5 with prefix matching for every token (`анат*`); escape FTS5 special characters in user input.
- Sort by `bm25`, paginate the same way as the catalog.
- Empty result → hint to check the query or open the catalog.

**Delivery:** tapping a material → `copyMessage(from_chat_id = CHANNEL_ID, message_id)` into the user's chat, with `protect_content` per config. For an album — `copyMessages` for all `message_id`s in the group. Always call `answerCallbackQuery` (so the loading spinner stops).

### 7.6 Admin features

Access only for `ADMIN_IDS` (middleware). Commands:

| Command                                                  | Action                                                                                  |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `/stats`                                                 | number of materials, per course, without subject, number of users in the cache          |
| `/untagged`                                              | list of materials without a subject, with buttons to quickly assign subject/course/type |
| `/set <message_id> subject=<slug> course=<n> type=<key>` | manual metadata edit (any subset of fields)                                             |
| `/hide <message_id>`, `/unhide <message_id>`             | hide/show                                                                               |
| `/delete <message_id>`                                   | mark as deleted                                                                         |
| `/subjects`                                              | list subjects                                                                           |
| `/subject_add <slug> <Name> [alias1,alias2]`             | add a subject                                                                           |
| `/subject_alias <slug> <alias>`                          | add an alias                                                                            |
| forwarding a channel post                                | import (§7.3)                                                                           |

### 7.7 Access control

Middleware `membership.ts` runs for all user updates in private chats (except admins):

1. Look up `user_id` in `membership_cache`; if the entry is newer than `MEMBERSHIP_TTL_SECONDS`, use it. Only a member entry is reused: a non-member is asked about again, so a user who has just joined gets in at once.
2. Otherwise call `getChatMember(CHANNEL_ID, user_id)`. Member = status `creator`, `administrator`, `member`, or `restricted` with `is_member = true`.
3. Store the result in the cache.
4. Not a member → message "Бот доступний лише учасникам каналу" (The bot is available to channel members only) with how to join; the update is not processed further. A user Telegram does not know in the channel (`400 user not found`) is not a member.

The bot must be a channel admin for this to work.

The bot works in private chats only; messages from groups are ignored.

## 8. Worker and webhook

- `POST /webhook` — Telegram webhook. Check the `X-Telegram-Bot-Api-Secret-Token` header; on mismatch return `401`. Use `webhookCallback(bot, "cloudflare-mod", { secretToken })`.
- `GET /health` — `200 ok`.
- Everything else — `404`. Routing must make it easy to add `/api/*` for the Mini App.
- `allowed_updates`: `message`, `callback_query`, `channel_post`, `edited_channel_post`.
- `scripts/set-webhook.ts` — registers the webhook with `secret_token` and `allowed_updates` for the selected environment.
- `scripts/set-commands.ts` — `setMyCommands` for users (and a separate scope for admins).

### Callback data

Telegram's limit is 64 bytes. The codec in `lib/callback.ts` uses a compact format like `b:c2:s5:tlecture:p1` (browse), `d:123` (deliver materials.id), `q:p2` (search page). Don't put the search query in callback data: for search pagination keep the query in the message text and read it from there, or use a short-lived D1 record. Cover encode/decode and the length check with tests.

## 9. Error handling and logging

- The error boundary (`bot.errorBoundary`; `bot.catch` is never called under `webhookCallback`) logs the error (`console.error`, visible in `wrangler tail`) and, if possible, replies to the user with a neutral "Щось пішло не так, спробуй ще раз" (Something went wrong, try again).
- Telegram API errors on delivery (`message to copy not found` etc.) are handled explicitly (§7.4).
- The worker always returns `200` to Telegram for valid webhook requests even if a handler failed (so Telegram doesn't retry forever); the error is only logged.

## 10. Tests

- **Unit:** hashtag parser (all course formats, types, subject aliases, casing, Cyrillic, mixed hashtags), callback data codec, FTS query escaping, keyboard builders.
- **Integration** (`@cloudflare/vitest-pool-workers` with a local D1): indexing `channel_post` (document, photo, text, album with the caption on the first/last item), `edited_channel_post`, import via forwarding, search, membership cache (Telegram API mocked).
- `pnpm test` must pass in a CI-like run without network access.

## 11. Development and deployment

- `pnpm dev` — local `wrangler dev`. To receive real updates, use a tunnel (`cloudflared tunnel --url http://localhost:8787`) and run `set-webhook` with the tunnel URL for the **dev bot**.
- `pnpm db:migrate:local` / `pnpm db:migrate:dev` / `pnpm db:migrate:prod`.
- `pnpm deploy:dev` / `pnpm deploy:prod`.
- README: a step-by-step guide from scratch — creating the bots in @BotFather, the channel, getting `CHANNEL_ID`, `wrangler login`, creating D1, secrets, migrations, deploy, registering the webhook.

## 12. Implementation phases

Each phase is a separate set of commits that leaves the project in a working state.

1. **Skeleton:** monorepo, wrangler config with two environments, `/health`, `/webhook`, `/start`, migrations, scripts, Biome, vitest.
2. **Indexing:** §7.1, §7.2, §7.3 + tests.
3. **Access and delivery:** §7.7, delivery from §7.5, §7.4.
4. **Catalog:** navigation with pagination.
5. **Search:** FTS5.
6. **Admin:** §7.6.
7. _(Built outside this task)_ Mini App: the study app `apps/miniapp` (React + Vite, its own thin
   wrapper over `telegram-web-app.js` in `src/lib/tg.ts`) on Cloudflare Pages. The same build is the
   website. Its endpoints are in the content API (`apps/api`), not in the bot worker: the bot stays
   webhook-only. Progress of Telegram users is in the `progress` table of the content D1, one row
   per user, behind `/v1/me/progress`, which accepts only valid `initData` (HMAC-SHA256 with the bot
   token, at most 24 hours old). The app merges the saved progress with the local one, so answers
   from every device survive (see README, "Progress of Telegram users").

## 13. MVP acceptance criteria

- [ ] A new post with hashtags `#2курс #анатомія #лекція` appears in the catalog within a few seconds under 2nd course → Анатомія → Лекції.
- [ ] An album with a caption only on the first item is fully indexed with identical metadata and delivered as a whole album.
- [ ] An old post forwarded by an admin gets indexed; one forwarded by a non-admin does not.
- [ ] Searching "анат" finds anatomy materials; case doesn't matter.
- [ ] A user who is not in the channel receives no materials.
- [ ] A post deleted from the channel is marked deleted after a delivery attempt and disappears from the catalog.
- [ ] A request to `/webhook` without the correct secret token gets `401`.
- [ ] `pnpm test` and `pnpm lint` pass.
- [ ] The README lets someone with no context set up the bot from scratch.
