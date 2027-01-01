# Social pictures

Every post is a tiny lesson. Someone scrolling gives it a second, so it shows one idea they get at once, in the App Store screenshots' style: a bold ground, big type, real pieces of the app tilted across it and a character who reacts. It shares the [store pictures'](../../zoonk-store-listing/references/pictures.md) renderer, so the two never drift apart.

## The look

1. **Two short lines, one idea.** A small surprise or a question somebody can answer, such as "Move a corner. Still 180°." or "What's hiding at number 3?". The second line takes the accent color. Name what the learner sees or does, never the feature.
2. **One real piece of the app doing it,** cropped to the part that matters and large: a keyboard, a chart with its answers, two chat bubbles. Its words stay above 28 px on the 1080 px picture, about 10 px in a feed. A second piece only answers the first, such as the options under a chart.
3. **One character, reacting to that piece:** Zu puzzled at two waves that cancel out, asleep on a day off, the Trickster behind a shield. A pose that would fit any post is the wrong pose, and a set where Zu always sits in the same corner becomes wallpaper.
4. **The ground says the topic:** blue for goals and exams, light for lessons and writing, mint for conversations and help, purple for play, peach for diagrams and mistakes. Neighbors in a carousel or a profile grid differ.
5. **No plan, price, account or count in the picture,** since [posts only say what lasts](voice.md#the-rules). Leave `plus: true` off a new scene; it's the store's note, not a post's.
6. **Loose tools fill the edges** only on the post that shows a goal becoming a plan. In the carousel each one crosses the gap between two slides, which asks for the swipe.

**The clip** is silent and tells the product in one breath: a goal typed, a lesson from that goal answered, the plan that follows, zoonk.com. The typing and the answers are the real screens, captured while they're used. Cards spring in and Zu hops: a post is a celebration, unlike the app's own quiet motion.

**Sizes:** 1080×1350 for Instagram and LinkedIn, 1600×900 for X and LinkedIn. The clip adds 1080×1920, its words inside a Reel's [safe box](../../zoonk-video/references/formats.md#vertical-for-reels-tiktok-and-shorts). The 4:5 reads larger in a feed, so use it where size matters most.

## Making one

1. **Add the post** to [scenes](../../../../scripts/marketing/social/scenes.mts): its words in English and Portuguese, its ground, and where things sit in both shapes. Each language's words are written for it, not translated.
2. **Add the piece** to [pieces](../../../../scripts/marketing/social/pieces.mts) when no post shows it yet: the studio view and the app's own `data-slot`s to crop to, never coordinates. A screen the studio lacks gets a demo there first.
3. **Render** with the studio running (`pnpm --filter studio studio`), into a folder outside the repository:

```sh
pnpm --filter studio social:posts --base http://127.0.0.1:5199 --out <folder>
```

Narrow a try with `--lang pt` or `--post lesson --post carousel`; `--post clip` renders only the clip. Pictures land in `<folder>/<en|pt>/<post>-<4x5|16x9>.png`, the slides as `carousel-<n>-4x5.png` and the clip as `goal-to-plan-<4x5|16x9|9x16>.mp4`.

## Checking

- Open every picture at full size and at 400 px wide, in both languages: no headline touching a card, no line of text sliced by an edge or another card, no half-hidden face, no English in a Portuguese picture outside an English lesson.
- Do the sum: an answer marked right is right, and the headline is true of what's drawn.
- Watch the clip once in each shape, then its frames across each change.
