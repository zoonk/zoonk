# The other action

A screen on the way into a goal (onboarding, a course start, a shared plan, the placement, level and Focus tests, lesson 1's end, the end of a lesson tried as a guest) has one main action and at most one other action in its bottom bar: Skip, "Later, in Settings", "Play lesson 1", "Wait for lesson 1", "See plan", "Log in" beside "Create a free account", Undo on a test's result, "Learn something else", Subscribe beside "Make room".

- **On a phone** the main action is full width and last, nearest the thumb; the other action is quiet words (ghost, muted) on their own line above it, as far from the bar's top as from the main action. Never outlined, never side by side.
- **On a laptop** the two sit side by side, the quiet one first and the main one last.
- **Drawn by the piece, never by hand:** the quiet action itself takes its own line on a narrow bar, so no screen stacks by hand: `OnboardingSecondaryButton` or `ONBOARDING_ACTION_LINK_CLASS.other` in `OnboardingActions` or another bar (web), `.quietAction()` (iOS), `QuietAction` (Android). `zoonk/quiet-other-action`, `apps/apple/scripts/quiet-other-action.test.mts` and Android's `LoudOtherAction` lint fail an outlined or secondary action in these bars, a helper's included. An outlined button that sits in the page, not the bar, says so: an `oxlint-disable-next-line` with its reason (web) or `@Suppress("LoudOtherAction")` (Android).
- A decision on a page of its own (joining a team, approving a change, letting a company's page or an AI tool see an account, the end of deleting an account) follows the same rule: Cancel or Done is the quiet one.
- A question's own row ("I don't know yet" beside Check) is a task's bar, not this one: [tasks](tasks.md).
