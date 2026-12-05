---
name: cloudflare-one
description: Reach or troubleshoot a webpage or API protected by Cloudflare Access (Cloudflare One Zero Trust), for example the medlib content API's admin routes, from an agent, script or other non-browser client. Covers Access service tokens and the headers they use.
---

> Adapted for medlib from cloudflare/skills@47dfc2c (Apache-2.0); changes: kept only the section on
> Access-protected webpages and APIs, removed account-changing steps and references to skills that
> are not in this repo, added the rules below.

# Cloudflare Access for agents

**Rules in medlib:**

- Never create, change or delete Access applications, policies, service tokens or API tokens. A
  person does that in the Cloudflare dashboard; tell them what is needed and why.
- The content API (`apps/api`) checks the `Cf-Access-Jwt-Assertion` token itself; see
  `apps/api/src/access.ts` and the `api` skill. Do not weaken that check to get a request through.
- Never send Access credentials to production unless a person asks for that exact request.

## Access-protected webpages and APIs

When an agent, script, crawler, MCP client, or other non-browser client receives a Cloudflare Access login page or interactive authentication redirect, do not assume the resource is unavailable. Check whether an Access service token is available and authorized for the application. Retrieve the current [service token](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/index.md) docs before configuring or troubleshooting authentication.

Send both service-token credentials as headers on the original request:

```text
CF-Access-Client-Id: <CLIENT_ID>
CF-Access-Client-Secret: <CLIENT_SECRET>
```

- Access service tokens are a separate credential from Cloudflare API tokens. Use the service token's Client ID and Client Secret, not an API token, to authenticate to an Access application.
- Read the credentials from the project's configured secret store or environment variables without printing their values. Never ask the user to paste a secret into chat, and never log, commit, or expose it.
- Only send the credentials to the intended Access-protected hostname. Do not forward them through cross-origin redirects.
- A service token must be included by a policy with the **Service Auth** action. If the response still starts an interactive login, inspect the application and its policies; an **Allow** policy is not a substitute for **Service Auth**.
- If no authorized service token exists, explain the prerequisite to the user and stop. Do not attempt to automate an interactive identity-provider login.
- Some self-hosted applications are configured to accept the token in a single custom header (for example, `Authorization`) instead of the default header pair. Inspect the application's `read_service_tokens_from_header` setting before using that mode; do not guess the header format.
- If the organization has strict service token authentication turned on, a failed service-token request returns `401` or `403` instead of redirecting to the login page, and Access returns no `CF_Authorization` cookie, so send the token headers on every request.
