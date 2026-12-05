---
name: api
description: Build or change an HTTP API in TypeScript/JavaScript in the medlib repo (apps/api, or any Worker route) with security practices. Use when adding a route, an endpoint, authentication, input validation, a database query behind an endpoint, CORS or caching headers, or when reviewing an API change for security.
---

# HTTP APIs, securely

Our APIs are Cloudflare Workers written in TypeScript with D1 behind them (`apps/api`,
`apps/bot`). There is no framework: a small router in `src/index.ts`, parsing in
`src/validate.ts`, queries in a service module. Keep it that way unless the task needs more.

## Shape of an endpoint

1. **Route.** Match the method and the exact path. Unknown path → 404, known path with the wrong
   method → 405. Decode path segments once and check each id with a pattern (`isId`) before use.
2. **Authenticate, then authorize.** Decide who the caller is before reading the body, and refuse
   by default. Admin routes trust only a verified Cloudflare Access token (`src/access.ts`); the
   Worker URL itself may be reachable without Access, so never trust a header you did not verify.
3. **Parse the body into a typed value.** A `parseX(body): Parsed<T>` function checks type, length,
   ranges and cross-field rules (`a` points at an option, `en` has as many options as `uk`). The
   handler uses only the parsed value, never the raw body.
4. **Do the work in a service function** that takes typed input and the database. Check that
   parents exist (404) before writing children.
5. **Answer** with JSON, the right status and the right cache headers.

## Security rules

- **Deny by default.** A route with auth that is not configured answers 503, not "open". Missing,
  expired, wrongly signed or foreign tokens answer 401. Check signature, `alg`, `kid`, `aud`,
  `iss`, `exp`, `nbf` and the identity claim; a valid signature alone is not enough.
- **Object-level checks.** When a caller may only touch some rows, filter by the caller in the
  query itself (`WHERE owner = ?`), not after loading.
- **Validate everything that crosses the boundary**: path segments, query strings, headers you use
  and the body. Prefer allow-lists (patterns, enums) over block-lists. Cap sizes: string length,
  array length, and the body itself (read `content-length` and refuse large bodies with 413).
- **SQL only through prepared statements** with `.bind()`. Never build SQL from input, not even
  table or column names; pick those from a fixed list in code.
- **Errors say what is wrong with the request, not how the server works.** No stack traces, SQL or
  internal ids in responses. Log the details with `console.error` for the Worker logs, without
  tokens or personal data.
- **Secrets and IDs live in the environment**, never in git: Worker secrets
  (`wrangler secret put`), or variables read by `scripts/wrangler-config.mjs`. Parse them once in
  `parseConfig` and fail loudly on a half-set configuration.
- **CORS only where needed.** `access-control-allow-origin: *` is fine for public, read-only,
  credential-free GETs. Routes that change data get no CORS header unless a specific origin needs
  it; then name that origin, never `*`.
- **Caching.** Public reads: `cache-control: public, max-age=…`. Anything authenticated, any
  error, any write: `no-store`.
- **Idempotent writes.** Prefer `PUT` to a full resource path (create or update) over `POST` that
  makes duplicates on retry. `DELETE` of a missing row answers 404.
- **Abuse.** Public endpoints must stay cheap: one batched query, bounded results. For anything
  expensive or open to brute force, add Cloudflare rate limiting rules before launch.
- **Dependencies.** Each package is attack surface. Use the platform (`crypto.subtle`, `fetch`,
  `URL`) before adding a library, and say so in the pull request when you add one.

## Tests

Every endpoint change comes with tests in `test/` (they run in the Workers runtime with a local
D1, see the `testing` skill). For a protected route test at least:

- no token, a token from another key with the same `kid`, wrong audience, expired → 401;
- auth not configured → 503;
- invalid body → 400, missing parent → 404, and nothing was written;
- the happy path, read back through the public route.

Use the helpers in `apps/api/test/helpers.ts` (`makeKey`, `sign`, `call`) instead of real tokens.
Never call Cloudflare, Telegram or any other network service from a test.

## Before you finish

`pnpm check`. Then reread the diff as an attacker: what can someone without a token do, what does
a huge or malformed body do, and what does an error reveal?
