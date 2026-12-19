import { type TransactionClient } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { getCertificateLanguage } from "../exams/language-exam";
import { type CardReading, readStoredUnderstanding } from "./_utils/goal-content-country";
import { type GoalDraft } from "./goal-contract";

/**
 * A new exam goal's name, as its onboarding card's reading holds it. Until a notice is linked it
 * names the exam's shared content, so a client can't send one: a goal from no card has none.
 */
export async function resolveNewGoalExamName({
  draft,
  examName,
  card,
  tx,
  userId,
}: CardReading & {
  /** A name core read itself, such as the exam a language goal's reason named. */
  examName?: string;
  tx: TransactionClient;
  userId: string;
}): Promise<{ examName?: string }> {
  if (draft.kind !== "exam") {
    return {};
  }

  if (examName) {
    return { examName };
  }

  const understood = await readStoredUnderstanding({ card, draft, tx, userId });

  const details =
    isJsonObject(understood) && isJsonObject(understood.draft) ? understood.draft.details : null;

  const stored = getString(details, "examName")?.trim();

  return stored ? { examName: stored } : {};
}

export function getNewTargetLanguage({
  draft,
  exam,
  examBlueprintId,
  testedLanguage,
}: {
  draft: GoalDraft;
  exam: { examName?: string };
  examBlueprintId: string | null | undefined;
  testedLanguage: string | null;
}): string | null {
  const tested = examBlueprintId ? testedLanguage : null;

  return (
    tested ?? draft.targetLanguage ?? getCertificateLanguage({ ...draft, details: exam }) ?? null
  );
}
