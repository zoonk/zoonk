import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { type BuddyActName } from "@zoonk/ui/components/buddy-actor";
import { type TricksterExpression } from "@zoonk/ui/components/trickster";
import { type TricksterActName } from "@zoonk/ui/components/trickster-actor";
import { type BuddyGlasses, type BuddyKind } from "@zoonk/utils/buddy";

/**
 * The rig and acts live in `@zoonk/ui` (`BuddyActor`, `TricksterActor`), their tokens in
 * `packages/ui/src/styles/globals.css`, and `/design/characters` plays every act. How to apply them:
 * the `zoonk-motion` skill.
 */

export const BUDDY_KINDS: readonly { kind: BuddyKind; name: string }[] = [
  { kind: "zu", name: "Zu" },
  { kind: "beep", name: "Beep" },
  { kind: "noodle", name: "Noodle" },
  { kind: "otto", name: "Otto" },
];

export const BUDDY_GLASSES: readonly { label: string; value: BuddyGlasses }[] = [
  { label: "Round", value: "round" },
  { label: "Star", value: "star" },
  { label: "Aviator", value: "aviator" },
  { label: "Cat-eye", value: "catEye" },
  { label: "Retro", value: "retro" },
  { label: "Monocle", value: "monocle" },
  { label: "Diamond", value: "diamond" },
  { label: "Heart", value: "heart" },
  { label: "Shutter", value: "shutter" },
  { label: "Half-moon", value: "halfMoon" },
  { label: "Goggles", value: "goggles" },
  { label: "Hexagon", value: "hexagon" },
  { label: "Flip-up", value: "flipUp" },
];

export const CHARACTER_RULES: readonly string[] = [
  "A character never moves as a single unit: no hop, pop, landing, tip, slide or fade of the whole buddy or the whole Trickster, its face in the navigation included. Inside an act its body may squash, stretch, lean on its feet or leave the ground, as long as it reads natural, while its face and loose parts do their own thing.",
  "It acts with its parts, eyes first: the eyes lead (a blink, a glance), the brows and mouth follow, then the head and the arms, and the loose parts (each kind's own: Zu's and Beep's antennae, Noodle's folds, Otto's lower tentacles, the Trickster's tail and crown) last, swinging past their stop. Every buddy plays every act with its own parts.",
  "An expression swaps the whole face, as a 2D animator replaces a drawing, while the eyes are shut or a part is squashed, so the change reads as one motion. The arms never mirror each other: one starts a frame later and goes less far.",
  "It reacts where it appears because something happened (the learner's work earned something, a fight was decided, its answer came in): its act plays once, on the moment's beat (`reaction`, as `useCelebration` says). In the big celebrations its whole body reacts. A reload, a revisit or the way back draws the act's landing still, so the server draws the final pose and nothing flashes.",
  "It holds still where it only illustrates a screen or is small: the sidebar and the tab bar, Today and its missions card, list rows and marks, pickers, empty states.",
  "It's never in the way: Continue works from an act's first frame, and a press, ⏎ or Esc lands an act under way at once.",
  "What moves around it keeps moving: the number counting up, the check and the badge landing, the meter filling, the burst.",
  "With reduced motion an act draws its expression at once (the face, and the Trickster's pose), and nothing moves.",
];

export const CHARACTER_SIZE_RULES: readonly string[] = [
  'A character is never cut by its own picture. Under about 64px it is drawn as its face (`view="face"`), above that as its whole body (`view="body"`): no crop and no negative margin.',
  "Each view's picture holds everything that view draws, in every expression, stage and Energy, so a change of state moves nothing.",
  "The learner's own buddy is `BuddyArt` wherever it shows. Another buddy (a picker's options) is `Buddy` with the same `view`, and the Trickster is `Trickster` with the same two views.",
  "A face is square. A body is 6 wide by 7 tall, so give it a height.",
  'A body that stands alone and has to sit in the middle of its place (an empty state, the stage of a story) is drawn in its own outline (`fit="ink"`) at the same scale: it takes its size from `--buddy-height`, the height its 6 by 7 box would have.',
];

export type CharacterSize = { className: string; size: string; view: "body" | "face" };

export const CHARACTER_SIZES: readonly CharacterSize[] = [
  { className: "size-4", size: "16px", view: "face" },
  { className: "size-6", size: "24px", view: "face" },
  { className: "size-8", size: "32px", view: "face" },
  { className: "size-12", size: "48px", view: "face" },
  { className: "h-23", size: "92px tall", view: "body" },
  { className: "h-35", size: "140px tall", view: "body" },
];

export type CharacterMoment = { act: string; beat: string; character: string; moment: string };

export const CHARACTER_MOMENTS: readonly CharacterMoment[] = [
  {
    act: "Cheer",
    beat: "As Done opens. A lesson that moves its stage on fills the stage's bar instead, unless the learner tested out of it",
    character: "The buddy, large on its stage",
    moment: "A task's Done, whatever the score",
  },
  {
    act: "Cheer",
    beat: "As the screen opens",
    character: "The buddy, large on its stage",
    moment: "A stage finished by a lesson, a practice or a call",
  },
  {
    act: "Cheer",
    beat: "A beat in, on the mission's own screen. A daily mission, or one finished in the chat, has no reaction",
    character: "The buddy, large inside the mission's closed ring",
    moment: "A whole onboarding mission done",
  },
  {
    act: "Cheer",
    beat: "A beat in, as the burst flies from behind it",
    character: "The buddy, large on its stage",
    moment: "A new belt, the buddy's next stage",
  },
  {
    act: "Proud",
    beat: "A beat after the learner puts them on. Until then the glasses show alone",
    character: "The buddy, large on its stage",
    moment: "New glasses",
  },
  {
    act: "Hop",
    beat: "As the screen opens. The road moves one place back under it while it's off the ground",
    character: "The buddy, on the road",
    moment: "The end of a stage",
  },
  {
    act: "Glance, then Smile",
    beat: "As the learner sends a message; as its answer comes in",
    character: "The buddy's face on its tab, while it's awake",
    moment: "The buddy's chat",
  },
  {
    act: "Glance",
    beat: "As the buddy offers another explanation",
    character: "The buddy's face on the Ask button",
    moment: "Two misses on the same idea in a lesson",
  },
  {
    act: "Back to sly",
    beat: "As it opens: he blinks and his shield springs out. Once the challenge is won he's drawn beaten, still",
    character: "The Trickster behind his shield",
    moment: "A challenge's intro",
  },
  {
    act: "Flinch",
    beat: "As the verdict comes in and his shield cracks, unless the answer decides the duel",
    character:
      "The Trickster, beside the question where the side panel shows, in the verdict elsewhere",
    moment: "A duel's right answer",
  },
  {
    act: "Smug",
    beat: "As the verdict comes in and his shield holds, unless the answer decides the duel",
    character:
      "The Trickster, beside the question where the side panel shows, in the verdict elsewhere",
    moment: "A duel's miss",
  },
  {
    act: "Defeated",
    beat: "As the showdown opens and his shield breaks in two",
    character: "The Trickster, large on his own screen",
    moment: "A challenge won",
  },
  {
    act: "Cheer",
    beat: "Two beats in, after his shield breaks. A win that finishes a stage shows him alone",
    character: "The buddy beside him",
    moment: "A challenge won",
  },
  {
    act: "Triumph",
    beat: "As the showdown opens and his shield holds",
    character: "The Trickster, large on his own screen",
    moment: "A challenge lost",
  },
];

export type CharacterPart = { moves: string; parts: string };

export const CHARACTER_PARTS: readonly CharacterPart[] = [
  {
    moves:
      "Shut to a sliver for a blink or a squint, or widen; `lid-left` and `lid-right` are the line a shut eye shows.",
    parts: "`eye-left`, `eye-right`",
  },
  { moves: "Dart for a glance in two frames, then hold.", parts: "`pupil-left`, `pupil-right`" },
  { moves: "Rise and tilt: surprise, pride, worry.", parts: "`brow-left`, `brow-right`" },
  { moves: "Stretches and squashes around a swap.", parts: "`mouth`" },
  {
    moves: "Slides inside the head, so a glance or a lifted chin reads as the head turning.",
    parts: "`face`",
  },
  { moves: "Tilts around the neck, after the eyes.", parts: "`head`" },
  {
    moves:
      "Squashes and stretches around the feet, which stay put with the shadow; the Trickster leans.",
    parts: "`body`",
  },
  {
    moves:
      "Swing from the shoulder (Otto's arms are his outer tentacles); the Trickster's `shield` turns with the arm holding it.",
    parts: "`arm-left`, `arm-right`, `shield`",
  },
  {
    moves:
      "The Trickster's shield: it gives when an answer lands, its halves fall apart along `shield-fracture` when he is beaten, and `shield-glint` runs across it when it holds.",
    parts: "`shield`, `shield-left`, `shield-right`, `shield-fracture`, `shield-glint`",
  },
  {
    moves: "Loose parts: they lag behind what drives them and follow through on `ease-follow`.",
    parts:
      "Zu's `antenna-left` and `antenna-right`, Beep's `antenna`, Noodle's `folds`, Otto's `tentacle-left`, `tentacle-middle` and `tentacle-right`; the Trickster's `tail`, `crown`",
  },
];

export const CHARACTER_LIGHT_RULES: readonly string[] = [
  "Only Zu's antenna tips and Beep's antenna bulb light up, in orange, brighter and wider as Energy rises, and dark while the buddy naps.",
  "Noodle, Otto and the Trickster wear no light: a bright spot on them pulled the eye away from the screen. Otto's spots are its skin, a shade deeper than it.",
  "Every buddy's Energy shows in its face, the same for all four: sleepy while it naps (under 30% on a day without study), happy when awake, beaming from 80%. The number is where Energy is shown: the buddy's tab and a result's Energy row.",
];

export type CharacterExpression<Name extends string> = { label: string; name: Name; says: string };

export const BUDDY_EXPRESSIONS: readonly CharacterExpression<BuddyExpression>[] = [
  { label: "Neutral", name: "neutral", says: "Calm, listening." },
  { label: "Happy", name: "happy", says: "Its everyday face, awake." },
  { label: "Cheering", name: "cheer", says: "Joy: something finished or won." },
  { label: "Proud", name: "proud", says: "Pleased with itself: new glasses on." },
  { label: "Surprised", name: "wow", says: "A reveal." },
  { label: "Thinking", name: "think", says: "Working something out, while a reply waits." },
  { label: "Kind", name: "kind", says: "Gentle, after a mistake." },
  { label: "Sleepy", name: "sleepy", says: "Low Energy and no study today." },
];

export const TRICKSTER_EXPRESSIONS: readonly CharacterExpression<TricksterExpression>[] = [
  { label: "Sly", name: "sly", says: "Running a challenge." },
  { label: "Smug", name: "smug", says: "He just scored." },
  {
    label: "Defeated",
    name: "defeated",
    says: "Beaten: slumped, crown slipping, tail wilting, a drop of sweat.",
  },
];

export type CharacterAct = { does: string; name: string } & (
  | { act: BuddyActName; character: "buddy" }
  | { act: TricksterActName; character: "trickster" }
);

export const CHARACTER_ACTS: readonly CharacterAct[] = [
  {
    act: "blink",
    character: "buddy",
    does: "The lids close in 2 frames, stay shut for 1 and open in 3, all the way, as people blink.",
    name: "Blink",
  },
  {
    act: "glance",
    character: "buddy",
    does: "The pupils dart in 2 frames; the face slides and the head turns after them, the antennae lag, and a blink comes with the return.",
    name: "Glance",
  },
  {
    act: "hop",
    character: "buddy",
    does: "One place on along a road: the eyes look ahead, the body dips and pushes off, the feet leave last and the shadow thins on the ground; it lands on a squash and a blink, and the loose parts swing past and settle.",
    name: "Hop",
  },
  {
    act: "smile",
    character: "buddy",
    does: "Neutral to happy: a squint first, the mouth stretches into the smile, the head tips and the body lifts.",
    name: "Smile",
  },
  {
    act: "cheer",
    character: "buddy",
    does: "Anticipation (a dip, eyes squeezed shut), then the grin as the body stretches and the arms swing out a frame apart; the antennae drag behind and wobble last.",
    name: "Cheer",
  },
  {
    act: "surprise",
    character: "buddy",
    does: "A take: a quick dip, the eyes pop wide and the mouth opens, the body stretches, the arms lift, and a blink as it sinks in.",
    name: "Surprise",
  },
  {
    act: "proud",
    character: "buddy",
    does: "The eyes close into a content arc, the chin lifts as the head tips back and the face slides up, the chest fills, the brows rise last.",
    name: "Proud",
  },
  {
    act: "blink",
    character: "trickster",
    does: "Under his mask the eyes squash to a sliver in 2 frames, stay shut for 1 and open in 3.",
    name: "Blink",
  },
  {
    act: "smug",
    character: "trickster",
    does: "A squint lowers his lids, the far brow climbs, the grin widens, a two-beat chuckle runs through his body and arms, the crown cocks and the tail swishes.",
    name: "Smug",
  },
  {
    act: "flinch",
    character: "trickster",
    does: "His eyes dart to the new crack, a wince shuts them as the shield arm jolts a beat later, his brows jump, the crown hops and the tail curls last, while three sparks flare at the crack and fade. He lands sly.",
    name: "Flinch",
  },
  {
    act: "sly",
    character: "trickster",
    does: "A blink, his face swapping while his eyes are shut (the grin drops, the lids lift), the crown and the tail easing back after it, as the shield draws in and springs out. From sly the face only blinks.",
    name: "Back to sly",
  },
  {
    act: "defeat",
    character: "trickster",
    does: "A take (eyes wide, brows high, the crown hopping), a held beat, eyes shut through the swap, then the slump: the arms drop a frame apart, the tail wilts, the crown slides over his brow last, a sigh, a drop of sweat.",
    name: "Defeated",
  },
  {
    act: "triumph",
    character: "trickster",
    does: "A squint and a widening grin, the shield pushes out and comes back whole, lifts toward the learner while a glint crosses it, and a chuckle runs through his body.",
    name: "Triumph",
  },
];

export const CHARACTER_IDLE_RULES: readonly string[] = [
  "Everyday screens stay still: the buddy in the navigation, on Today and on its tab never idles.",
  "After a reaction it holds its pose; where its eyes are open, one blink about 2s later keeps it from looking frozen (a moving hold), then it rests, all within 5s (WCAG 2.2.2). A face with its eyes shut (cheering, proud, asleep) just holds.",
  "Where a character is the screen's subject and the learner works with it (the buddy's chat, a duel), it reacts to what happens (a glance at a message, a smile at its answer, a smirk at a miss), never on a timer.",
];

export const CHARACTER_TIMING_RULES: readonly string[] = [
  'Acts are timed in frames (`duration-frame`, 24 a second); a script reads it with `readDuration(element, "frame")`, and reduced motion makes it 0.',
  "A blink: 2 frames down on `ease-accelerate`, 1 shut, 3 up on the ease-out. A dart: 2 frames on the ease-out, most of the travel in the first.",
  "Anticipation takes 3 to 4 frames on `ease-accelerate`, the action 3 to 5 on the ease-out, the settle 6 to 12 on `ease-spring` (the body) or `ease-follow` (loose parts); a weight shift or a head turn swings (`ease-swing`).",
  "Loose parts start 1 to 2 frames after what drives them, and the arms never start or stop on the same frame.",
  "An act lasts 6 to 42 frames, under 2s, starts on its moment's beat (`delay`, on the animation clock, so a slowed page slows it too) and never blocks: Continue works from its first frame, and a press, ⏎ or Esc lands it at once.",
];
