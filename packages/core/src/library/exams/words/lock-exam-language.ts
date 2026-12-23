import { type TransactionClient } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { lockPlans } from "../../../learner/_utils/mark-learner-changed";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";

export function inLanguage(language: string) {
  return [
    { language: { equals: escapeLike(language), mode: "insensitive" as const } },
    { language: { mode: "insensitive" as const, startsWith: escapeLike(`${language}-`) } },
    { language: { mode: "insensitive" as const, startsWith: escapeLike(`${language}_`) } },
  ];
}

/** For a write that renames parts of the exam in its learners' plans. Plans lock before the exam. */
export async function lockExamPlans(
  tx: TransactionClient,
  {
    examBlueprintId,
    languages,
    planId,
  }: { examBlueprintId: string; languages?: readonly string[]; planId?: string },
): Promise<void> {
  const plans = await tx.plan.findMany({
    select: { id: true },
    where: {
      goal: { OR: languages?.flatMap((locale) => inLanguage(locale)), examBlueprintId },
      id: planId,
    },
  });

  await lockPlans(
    tx,
    plans.map((plan) => plan.id),
  );

  await lockSourceBlueprint(tx, examBlueprintId);
}
