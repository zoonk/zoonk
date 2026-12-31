"use client";

import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { useExtracted } from "next-intl";

type Moves = Extract<PathOperation, { kind: "moveChapters" }>["moves"];

/** Where the chapters go when all of them go one way; what comes next leads any other mix. */
function readMove(moves: Moves): Moves[number]["to"] | null {
  if (moves.some(({ to }) => to === "next")) {
    return "next";
  }

  const [first] = moves;
  return first && moves.every(({ to }) => to === first.to) ? first.to : null;
}

/** The chapters are named by the rows under these words (`MovedChapters`), never in them. */
export function useChapterWords() {
  const t = useExtracted();

  const moved = {
    easier: {
      question: t({
        description:
          "Over the chapters from before where the learner started that a plan change brings back and puts first, for a learner who found lessons too hard",
        message: "Easier chapters first?",
      }),
      statement: t({
        description:
          "Over the chapters from before where the learner started that a plan change brought back and put first, for a learner who found lessons too hard",
        message: "Easier chapters come first now.",
      }),
    },
    later: {
      question: t({
        description: "Over the chapters a plan change moves to later in the course",
        message: "Leave this for later?",
      }),
      statement: t({
        description: "Over the chapters a plan change moved to later in the course",
        message: "This comes later now.",
      }),
    },
    next: {
      question: t({
        description: "Over a list of the chapters a plan change puts first and the ones that wait",
        message: "Change what comes next?",
      }),
      statement: t({
        description: "Over a list of the chapters a plan change put first and the ones that wait",
        message: "What comes next has changed.",
      }),
    },
    out: {
      question: t({
        description: "Over the chapters a plan change takes out of the learner's plan",
        message: "Take this out of your plan?",
      }),
      statement: t({
        description: "Over the chapters a plan change took out of the learner's plan",
        message: "This is out of your plan.",
      }),
    },
  };

  const wordsFor = (operation: PathOperation) => {
    if (operation.kind !== "moveChapters") {
      return null;
    }

    const to = operation.easier ? "easier" : readMove(operation.moves);
    return to && moved[to];
  };

  const question = (operation: PathOperation): string | null => {
    if (operation.kind === "addEasyRound") {
      return t({
        description:
          "Asks a learner who found lessons too hard whether to go over what they already met, only recognizing and repeating, before anything new.",
        message: "An easier round first?",
      });
    }

    return wordsFor(operation)?.question ?? null;
  };

  const statement = (operation: PathOperation): string | null => {
    if (operation.kind === "addEasyRound") {
      return t({
        description:
          "After a learner asked for easier lessons: a round over what they already met now comes before anything new.",
        message: "An easier round comes first.",
      });
    }

    return wordsFor(operation)?.statement ?? null;
  };

  return { question, statement };
}
