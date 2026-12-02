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
      { id: "duel-right", label: "Duel, right" },
      { id: "duel-wrong", label: "Duel, wrong" },
      { id: "question", label: "Before the check" },
    ],
    summary:
      "The bottom bar after a check: the verdict's tint, its disc and word, the right answer, one reason and the row that opens Explain, over the same buttons.",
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
    states: [
      { id: "plain", label: "A plain lesson" },
      { id: "long", label: "A long day" },
      { id: "last", label: "The day's last task" },
      { id: "limit-after", label: "Then a cap" },
      { id: "done-lesson", label: "Done, a lesson" },
      { id: "done-review", label: "Done, mistakes fixed" },
      { id: "done-practice", label: "Done, a score" },
      { id: "done-hard", label: "Done, a hard one" },
      { id: "done-read", label: "Done, nothing asked" },
      { id: "duel", label: "A duel's end" },
      { id: "level", label: "Level" },
      { id: "energy", label: "Energy" },
      { id: "mission", label: "A mission" },
      { id: "missions-all", label: "Today's missions" },
      { id: "belt", label: "New belt" },
      { id: "stage", label: "The buddy grew" },
      { id: "glasses", label: "New glasses" },
      { id: "certificate", label: "Certificate" },
      { id: "certificate-unnamed", label: "Certificate, unnamed" },
      { id: "chapter", label: "Chapter" },
      { id: "chapter-uncounted", label: "Chapter, no count" },
      { id: "next-lesson", label: "Up next, a lesson" },
      { id: "next-first", label: "Up next, the day's first" },
      { id: "next-review", label: "Up next, a review" },
      { id: "next-practice", label: "Up next, practice" },
      { id: "next-wait", label: "Up next, being written" },
      { id: "next-failed", label: "Up next, didn't write" },
      { id: "next-limit", label: "Up next, at the cap" },
      { id: "day-end", label: "The day's end" },
      { id: "day-still", label: "The day's end, later" },
      { id: "day-plain", label: "The day's end, one screen" },
      { id: "day-guest", label: "The day's end, no account" },
      { id: "day-stopped", label: "Done for now" },
    ],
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
] as const satisfies readonly KitPiece[];

export type KitPieceId = (typeof KIT_PIECES)[number]["id"];

export function getKitPiece(id: string | undefined): KitPiece | undefined {
  return KIT_PIECES.find((piece) => piece.id === id);
}
