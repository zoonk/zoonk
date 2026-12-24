import { type ActivityStepContent } from "../../activities/activity-templates";
import { type GuideTurn } from "../../activities/guide/guide-contract";
import { answersOf, sceneInWords } from "../../activities/guide/turn-in-words";

export type PracticeScreen = {
  answers: ReturnType<typeof answersOf>;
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
  content: ActivityStepContent,
  turns: readonly GuideTurn[],
): PracticeScreen[] {
  const offered = turns.map(({ move }) =>
    answersOf(move)
      .map(({ text }) => text)
      .toSorted()
      .join("\n"),
  );

  return turns.map((turn, index) => ({
    answers: answersOf(turn.move),
    ask: turn.ask ?? "",
    isDrawn: turn.scene.some(({ kind }) => kind === "tool" || kind === "picture"),
    isShared: offered.some((answers, other) => other !== index && answers === offered[index]),
    shown: sceneInWords(turn, content).join("\n"),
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
