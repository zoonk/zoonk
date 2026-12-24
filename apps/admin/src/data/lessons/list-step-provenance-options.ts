import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { prisma } from "@zoonk/db";

export type StepProvenanceOption = { model: string; promptVersion: string; screens: number };

export async function listStepProvenanceOptions(): Promise<StepProvenanceOption[]> {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.step.groupBy({
    _count: { id: true },
    by: ["model", "promptVersion"],
    orderBy: { _count: { id: "desc" } },
    where: CURRENT_STEPS,
  });

  return rows.map((row) => ({
    model: row.model,
    promptVersion: row.promptVersion,
    screens: row._count.id,
  }));
}
