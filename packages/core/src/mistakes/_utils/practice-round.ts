import "server-only";
import {
  type MistakePracticeRound,
  type TransactionClient,
  found,
  listOf,
  prisma,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { lessonStepCheckResultSchema } from "../../lesson-player/contract";
import { practiceDraftSchema } from "../../lesson-player/lesson-place-contract";
import { activityAnswerSchema } from "../../library/activities/activity-answer-schema";
import {
  type MistakePracticeFinishInput,
  type MistakePracticeInput,
  type MistakePracticeProgress,
} from "../contract";
import { readFixedMistakeIds } from "./practice-runs";

const stepSchema = z.object({
  answerId: z.string().nullable(),
  debrief: z.boolean().optional(),
  mistakeId: z.string(),
  retry: z.object({ answer: activityAnswerSchema, result: lessonStepCheckResultSchema }).optional(),
});

const stepsSchema = z.array(
  z.union([stepSchema, z.object({ draft: practiceDraftSchema, mistakeId: z.string() })]),
);
export function roundPlace(round: MistakePracticeRound) {
  return stepsSchema.parse(round.steps).at(-1);
}

export function roundSteps(round: MistakePracticeRound) {
  return stepsSchema.parse(round.steps).filter((step) => "answerId" in step);
}

export function practiceScopeKey({ blockId, goalId, mockId, skillId }: MistakePracticeInput) {
  if (blockId) {
    return `block:${blockId}`;
  }

  if (mockId) {
    return `mock:${mockId}`;
  }

  return `notebook:${goalId ?? ""}:${skillId ?? ""}`;
}

/** A notebook run is the day's; a block's run goes on across days until its block is over. */
export function openPracticeRound({
  input,
  localDate,
  userId,
}: {
  input: MistakePracticeInput;
  localDate: Date;
  userId: string;
}) {
  return prisma.orm.public.MistakePracticeRound.where({
    endedAt: null,
    ...(!input.blockId && { localDate }),
    scope: practiceScopeKey(input),
    userId,
  }).first();
}

export async function readRoundProgress(
  round: MistakePracticeRound | null,
): Promise<MistakePracticeProgress[]> {
  if (!round) {
    return [];
  }

  const steps = roundSteps(round);
  const ids = steps.flatMap((step) => step.answerId ?? []);
  const { userId } = round;

  const [attempts, takes] =
    ids.length > 0
      ? await Promise.all([
          prisma.orm.public.Attempt.where({ userId })
            .where((attempt) => attempt.id.in(ids))
            .select("answer", "id", "isCorrect")
            .all(),
          prisma.orm.public.SpokenTake.where({ surface: "replay", userId })
            .where((take) => take.id.in(ids))
            .select("disputedAt", "id")
            .all(),
        ])
      : [[], []];

  const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]));
  const held = new Map(takes.map((take) => [take.id, take]));

  return steps.map(({ answerId }) => {
    const attempt = answerId ? byId.get(answerId) : null;
    const take = answerId ? held.get(answerId) : null;
    const disputed = Boolean(answerId && !attempt && (!take || take.disputedAt));

    const neutral =
      !answerId || disputed || (isJsonObject(attempt?.answer) && attempt.answer.dontKnow === true);

    const checked = attempt?.isCorrect ? "right" : "wrong";

    return {
      answerId,
      disputed,
      fixed: attempt ? readFixedMistakeIds(attempt.answer).length : 0,
      verdict: neutral ? "read" : checked,
    };
  });
}

type RoundWrite = MistakePracticeInput & { roundId?: string };

/** Written under the learner lock in the transaction that records the attempt or holds the take. */
export async function recordRoundStep(
  tx: TransactionClient,
  {
    answerId,
    debrief,
    mistakeId,
    run,
    userId,
  }: {
    answerId: string | null;
    debrief?: boolean;
    mistakeId: string;
    run?: RoundWrite;
    userId: string;
  },
) {
  if (!run?.roundId) {
    return true;
  }

  const round = await tx.orm.public.MistakePracticeRound.where({
    endedAt: null,
    id: run.roundId,
    scope: practiceScopeKey(run),
    userId,
  }).first();

  if (!round || !listOf(round.mistakeIds).includes(mistakeId)) {
    return false;
  }

  const steps = roundSteps(round);
  const prior = steps.find((step) => step.mistakeId === mistakeId);

  if (prior) {
    return prior.answerId === answerId;
  }

  await found(
    tx.orm.public.MistakePracticeRound.where({ id: round.id, userId }).updateAll({
      steps: [...steps, { answerId, mistakeId, ...(debrief && { debrief: true }) }],
    }),
  );

  return true;
}

export async function completionRound(input: MistakePracticeFinishInput, userId: string) {
  const round = input.roundId
    ? await prisma.orm.public.MistakePracticeRound.where({
        id: input.roundId,
        scope: practiceScopeKey(input),
        userId,
      }).first()
    : null;

  if (input.roundId && !round && !(input.blockId && input.answerIds.length === 0)) {
    return null;
  }

  const answerIds = round
    ? roundSteps(round).flatMap((step) => step.answerId ?? [])
    : input.answerIds;

  return { answerIds, round };
}
export async function closePracticeRound(round: MistakePracticeRound | null) {
  if (!round || round.endedAt) {
    return true;
  }

  const { userId } = round;

  return writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.orm.public.MistakePracticeRound.where({
      id: round.id,
      userId,
    }).firstOrThrow();

    if (roundSteps(current).length !== roundSteps(round).length) {
      return unchanged(false);
    }

    if (current.endedAt) {
      return unchanged(true);
    }

    await found(
      tx.orm.public.MistakePracticeRound.where({ id: round.id, userId }).updateAll({
        endedAt: new Date(),
      }),
    );

    return true;
  });
}
