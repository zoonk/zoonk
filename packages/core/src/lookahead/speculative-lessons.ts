import "server-only";
import { prisma } from "@zoonk/db";
import {
  type PlanGenerationManifest,
  readCurrentGenerationTargets,
  readGenerationManifest,
} from "./_utils/generation-manifest";

export type { PlanGenerationManifest } from "./_utils/generation-manifest";

/** Workflow bridge: authorize goalId first; includes content freshness as well as learner and plan writes. */
export async function readPlanOpeningToken(goalId: string): Promise<string | null> {
  const plan = await prisma.plan.findUnique({
    select: { inputVersion: true, sourceVersion: true, version: true },
    where: { goalId },
  });

  return plan ? `${plan.version}:${plan.inputVersion}:${plan.sourceVersion}` : null;
}

/** The skill of the plan's first lesson still to do, the one a new learner waits on. */
export async function readPlanFirstLessonSkill(goalId: string): Promise<string | null> {
  const first = await prisma.planItem.findFirst({
    orderBy: { position: "asc" },
    select: { skillId: true },
    where: { kind: "lesson", plan: { goalId }, status: "todo" },
  });

  return first?.skillId ?? null;
}

/** Workflow bridge: authorize goalId first; save the admitted batch as the durable step result before starting children. */
export async function createPlanGenerationManifest({
  goalId,
  lessonIds,
}: {
  goalId: string;
  lessonIds: readonly string[];
}): Promise<PlanGenerationManifest | null> {
  return readGenerationManifest({ goalId, lessonIds });
}

/** A changed epoch revalidates saved membership without rebuilding the path. */
export async function admitPlanLessons({
  goalId,
  lessonIds,
  manifest,
}: {
  goalId: string;
  lessonIds: readonly string[];
  manifest: PlanGenerationManifest | null;
}): Promise<string[]> {
  if (!manifest || manifest.goalId !== goalId) {
    return [];
  }

  const admitted = await readCurrentGenerationTargets({ lessonIds, manifest });
  const current = new Set(admitted);
  const allowed = new Set(manifest.targets.map((target) => target.lessonId));

  const changed = lessonIds.filter((lessonId) => !current.has(lessonId) && allowed.has(lessonId));

  if (changed.length === 0) {
    return admitted;
  }

  const refreshed = await readGenerationManifest({ goalId, lessonIds: changed });

  const selected = new Set([
    ...admitted,
    ...(refreshed?.targets.map((target) => target.lessonId) ?? []),
  ]);

  return lessonIds.filter((lessonId) => selected.has(lessonId));
}
