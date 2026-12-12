---
name: pr-description
description: Write or update a pull request title and description in the medlib style. Use when opening a pull request, when asked to write or improve a PR description, or when a PR changed and its description must follow. The create-pr skill uses it for the body.
---

# Pull request descriptions

A reviewer decides from the description what to look at and how hard. A good one lets them review
in the right order, knowing what is risky and what was not checked.

## Title

Same rules as a commit subject (see the `commit-message` skill): English, imperative, at most 72
characters, no full stop, no prefix. With one commit, the title is usually its subject.

## Body

Fill in `.github/pull_request_template.md`. Write it in English, in plain prose and short lists.

### What

One or two sentences on the change as a user or developer sees it, then the parts a reviewer needs
to find their way: new modules, routes, screens, data or schema changes. Name files only when it
helps the reader find something.

### Why

The problem or request behind it, and the reason for this approach when there was a real choice.
Then the things a reviewer must know:

- **New dependencies**, and why each is needed (the repo asks for this).
- **Risk**: what could break, and whether it is easy to undo (a code revert) or not
  (a migration, deleted data, a sent message, a changed public API).
- **Follow-ups**: what is left for the next pull request, on purpose.
- **Steps for a person**: settings, secrets, migrations or deploys that someone has to do.

### Brain

The `Brain:` line links the `medlib-brain` pull request on the same branch name, or says
`no change:` and why (for example "formatting only"). Never leave it empty.

### How it was checked

Evidence, not intentions:

- [x] `pnpm check` passes, and the tests that cover this change, in a few words.
- The commands you ran and what they showed (`pnpm build:miniapp`, a local request and its
  result).
- For anything visible in the app: the screens you opened, in which theme and language. Add
  screenshots when you have them.
- **Not checked**: say plainly what you could not verify (a real Telegram client, phone width,
  remote database, production). Never tick a box you did not do.

End with the attribution line the session asks for.

## Style

- Lead with the reader's questions: what changed, is it safe, how do I know.
- Be specific: `32 new tests: Access token checks, 401/503/400/404, seed equals shipped files`
  beats `added tests`.
- No marketing words ("robust", "seamless", "comprehensive") and no filler.
- Keep it as short as the change allows. A two-line fix gets a two-line description.
- Never paste secrets, tokens, personal data or customer content.

## When the pull request changes

After new commits, reread the description and update what is no longer true (scope, checks,
risks). Edit it with `gh pr edit <number> --body-file <file>`.
