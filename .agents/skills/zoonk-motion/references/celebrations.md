# Celebrations

What only a celebration does in motion: how loud it is, when it plays, and the order of its beats. How its screen is laid out, still, is in zoonk-design's [study loop](../../zoonk-design/references/study-loop.md#a-tasks-end-is-a-story).

## How loud

A celebration is louder as it's rarer (the ladder on `/design/motion`): Done counts its Brain Power up; a level lands its badge; today's missions and a milestone may burst once. A task's end is a story of screens, one fact each, in the order core gives. Each screen plays one beat when Continue opens it; a rare one adds a burst. No screen stacks two things that were earned, so a new result gets the motion by sending its beats through `Story`.

## Once, right after the action

This keeps the old rule (nothing animates in; motion shows what an action did) and opens one door: a celebration is what the learner's action earned, so it plays once, right after that action. A reload, a revisit or the way back shows its end state, still. `useCelebration` (`@zoonk/ui/hooks/use-celebration`) says when: false on a page the server drew and on a page the router kept and shows again on Back once it was seen (hiding it restarts its CSS animations); `CountUp` and `Burst` follow it on their own, and moving parts take their `animate-*` classes only while it's true. Where only the screen knows a celebration was already seen (a story's screen the learner goes back to, a result reopened from a link, the day's end opened again from Today), wrap it in `CelebrationScope play={…}`; a story's screen gets that as `arrives`.

## Beats

- **The spring lands objects; data never overshoots.** The spring (Apple's bouncy: bounce 0.3) is for something earned landing: a badge, a check, the art. A meter or a number stops at its value, and color and opacity never bounce.
- **One thing at a time, in reading order.** The number with its meter, then what it earned lands, then the buddy reacts; a burst goes with the last beat. Beats about 250 ms apart, things of one kind 100 ms apart (three at most), the last beat by 750 ms and everything still within 1.5 s. A character's act plays at its own length, and nothing waits for it.
