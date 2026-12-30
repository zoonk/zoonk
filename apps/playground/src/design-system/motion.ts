/**
 * The values live in `packages/ui/src/styles/theme.css`, scripts read them through
 * `@zoonk/ui/lib/motion`, and `/design/motion` plays every pattern. How to apply them: the
 * `zoonk-motion` skill.
 */

export type MotionTier = { id: string; rules: readonly string[]; summary: string; title: string };

export const MOTION_TIERS: readonly MotionTier[] = [
  {
    id: "still",
    rules: [
      "Navigation, page loads, tabs, list rows, typing and everyday taps: the new state is simply there.",
      "Content never animates in on its own: an entrance makes a page feel slow and says nothing.",
      "Nothing loops, except a wait (a spinner, a skeleton, the saving shimmer) while it waits.",
    ],
    summary: "Everyday screens, which the learner sees many times a day.",
    title: "Still",
  },
  {
    id: "feedback",
    rules: [
      "It shows what the learner's own action did, as they do it: a press, a pick, a disclosure or an overlay opening from its trigger, the lesson's screen turning.",
      "A check is feedback: the bar grows from the button, the answer takes its mark and a missed pick dips in place. Nothing above the bar moves, and nothing shakes.",
      "Quick (150ms) or base (200ms) on the ease-out: no spring, no overshoot, nothing to wait for.",
      "Whatever the keyboard does, and focus, changes at once.",
    ],
    summary: "Motion that answers an action, the moment it happens.",
    title: "Feedback",
  },
  {
    id: "beat",
    rules: [
      "A task's end is a story, and each screen plays one beat when Continue opens it: its one object arrives (a number counts, a meter fills from where it was, a mark lands) and a character on the stage plays one act with its parts (`/design/characters`). Nothing else moves.",
      "Once, with its sound and haptic: Back, a reload, a revisit and another device show the end state, still and silent.",
      "Still within a second, and never in the learner's way: Continue works from the first frame.",
    ],
    summary: "One screen of the story a finished task tells.",
    title: "A story's beat",
  },
  {
    id: "peak",
    rules: [
      "A beat with one burst and a whole-body act, still within 1.5s.",
      "Louder as it's rarer: a solid fill or a tint whose color is the reward, never a new color and never two bursts.",
      "In a duel the Trickster is the screen's subject, so he plays one act per answer until one decides the duel, then one ending on his own screen. He never loops.",
    ],
    summary: "The rare screens: a level, a milestone, a duel's end.",
    title: "A peak",
  },
];

export type MotionToken = {
  cssVariable: string;
  name: string;
  reduced: string;
  use: string;
  utility: string;
};

export const MOTION_DURATIONS: readonly MotionToken[] = [
  {
    cssVariable: "--transition-duration-quick",
    name: "Quick",
    reduced: "Kept: a fade or a color change isn't movement.",
    use: "A state change, a color, a press; an overlay closing. Every Tailwind transition's default.",
    utility: "duration-quick",
  },
  {
    cssVariable: "--transition-duration-base",
    name: "Base",
    reduced: "Kept as a fade; the slide and the zoom drop.",
    use: "An overlay opening, a disclosure, the lesson's screen turn.",
    utility: "duration-base",
  },
  {
    cssVariable: "--transition-duration-pop",
    name: "Pop",
    reduced: "0: no swell.",
    use: "Something already there swells once (`animate-pop`).",
    utility: "duration-pop",
  },
  {
    cssVariable: "--transition-duration-settle",
    name: "Settle",
    reduced: "0: in place from the first frame.",
    use: "Something earned lands on the spring (`animate-settle`).",
    utility: "duration-settle",
  },
  {
    cssVariable: "--transition-duration-fill",
    name: "Fill",
    reduced: "0: the meter full and the number final from the first frame.",
    use: "A meter filling (`animate-fill`) and a number counting up (`CountUp`) to what was reached, together.",
    utility: "duration-fill",
  },
  {
    cssVariable: "--transition-duration-burst",
    name: "Burst",
    reduced: "0: no sparks.",
    use: "A burst's sparks (`Burst`), out and gone.",
    utility: "duration-burst",
  },
  {
    cssVariable: "--transition-duration-frame",
    name: "Frame",
    reduced: "0: an act draws its expression at once, and nothing moves.",
    use: "One frame of a character's act, 24 a second: acts are timed in frames, as animators time them (a blink is 6).",
    utility: "duration-frame",
  },
];

export const MOTION_EASINGS: readonly MotionToken[] = [
  {
    cssVariable: "--ease-out",
    name: "Ease-out",
    reduced: "Unchanged.",
    use: "Everything that enters, responds, fills or counts: fast out of the gate, a gentle landing. Every Tailwind transition's default.",
    utility: "ease-out",
  },
  {
    cssVariable: "--ease-spring",
    name: "Spring",
    reduced: "Its animations are gone.",
    use: "Apple's bouncy spring (`Spring(duration: 0.5, bounce: 0.3)`), for something earned landing. Never data, color or opacity.",
    utility: "ease-spring",
  },
  {
    cssVariable: "--ease-accelerate",
    name: "Accelerate",
    reduced: "Its acts don't move.",
    use: "A character moving into a pose, speeding up: the dip before a cheer, a lid closing.",
    utility: "ease-accelerate",
  },
  {
    cssVariable: "--ease-swing",
    name: "Swing",
    reduced: "Its acts don't move.",
    use: "Slow out of one pose and into the next: a head turning, weight shifting, a slump.",
    utility: "ease-swing",
  },
  {
    cssVariable: "--ease-follow",
    name: "Follow",
    reduced: "Its acts don't move.",
    use: "A character's loose part (an antenna, a tail, a crown) lagging and swinging past its stop before it settles. Never a whole character, never data.",
    utility: "ease-follow",
  },
];

export type MotionPattern = {
  communicates: string;
  how: string;
  id: string;
  reduced: string;
  tier: MotionTier["id"];
  title: string;
  where: string;
};

export const MOTION_PATTERNS: readonly MotionPattern[] = [
  {
    communicates: "My press landed.",
    how: "`press`: it gives way to `--press-scale` (0.97; a wide option sets 0.99) while held and its colors change, in the quick time. `Button` already presses.",
    id: "press",
    reduced: "No give; the colors still change.",
    tier: "feedback",
    title: "Press",
    where: "Buttons, answer options, choice rows.",
  },
  {
    communicates: "What my action changed, and where.",
    how: "`transition-colors` (or the one property that changes), in the quick time on the ease-out, Tailwind's defaults.",
    id: "state",
    reduced: "Kept: a color change isn't movement.",
    tier: "feedback",
    title: "State change",
    where: "A pick's tint, a check turning blue, a task's segment filling, a toggle.",
  },
  {
    communicates: "My check is done, and here is the verdict.",
    how: "`BottomBar`'s `arrives`: the bar's band opens from nothing in the base time on the ease-out, in the layout, so the screen above gets shorter and the buttons never move. Its tint changes with it.",
    id: "rise",
    reduced: "There at once; the tint keeps its time.",
    tier: "feedback",
    title: "The bar's rise",
    where:
      "The verdict after Check, once, for the press that earned it. Going back to a checked question shows it still.",
  },
  {
    communicates: "Which of my answers was right, on the answer itself.",
    how: "Inside a container marked `data-arrives` (`AnswerOptionGroup`'s `arrives`): a verdict's mark draws its strokes in (`animate-draw`) and a wrong answer dips to 0.98 and back (`animate-dip`), in the base time. Never a shake.",
    id: "mark",
    reduced: "The marks are there at once and nothing dips.",
    tier: "feedback",
    title: "An answer takes its mark",
    where: "An option, a chip or a row the learner answered with, as its check lands.",
  },
  {
    communicates: "How much I reached, adding up.",
    how: "`CountUp`, in the fill's time on the ease-out, beside its meter filling; the value is on the page from the first frame, so nothing reflows.",
    id: "count",
    reduced: "The final number from the first frame.",
    tier: "beat",
    title: "A number counting up",
    where: "Done's Brain Power, a result's readout or tile, a finished set's Brain Power.",
  },
  {
    communicates: "Something new is mine.",
    how: "`animate-settle`: it grows in from `--settle-from` (0.5) and lands on the spring.",
    id: "settle",
    reduced: "In place from the first frame.",
    tier: "beat",
    title: "Something earned lands",
    where:
      "A new level, a mission's mark, a call's star, a stop's check, the certificate. Never a character.",
  },
  {
    communicates: "How far it moved, from where it was.",
    how: "`animate-fill` with `origin-left` and `--fill-from` (where it was, as a share of its own length), in step with its number. Never past its value.",
    id: "fill",
    reduced: "Full from the first frame.",
    tier: "beat",
    title: "A meter filling",
    where:
      "Done's answer marks, Energy's battery, the set's line of stops, the missions' track: only where the moment knows where it was, never from a guessed start.",
  },
  {
    communicates: "I moved on, from there to here.",
    how: "`animate-travel` from `--travel-x`: the road moves one place back under the buddy while its hop has it off the ground, so the buddy leaves and lands with its own parts. The number under it counts from where it lands.",
    id: "travel",
    reduced: "The buddy stands on its new place from the first frame.",
    tier: "beat",
    title: "The road moving on",
    where: "The end of a stage, on the road, once.",
  },
  {
    communicates: "This one is rare.",
    how: "`Burst`: eight sparks out of one point and gone, in the moment's own color, on its last beat.",
    id: "burst",
    reduced: "None.",
    tier: "peak",
    title: "A burst, for the rarest moments",
    where:
      "A peak: a level, a new belt, the buddy's next stage, a duel won. Never two on one screen.",
  },
];

export type CelebrationStep = { how: string; moment: string; often: string };

export const CELEBRATION_LADDER: readonly CelebrationStep[] = [
  {
    how: "Done: its Brain Power counts up as the answers' marks fill, and the buddy plays one act. A lesson that moves its stage on fills the stage's bar instead. A result with a page of its own counts its Brain Power the same way.",
    moment: "A task's end: a lesson, a block, a practice, a drill, a call, a test",
    often: "Several a day",
  },
  {
    how: "Its own screen of the story: the mission's mark lands among the day's. Asked of the buddy in the chat, its part of the track fills there.",
    moment: "A mission done",
    often: "Up to three a day",
  },
  {
    how: "The week's rings, with today's check landing in the large one.",
    moment: "The day's first finished activity",
    often: "Once a day",
  },
  {
    how: "The set's stops as a line: the last one's check lands, the path runs on to the next set and the Brain Power counts up.",
    moment: "A finished set",
    often: "Once a day or so",
  },
  {
    how: "Each on its own screen: the level lands on its stage with one burst; Energy's battery fills from where it was.",
    moment: "A level or a tenth of Energy reached",
    often: "A few a week",
  },
  {
    how: "The showdown: his shield breaks and he acts out his defeat as the prize counts up. What the fight earned follows, one screen each.",
    moment: "A duel won",
    often: "A few a month",
  },
  {
    how: "The buddy cheers on its stage in its new look as one burst flies from behind it; new glasses get no burst (violet is Brain Power's), and the buddy shows them off, proud.",
    moment: "A milestone's screen: a new belt, the buddy's next stage, new glasses",
    often: "Weeks apart",
  },
];

export const CHOREOGRAPHY_RULES: readonly string[] = [
  "One thing moves at a time, in the order the learner reads: the number with its meter, then what it earned lands, and the character reacts to it; a burst goes with the last beat.",
  "Each beat starts as the one before lands, about 250ms apart; things of one kind follow each other 100ms apart, three at most.",
  "The last beat starts by 750ms. A story's screen is still within a second and a peak within 1.5s; a character's act plays at its own length, and nothing waits for it.",
  "Nothing waits for an animation: Continue works from the first frame, and leaving mid-moment just leaves.",
];

export const NEVER_RULES: readonly string[] = [
  "Move a character as one block (a hop, a pop, a landing, a tip): it acts with its parts, or holds still.",
  "Animate navigation or page loads: no route transitions, nothing fading or sliding in.",
  "Animate list rows or grids in, or stagger them.",
  "Loop anything on an everyday screen, except a wait while it waits.",
  "Let data overshoot: a meter or a number stops at its value, and color and opacity never bounce.",
  "Animate layout (`width`, `height`, `top`, `margin`) or write `transition-all`: `scale`, `translate` and opacity only.",
  "Blur, shadows or filters in motion.",
];

export const PERFORMANCE_RULES: readonly string[] = [
  "The compositor runs `scale`, `translate` and opacity on its own thread, so a busy page or a slow phone doesn't stutter them.",
  "A dozen moving things at most, a burst's sparks included.",
  "CSS first; a script reads the tokens (`readDuration`, `readEasing`) and writes outside React's render, as `CountUp` changes one attribute a frame.",
  "Reduced motion lives in the tokens: a celebration's durations and animations are 0 and none under `prefers-reduced-motion: reduce`, so anything built on them is calm with no extra code.",
];
