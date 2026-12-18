import "server-only";
import { type SituationWorld as SituationWorldRow, prisma } from "@zoonk/db";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { isOnSteps } from "../../library/simulations/situation-shape-parts";
import {
  type Situation,
  simulationContentSchema,
} from "../../library/steps/contract/simulation-content";
import { type SituationWorld, situationWorldSchema } from "../contract";

const { decisions, pending, rules, values } = situationWorldSchema.shape;

/** A stored world; parts that no longer parse read as empty rather than failing the screen. */
export function toSituationWorld(row: SituationWorldRow): SituationWorld {
  return {
    decisions: decisions.safeParse(row.decisions).data ?? [],
    pending: pending.safeParse(row.pending).data ?? [],
    rules: rules.safeParse(row.rules).data ?? [],
    title: row.title,
    values: values.safeParse(row.values).data ?? {},
    worldId: row.worldId,
  };
}

export type SituationStep = {
  lessonId: string;
  lessonTitle: string;
  situation: Situation;
  stepId: string;
};

/** A published `simulation` screen of a lesson this learner may start; null for any other step. */
export async function findSituationStep({
  stepId,
  userId,
}: {
  stepId: string;
  userId: string;
}): Promise<SituationStep | null> {
  const step = await prisma.step.findFirst({
    select: { content: true, id: true, lesson: { select: { id: true, title: true } } },
    where: {
      id: stepId,
      kind: "simulation",
      lesson: startableLessonWhere(userId),
      ...CURRENT_STEPS,
    },
  });

  const content = step ? simulationContentSchema.safeParse(step.content) : null;

  if (!step?.lesson || !content?.success) {
    return null;
  }

  return {
    lessonId: step.lesson.id,
    lessonTitle: step.lesson.title,
    situation: content.data.situation,
    stepId: step.id,
  };
}

/** Carried values that fit the situation's declared ranges; any other value falls back to its seed. */
export function carriedStarts(
  situation: Situation,
  carried: Readonly<Record<string, number>>,
): Record<string, number> {
  return Object.fromEntries(
    situation.quantities.flatMap((quantity) => {
      const value = carried[quantity.id];
      const { carry } = quantity;

      const fits =
        carry !== undefined &&
        value !== undefined &&
        value >= carry.min &&
        value <= carry.max &&
        isOnSteps(value, carry);

      return fits ? [[quantity.id, value]] : [];
    }),
  );
}

export async function findWorld({ goalId, worldId }: { goalId: string; worldId: string }) {
  const row = await prisma.situationWorld.findUnique({ where: { goalWorld: { goalId, worldId } } });
  return row ? toSituationWorld(row) : null;
}

/** Writes the whole world; the caller built it from a server replay, never from client values. */
export async function storeWorld({
  goalId,
  userId,
  world,
}: {
  goalId: string;
  userId: string;
  world: SituationWorld;
}) {
  const data = {
    decisions: world.decisions,
    pending: world.pending,
    rules: world.rules,
    title: world.title,
    values: world.values,
  };

  await prisma.situationWorld.upsert({
    create: { ...data, goalId, userId, worldId: world.worldId },
    update: data,
    where: { goalWorld: { goalId, worldId: world.worldId } },
  });
}

export function emptyWorld(situation: Situation & { world: NonNullable<Situation["world"]> }) {
  return {
    decisions: [],
    pending: [],
    rules: [],
    title: situation.world.title,
    values: {},
    worldId: situation.world.id,
  } satisfies SituationWorld;
}
