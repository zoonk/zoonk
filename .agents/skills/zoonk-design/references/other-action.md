# The other action

A screen on the way into a goal (onboarding, a course start, a shared plan, the placement, level and Focus tests, lesson 1's end) has one main action and at most one other action in its bottom bar: Skip, "Later, in Settings", "Play lesson 1", "Wait for lesson 1", "See plan", "Join waitlist", Subscribe beside "Make room".

- **On a phone** the main action is full width and last, nearest the thumb; the other action is quiet words (ghost, muted) on their own line above it, as far from the bar's top as from the main action. Never outlined, never side by side.
- **On a laptop** the two sit side by side, the quiet one first and the main one last.
- **Drawn by the piece, never by hand:** `OnboardingActions`, or `StackedActions` in a bar another host draws, with `OnboardingSecondaryButton` or `ONBOARDING_ACTION_LINK_CLASS.other` (web); `.quietAction()` under `barStacksSecondary` (iOS); `QuietAction` under `StackedTaskActions` (Android). `zoonk/quiet-other-action`, `apps/apple/scripts/quiet-other-action.test.mts` and Android's `LoudOtherAction` lint fail an outlined other action there.
- A question's own row ("I don't know yet" beside Check) is a task's bar, not this one: [tasks](tasks.md).
