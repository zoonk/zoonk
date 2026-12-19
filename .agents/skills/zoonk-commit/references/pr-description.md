# The PR description

Use only [public evidence](../../../guides/public-github.md) throughout, including the opening and all comparisons. Write for someone who hasn't seen the issue, conversation or diff. Read just the opening, stopping before the proof. Can they explain in plain words what went wrong, what changes and why this choice makes sense? If they have to decode a name, read a table or hunt for the reason under **Judgment calls**, move the deciding fact next to the choice.

- **Problem:** open with `## Problem` and the concrete case in a sentence or two. Who was trying to do what, and what happened? For a feature, say what they couldn't do before. Give each issue [its own case](../../zoonk-address-issue/references/outcome.md) and `Fixes #<n>` line. Describe security fixes neutrally as hardening and keep the exposure in the [private advisory](../../zoonk-github-issues/references/security-advisory.md).
- **Change:** explain how the fix works. For each choice a reader might question, even something you kept, give the concrete reason right there. Use the shortest comparison that explains it. What failed, how often, and how did the other option do? When a trade-off matters, put the gain beside the cost. Say how much changed for whom and why it's worth it. Keep separate measurements separate. Don't claim an outcome you didn't observe. Leave the full comparison to **Proof**. A simple correction can explain itself.

> If the connection drops after we save an answer, the phone sends it again. Disabling the button won't stop that retry, so the server now counts the answer only once.

Pair each problem with its change when that reads better. Name the [existing piece](../../zoonk-design/SKILL.md#find-the-piece-before-you-build-one) you reused, extended or replaced, or say if none exists. Explain any departure from the issue's suggestion. For changes to stored data or a contract, say what happens to existing data and older clients.

- **Proof:** keep the supporting [before and after](#show-the-change) here, including the full comparison or pictures. Show the result on the problem's case. Leave out test runs, checks and lists of edits. Omit this section when there's nothing to show.
- **Judgment calls:** list only [choices the user might overrule](../../../../AGENTS.md#scope-and-completion) and [departures from a rule](../../../guides/exceptions.md) (the rule and what shipped instead), one line each. Don't repeat the explanation.
- **Marketing pages:** a `feat` PR that changes no marketing page says which pages it checked and why none changed ([the pages change with the product](../../zoonk-design/references/marketing-pages.md)).
- **Not in this change:** for work [only the user can unblock](../../../../AGENTS.md#scope-and-completion), say what's missing and what you need from them to finish it. Omit empty sections.
- **The last line** names the author and [reviewer](../../../guides/cross-model-review.md) as `Written by <model> in <harness>, reviewed by <model> in <harness>.`

`pnpm pr:status` requires a filled opening `## Problem` and at most 400 words of prose (pictures, tables, code and comments excluded). Leave out the story of how the change was made: conversation, review rounds, findings fixed or declined, lanes, agents and the commands you ran. They go in your handoff, except a step a rule asks for that you skipped, which is a judgment call. Rewrite the title and body around the final change when its scope moves.

For multiline bodies, use a structured tool argument or write the exact text to a temporary file and pass `gh ... --body-file <path>`.

## Show the change

A reviewer sees what the change did without running it, from evidence of both sides measured the same way: numbers for something faster or lighter, screenshots for anything a learner sees, a video for something that moves or takes several steps, a preview link for a blog post. `pnpm pr:prove` produces both sides from one command. The pictures go under **Proof**; each panel's summary says what changed on that screen, so the prose doesn't repeat it.

- [Show the change](show-the-change.md): what each kind of change shows, how to report numbers, and how few pictures make it clear.
- [Capturing screens](capture.md): `pnpm pr:prove` for both sides, `pnpm pr:capture` for one, steps for a screen behind taps, videos, and the native apps.
- [Reading the pictures](picture-read.md): an agent that built none of the screens reads the after pictures, and the PR deals with what it finds.

## New commits on an open PR

After pushing commits to a PR that already exists, read its live title and body and update them in the same step when the new commits change what a reviewer would read there: the behavior or scope, why you chose it, what must happen before merging, open decisions, or what a pictured screen looks like (retake that screen; anything else keeps its pictures). Edit the live text rather than an earlier copy, so others' edits survive. Keep the description about the PR as it now stands, not a log of commits. Leave it alone when a commit changes none of that, such as a typo or lint fix.
