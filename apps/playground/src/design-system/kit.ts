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
] as const satisfies readonly KitPiece[];

export type KitPieceId = (typeof KIT_PIECES)[number]["id"];

export function getKitPiece(id: string | undefined): KitPiece | undefined {
  return KIT_PIECES.find((piece) => piece.id === id);
}
