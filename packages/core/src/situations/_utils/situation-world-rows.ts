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

const { decisions, dropped, pending, rules, values } = situationWorldSchema.shape;

/** Parts that no longer parse read as empty, so an old world never fails the screen. */
export function toSituationWorld(row: SituationWorldRow): SituationWorld {
  return {
    decisions: decisions.safeParse(row.decisions).data ?? [],
    dropped: dropped.safeParse(row.dropped).data ?? [],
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

const situationStepSelect = {
  content: true,
  id: true,
  lesson: { select: { id: true, title: true } },
} as const;

function toSituationStep(step: {
  content: unknown;
  id: string;
  lesson: { id: string; title: string } | null;
}): SituationStep | null {
  const content = simulationContentSchema.safeParse(step.content);

  if (!step.lesson || !content.success) {
    return null;
  }

  return {
    lessonId: step.lesson.id,
    lessonTitle: step.lesson.title,
    situation: content.data.situation,
    stepId: step.id,
  };
}

async function findSituationStep({
  stepId,
  userId,
}: {
  stepId: string;
  userId: string;
}): Promise<SituationStep | null> {
  const step = await prisma.step.findFirst({
    select: situationStepSelect,
    where: {
      id: stepId,
      kind: "simulation",
      lesson: startableLessonWhere(userId),
      ...CURRENT_STEPS,
    },
  });

  return step ? toSituationStep(step) : null;
}

/** The screens decisions were kept on, current or not, so a replay runs the situation that was played. */
export async function findKeptSteps({
  stepIds,
  userId,
}: {
  stepIds: string[];
  userId: string;
}): Promise<Map<string, SituationStep>> {
  if (stepIds.length === 0) {
    return new Map();
  }

  const steps = await prisma.step.findMany({
    select: situationStepSelect,
    where: { id: { in: stepIds }, kind: "simulation", lesson: startableLessonWhere(userId) },
  });

  return new Map(
    steps.flatMap((step) => {
      const found = toSituationStep(step);
      return found ? [[found.stepId, found]] : [];
    }),
  );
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
    dropped: world.dropped,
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
    ? {
        decisions: [],
        dropped: [],
        pending: [],
        rules: [],
        title: world.title,
        values: [],
        worldId: world.id,
      }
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
