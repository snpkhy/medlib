# Third-party skills

These skills were copied from other repositories at a fixed commit, read in full before they were
added, and adapted where they clashed with this repo's rules. **This repo's `AGENTS.md` and its own
skills win over any skill listed here.**

Modified files start with an "Adapted for medlib from …" line that says what changed. The license
texts are in [`third-party-licenses/`](third-party-licenses/).

| Skill                        | Upstream (repo@commit, path)                                                                                      | License      | Modified |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------ | -------- |
| `workers-best-practices`     | cloudflare/skills@47dfc2ce969bf62acf8bc231198ade4bb02712e0 `skills/workers-best-practices`                        | Apache-2.0   | yes      |
| `wrangler`                   | cloudflare/skills@47dfc2ce969bf62acf8bc231198ade4bb02712e0 `skills/wrangler`                                      | Apache-2.0   | yes      |
| `workers-development`        | cloudflare/skills@47dfc2ce969bf62acf8bc231198ade4bb02712e0 `skills/workers-development`                           | Apache-2.0   | yes      |
| `cloudflare-one`             | cloudflare/skills@47dfc2ce969bf62acf8bc231198ade4bb02712e0 `skills/cloudflare-one`                                | Apache-2.0   | yes      |
| `security-audit`             | cloudflare/security-audit-skill@c1c8a8c1471069fb0e188eeaff69b8e8db6564a8 `skills/security-audit`                  | MIT          | no       |
| `sharp-edges`                | trailofbits/skills@149d7b21f4067765b82e67029730b42d228ef4b4 `plugins/sharp-edges/skills/sharp-edges`              | CC BY-SA 4.0 | yes      |
| `differential-review`        | trailofbits/skills@149d7b21f4067765b82e67029730b42d228ef4b4 `plugins/differential-review/skills/differential-review` | CC BY-SA 4.0 | yes      |
| `review-diff`                | mattpocock/skills@f72828b1963140a33111a18bb3c4c64ebac305bc `skills/engineering/code-review`                       | MIT          | yes      |
| `typescript-advanced-types`  | wshobson/agents@e66c24f24d475dff3d34cc3042038b4003ced44e `plugins/javascript-typescript/skills/typescript-advanced-types` | MIT     | yes      |
| `modern-javascript-patterns` | wshobson/agents@e66c24f24d475dff3d34cc3042038b4003ced44e `plugins/javascript-typescript/skills/modern-javascript-patterns` | MIT    | yes      |

## Licenses

- **Apache-2.0** (cloudflare/skills): © Cloudflare, Inc. Full text in
  `third-party-licenses/cloudflare-skills.txt`. Changed files carry a notice saying so.
- **MIT** (cloudflare/security-audit-skill © Cloudflare, Inc.; mattpocock/skills © Matt Pocock;
  wshobson/agents © Seth Hobson): the copyright and permission notices are kept in
  `third-party-licenses/`.
- **CC BY-SA 4.0** (trailofbits/skills © Trail of Bits): `sharp-edges` and `differential-review`
  are adapted versions and **stay under CC BY-SA 4.0**, as do any further changes to them. The
  Trail of Bits logo files were left out; the license grants no trademark rights.

## Updating

Fetch the upstream file at a newer commit, read the whole diff, reapply the medlib notes, and update
the commit in the table above.
