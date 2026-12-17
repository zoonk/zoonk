"use client";

import { type PathOperation } from "@zoonk/core/plans/path-plan-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";

type Words = { question: string; statement: string };
type PracticeOperation = Extract<PathOperation, { kind: "setPractice" }>;
type ReviewOperation = Extract<PathOperation, { kind: "setReview" }>;
type MockCadence = Extract<PathOperation, { kind: "setMockCadence" }>["cadence"];

function usePracticeWords() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  const datedWords = (amount: PracticeOperation["amount"], until: string): Words => {
    const date = formatDate(until, "sentence");

    switch (amount) {
      case "off":
        return {
          question: t("Take practice out of your plan until {date}?", { date }),
          statement: t("No practice after your lessons until {date}.", { date }),
        };
      case "less":
        return {
          question: t("Practice half as often until {date}?", { date }),
          statement: t("Practice half as often until {date}.", { date }),
        };
      case "more":
        return {
          question: t("Longer practice after your lessons until {date}?", { date }),
          statement: t("Longer practice after your lessons until {date}.", { date }),
        };
      case "usual":
        return {
          question: t("Back to the usual practice until {date}?", { date }),
          statement: t("The usual practice after your lessons until {date}.", { date }),
        };
      default:
        return amount satisfies never;
    }
  };

  const words: Record<PracticeOperation["amount"], Words> = {
    less: { question: t("Practice half as often?"), statement: t("Practice half as often.") },
    more: {
      question: t("Longer practice after your lessons?"),
      statement: t("Longer practice after your lessons."),
    },
    off: {
      question: t("Take practice out of your plan?"),
      statement: t("No practice after your lessons."),
    },
    usual: {
      question: t("Back to the usual practice?"),
      statement: t("The usual practice after your lessons."),
    },
  };

  return ({ amount, until }: PracticeOperation): Words =>
    until ? datedWords(amount, until) : words[amount];
}

function useReviewWords() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ off, until }: ReviewOperation): Words => {
    if (!off) {
      return {
        question: t("Bring back your daily review?"),
        statement: t("Your daily review is back."),
      };
    }

    if (!until) {
      return {
        question: t("Pause your daily review?"),
        statement: t("Your daily review is paused."),
      };
    }

    const date = formatDate(until, "sentence");

    return {
      question: t("Pause your daily review until {date}?", { date }),
      statement: t("Your daily review is paused until {date}.", { date }),
    };
  };
}

function useMockCadenceWords() {
  const t = useExtracted();

  const words: Record<MockCadence, Words> = {
    off: {
      question: t({
        description:
          "Asks whether to stop adding mock exams to the plan automatically. The learner can still take one whenever they ask for it.",
        message: "No mock exams on their own?",
      }),
      statement: t({
        description:
          "The plan no longer adds mock exams automatically. The learner can still take one whenever they ask for it.",
        message: "No mock exams on their own.",
      }),
    },
    usual: {
      question: t("Mock exams at the usual pace?"),
      statement: t("Mock exams at the usual pace."),
    },
    weekly: { question: t("A mock exam every week?"), statement: t("A mock exam every week.") },
  };

  return (cadence: MockCadence): Words => words[cadence];
}

function useMockDateWords() {
  const t = useExtracted();
  const format = useFormatter();
  const formatDate = useFormatIsoDate();

  // Learners date a mock by its weekday, and a move names two days in one sentence.
  const list = (days: string[]) =>
    format.list(
      days.map((day) => formatDate(day, "sentence", { weekday: true })),
      { type: "conjunction" },
    );

  return {
    added: (days: string[]): Words => ({
      question: t({
        description:
          "Asks whether to add a full mock exam on each of these days. {dates} lists days that start with the weekday, such as “Thursday, December 17 and Friday, December 18”. Keep the colon, so no preposition has to agree with each day.",
        message: "Full mock exam: {dates}?",
        values: { dates: list(days) },
      }),
      statement: t({
        description:
          "A full mock exam now comes on each of these days. {dates} lists days that start with the weekday, such as “Thursday, December 17 and Friday, December 18”. Keep the colon, so no preposition has to agree with each day.",
        message: "Full mock exam: {dates}.",
        values: { dates: list(days) },
      }),
    }),
    removed: (days: string[]): Words => ({
      question: t({
        description:
          "Asks whether to take out the full mock exams the learner had planned for these days. {dates} lists days that start with the weekday, such as “Thursday, December 17 and Friday, December 18”. Keep the colon, so no preposition has to agree with each day.",
        message: "No full mock exam: {dates}?",
        values: { dates: list(days) },
      }),
      statement: t({
        description:
          "The full mock exams the learner had planned for these days are no longer in the plan. {dates} lists days that start with the weekday, such as “Thursday, December 17 and Friday, December 18”. Keep the colon, so no preposition has to agree with each day.",
        message: "No full mock exam: {dates}.",
        values: { dates: list(days) },
      }),
    }),
  };
}

/** How practice, the daily review and mock exams come, as a change asks it and as it says it's done. */
export function useStudyWords() {
  const practice = usePracticeWords();
  const review = useReviewWords();
  const cadence = useMockCadenceWords();
  const mockDates = useMockDateWords();

  const read = (operation: PathOperation): Words | null => {
    if (operation.kind === "setPractice") {
      return practice(operation);
    }

    if (operation.kind === "setReview") {
      return review(operation);
    }

    if (operation.kind === "setMockCadence") {
      return cadence(operation.cadence);
    }

    if (operation.kind === "addMockTurns") {
      return mockDates.added(operation.turns.map(({ from }) => from));
    }

    return operation.kind === "removeMockTurns" ? mockDates.removed(operation.froms) : null;
  };

  return {
    question: (operation: PathOperation): string | null => read(operation)?.question ?? null,
    statement: (operation: PathOperation): string | null => read(operation)?.statement ?? null,
  };
}
