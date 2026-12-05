import { type GoalKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { detectLanguageExam } from "../../exams/language-exam";

/** What a language plan gives the most time to: speaking with people, or every skill alike. */
export const LANGUAGE_FOCUSES = ["conversation", "balanced"] as const;

export type LanguageFocus = (typeof LANGUAGE_FOCUSES)[number];

export function isLanguageFocus(value: unknown): value is LanguageFocus {
  return LANGUAGE_FOCUSES.some((focus) => focus === value);
}

/** A goal's focus; goals saved before it existed, and any value core didn't write, are balanced. */
export function readLanguageFocus(details: Record<string, unknown>): LanguageFocus {
  return details.languageFocus === "conversation" ? "conversation" : "balanced";
}

/** A certificate's exam decides what its plan practices, so its goal has no focus to pick. */
function isCertificateReason(reason: unknown): boolean {
  return (
    reason === "certificate" || (typeof reason === "string" && detectLanguageExam(reason) !== null)
  );
}

/** Only a language goal studied for its own sake, not for a certificate, picks a focus. */
export function canHaveLanguageFocus({
  details,
  kind,
}: {
  details: Record<string, unknown>;
  kind: GoalKind;
}): boolean {
  return kind === "language" && !isCertificateReason(details.reason);
}

/** A goal's focus, or null for one that can't have any. */
export function readGoalLanguageFocus(goal: {
  details: unknown;
  kind: GoalKind;
}): LanguageFocus | null {
  const details = isJsonObject(goal.details) ? goal.details : {};
  return canHaveLanguageFocus({ details, kind: goal.kind }) ? readLanguageFocus(details) : null;
}

/** The focus a reason answer gives before the plan is shown: talking, or the card's reading of the words. */
export function getReasonLanguageFocus({
  cardFocus,
  reason,
}: {
  cardFocus: LanguageFocus;
  reason: string;
}): LanguageFocus {
  if (isCertificateReason(reason)) {
    return "balanced";
  }

  return cardFocus === "conversation" || reason === "talk" ? "conversation" : "balanced";
}
