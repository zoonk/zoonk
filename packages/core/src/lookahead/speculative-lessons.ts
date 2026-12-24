import "server-only";
import { and, prisma } from "@zoonk/db";
import {
  type PlanGenerationManifest,
  readCurrentGenerationTargets,
  readGenerationManifest,
} from "./_utils/generation-manifest";

export type { PlanGenerationManifest } from "./_utils/generation-manifest";

/** Workflow bridge: authorize goalId first; changes with every plan or learner write that can move the opening. */
export async function readPlanOpeningToken(goalId: string): Promise<string | null> {
  const plan = await prisma.orm.public.Plan.where({ goalId })
    .select("inputVersion", "version")
    .first();

  return plan ? `${plan.version}:${plan.inputVersion}` : null;
}

/** The skill of the plan's first lesson still to do, the one a new learner waits on. */
export async function readPlanFirstLessonSkill(goalId: string): Promise<string | null> {
  const first = await prisma.orm.public.PlanItem.where((row) =>
    and(
      row.kind.eq("lesson"),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
      row.status.eq("todo"),
    ),
  )
    .orderBy((row) => row.position.asc())
    .select("skillId")
    .first();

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
