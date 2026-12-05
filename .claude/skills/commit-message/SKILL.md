---
name: commit-message
description: Write or rewrite a git commit message in the medlib style. Use when writing a commit message, amending or rewording one, squashing commits, or when asked how to describe a change in a commit. The commit skill uses it for the message step.
---

# Commit messages

A commit message is read later by someone who asks "why is this line like this?" while looking at
`git blame` or `git log`. Write for that person, not for today's reviewer.

## Subject line

- English, imperative mood, as if finishing "If applied, this commit will …":
  `Add the content API`, not `Added …`, `Adds …` or `Adding …`.
- At most 72 characters (aim for about 50), capital first letter, no full stop.
- No type prefix (`feat:`, `fix(api):`) and no emoji: this repo's history does not use them.
- Name the change a user or developer would notice, not the files:
  `Open topics as a lesson before the test on the website`, not `Update Subjects.tsx and App.tsx`.
- One change per commit. If the subject needs "and" to join two unrelated things, split the
  commit.

## Body

Add a body when the subject does not explain itself. Separate it from the subject with one blank
line and wrap it at 72 characters.

- Say **what changed and why**: the problem, the reason for this approach, and what was ruled out
  when that is not obvious.
- Mention anything a reader might trip over: a behaviour change, a data or migration step, a
  setting a person must change, a test that changed on purpose.
- Do not list files or retell the diff line by line; the diff already shows that.
- Plain prose in short paragraphs. A short `-` list is fine for several separate points.
- Refer to issues or pull requests at the end: `Refs #12`, `Closes #12`.

## Trailers

End with the attribution trailer the session asks for (for example `Co-Authored-By: …`), after a
blank line. Never put secrets, tokens, personal data or customer content in a message: commits are
permanent and public to everyone with the repository.

## Examples

```
Add STEP 1 and STEP 2 mock exams
```

```
Move the study content types to the shared package

Subjects, topics, questions and exams are now defined in
packages/shared, so the content API and the study app use the same
shapes. The app's types module re-exports them, so its imports stay
the same.
```

## Checklist

1. Subject: imperative, ≤ 72 characters, no full stop, no prefix.
2. Body explains why, wrapped at 72, no file list.
3. One topic per commit.
4. Nothing secret or personal.
