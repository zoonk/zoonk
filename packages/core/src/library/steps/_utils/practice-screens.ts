import { type ActivityStepContent } from "../../activities/activity-templates";
import { type GuideTurn } from "../../activities/guide/guide-contract";
import { answersOf, sceneInWords } from "../../activities/guide/turn-in-words";

export type PracticeScreen = {
  answers: ReturnType<typeof answersOf>;
  /** What it draws that no screen before it did, so a text on every screen is read once. */
  fresh: string;
  /** The words of what it asks, tells and draws, in that order. */
  ask: string;
  tell: string;
  shown: string;
  /** Drawn by a tool's own canvas or a picture, whose words code can't read. */
  isDrawn: boolean;
  /** It offers the same answers as another screen, so naming one gives nothing away. */
  isShared: boolean;
  turn: GuideTurn;
};

export function readPracticeScreens(
  source: { content: ActivityStepContent; language: string },
  turns: readonly GuideTurn[],
): PracticeScreen[] {
  const offered = turns.map(({ move }) =>
    answersOf(move)
      .map(({ text }) => text)
      .toSorted()
      .join("\n"),
  );

  const drawn = turns.map((turn) => sceneInWords(turn, source));

  return turns.map((turn, index) => ({
    answers: answersOf(turn.move),
    ask: turn.ask ?? "",
    fresh: (drawn[index] ?? [])
      .filter((line) => !drawn.slice(0, index).some((earlier) => earlier.includes(line)))
      .join("\n"),
    isDrawn: turn.scene.some(({ kind }) => kind === "tool" || kind === "picture"),
    isShared: offered.some((answers, other) => other !== index && answers === offered[index]),
    shown: (drawn[index] ?? []).join("\n"),
    tell: turn.tell ?? "",
    turn,
  }));
}

/** What each press on a screen says back. */
export function linesOf({ move }: GuideTurn): string[] {
  if (move.kind === "pick" || move.kind === "tap") {
    const options = move.kind === "pick" ? move.options : move.places;
    return [...new Set(options.flatMap(({ line }) => line ?? []))];
  }

  if (move.kind === "build") {
    return [move.line, ...move.pieces.map(({ line }) => line)].filter((line) => line !== null);
  }

  return move.kind === "type" && move.line ? [move.line] : [];
}
