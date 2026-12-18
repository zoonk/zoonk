import "server-only";
import { type SituationWorld as SituationWorldRow, prisma } from "@zoonk/db";
import { type z } from "zod";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { startableLessonWhere } from "../../lesson-player/_utils/lesson-rows";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import {
  type Situation,
  simulationContentSchema,
} from "../../library/steps/contract/simulation-content";
import { type SituationWorld, situationWorldSchema } from "../contract";

const { decisions, pending, rules, values } = situationWorldSchema.shape;

/** Parts that no longer parse read as empty, so an old world never fails the screen. */
export function toSituationWorld(row: SituationWorldRow): SituationWorld {
  return {
    decisions: decisions.safeParse(row.decisions).data ?? [],
    pending: pending.safeParse(row.pending).data ?? [],
    rules: rules.safeParse(row.rules).data ?? [],
    title: row.title,
    values: values.safeParse(row.values).data ?? [],
    worldId: row.worldId,
  };
}

export type SituationStep = {
  lessonId: string;
  lessonTitle: string;
  situation: Situation;
  stepId: string;
};

async function findSituationStep({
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

export async function findWorld({ goalId, worldId }: { goalId: string; worldId: string }) {
  const row = await prisma.situationWorld.findUnique({ where: { goalWorld: { goalId, worldId } } });
  return row ? toSituationWorld(row) : null;
}

/** The caller built the world from a server replay, never from client values. */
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

type StepWorld<Input> =
  | {
      goalId: string;
      input: Input;
      status: "ready";
      step: SituationStep;
      stored: SituationWorld | null;
      userId: string;
      world: SituationWorld | null;
    }
  | { status: "notFound" | "unauthorized" };

/** Only a screen of a lesson the learner may start. */
export async function findStepWorld<Input extends { stepId: string }>({
  goalId,
  input,
  schema,
}: {
  goalId: string;
  input: unknown;
  schema: z.ZodType<Input>;
}): Promise<StepWorld<Input>> {
  const owned = await findOwnedGoal(goalId);
  const parsed = schema.safeParse(input);

  if (owned.status !== "ready") {
    return owned;
  }

  const step = parsed.success
    ? await findSituationStep({ stepId: parsed.data.stepId, userId: owned.userId })
    : null;

  if (!parsed.success || !step) {
    return { status: "notFound" };
  }

  const { world } = step.situation;
  const stored = world ? await findWorld({ goalId: owned.goal.id, worldId: world.id }) : null;

  const empty = world
    ? { decisions: [], pending: [], rules: [], title: world.title, values: [], worldId: world.id }
    : null;

  return {
    goalId: owned.goal.id,
    input: parsed.data,
    status: "ready",
    step,
    stored,
    userId: owned.userId,
    world: stored ?? empty,
  };
}
