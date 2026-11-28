---
name: commit
description: Commit changes in the medlib repo. Use when asked to commit, save or check in work. Runs the checks, puts the work on a branch, and writes the commit message in the repo's style.
---

# Commit

1. **Look at what changed.** Run `git status --short` and `git diff` (plus `git diff --staged`).
   Read the diff; do not commit changes you have not looked at.
2. **Leave `main`.** If the current branch is `main`, create a branch first:
   `git switch -c <type>/<short-name>` where type is `feat`, `fix`, `chore` or `docs`.
3. **Run the checks.** `pnpm check` must pass. If only formatting fails, run `pnpm format` and
   check again. Do not commit with failing checks unless the person says so, and then say it in
   the commit body.
4. **Split by topic.** One commit does one thing. If the diff mixes topics (for example a feature
   and a CI change), make separate commits.
5. **Stage by name.** `git add <paths>`, never `git add -A` or `git add .`. Leave out anything
   that is not part of the change.
6. **Never stage secrets.** No `.dev.vars`, `.env`, tokens or keys. If a diff contains something
   that looks like a real token, stop and tell the person.
7. **Write the message.**
   - Subject: English, imperative, at most 72 characters, capital first letter, no full stop.
     Example: `Add STEP 1 and STEP 2 mock exams`.
   - Body, when the reason is not obvious from the subject: what changed and why, wrapped at 72
     characters. No list of files.
8. **Commit** with `git commit`. If a hook blocks it, read what it says and fix a real problem.
   Do not use `--no-verify` or a bypass variable without asking the person first.
9. **Stop there.** Do not push; pushing belongs to the `create-pr` skill or to an explicit
   request. Report the branch name and the commit subject.
