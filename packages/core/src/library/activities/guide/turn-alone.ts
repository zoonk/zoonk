import { parseLocalizedNumber } from "@zoonk/utils/localized-number";
import { type ActivityStepContent } from "../activity-templates";
import { draftPracticeTurns } from "./build-practice-guide";
import { type GuideMove, type GuideTurn } from "./guide-contract";
import { answersOf, sceneInWords } from "./turn-in-words";
import { readTurn } from "./turn-progress";

type Offered = { id: string; text: string };

/** One screen as its words, and how to tell whether an answer to it is right. */
export type ScreenAlone = {
  ask: string;
  isRight: (picked: readonly string[]) => boolean;
  right: string;
  said: (picked: readonly string[]) => string;
  text: string;
};

/** Read by its words alone: a tool's canvas and a picture's numbered parts have none. */
function isReadable({ move, scene }: GuideTurn, { template }: ActivityStepContent): boolean {
  const asks = ["build", "pick", "tap", "type"].includes(move.kind);
  return asks && template !== "labeledDiagram" && scene.every(({ kind }) => kind !== "tool");
}

function offeredBy(move: GuideMove): Offered[] {
  return move.kind === "build" ? move.pieces : answersOf(move);
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function offeredAs<T extends Offered>(offered: readonly T[], letter: string): T | undefined {
  return offered[LETTERS.indexOf(letter.trim().charAt(0) || "?")];
}

function howToAnswer(move: GuideMove): string {
  if (move.kind === "tap") {
    return `(${move.need} to press)`;
  }

  if (move.kind === "build") {
    return `(put ${move.order.length} pieces in order)`;
  }

  return move.kind === "type" ? `(a number to type${move.unit ? `, in ${move.unit}` : ""})` : "";
}

function toPresses({
  language,
  move,
  picked,
}: {
  language: string;
  move: GuideMove;
  picked: readonly string[];
}): string[] {
  return move.kind === "type"
    ? picked.map((text) => String(parseLocalizedNumber({ locale: language, text }) ?? text))
    : picked.flatMap((letter) => offeredAs(offeredBy(move), letter)?.id ?? []);
}

function rightWords(move: GuideMove): string {
  if (move.kind === "type") {
    return String(move.accepts.value);
  }

  const right =
    move.kind === "build"
      ? move.order.map(({ id }) => move.pieces.find((piece) => piece.id === id)?.text)
      : answersOf(move).map(({ isCorrect, text }) => isCorrect && text);

  return right.filter(Boolean).join(", ");
}

function toScreenAlone(
  turn: GuideTurn,
  { content, language }: { content: ActivityStepContent; language: string },
): ScreenAlone {
  const { ask, move, tell } = turn;
  const offered = offeredBy(move);

  return {
    ask: ask ?? "",
    isRight: (picked) => {
      const presses = toPresses({ language, move, picked });
      const { isDone, struck } = readTurn(turn, { presses, shown: false });
      return isDone && struck.length === 0;
    },
    right: rightWords(move),
    said: (picked) => picked.map((letter) => offeredAs(offered, letter)?.text ?? letter).join(", "),
    text: [
      tell,
      ...sceneInWords(turn, { content, language }),
      [ask, howToAnswer(move)].filter(Boolean).join(" "),
      ...offered.map(({ text }, index) => `${LETTERS.charAt(index)}: ${text}`),
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

/** A practice's questions, each as the one screen it has. */
export function screensAlone(source: {
  content: ActivityStepContent;
  language: string;
}): ScreenAlone[] {
  const turns = draftPracticeTurns({ ...source, seed: "alone" }) ?? [];

  return turns
    .filter((turn) => isReadable(turn, source.content))
    .map((turn) => toScreenAlone(turn, source));
}
