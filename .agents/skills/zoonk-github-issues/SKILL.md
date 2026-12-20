---
name: zoonk-github-issues
description: Use when filing or updating a Zoonk GitHub issue (its type, priority, labels or links), including a find from another task or a security hole.
---

# GitHub issues

Record the user's problem and desired outcome in the requested repository. For the issue, edits and comments, [check what can go public](../../guides/public-github.md) before sending. A request to create or update an issue authorizes that action; a request to draft or plan does not authorize publication. Inspect the target issue before updating it and preserve unrelated content and metadata.

In the middle of a task, a find the task covers (its cause, fix, the scope the user asked for, or a step its outcome needs) is never filed: it's done in that task's PR ([scope](../../../AGENTS.md#scope-and-completion)). Only a find outside the task gets an issue.

Several agents file issues at the same time. When each files its own ticket for a sibling platform, a small nit in the same component, or a screen already slated for redesign, the board fills with duplicates and separate agents later ship competing PRs. Default to updating an existing open issue; file a new one only when none covers the problem, its shared cause or its screen's active redesign.

## Related issues

Before writing an issue, search open and closed issues across **every** platform and label — drop platform words (`web`, `iOS`, `Android`, `Apple`, `iPhone`) from at least one query so a sibling-platform ticket isn't missed. Search with:

- learner and engineer phrasings of the problem
- the screen, flow, component, eval suite or file path it touches
- the screen's label or name to catch any open redesign or sweep issue covering that surface

```sh
gh api -X GET search/issues -f q='repo:zoonk/zoonk is:issue <words>' \
  --jq '.items[] | "#\(.number) \(.state) \(.status.name // "") [\([.labels[].name] | join(","))]: \(.title)"'
```

Read the close matches and the issues they link to, then decide by whether a single PR should fix them together:

- **Update the existing open issue instead of filing a new one** when it describes:
  - the same problem (exact or subset), even in other words, from another screen or on a sibling platform
  - the same root cause, shared component, file, rule, eval suite or test suite, so fixing both in one PR avoids conflict or duplicate work (for example, two small layout faults in the same toolbar or two scorer bugs in the same eval suite)
  - visual or copy polish on a screen already covered by a broader open redesign issue
- **How to update it:**
  - If its status is **Backlog** or **Todo** (or unset): post a comment with only what's new (another platform, device, file path, repro or edge case), add any newly covered folder labels (`--add-label`), and raise its Priority if the new find increases severity ([metadata](references/metadata.md)).
  - If its status is **In progress** or **In review**: an agent is already on it and may miss a late comment. Do not silently edit its labels or widen its scope; comment with what's new and tell that agent if it runs on this machine, finding it the way [addressing an issue](../zoonk-address-issue/SKILL.md#3-make-sure-nobody-else-is-on-them) does. File a separate linked issue only if the active PR should not absorb the extra scope.
- **File a new issue** only when no open issue shares the fix, and [link related issues](references/linking.md). Group small finds that share a cause, component, screen or suite into one coherent, PR-sized issue — avoid both one-line micro-issues that split one component's fixes and multi-screen catch-all dumps that collide with dedicated issues.
- **Only a closed issue matches:** if it was fixed and the problem is back, file a new issue and mention the old one.

## Issue content

An ordinary issue usually needs only:

```markdown
## Problem

Describe the current experience, who it affects, and why it matters, with the case that shows it.

## Desired outcome

Describe what that person gets once it's fixed, in their terms: what they see, do or learn.
```

The desired outcome names no mechanism (a function, a check, a step, a setting), since whoever addresses the issue is asked to deliver it however works best. An approach you'd try goes under its own `## Ideas` heading, with what you checked about it and about the options you'd rule out, so whoever addresses the issue can check those claims instead of inheriting a decision.

For a bug someone hit using Zoonk's website or apps, follow [zoonk-bug-report](../zoonk-bug-report/SKILL.md) instead. For other bugs, add observed versus expected behavior and reproduction evidence when available. An idea or feature request from someone who can't write to zoonk/zoonk (`gh api repos/zoonk/zoonk --jq .permissions.push` doesn't print `true`) goes to Discussions, not issues, following [zoonk-feature-request](../zoonk-feature-request/SKILL.md). A security hole never goes in an issue: [file a private advisory](references/security-advisory.md). Dependency advisories from `pnpm audit` never get issues either — the weekly dependency update handles them. A motivating example may illustrate a broader problem; do not silently narrow the scope to that example.

Do not add architecture, file lists, scope/non-goals, implementation steps, acceptance checklists, tests, commands, or delivery phases by default. Include technical detail when the user asks for a specification or implementation task. Keep parent epics focused on the overall problem.

A thread started for a find outside someone's task confirms the find, and files it only when its checks don't settle the fix: follow [a find from another task](references/another-task.md).

## Type, priority, status, labels and links

Give every new issue one type, a priority in GitHub's Priority field, the Todo status and at least one label ([type, priority, status and labels](references/metadata.md)), and set every relationship that holds: blocked by (an upstream bug included), parent, duplicate ([link related issues](references/linking.md)). An issue you update gets any that's missing.

## Check again right before filing

Drafting and checking an issue takes a while, and another agent may file the same find, or a related one, in the meantime. Right before you create the issue, look again. GitHub's search can take a few minutes to include a new issue, so also list the newest open issues, which come straight from the repository:

```sh
gh api 'repos/zoonk/zoonk/issues?state=open&per_page=30' \
  --jq '.[] | select(.pull_request | not) | "#\(.number) \(.created_at) \(.status.name // ""): \(.title)"'
```

Run your searches again as well. Handle a new match as in [related issues](#related-issues): add to it, or put your finds together with it, instead of filing another issue.

## Publication and metadata

- Prefer a structured tool argument or `gh issue create --title "..." --body-file <path>` for multiline text. Verify the destination repository from current context or GitHub configuration.
- Use GitHub's native fields for the type, priority, status and relationships, rather than repeating them in the body.
- Verify issue numbers before cross-referencing them. Local spec numbers and filenames are not GitHub issue numbers; keep a mapping when publishing a breakdown.
- Make the issue self-contained. Temporary local paths are not usable context for a GitHub reader.
- Confirm the created or updated issue and return its link. If a create or a batch partly fails, report completed work and inspect live state before retrying, so a retry doesn't file a duplicate.

For an explicit request to split work into multiple issues, use [zoonk-issue-planning](../zoonk-issue-planning/SKILL.md). A single ordinary issue does not require it.
