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
6. **Create it.** Write the title and body with the `pr-description` skill (it fills in
   `.github/pull_request_template.md`), save the body to a file outside the repo, then run
   `gh pr create --base main --title "<title>" --body-file <file>`.
7. **Open the brain pull request.** Skip only when the change has nothing to record (see
   "Product brain" in `AGENTS.md`); then the body says `Brain: no change` and why.
   1. In `../medlib-brain` (clone `snpkhy/medlib-brain` there if it is missing):
      `git switch main && git pull`, then `git switch -c <same branch name as here>`.
   2. Update the pages with its `brain-capture` skill, run `node scripts/lint.mjs`, and commit.
   3. `git push -u origin HEAD`, then `gh pr create --repo snpkhy/medlib-brain --base main` with a
      body that starts with `medlib PR: <url from step 5 or 6>` and says which pages changed.
   4. Put the brain pull request's URL on the `Brain:` line of this pull request
      (`gh pr edit --body-file <file>`).
   If the brain branch already has an open pull request, push to it instead of opening another.
8. **Watch the checks.** `gh pr checks --watch`. If a check fails, read the log with
   `gh run view --log-failed`, fix the cause, commit and push again.
9. **Report** both pull request URLs and the state of the checks. Do not merge and do not approve;
   a person does that.
