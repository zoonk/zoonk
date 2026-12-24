import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { prisma } from "@zoonk/db";

export type StepProvenanceOption = { model: string; promptVersion: string; screens: number };

export async function listStepProvenanceOptions(): Promise<StepProvenanceOption[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.orm.public.Step.where(CURRENT_STEPS)
    .groupBy("model", "promptVersion")
    .aggregate((aggregate) => ({ screens: aggregate.count() }));

  return rows.toSorted((a, b) => b.screens - a.screens);
}
