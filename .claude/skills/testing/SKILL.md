---
name: testing
description: Write and run tests in the medlib repo (Vitest). Use when adding or changing behaviour, fixing a bug, or when a test fails. Covers what to test, where test files go, and how the bot tests run inside the Workers runtime.
---

# Tests

Every change in behaviour comes with a test. For a bug, write the failing test first, then fix.

```sh
pnpm test                                   # everything, offline
pnpm --filter @medlib/miniapp test          # study app only
pnpm --filter @medlib/bot test              # bot only
pnpm --filter @medlib/miniapp exec vitest run test/progress.test.ts -t "exam"
```

## What to test

- **Logic in `src/lib` and `src/services`:** rules, calculations, parsing, state changes.
- **Edges that have broken before or easily could:** empty lists, the last item, zero, time
  running out, old saved data (`parseState`), a missing translation.
- **Shipped data:** `apps/miniapp/test/data.test.ts` checks the generated catalog, question
  files and models. When the data format changes, change that test with it.
- Do not test React markup or CSS, and do not test a library.

## How

- Files are `test/<name>.test.ts` next to `src`, using `describe` / `it` / `expect` from
  `vitest`. A test name says what should happen: `"exam: the result remembers which exam it was"`.
- **Control time and randomness.** Logic takes `now` as an argument; pass fixed numbers
  (`T0`, `T0 + DAY_MS`). For shuffles pass `seededRandom("seed")`. No `Date.now()`, no
  `Math.random()` and no sleeping in tests.
- **Assert on whole values** with `toEqual` where it stays readable, so an unexpected extra
  field fails the test.
- **One reason to fail per test.** Build the state with the real functions (`newSession`,
  `answerCurrent`, `advance`) instead of hand-writing internal objects.
- **No network.** Nothing in a test may call Telegram, Cloudflare or any URL.

## Bot tests

They run inside the Workers runtime through `@cloudflare/vitest-plugin` with a local D1. The
migrations in `apps/bot/migrations` are applied before the tests (`test/apply-migrations.ts`),
and `vitest.config.ts` supplies fake values for the bot token and webhook secret. Use those fake
values; never a real token.

## When a test fails

Read the message and decide which is wrong, the code or the test. Do not delete a test, loosen
an assertion or add `.skip` to get a green run. If the behaviour changed on purpose, update the
test and say so in the commit.
