"use client";

import { useExtracted } from "next-intl";
import { type AddWords, type Hint } from "./layout";

/** What an empty line asks for, where its words will be. */
export function useHintWords(): Record<Hint, string> {
  const t = useExtracted();

  return {
    accepted: t("Another way to say it that counts as right"),
    answer: t({
      description: "[lesson-answer] Where someone types one of a question's answers.",
      id: "answerHint",
      message: "Answer",
    }),
    buddyAnswer: t("What people read"),
    card: t({ description: "What a card people match or sort says.", message: "Card" }),
    cardReason: t("Why it goes there"),
    context: t("The situation, before the question (optional)"),
    correction: t("How it should be"),
    criterion: t("What a good answer does"),
    errorReason: t("Why that step is wrong"),
    example: t("An example from everyday life"),
    explain: t("Say it in a few short sentences"),
    firstHint: t("A hint that helps without giving the answer"),
    group: t({
      description: "[noun] The name of a group people sort cards into.",
      message: "Group",
    }),
    groupRule: t("What belongs in it"),
    keyPoint: t("What a good answer mentions"),
    modelAnswer: t("A good answer"),
    problem: t("What happens, or what someone wants to do"),
    prompt: t("What people do here"),
    question: t({
      description: "[lesson-question] Where someone types the question a screen asks.",
      id: "questionHint",
      message: "Question",
    }),
    reason: t("Why it’s right"),
    result: t("How it ends"),
    reveal: t("What people read once they answer"),
    statement: t("Something that’s true or false"),
    step: t({ description: "One step of an example or of a process.", message: "Step" }),
    stepReason: t("Why it comes after the step before"),
    takeaway: t("What to remember"),
    title: t("Title (optional)"),
    wrongReason: t("Why it’s wrong"),
  };
}

export function useAddWords(): Record<AddWords, string> {
  const t = useExtracted();

  return {
    accepted: t("Add another right wording"),
    answer: t("Add an answer"),
    card: t("Add a card"),
    group: t("Add a group"),
    hint: t("Add a hint"),
    keyPoint: t("Add a point"),
    pair: t("Add a pair"),
    step: t("Add a step"),
    takeaway: t("Add an idea"),
  };
}
