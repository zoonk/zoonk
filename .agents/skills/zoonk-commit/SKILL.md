---
name: zoonk-commit
description: Use when writing a Zoonk commit message, or a pull request's title and description and the before-and-after numbers, screenshots and videos it shows.
---

# Commit and PR wording

Commit each change's own files as it lands, staging only that change's paths: a tree can hold other agents' work, so `git add -A`, `git add .` and `git commit -a` sweep in what isn't yours. Check the path list and diff for secrets, `.env*`, keys, logs and scratch files. Never amend or force-push, since other agents and the user may have pulled the branch, and never skip hooks with `--no-verify`. A command guard blocks these and says why. Push when you open or update the task's pull request ([zoonk-pull-request](../zoonk-pull-request/SKILL.md)), and otherwise only when asked.

Before each commit, run the change's checks ([checks for a change](../../guides/checks.md)). Report them and their results in your handoff.

Use `type(scope): short message` for both commit messages and PR titles. Keep the entire title lowercase, imperative, under 72 characters, and without a final period. Commit and merge messages describe the change for someone who never saw how it was made, never the process that produced it (agent names or task codes).

| Type       | Use                                                  |
| ---------- | ---------------------------------------------------- |
| `feat`     | New behavior                                         |
| `fix`      | Bug fix                                              |
| `refactor` | Restructuring without a behavior change              |
| `test`     | Tests or test setup only                             |
| `chore`    | Maintenance, dependencies, configuration, or tooling |

Pick the type from what the commit changes. A commit that touches only tests or their setup (fixtures, mocks, helpers, test config) is `test`, even when it repairs a failing or flaky test; a product fix that adds its regression test stays `fix`.

## Agent attribution

Every commit an agent writes ends, after a blank line, with a `Co-Authored-By` trailer naming the model that wrote it and its provider's address. For example, from Claude Code, Codex or Antigravity:

```text
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Co-Authored-By: GPT-6.1-Sol <noreply@openai.com>
Co-Authored-By: Gemini Neon <antigravity@google.com>
```

Use the model you are running as, from your system prompt or session settings, not the harness (`Codex`, `Claude Code`) and without suffixes such as `(1M context)`. The address is `noreply@anthropic.com` for Claude models, `noreply@openai.com` for OpenAI models and `antigravity@google.com` for Gemini models (not `noreply@google.com`, which GitHub credits to no one). Leave the Git author as configured.

## Scope

Every header has a scope, however many workspaces the change spans. A PR title is the squash commit's header on `main`, so the PR Title check and `pnpm pr:status` refuse one without a scope and say what to write.

Use the owning app or package name: `main` for `apps/main`, `player` for `packages/player`. When several workspaces change, the scope is the one that decides the behavior: the shared package that holds its rule (`core`, `ai`, `learn`, `player`…). Without one, it's `main` when web changes too, since web is the reference, and otherwise the app with the most of the change, such as `apple` for a fix to Apple and Android. Supporting changes in other workspaces don't move it.

Use an inferred scope only when no app or package owns the work: `agents` for agent instructions and skills, `ci` for workflows, `deps` for repository-wide dependency maintenance, `tooling` for repository scripts and root configuration, and `repo` for a sweep across workspaces that none owns, such as a test prune, or for the root README and CONTRIBUTING. Don't invent thematic scopes such as `auth`, `plans` or `diagrams`.

Examples:

```text
fix(player): preserve progress when retrying a lesson
feat(main): add course search
refactor(core): centralize course visibility rules
test(api): stabilize the sign-in e2e
feat(core): plan lessons for learners who work in their goal's field
chore(agents): simplify repository instructions
```

## Pull requests

A PR's title follows the rules above. Its body, the before and after it shows, and its updates after new commits are in [the PR description](references/pr-description.md).
