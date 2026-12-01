---
name: zoonk-issue-planning
description: Use only when the user explicitly asks to break work into GitHub issues, epics or dependencies.
---

# Issue planning

Break the requested work into outcomes that can each be built and reviewed on their own. Ordinary implementation, or recording one problem, needs no epic.

- Split at real feature, resource or integration boundaries, keeping what must ship together (types, migrations, tests) in one issue and core/app boundaries intact. Line count is a signal, never a quota.
- Tests and verification stay with the work they cover: no separate testing issues, unless the task is about a testing defect.
- A sub-epic only for a domain big enough to track on its own.
- A dependency only where one deliverable needs another or simultaneous changes would conflict, judged from the actual contracts, not "frontend waits for backend".
- Drafts use local ids or spec filenames (`api-search`, `02-course-search.md`), never `#123`, and keep the mapping to GitHub numbers once published.
- Issue bodies follow [zoonk-github-issues](../zoonk-github-issues/SKILL.md): the problem and the outcome, not estimates, temporary paths or a generic checklist.

A request to plan ends with a reviewable plan: each issue's outcome and its real dependencies, as a list or table. A request to also create the issues goes straight on to publishing them, with each dependency set as blocked by and each issue under its epic ([link related issues](../zoonk-github-issues/references/linking.md)). Don't assign owners, add time estimates or change product scope unless asked.
