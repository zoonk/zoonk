import { STORY_STATES } from "./story-states";

/**
 * The shared pieces screens are composed from, each with every state it draws. `/kit` shows them in
 * a phone or a desktop frame, and `/kit/show?piece=…&state=…` shows one alone.
 */
export type KitPiece = {
  /** Where the piece lives, from the repository's root. */
  file: string;
  id: string;
  states: readonly { id: string; label: string }[];
  summary: string;
  title: string;
};

export const KIT_PIECES = [
  {
    file: "packages/learn/src/_components/verdict-bar.tsx",
    id: "verdict-bar",
    states: [
      { id: "live", label: "Try it" },
      { id: "right", label: "Right" },
      { id: "wrong", label: "Wrong" },
      { id: "almost", label: "Part right" },
      { id: "long", label: "Long answer" },
      { id: "retry", label: "Try again" },
      { id: "count", label: "Count" },
      { id: "typed", label: "Typed" },
      { id: "listening", label: "With replay" },
      { id: "fixed", label: "Fixed" },
      { id: "neutral", label: "Not checked" },
      { id: "question", label: "Before the check" },
    ],
    summary:
      "The bottom bar after a check: the verdict's tint, its word as a small label, the right answer as the heaviest line, one reason and the row that opens Explain, over the same buttons.",
    title: "Verdict bar",
  },
  {
    file: "packages/learn/src/_components/verdict-explain.tsx",
    id: "explain",
    states: [
      { id: "open", label: "Open" },
      { id: "closed", label: "Closed" },
    ],
    summary:
      "Where the verdict bar's Explain row opens: a full-height sheet on a phone, the aside's place beside the task.",
    title: "Explain's shell",
  },
  {
    file: "packages/learn/src/_components/stage.tsx",
    id: "stage",
    states: [
      { id: "story", label: "Try it" },
      { id: "done-lesson", label: "Lesson done" },
      { id: "done-review", label: "Review done" },
      { id: "done-practice", label: "Practice done" },
      { id: "three", label: "Three readouts" },
      { id: "long", label: "Many answers" },
      { id: "mission", label: "One label" },
      { id: "level", label: "Level" },
      { id: "belt", label: "New belt" },
      { id: "energy", label: "Energy" },
      { id: "week", label: "Week" },
      { id: "goal", label: "Goal" },
      { id: "win", label: "Duel won" },
      { id: "loss", label: "Duel lost" },
      { id: "certificate", label: "Second choice" },
    ],
    summary:
      "A story screen: one object, a title, then at most one label or one row of up to three readouts, over the bar. Every screen of a story keeps the same rooms.",
    title: "Stage",
  },
  {
    file: "packages/learn/src/session/story/story.tsx",
    id: "story",
    states: STORY_STATES,
    summary:
      "What a finished task earned, one screen per thing in the order core sends: Done, the week's rings once a day, a level, Energy, missions, a milestone, a certificate, a chapter, a finished set, the next level, then Up next. Each screen plays once as Continue opens it; Back and a later read are still.",
    title: "Story",
  },
  {
    file: "packages/learn/src/_components/stops-line.tsx",
    id: "stops",
    states: [
      { id: "live", label: "Try it" },
      { id: "lesson", label: "Lesson next" },
      { id: "review", label: "Review next" },
      { id: "last", label: "Last stop" },
      { id: "first", label: "First stop" },
      { id: "waiting", label: "Waiting" },
      { id: "failed", label: "Failed" },
      { id: "locked", label: "Locked" },
      { id: "marks", label: "Known and skipped" },
      { id: "onward", label: "A plan's first set" },
      { id: "many", label: "Many stops" },
    ],
    summary:
      "A set as a line of stops. Done stops are blue checks, a known one a pale check, a skipped one a hollow ring, the next one is large with its kind's mark and later ones are small outlines. With no next stop, the finished ones are large.",
    title: "Line of stops",
  },
  {
    file: "packages/learn/src/_components/limit-row.tsx",
    id: "limit-row",
    states: [
      { id: "cap", label: "At the cap" },
      { id: "month", label: "Monthly cap" },
      { id: "unknown", label: "No allowance known" },
      { id: "left", label: "A few left" },
      { id: "plus", label: "Subscribed" },
      { id: "guest", label: "No account" },
      { id: "break", label: "Short break" },
      { id: "back", label: "Back again" },
      { id: "action", label: "With an action" },
      { id: "screen", label: "On its screen" },
    ],
    summary:
      "A limit as one row where the thing it limits is started: the allowance as cells in ink, the day more comes back, Subscribe as a small outline button. Every limit notice draws it.",
    title: "Limit row",
  },
  {
    file: "packages/ui/src/components/belt.tsx",
    id: "belt",
    states: [
      { id: "live", label: "Try it" },
      { id: "levels", label: "Levels" },
      { id: "colors", label: "Every belt" },
      { id: "marks", label: "As a mark" },
    ],
    summary:
      "A belt drawn as a belt: tied and stitched with a white stripe per level on its rank bar, or as a small knotted mark in its color, folded while it's still ahead.",
    title: "Belt",
  },
  {
    file: "packages/ui/src/components/energy-battery.tsx",
    id: "energy",
    states: [
      { id: "live", label: "Try it" },
      { id: "levels", label: "Every charge" },
      { id: "marks", label: "In a row" },
    ],
    summary:
      "Energy as a battery on its side that fills in amber: five cells as a screen's object, one fill as a row's mark, and the charge it gained filling in once.",
    title: "Energy battery",
  },
  {
    file: "packages/learn/src/_components/gain-meter.tsx",
    id: "gain-meter",
    states: [
      { id: "live", label: "Try it" },
      { id: "stage", label: "On a story screen" },
      { id: "line", label: "In a column" },
      { id: "edges", label: "Every share" },
    ],
    summary:
      "What there was before plus what was just gained, in one meter: the gain taller with a halo on a story screen, lighter in a column. A task's end and a mock result's plan step draw the same one.",
    title: "Before-plus-gained meter",
  },
  {
    file: "packages/learn/src/_components/question-actions.tsx",
    id: "second-choice",
    states: [
      { id: "back", label: "After the way back" },
      { id: "alone", label: "No way back" },
      { id: "buddy", label: "With the buddy" },
      { id: "long", label: "Long words" },
    ],
    summary:
      "A quiet choice gets its own line above the main action on a phone when the bar also has an icon control. Two labeled actions can share a row.",
    title: "The bar's second choice",
  },
  {
    file: "packages/learn/src/_components/set-meter.tsx",
    id: "set",
    states: [
      { id: "mid", label: "Mid-set" },
      { id: "first", label: "A goal's first set" },
      { id: "review", label: "The review next" },
      { id: "active", label: "Under way" },
      { id: "writing", label: "Being written" },
      { id: "skipped", label: "One skipped" },
      { id: "capped", label: "Free lessons used" },
      { id: "mock", label: "A mock next" },
      { id: "test", label: "A test next" },
      { id: "call", label: "Ends in a call" },
      { id: "challenges", label: "Challenges left" },
    ],
    summary:
      "The learner's next few lessons: a meter with one part per stop, the next stop as the large tile, the rest as rows with their kind and minutes, and what comes after them. Then the missions and the week as rows.",
    title: "A set",
  },
  {
    file: "packages/learn/src/_components/week-days-row.tsx",
    id: "week-row",
    states: [
      { id: "some", label: "Some days" },
      { id: "first", label: "The first day" },
      { id: "back", label: "None yet" },
      { id: "every", label: "Every day" },
    ],
    summary:
      "How many days the learner studied this week, with the week as seven rings: a day studied closes its ring, every other day is the same plain ring, and a dot marks today.",
    title: "Week row",
  },
  {
    file: "packages/learn/src/_components/exam-date.tsx",
    id: "exam-date",
    states: [
      { id: "confirmed", label: "Confirmed" },
      { id: "estimated", label: "Estimated" },
      { id: "month", label: "A month" },
    ],
    summary:
      "An exam's day as the Plan's second readout: a flag, the day and month, the year small. A date that isn't confirmed is gray behind a \"~\".",
    title: "Exam date",
  },
  {
    file: "packages/learn/src/_components/phases-meter.tsx",
    id: "phases-meter",
    states: [
      { id: "plan", label: "A plan" },
      { id: "exam", label: "Mid-plan" },
      { id: "done", label: "Done" },
      { id: "many", label: "Many phases" },
    ],
    summary:
      "A plan's phases as one meter: a part per phase, sized by its lessons and filled as far as it's done.",
    title: "Phases meter",
  },
  {
    file: "packages/ui/src/components/date-leaf.tsx",
    id: "date-leaf",
    states: [
      { id: "row", label: "Beside a readout" },
      { id: "page", label: "A page's leaf" },
      { id: "soon", label: "The day before" },
      { id: "languages", label: "Other languages" },
    ],
    summary:
      "A date a learner plans around, drawn as a calendar's leaf: the month on top, the day large, the weekday under.",
    title: "Date leaf",
  },
  {
    file: "packages/learn/src/checkpoints/checkpoint-duel-view.tsx",
    id: "duel",
    states: [
      { id: "live", label: "Play a phase fight" },
      { id: "weekly", label: "Play a short fight" },
      { id: "hit", label: "A hit" },
      { id: "miss", label: "A block" },
      { id: "last-chance", label: "One more and the Trickster wins" },
      { id: "deciding", label: "The last plate" },
      { id: "tenth", label: "The last miss" },
      { id: "weekly-hit", label: "Short, a hit" },
      { id: "weekly-miss", label: "Short, a block" },
      { id: "near-win", label: "Play the win" },
      { id: "near-loss", label: "Play the loss" },
      { id: "quiet", label: "Play the win, sounds off" },
      { id: "won", label: "Won, opened again" },
      { id: "lost", label: "Lost, opened again" },
      { id: "weekly-won", label: "Short won" },
      { id: "weekly-lost", label: "Short lost" },
    ],
    summary:
      "A fight against the Trickster. After a check the bar is the fight's beat: he takes the hit or blocks it beside the plates or rings it changed and one number that counts down. The fight ends on his own screen. In the playable states the right answer is always the second option.",
    title: "The duel",
  },
  {
    file: "packages/learn/src/challenge/duel-intro.tsx",
    id: "duel-intro",
    states: [
      { id: "phase", label: "A phase's fight" },
      { id: "weekly", label: "A short fight" },
      { id: "rematch", label: "A rematch" },
      { id: "weekly-rematch", label: "Short, a rematch" },
      { id: "listening", label: "On recordings" },
      { id: "upcoming", label: "Not open yet" },
      { id: "tried", label: "Lost, rematch tomorrow" },
      { id: "won", label: "Won" },
    ],
    summary:
      "The Trickster's own screen before a fight: him, the title, his shield as the plates it takes to break and the prize. The short fight every third set and a phase's fight are one screen, told apart by the plates and the prize. What he'll ask sits behind the header's menu on a phone and beside the screen from a laptop up.",
    title: "The duel's intro",
  },
  {
    file: "packages/learn/src/checkpoints/trickster-shield.tsx",
    id: "duel-header",
    states: [
      { id: "live", label: "Try it" },
      { id: "start", label: "First question" },
      { id: "mid", label: "Mid-duel" },
      { id: "last", label: "One miss left" },
      { id: "won", label: "Won" },
      { id: "lost", label: "Lost" },
      { id: "long", label: "A long duel" },
    ],
    summary:
      "A duel's header: the Trickster's face, his shield as plates that break one by one, and the misses the learner can afford as rings. A hit slams a plate in; a block lands a ring.",
    title: "The duel's header",
  },
] as const satisfies readonly KitPiece[];

export type KitPieceId = (typeof KIT_PIECES)[number]["id"];

export function getKitPiece(id: string | undefined): KitPiece | undefined {
  return KIT_PIECES.find((piece) => piece.id === id);
}
