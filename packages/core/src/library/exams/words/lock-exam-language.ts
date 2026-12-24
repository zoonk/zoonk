import { type Filter, type TransactionClient, and, likePattern, or } from "@zoonk/db";
import { lockPlans } from "../../../learner/_utils/mark-learner-changed";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";

/** Rows in a language, whichever region their tag names. */
export function inLanguage(language: string) {
  return (row: Pick<Parameters<Filter<"Goal">>[0], "language">) =>
    or(
      row.language.ilike(likePattern.equals(language)),
      row.language.ilike(likePattern.startsWith(`${language}-`)),
      row.language.ilike(likePattern.startsWith(`${language}_`)),
    );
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
  const plans = await tx.orm.public.Plan.where((plan) =>
    and(
      plan.goal.some((goal) =>
        and(
          goal.examBlueprintId.eq(examBlueprintId),
          ...(languages ? [or(...languages.map((locale) => inLanguage(locale)(goal)))] : []),
        ),
      ),
      ...(planId ? [plan.id.eq(planId)] : []),
    ),
  )
    .select("id")
    .all();

  await lockPlans(
    tx,
    plans.map((plan) => plan.id),
  );

  await lockSourceBlueprint(tx, examBlueprintId);
}
