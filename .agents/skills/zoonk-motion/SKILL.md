---
name: zoonk-motion
description: Use when adding, reviewing or removing an animation, a transition, a celebration, a sound or a haptic in a Zoonk interface.
---

# Zoonk motion

Motion is a budget. Zoonk stays calm and fast because almost nothing moves, and that is what lets the few earned moments feel special: motion on every interaction makes the app feel slower, while the right motion in the right spot makes it feel alive. The tokens, their meanings and every pattern moving live (with a reduced-motion switch) are at `/design/motion` in the playground (`apps/playground/src/design-system/motion.ts`); the values are in `packages/ui/src/styles/globals.css`.

## When

How much a thing moves depends on how often the learner meets it and on whether their own press asked for it.

- **Still.** Everyday screens. Nothing animates in: navigation, page loads, tabs, rows and typing show their new state at once, with no route transitions and no staggered lists. Nothing loops except a wait (a spinner, a skeleton, the saving shimmer) while it waits, and the home page's empty goal box typing example goals ([marketing pages](../zoonk-design/references/marketing-pages.md)).
- **Feedback.** The learner's action, as it happens, in 150 to 200 ms with no spring. A pick answers the touch (the press and the `select` sound). A check is feedback: the bar grows from the button and the answer takes its mark, with a small dip on a miss (the pick scales in place and its box never moves), never a shake that scolds. Whatever the keyboard does, and focus, changes at once.
- **A story's beat.** A task's end is a [story](../zoonk-design/references/study-loop.md#a-tasks-end-is-a-story). Each screen plays one beat when Continue opens it: the one object on its stage arrives (a number counts, a meter fills from where it was, a mark lands), and a character on the stage plays one act with its parts. Nothing else moves.
- **A peak.** The rare screens (a level, a milestone, a duel's end) add one burst and a whole-body act.
- **A character that is the screen's subject reacts to each thing that happens to it.** In a duel the Trickster plays one act per answer and one ending on his screen. He never loops and never moves as one block.

A beat is still within a second and a peak within 1.5 s; a character's act plays at its own length. Each plays once, right after the press that earned it, and never holds the next press. Repetition, inspection, a reload, a revisit and Back show the finished state. Building or changing a beat or a peak: read [celebrations](references/celebrations.md). A sound or a haptic: read [sound](references/sound.md).

## How

- **Tokens, never literal times or curves.** `duration-quick`, `-base`, `-pop`, `-settle`, `-fill`, `-burst`; `ease-out`, `ease-spring`; `animate-settle`, `-pop`, `-fill`, `-spark`; `press`; `CountUp` and `Burst` from `@zoonk/ui`. A script reads them with `readDuration` and `readEasing`, and a moment's beats come from `BEAT_MS` and `STAGGER_MS` (`@zoonk/ui/lib/motion`). Tailwind's plain transitions already take the quick time and the ease-out.
- **Never in the way.** Continue works from the first frame, nothing waits for an animation before acting or navigating, and leaving mid-moment just leaves. Use transitions for what the learner can toggle (they turn around mid-way) and keyframes only for a one-shot beat.
- **Reduced motion lives in the tokens.** Under `prefers-reduced-motion: reduce` a celebration's durations are 0 and its animations none, so it shows its end state from the first frame, and a press doesn't give way; fades and color changes keep their time. Build on the tokens and it's handled; lint refuses a motion off them that carries no reduced form. Motion is never the only cue: the words say the same.
- **Every phone.** Animate `scale`, `translate` and opacity only, which the compositor runs off the main thread; no `transition-all`, layout properties, blur, shadows or filters in motion; a dozen moving things at most; scripts write outside React's render (`CountUp` changes one attribute a frame).
- **Characters react or hold still.** The buddy and the Trickster act with their parts where something happened, never as one block. When one moves, read [characters](references/characters.md): how each acts, how an act is timed, where it reacts and where it holds still.
- **Check it by eye.** Replay it at 10% speed in DevTools' Animations panel, with reduced motion on (the page's switch, or the browser's emulation) and on a throttled CPU, and ask whether it still feels good the hundredth time. Slow the clock before the moment starts: changing the speed while its animations run freezes them at their first frame in the recording, not in the product. Unit-test real logic only; motion gets no E2E or component test ([testing](../zoonk-testing/SKILL.md)); see it in the [persona walk](../zoonk-persona-walkthrough/SKILL.md).

## What kinds

| Pattern                | Says                                | How                                                                                              | Where                                                                                                                             |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Press                  | "My press landed."                  | `press` gives way to `--press-scale` (0.97; a wide option 0.99)                                  | Buttons, answer options, choice rows                                                                                              |
| State change           | "This is what changed."             | `transition-colors` in the quick time                                                            | A pick, a check turning blue, a task's segment                                                                                    |
| The bar answering      | "My check landed, and how."         | The bar grows from the button in the base time, in the verdict's tint                            | Every question                                                                                                                    |
| A mark on the answer   | "This one, and that one was right." | `animate-draw` on the mark; `animate-dip` on a missed pick                                       | Options, tiles and boards after a check                                                                                           |
| Count-up               | "This much, adding up."             | `CountUp` in the fill's time, beside its meter                                                   | Done's Brain Power, a finished block's                                                                                            |
| Something earned lands | "Something new is mine."            | `animate-settle` from `--settle-from` (0.5)                                                      | A new level's badge, a mission's disc, a call's star, a stop's check                                                              |
| Meter filling          | "From where it was to here."        | `animate-fill`, `origin-left`, `--fill-from`, only from a start the moment knows                 | Done's answer marks, Energy's battery, a stage's lesson bar, a week's ring                                                        |
| A character's reaction | "Someone is glad with me."          | An act with its parts, once, on the screen's beat (`reaction`); its landing, still, on a revisit | Done, a whole onboarding mission, a milestone's screen; each answer of a duel, in the verdict, and its showdown; the buddy's chat |
| Burst                  | "This one is rare."                 | `Burst` in the moment's color, on its last beat                                                  | A peak: a level, a milestone, a duel won                                                                                          |

## Why

The guidelines, research and product decisions behind these rules are in [why Zoonk moves this way](references/why.md), for when one is questioned.
