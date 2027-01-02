import "server-only";
import { type ClassSession } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { findItemPlans, pickPlan } from "../library/shared-items";
import { readPlannedClass } from "./plan-place";
import { getTeachingLanguage } from "./teaching-days";

/**
 * The version a class has. One planned before anybody wrote it shows the newest until a teacher changes it or
 * says it was taught: from then on it has the one it was, so a later version is told and never swapped in.
 */
export async function findPinnedPlan({
  db,
  session: { classSubjectId, gradeKey, itemIds, planId },
}: {
  db: SchoolsDb;
  session: Pick<ClassSession, "classSubjectId" | "gradeKey" | "itemIds" | "planId">;
}): Promise<string | null> {
  const [itemId] = itemIds;

  if (planId || !itemId) {
    return planId;
  }

  const { classDays, gradeKeys } = await readPlannedClass({ classSubjectId, db });
  const { languages, stages } = classDays.rules;
  const key = gradeKey ?? gradeKeys[0];
  const grade = stages.flatMap(({ grades }) => grades).find((one) => one.key === key);

  const plan = pickPlan({
    age: grade?.age ?? null,
    language: getTeachingLanguage(languages),
    plans: await findItemPlans(db, itemId),
  });

  return plan?.id ?? null;
}
