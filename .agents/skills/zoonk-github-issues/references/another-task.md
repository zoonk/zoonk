# A find from another task

A thread started for a find outside someone's task ([scope](../../../../AGENTS.md#scope-and-completion)) confirms it first: reproduce a bug, check a suspected one, or work out what the improvement is and why it matters. Ask whether it is a symptom of a design that should change ([question it](../../zoonk-address-issue/SKILL.md#5-question-them)). Pre-existing `pnpm audit` advisories and finds that don't hold up get nothing: the weekly dependency update handles `pnpm audit` advisories, so say why and stop. A security hole gets a [private advisory](security-advisory.md).

Then what confirming it already settled decides what the thread delivers:

- **A pull request** when its checks settle the fix: the cause is found, the measurement or eval that decides it has run, and the fix follows from them. An issue would make another agent pay for the same checks again. Fix it as [addressing an issue](../../zoonk-address-issue/SKILL.md) does, together with any open issue that covers it. Another agent's brief that says to file doesn't change this; the user's own request does.
- **An issue** when the fix needs what the thread can't settle: a product decision only the owner makes, a [design debate](../../../guides/design-debate.md) for a new feature or a structural change, or an upstream bug. Follow [related issues](../SKILL.md#related-issues): update an open issue that covers the problem, its component, its cause or an active redesign of that screen, and file a new one only when none does.
- **A comment on an open PR** that is changing the same code, with what you measured and found, instead of a second PR that would conflict with it.

When the user then asks the thread to fix a find it filed, the thread is a task like any other, and what it finds inside that task goes in its PR, unfiled.
