import { type Filter, type TransactionClient } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { lockPlans } from "../../../learner/_utils/mark-learner-changed";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";

export function inLanguage(language: string) {
  return [
    { language: { ilike: escapeLike(language) } },
    { language: { ilike: `${escapeLike(`${language}-`)}%` } },
    { language: { ilike: `${escapeLike(`${language}_`)}%` } },
  ] satisfies Filter<"goals">[];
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
  const inLanguages = languages?.flatMap((locale) => inLanguage(locale));

  const plans =
    inLanguages?.length === 0
      ? []
      : await tx.query.plans.findMany({
          columns: { id: true },
          where: {
            goal: { ...(inLanguages && { OR: inLanguages }), examBlueprintId },
            ...(planId !== undefined && { id: planId }),
          },
        });

  await lockPlans(
    tx,
    plans.map((plan) => plan.id),
  );

  await lockSourceBlueprint(tx, examBlueprintId);
}
