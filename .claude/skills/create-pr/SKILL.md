---
name: create-pr
description: Open a GitHub pull request for the current medlib branch. Use when asked to create, open or raise a PR, or to send work for review. Pushes the branch, fills in the pull request template and reports the checks.
---

# Create a pull request

`main` is protected, so every change reaches it through a pull request.

1. **Check the branch.** `git branch --show-current` must not be `main`. If there are uncommitted
   changes, commit them with the `commit` skill first.
2. **Look at what will be in it.** `git fetch origin` and then
   `git log --oneline origin/main..HEAD` and `git diff origin/main...HEAD --stat`. If the branch
   holds unrelated work, tell the person before going on.
3. **Run the checks.** `pnpm check` and, when `apps/miniapp` changed, `pnpm build:miniapp`.
4. **Push.** `git push -u origin HEAD`. Never force-push a branch somebody else works on.
5. **Look for an open pull request.** `gh pr view --json url,state`. If one is open for this
   branch, the push already updated it: report its URL and skip step 6.
6. **Create it.**
   - Title: same style as a commit subject (English, imperative, at most 72 characters).
   - Body: fill in `.github/pull_request_template.md` — what, why, how it was checked. Say plainly
     what was not checked. For a change you can see in the app, name the screens you looked at.
   - `gh pr create --base main --title "<title>" --body-file <file>`
7. **Watch the checks.** `gh pr checks --watch`. If a check fails, read the log with
   `gh run view --log-failed`, fix the cause, commit and push again.
8. **Report** the pull request URL and the state of the checks. Do not merge and do not approve;
   a person does that.
