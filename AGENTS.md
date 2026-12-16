# medlib — guide for AI agents

Read this before changing anything. `README.md` has the setup steps and `SPEC.md` is the product
spec for the bot.

## What this is

A Telegram bot that finds study materials in a private channel, plus a study app with tests, mock
exams, a 3D atlas and calculators. The users are Ukrainian medical students.

| Path              | What                                                                         |
| ----------------- | ---------------------------------------------------------------------------- |
| `apps/bot`        | grammY bot on Cloudflare Workers with D1. Phases 1–4 of `SPEC.md` are built. |
| `apps/miniapp`    | React + Vite static app. One build runs as a Telegram Mini App and a website |
| `apps/api`        | Content API on Cloudflare Workers with D1: subjects, topics, questions       |
| `apps/admin`      | React + Vite admin for editors, served by the API Worker at `/admin/`        |
| `apps/mcp`        | MCP tools for editing content: local stdio server, also served by `apps/api` |
| `packages/shared` | Code shared by the apps, including the study content types                   |

## Commands

```sh
pnpm install
pnpm check            # lint + typecheck + tests; run it before every commit
pnpm format           # fix formatting and lint problems (Biome)
pnpm dev:miniapp      # study app on http://localhost:5173
pnpm build:miniapp    # typecheck and build the study app
pnpm dev:api          # content API on :8788 (local D1; see README)
pnpm dev:admin        # admin on http://localhost:5174/admin/
pnpm dev              # bot worker on :8787 (needs apps/bot/.dev.vars)
```

Tests run offline. Bot tests run inside the Workers runtime through `@cloudflare/vitest-plugin`.

## Rules

- **Language.** Code, comments, commit messages and docs are in English. Bot messages are in
  Ukrainian and live in `apps/bot/src/texts.ts`. Study app texts live in
  `apps/miniapp/src/lib/i18n.ts` and every text needs both `uk` and `en`.
- **Generated data.** Do not edit `apps/miniapp/public/data` or `apps/miniapp/public/models` by
  hand. Change the script in `apps/miniapp/scripts` and run it again. Subjects and exams are listed
  in `apps/miniapp/scripts/catalog.mjs`.
- **Logic and screens.** Put logic in `apps/miniapp/src/lib` as plain functions with tests in
  `apps/miniapp/test`. Screens in `apps/miniapp/src/screens` only render and call that logic.
- **Saved progress.** The app stores progress in `localStorage`. When the shape of `State` in
  `apps/miniapp/src/lib/progress.ts` changes, keep old saved data loading in `parseState`.
- **Tests.** Add or update a test with every change in behaviour.
- **Dependencies.** Add one only when the task needs it, and say so in the pull request.
- **Attribution.** The 3D models are from BodyParts3D (CC BY-SA 2.1 Japan). The credit line in
  the viewer must stay.
- **Medical content.** Do not invent questions, answers or explanations, and do not change the
  meaning of existing ones. Calculators keep their "for study only" note.

## Skills

Project skills live in `.claude/skills`. Read the one that fits before you start:

| Skill            | Use it when                                              |
| ---------------- | -------------------------------------------------------- |
| `typescript`     | writing or changing any `.ts` / `.tsx` file              |
| `react-ui`       | changing screens, components, styles or texts of the app |
| `bot`            | changing the Telegram bot, its settings or its database  |
| `testing`        | adding behaviour, fixing a bug, or a test fails          |
| `api`            | adding or changing an HTTP API route, auth or validation |
| `commit`         | committing                                               |
| `commit-message` | writing or rewording a commit message                    |
| `create-pr`      | opening a pull request                                   |
| `pr-description` | writing or updating a pull request description           |

Third-party skills, adapted for this repo (sources and licenses in
`.claude/skills/THIRD_PARTY_NOTICES.md`). **This file and the repo's own skills above win over
them** when they disagree.

| Skill                        | Use it when                                               |
| ---------------------------- | --------------------------------------------------------- |
| `workers-best-practices`     | writing or reviewing Cloudflare Worker code               |
| `wrangler`                   | running or fixing Wrangler commands and config            |
| `workers-development`        | running and debugging a Worker locally                    |
| `cloudflare-one`             | reaching an API behind Cloudflare Access                  |
| `security-audit`             | a security question, focused review or full audit         |
| `sharp-edges`                | judging whether an API or config is easy to misuse        |
| `differential-review`        | a security review of a diff or pull request               |
| `review-diff`                | reviewing a branch against repo standards and the spec    |
| `typescript-advanced-types`  | generics, conditional or mapped types beyond simple types |
| `modern-javascript-patterns` | modern JS idioms (async, iterators, functional patterns)  |

## Secrets

- Bot tokens live in `apps/bot/.dev.vars` (ignored by git) and in Cloudflare secrets. Never print
  them, paste them into chat, or commit them.
- The placeholder IDs in `apps/bot/wrangler.toml` are filled in by a person, not guessed.
- The content API's database ID and Access settings come from environment variables
  (`apps/api/.env.example`). Never commit `.env.*` files or the generated `wrangler.<env>.json`.

## Git and releases

- `main` is protected. Work on a branch and open a pull request; never push to `main`.
- Branch names: `feat/…`, `fix/…`, `chore/…` or `docs/…`, lower case with hyphens.
- Use the `commit` skill to commit and the `create-pr` skill to open a pull request.
- CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests and the app build on every pull
  request. Fix a red check instead of working around it.
- Do not merge pull requests, deploy, run remote D1 migrations, or set the bot webhook unless a
  person asks for that exact step.
- Never use the production bot or database for development.

## Product brain

[`snpkhy/medlib-brain`](https://github.com/snpkhy/medlib-brain) is the product's shared memory: what
medlib is, why it is built this way, and the traps we hit. Keep it cloned next to this repo
(`../medlib-brain`; clone it if it is missing). Its own `AGENTS.md` says how to write pages.

- **Before a task:** `git -C ../medlib-brain pull`, then read `../medlib-brain/wiki/index.md` and the
  pages that touch the task, `wiki/gotchas/` first.
- **With every change here,** update the brain if the change alters behaviour, a flow, the
  architecture, the content model, a term, the product status, or made a decision or hit a trap
  worth remembering. Use its `brain-capture` skill.
- **Two pull requests, linked.** The brain change goes on a branch with **the same name** as the
  branch here and gets its own pull request in `medlib-brain`. Each pull request links the other
  (the `create-pr` skill does this). A person merges the brain one when this one is merged, and
  closes it if this one is closed.
- **Nothing to record** (a pure refactor, formatting, a dependency bump): no brain pull request,
  and the pull request here says `Brain: no change` with the reason.
- The code wins: if a brain page disagrees with the code, fix the page in the same brain pull
  request.

## Done means

1. `pnpm check` passes.
2. For a change you can see in the app, you opened it in a browser in both themes and both
   languages.
3. `README.md` still describes how things work.
4. The brain is updated in a linked `medlib-brain` pull request, or the pull request says
   `Brain: no change` and why.
