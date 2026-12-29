"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useExamQuestionCount } from "../exam/use-exam-question-count";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";

type NamedStop = Pick<GoalStop, "kind" | "number" | "title"> &
  Partial<Pick<GoalStop, "characterName" | "easier">>;

/**
 * What a stop is called wherever it's drawn: its own title, else what the learner does in it. Its
 * words are in `stepKinds`, which every page carries, since search names the next stop anywhere.
 */
export function useStopTitle() {
  // Elsewhere "Practice" and "Review" name actions; here they name a step.
  const tStop = useExtracted("stepKinds");
  const unitCallName = useUnitCallName();

  return ({ characterName, easier, kind, number, title }: NamedStop): string => {
    if (title) {
      return title;
    }

    if (easier) {
      return tStop({
        description:
          "The name of a study step: a short review a learner asked for after saying their lessons are too hard.",
        message: "Easier round",
      });
    }

    if (kind === "call" && characterName) {
      return unitCallName({ characterName }).title;
    }

    switch (kind) {
      case "lesson":
        return tStop("New lesson");
      case "practice":
        return tStop({
          description: "[noun] Names the practice kind of study step.",
          message: "Practice",
        });
      case "review":
        return tStop({
          description: "[noun] Title or type label for a review activity.",
          message: "Review",
        });
      case "trickster":
        return tStop("The Trickster");
      case "mistakes":
        return tStop("Mistakes");
      case "call":
        return tStop({
          description: "The name of a study step: a live voice call in the language being learned.",
          message: "Call",
        });
      case "mock":
        return number
          ? tStop("Mock exam {number}", { number: String(number) })
          : tStop("Mock exam");
      case "essay":
        return tStop("Writing");
      case "test":
        return tStop({
          description:
            "The name of a study step: a long test with questions on every topic of the learner's exam.",
          message: "Test on every topic",
        });
      default:
        return kind satisfies never;
    }
  };
}

export function useQuestionCount() {
  const t = useExtracted();

  const exam = useExamQuestionCount();

  return (count: number, kind?: GoalStop["kind"]): string =>
    kind === "mock"
      ? exam(count)
      : t({
          description:
            "[practice-count] The number of practice or fight questions outside an exam.",
          id: "practiceQuestionCount",
          message: "{count, plural, one {# question} other {# questions}}",
          values: { count },
        });
}

/** A long task says its size as chips before it starts; every other stop has one quiet line. */
export function isLongStop({ kind }: Pick<GoalStop, "kind">): boolean {
  return kind === "essay" || kind === "mock" || kind === "test";
}

/** A stop's one quiet line: what a lesson teaches, or how many questions the others ask. */
export function useStopLine() {
  const questionCount = useQuestionCount();

  return function stopLine(stop: Pick<GoalStop, "questions" | "summary" | "kind">): string | null {
    return (
      [stop.questions && questionCount(stop.questions, stop.kind), stop.summary]
        .filter(Boolean)
        .join(FACT_SEPARATOR) || null
    );
  };
}
