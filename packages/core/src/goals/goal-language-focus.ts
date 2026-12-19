import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type LanguageFocus, isLanguageFocus } from "@zoonk/utils/language-focus";
import { canHaveLanguageFocus } from "../language/aims/language-focus";
import { type CardReading, readStoredUnderstanding } from "./_utils/goal-content-country";

export async function readCardLanguageFocus({
  draft,
  card,
  tx,
  userId,
}: CardReading & { tx: TransactionClient; userId: string }): Promise<LanguageFocus> {
  const understood = await readStoredUnderstanding({ card, draft, tx, userId });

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
  card,
  tx,
  userId,
}: CardReading & { tx: TransactionClient; userId: string }): Promise<{
  languageFocus?: "conversation";
}> {
  if (!canHaveLanguageFocus({ details: draft.details ?? {}, kind: draft.kind })) {
    return {};
  }

  const focus = await readCardLanguageFocus({ card, draft, tx, userId });
  return focus === "conversation" ? { languageFocus: focus } : {};
}
