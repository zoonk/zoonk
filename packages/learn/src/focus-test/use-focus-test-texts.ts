"use client";

import {
  type FocusTestSubject,
  type FocusTestSummary,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { useExtracted } from "next-intl";
import { useFormatDuration } from "../_utils/time-format";
import { useTestFacts } from "../placement-test/use-test-facts";

export function useSubjectStateText() {
  const t = useExtracted();

  function stateText(
    subject: Pick<FocusTestSubject, "asked" | "dontKnow" | "part" | "right" | "state">,
  ): string | null {
    if (subject.state === "answered" && subject.asked === subject.dontKnow) {
      return t({
        description:
          "A short fact beside a subject in a list: every answer the learner gave on it was “I don't know yet”. It is not a grade.",
        message: "Not known yet",
      });
    }

    if (subject.state === "answered") {
      return t({
        description:
          "A short fact: how many of the questions asked the learner got right, such as “1 of 2 right”. Word every form the same way, so it reads well for 0, 1 and more right answers.",
        message:
          "{correct, plural, =0 {# of {total, number} right} one {# of {total, number} right} other {# of {total, number} right}}",
        values: { correct: subject.right, total: subject.asked - subject.dontKnow },
      });
    }

    // A subject with no answers has nothing to say.
    if (subject.state === "notAsked") {
      return null;
    }

    return t({
      description:
        "A part of the exam the Focus test's questions can't ask about, such as the essay.",
      message:
        "{part, select, written {Writing: not in this test} listening {Listening: not in this test} speaking {Speaking: not in this test} other {Practical part: not in this test}}",
      values: { part: subject.part ?? "other" },
    });
  }

  return stateText;
}

/** The test's invitation: also its row's line on All stages while it hasn't started. */
export function useFocusTestTitle() {
  const t = useExtracted();

  return (suggestsFocus: boolean): string =>
    suggestsFocus ? t("Find what to study most") : t("Already know some of this?");
}

export function useFocusTestNames() {
  const t = useExtracted();

  return {
    quick: t({
      description: "The shorter of the Focus test's two lengths, on the card that offers it.",
      message: "Quick test",
    }),
    wholeCourse: t({
      description: "The longer of the Focus test's two lengths, on the card or row that offers it.",
      message: "Full test",
    }),
  };
}

/**
 * What the test is and why. In Learn's suggestion, "It never removes a subject" is exact: focusing
 * gives some subjects more time and takes none out, though too little time can still leave one out.
 */
export function useFocusTestLine() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  return {
    full: t({
      description:
        "What the Focus test's longer length does that the quick one doesn't: a line on its card, under its name.",
      message: "Also finds lessons you can skip",
    }),
    offer: (suggestsFocus: boolean): string =>
      suggestsFocus
        ? t("A test shows what you already know, so more of your time goes to what you need most.")
        : t("This test shows what you already know, so your plan can skip it."),
    timed: (minutes: number): string =>
      t({
        description: "{time} is a duration with its unit, such as “15 min”.",
        message:
          "A {time} test shows what you already know, so more of your time goes to what you need most. It never removes a subject.",
        values: { time: formatDuration(minutes) },
      }),
  };
}

export function useSeeResultLabel(): string {
  const t = useExtracted();

  return t({
    description:
      "Button that ends the Focus test with the answers given so far and shows its result.",
    message: "See my result",
  });
}

export function useFocusTestRowFacts() {
  const t = useExtracted();
  const title = useFocusTestTitle();
  const facts = useTestFacts();

  return ({ sitting, state, suggestsFocus }: FocusTestSummary) => {
    if (state === "notStarted") {
      return [title(suggestsFocus)];
    }

    if (state !== "sitting") {
      return [t("See your result")];
    }

    return [
      t("In progress"),
      sitting && facts.nextQuestion({ answered: sitting.answered, total: sitting.questions }),
    ];
  };
}
