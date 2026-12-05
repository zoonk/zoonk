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
      "What a finished task earned, one screen per thing in the order core sends: Done, a level, Energy, missions, a milestone, a certificate, a chapter, then Up next or the day's end. Each screen plays once as Continue opens it; Back and a later read are still.",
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
      { id: "later", label: "Another day" },
      { id: "many", label: "Many stops" },
      { id: "stopped", label: "Stopped early" },
    ],
    summary:
      "Up next: the day as a line of stops. Done stops are blue checks, the next one is large with its kind's mark, later ones are small outlines.",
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
      "A step's quiet second choice: an outline button in the bar before the main action, never a text link under the bar.",
    title: "The bar's second choice",
  },
  {
    file: "packages/learn/src/_components/standing-row.tsx",
    id: "standing-row",
    states: [
      { id: "on-track", label: "Up to date" },
      { id: "behind", label: "Behind" },
      { id: "ahead", label: "Ahead" },
      { id: "first", label: "Day 1" },
      { id: "rest", label: "Day off" },
      { id: "long", label: "Long words" },
      { id: "sheet", label: "Its sheet's week" },
    ],
    summary:
      "Where the learner stands, as one row on Today and the Plan: a calendar mark, the standing as its words and the week as seven rings, today marked by a dot.",
    title: "Standing row",
  },
  {
    file: "packages/learn/src/_components/phases-meter.tsx",
    id: "phases-meter",
    states: [
      { id: "plan", label: "A plan" },
      { id: "exam", label: "Mid-plan" },
      { id: "short", label: "Short on time" },
      { id: "done", label: "Done" },
      { id: "many", label: "Many phases" },
    ],
    summary:
      "A plan's phases as one meter: a part per phase, sized by its days and filled as far as it's done, and dashed where the time left can't cover it.",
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
    file: "packages/ui/src/components/week-grid.tsx",
    id: "week-grid",
    states: [
      { id: "stats", label: "Statistics" },
      { id: "activity", label: "Activity" },
      { id: "empty", label: "Nothing yet" },
      { id: "months", label: "Three months" },
      { id: "year", label: "A year" },
    ],
    summary:
      "Days as a grid of weeks, a row a week from the learner's first one, with each day's value on hover or the arrow keys. A year is the calendar of days that scrolls sideways.",
    title: "Week grid",
  },
  {
    file: "packages/learn/src/checkpoints/checkpoint-duel-view.tsx",
    id: "duel",
    states: [
      { id: "live", label: "Play a phase fight" },
      { id: "weekly", label: "Play a weekly fight" },
      { id: "hit", label: "A hit" },
      { id: "miss", label: "A block" },
      { id: "last-chance", label: "One more and the Trickster wins" },
      { id: "deciding", label: "The last plate" },
      { id: "tenth", label: "The last miss" },
      { id: "weekly-hit", label: "Weekly, a hit" },
      { id: "weekly-miss", label: "Weekly, a block" },
      { id: "near-win", label: "Play the win" },
      { id: "near-loss", label: "Play the loss" },
      { id: "quiet", label: "Play the win, sounds off" },
      { id: "won", label: "Won, opened again" },
      { id: "lost", label: "Lost, opened again" },
      { id: "weekly-won", label: "Weekly won" },
      { id: "weekly-lost", label: "Weekly lost" },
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
      { id: "weekly", label: "A weekly fight" },
      { id: "rematch", label: "A rematch" },
      { id: "weekly-rematch", label: "Weekly, a rematch" },
      { id: "listening", label: "On recordings" },
      { id: "upcoming", label: "Not open yet" },
      { id: "tried", label: "Lost, rematch tomorrow" },
      { id: "won", label: "Won" },
    ],
    summary:
      "The Trickster's own screen before a fight: him, the title, his shield as the plates it takes to break and the prize. A weekly bout and a phase's fight are one screen, told apart by the plates and the prize. What he'll ask sits behind the header's menu on a phone and beside the screen from a laptop up.",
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
