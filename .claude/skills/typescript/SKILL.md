---
name: typescript
description: TypeScript rules for the medlib repo. Use when writing or changing any .ts or .tsx file, fixing a type error, or designing a type. Covers the strict compiler settings used here and how this codebase models data.
---

# TypeScript in medlib

The compiler is strict (`tsconfig.base.json`): `strict`, `noUncheckedIndexedAccess`,
`verbatimModuleSyntax`, `isolatedModules`. `pnpm typecheck` must pass with no errors.

## Rules

- **No `any`, no `@ts-ignore`, no `as` to silence an error.** Fix the type. `as` is fine only
  right after a runtime check, or for `JSON.parse` output that is validated on the next lines.
- **Indexing returns `T | undefined`.** `arr[0]`, `record[key]` and `split()[1]` may be
  undefined. Handle it (`?? fallback`, an `if`, or destructuring with defaults); do not add `!`.
- **Type-only imports.** Write `import type { X }` or `import { type X, y }`. The build fails
  otherwise.
- **Validate at the edges, trust inside.** Data from outside (localStorage, environment
  variables, Telegram, fetched JSON) is parsed once into a typed value: see `parseState` in
  `apps/miniapp/src/lib/progress.ts` and `parseConfig` in `apps/bot/src/env.ts`. Code after that
  point does not re-check.
- **Model states with unions, not flags.** Prefer `"topic" | "random" | "exam"` and
  `T | null` over several booleans or magic strings.
- **Exported functions have explicit return types.** Local helpers can rely on inference.
- **Keep functions pure where you can.** State changes return a new object
  (`{ ...state, session }`); nothing mutates its arguments. Pass `now` in as a parameter instead
  of calling `Date.now()` inside logic, so tests can control time.
- **Constants, not literals.** Shared numbers and lists live as named `export const` with
  `as const` (for example `EXAM_SIZES`, `INTERVAL_DAYS`).
- **Comments say why.** One short `/** … */` on an exported thing whose purpose is not obvious
  from its name. No comments that repeat the code.

## Text in two languages

Anything a user reads is a `LocalText` (`{ uk, en? }`) picked with `loc(text, lang)`, or an entry
in `apps/miniapp/src/lib/i18n.ts`. Never put a user-facing string directly in a component or in
logic.

## Before you finish

`pnpm check`. A Biome lint error is fixed in the code; add a `biome-ignore` only with a reason
after the colon, as the existing ones do.
