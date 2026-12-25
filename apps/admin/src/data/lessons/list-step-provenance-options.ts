import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { count, db, desc, matching, tables } from "@zoonk/db";

export type StepProvenanceOption = { model: string; promptVersion: string; screens: number };

export async function listStepProvenanceOptions(): Promise<StepProvenanceOption[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  return db
    .select({
      model: tables.steps.model,
      promptVersion: tables.steps.promptVersion,
      screens: count(),
    })
    .from(tables.steps)
    .where(matching.steps(CURRENT_STEPS))
    .groupBy(tables.steps.model, tables.steps.promptVersion)
    .orderBy(desc(count()));
}
