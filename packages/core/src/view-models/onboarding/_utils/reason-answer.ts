import { type Goal, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { detectLanguageExam } from "../../../exams/language-exam";
import { readCardLanguageFocus } from "../../../goals/goal-language-focus";
import { getReasonAim } from "../../../language/aims/language-aims";
import { getReasonLanguageFocus } from "../../../language/aims/language-focus";
import { type OnboardingAnswerInput } from "../onboarding-contract";

type ReasonInput = Extract<OnboardingAnswerInput, { question: "reason" }>;

/**
 * A certificate its exam goal can plan carries no aim of its own; one we can't plan for aims as
 * Something else does, and so does a skip, which records no choice. `cardFocus` is given only
 * while the plan isn't revealed: then the answer sets the focus, which after the reveal only a plan
 * change does.
 */
export function getReasonDetails({
  cardFocus,
  input: { reason, words },
}: {
  cardFocus?: LanguageFocus;
  input: ReasonInput;
}): Record<string, unknown> {
  const choice = reason ?? "other";
  const exam = choice === "certificate" && words ? detectLanguageExam(words) : null;
  const aim = exam ? null : (getReasonAim(choice) ?? getReasonAim("other"));

  return {
    reason: words ?? choice,
    ...(reason && { reasonChoice: reason }),
    ...(aim && { targetScore: aim }),
    ...(cardFocus && { languageFocus: getReasonLanguageFocus({ cardFocus, reason: choice }) }),
  };
}

export async function loadReasonCardFocus({
  goal,
  input,
  tx,
}: {
  goal: Goal;
  input: { question: string };
  tx: TransactionClient;
}): Promise<LanguageFocus | undefined> {
  if (input.question !== "reason" || goal.kind !== "language" || goal.planRevealedAt !== null) {
    return undefined;
  }

  return readCardLanguageFocus({
    draft: {
      details: isJsonObject(goal.details) ? goal.details : {},
      kind: goal.kind,
      language: goal.language,
      prompt: goal.prompt,
      title: goal.title,
    },
    tx,
    userId: goal.userId,
  });
}
