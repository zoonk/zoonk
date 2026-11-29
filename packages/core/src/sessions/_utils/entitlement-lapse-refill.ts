import "server-only";
import { type Goal, type StudySessionBlock, prisma } from "@zoonk/db";
import {
  type findActiveSubscription,
  findActiveSubscriptionForUser,
} from "../../auth/subscription";
import {
  arePhaseChallengesRequired,
  shouldRefillAfterEntitlementLapse,
  withoutLockedPhaseChallenges,
} from "../../checkpoints/_utils/phase-challenge-access";
import { readBlockPayload } from "../block-payload";
import { hasSameBlocks } from "./day-block-content";
import { type DayBlockInput } from "./day-block-view";
import { withSessionAppendLock } from "./extra-blocks";
import { hasSameGoalInputs } from "./goal-input-snapshot";
import { planRestOfDayWithPlan } from "./refresh-day-session";
import { STUDY_SESSION_INCLUDE, type StudySessionRow } from "./study-session-access";

type EntitlementRefill = {
  plannedMinutes: number;
  basis: { id: string; inputVersion: number; version: number };
  blocks: DayBlockInput[];
  lessons: Awaited<ReturnType<typeof planRestOfDayWithPlan>>["blocks"];
  /** Weekly calls the learner can no longer take, each turned into the weekly questions in its own block. */
  quizzes: (DayBlockInput & { id: string })[];
};

class RefillInputsChangedError extends Error {
  override name = "RefillInputsChangedError";
}

function isPendingWeeklyCall(block: Pick<StudySessionBlock, "payload" | "status">): boolean {
  return block.status === "pending" && readBlockPayload(block).checkpoint?.kind === "weekly";
}

/** The day's own weekly questions, as the day would build them now, take the weekly call's place. */
function toWeeklyQuizzes({
  calls,
  planned,
}: {
  calls: readonly StudySessionBlock[];
  planned: Awaited<ReturnType<typeof planRestOfDayWithPlan>>["blocks"];
}): EntitlementRefill["quizzes"] {
  return calls.flatMap((call) => {
    const { planItemId } = readBlockPayload(call);

    const quiz = planned.find(
      (block) =>
        block.kind === "checkpoint" &&
        readBlockPayload(block).checkpoint?.kind === "weekly" &&
        readBlockPayload(block).planItemId === planItemId,
    );

    return quiz
      ? [{ ...call, estimatedMinutes: quiz.estimatedMinutes, payload: quiz.payload }]
      : [];
  });
}

function sumMinutes(blocks: readonly Pick<StudySessionBlock, "estimatedMinutes">[]): number {
  return blocks.reduce((sum, block) => sum + (block.estimatedMinutes ?? 0), 0);
}

/** Only an entitlement lapse may refill an already-shown day; preview and Open must share the plan. */
export async function planEntitlementLapseRefill({
  goal,
  phaseChallengesRequired,
  readSubscription,
  session,
  timeZone,
}: {
  goal: Goal;
  phaseChallengesRequired?: boolean;
  readSubscription?: typeof findActiveSubscription;
  session: Omit<StudySessionRow, "goal">;
  timeZone: string;
}): Promise<EntitlementRefill | null> {
  if (goal.kind !== "language" || session.status === "completed") {
    return null;
  }

  if (
    !shouldRefillAfterEntitlementLapse({ blocks: session.blocks, phaseChallengesRequired: false })
  ) {
    return null;
  }

  const required =
    phaseChallengesRequired ??
    (await arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription,
      userId: session.userId,
    }));

  if (
    !shouldRefillAfterEntitlementLapse({
      blocks: session.blocks,
      phaseChallengesRequired: required,
    })
  ) {
    return null;
  }

  const kept = withoutLockedPhaseChallenges({
    blocks: session.blocks,
    phaseChallengesRequired: required,
  });

  const keptIds = new Set(kept.map((block) => block.id));
  const locked = session.blocks.filter((block) => !keptIds.has(block.id));
  const calls = locked.filter((block) => isPendingWeeklyCall(block));
  const hidden = locked.filter((block) => !isPendingWeeklyCall(block));
  const lockedIds = hidden.map((block) => block.id);

  const replaced = new Set(
    session.blocks.flatMap((block) => readBlockPayload(block).entitlementReplacementFor),
  );

  const replacesTime = !lockedIds.every((id) => replaced.has(id));

  if (!replacesTime && calls.length === 0) {
    return null;
  }

  const basis = await prisma.plan.findUnique({
    select: { id: true, inputVersion: true, version: true },
    where: { goalId: goal.id },
  });

  if (!basis) {
    return null;
  }

  const { blocks: planned, plannedMinutes } = await planRestOfDayWithPlan({
    day: { goal, session: { ...session, goal }, timeZone },
    kept,
    readSubscription,
  });

  const quizzes = toWeeklyQuizzes({ calls, planned });

  const lessons = replacesTime
    ? planned
        .filter((block) => block.kind === "learn")
        .map((block) => ({
          ...block,
          payload: { ...block.payload, entitlementReplacementFor: lockedIds },
        }))
    : [];

  if (lessons.length === 0 && quizzes.length === 0) {
    return null;
  }

  const quizIds = new Set(quizzes.map((block) => block.id));
  const firstPosition = Math.max(-1, ...session.blocks.map((block) => block.position)) + 1;

  return {
    basis,
    blocks: [
      ...session.blocks.flatMap((block) =>
        keptIds.has(block.id) ? [block] : quizzes.filter((quiz) => quiz.id === block.id),
      ),
      ...lessons.map((block, index) => ({
        ...block,
        brainPower: 0,
        position: firstPosition + index,
        status: "pending" as const,
      })),
    ],
    lessons,
    plannedMinutes:
      lessons.length > 0
        ? plannedMinutes +
          sumMinutes(
            session.blocks.filter((block) => !keptIds.has(block.id) && !quizIds.has(block.id)),
          )
        : session.plannedMinutes -
          sumMinutes(calls.filter((block) => quizIds.has(block.id))) +
          sumMinutes(quizzes),
    quizzes,
  };
}

/** Learner POST only; concurrent Opens append the previewed work once. */
export async function persistEntitlementLapseRefill({
  goal,
  session,
  timeZone,
}: {
  goal: Goal;
  session: StudySessionRow;
  timeZone: string;
}): Promise<StudySessionRow | null> {
  const refill = await planEntitlementLapseRefill({ goal, session, timeZone });

  if (!refill) {
    return session;
  }

  try {
    await withSessionAppendLock({
      plan: { id: refill.basis.id, write: true },
      run: async ({ session: locked, transaction }) => {
        if (
          locked.goal?.status !== "active" ||
          !hasSameGoalInputs({ current: locked.goal, planned: goal })
        ) {
          throw new RefillInputsChangedError();
        }

        if (
          locked.status === "completed" ||
          !hasSameBlocks({ locked: locked.blocks, read: session.blocks })
        ) {
          return false;
        }

        const current = await transaction.plan.findUnique({
          select: { inputVersion: true, version: true },
          where: { id: refill.basis.id },
        });

        if (
          !current ||
          current.version !== refill.basis.version ||
          current.inputVersion !== refill.basis.inputVersion + 1
        ) {
          throw new RefillInputsChangedError();
        }

        if (
          await findActiveSubscriptionForUser({
            client: transaction,
            now: new Date(),
            userId: session.userId,
          })
        ) {
          return false;
        }

        const position = Math.max(-1, ...locked.blocks.map((block) => block.position)) + 1;

        await Promise.all(
          refill.quizzes.map((quiz) =>
            transaction.studySessionBlock.update({
              data: { estimatedMinutes: quiz.estimatedMinutes, payload: quiz.payload ?? undefined },
              where: { id: quiz.id },
            }),
          ),
        );

        await transaction.studySessionBlock.createMany({
          data: refill.lessons.map((block, index) => ({
            ...block,
            position: position + index,
            sessionId: session.id,
          })),
        });

        await transaction.studySession.update({
          data: { plannedMinutes: refill.plannedMinutes },
          where: { id: session.id },
        });

        return true;
      },
      session,
    });
  } catch (error) {
    if (error instanceof RefillInputsChangedError) {
      return null;
    }

    throw error;
  }

  return prisma.studySession.findUniqueOrThrow({
    include: STUDY_SESSION_INCLUDE,
    where: { id: session.id },
  });
}
