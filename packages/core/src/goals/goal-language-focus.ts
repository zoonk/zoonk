import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import {
  type LanguageFocus,
  canHaveLanguageFocus,
  isLanguageFocus,
} from "../language/aims/language-focus";
import { readStoredUnderstanding } from "./_utils/goal-content-country";
import { type GoalDraft } from "./goal-contract";

/**
 * The focus the onboarding card the learner confirmed holds for this goal: read from their words,
 * or the one they picked on the card. Balanced without a card.
 */
export async function readCardLanguageFocus({
  draft,
  tx,
  userId,
}: {
  draft: GoalDraft;
  tx: TransactionClient;
  userId: string;
}): Promise<LanguageFocus> {
  const understood = await readStoredUnderstanding({ draft, tx, userId });

  return isJsonObject(understood) && isLanguageFocus(understood.languageFocus)
    ? understood.languageFocus
    : "balanced";
}

/**
 * A new language goal's focus as details, as its onboarding card holds it. The server keeps the card, so a
 * client can't send one: a goal from a card it doesn't find stays balanced, as goals were before
 * the focus existed.
 */
export async function resolveNewGoalLanguageFocus({
  draft,
  tx,
  userId,
}: {
  draft: GoalDraft;
  tx: TransactionClient;
  userId: string;
}): Promise<{ languageFocus?: "conversation" }> {
  if (!canHaveLanguageFocus({ details: draft.details ?? {}, kind: draft.kind })) {
    return {};
  }

  const focus = await readCardLanguageFocus({ draft, tx, userId });
  return focus === "conversation" ? { languageFocus: focus } : {};
}
