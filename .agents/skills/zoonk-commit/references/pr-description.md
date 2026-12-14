# The PR description

A reviewer who hasn't seen the conversation reads the body, then the diff. So the body says what the diff can't show: the problem, how the change solves it and the proof that it does. Say each thing once, in the words a learner would use, and leave the rest to the diff. `pnpm pr:status` holds a body whose prose runs over 400 words (pictures, tables, code and comments left out), since a long body hides the line that matters.

```md
## Problem

The learner who hits it and what went wrong for them, in a sentence or two.

Fixes #123

## Change

How the change solves it, in a few sentences.

## Proof

What shows it works, on `main` and on this branch.

## Judgment calls

- **What you chose instead of asking:** why, in a line.

## Not in this change

- The part of the request this PR doesn't deliver, and what only the user can give to finish it.

Written by <model> in <harness>, reviewed by <model> in <harness>.
```

- **Problem:** the concrete case: who, where, what they saw or couldn't do, and the trigger when it isn't obvious. A PR that fixes an issue states the issue's case here ([naming the outcome](../../zoonk-address-issue/references/outcome.md)), one short case per issue when it fixes several, each with its `Fixes #<n>` line. A security fix describes the change neutrally, as hardening, and keeps the exposure in its private advisory ([security advisories](../../zoonk-github-issues/references/security-advisory.md)). A feature names what the learner couldn't do before. `pnpm pr:status` holds a PR until its body opens with this section, filled.
- **Change:** the mechanism and the one decision a reviewer needs to follow the diff, never a list of files, platforms or every string that changed. Name the piece the product already has for the same job, and whether you reused, extended or replaced it, or say none exists ([find the piece](../../zoonk-design/SKILL.md#find-the-piece-before-you-build-one)). When the approach isn't the one the issue suggested, say why in a sentence. When it changes stored data or a contract, say in a sentence what learners' existing data and older clients get. A PR that fixes several problems can pair each case with its change instead.
- **Proof:** the before and after, measured the same way on both sides ([show the change](#show-the-change)): pictures for what a learner sees, numbers for something faster or cheaper, never a test run. `pnpm pr:prove` runs both sides and writes the section to paste. Lead with the one line or number that shows the difference ("saved 1 time on `main`, 4 here"), on the problem's case. Leave out the checks you ran (CI shows them) and the tests you added or ran (the diff shows them); a fix with nothing to show leaves out the section.
- **Judgment calls:** each call you made instead of asking, and each departure from a rule (the rule, what shipped instead), one line each, so the user can keep or overrule it ([make the call](../../../../AGENTS.md#scope-and-completion), [when a rule looks wrong](../../../guides/exceptions.md)). A choice the code makes obvious, or one nobody would overrule, isn't one.
- **Marketing pages:** a `feat` PR that changes no marketing page says which pages it checked and why none changed ([the pages change with the product](../../zoonk-design/references/marketing-pages.md)).
- **Not in this change:** only a part of the request that [only the user can unblock](../../../../AGENTS.md#scope-and-completion). Leave out the section, like Judgment calls, when it has nothing in it.
- **The last line** names the model and harness that wrote the change and the ones that reviewed it ([cross-model review](../../../guides/cross-model-review.md)).

Leave out the story of how the change was made: conversation, review rounds, findings fixed or declined, lanes, agents and the commands you ran. They go in your handoff, except a step a rule asks for that you skipped, which is a judgment call. Rewrite the title and body around the final change when its scope moves.

For multiline bodies, use a structured tool argument or write the exact text to a temporary file and pass `gh ... --body-file <path>`.

## Show the change

A reviewer sees what the change did without running it, from evidence of both sides measured the same way: numbers for something faster or lighter, screenshots for anything a learner sees, a video for something that moves or takes several steps, a preview link for a blog post. `pnpm pr:prove` produces both sides from one command. The pictures go under **Proof**; each panel's summary says what changed on that screen, so the prose doesn't repeat it.

- [Show the change](show-the-change.md): what each kind of change shows, how to report numbers, and how few pictures make it clear.
- [Capturing screens](capture.md): `pnpm pr:prove` for both sides, `pnpm pr:capture` for one, steps for a screen behind taps, videos, and the native apps.
- [Reading the pictures](picture-read.md): an agent that built none of the screens reads the after pictures, and the PR deals with what it finds.

## New commits on an open PR

After pushing commits to a PR that already exists, read its live title and body and update them in the same step when the new commits change what a reviewer would read there: the behavior or scope, what must happen before merging, open decisions, or what a pictured screen looks like (retake that screen; anything else keeps its pictures). Edit the live text rather than an earlier copy, so others' edits survive. Keep the description about the PR as it now stands, not a log of commits. Leave it alone when a commit changes none of that, such as a typo or lint fix.
