import "server-only";
import { db } from "@zoonk/db";
import {
  type PlanGenerationManifest,
  readCurrentGenerationTargets,
  readGenerationManifest,
} from "./_utils/generation-manifest";
import { type GoalLearner } from "./learner-lookahead";

export type { PlanGenerationManifest } from "./_utils/generation-manifest";

export type PlanOpening = { learner: GoalLearner | null; token: string | null };

/**
 * Workflow bridge: authorize goalId first. `token` changes with every plan or learner write that can
 * move the opening; null without a plan.
 */
export async function readPlanOpening(goalId: string): Promise<PlanOpening> {
  const goal = await db.query.goals.findFirst({
    columns: {},
    where: { id: goalId },
    with: {
      plan: { columns: { inputVersion: true, version: true } },
      user: { columns: { id: true, isAnonymous: true } },
    },
  });

  if (!goal) {
    return { learner: null, token: null };
  }

  const { plan, user } = goal;

  return {
    learner: { isGuest: user.isAnonymous, userId: user.id },
    token: plan ? `${plan.version}:${plan.inputVersion}` : null,
  };
}

/** The skill of the plan's first lesson still to do, the one a new learner waits on. */
export async function readPlanFirstLessonSkill(goalId: string): Promise<string | null> {
  const first = await db.query.planItems.findFirst({
    columns: { skillId: true },
    orderBy: { position: "asc" },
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
