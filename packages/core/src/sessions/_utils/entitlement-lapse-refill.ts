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
import { loadWeeklyQuiz } from "../../checkpoints/_utils/weekly-conversation";
import { sumBlockMinutes } from "../block-minutes";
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
  quizzes: StudySessionBlock[];
};

class RefillInputsChangedError extends Error {
  override name = "RefillInputsChangedError";
}

async function toWeeklyQuizzes({
  calls,
  goal,
}: {
  calls: readonly StudySessionBlock[];
  goal: Goal;
}): Promise<EntitlementRefill["quizzes"]> {
  const now = new Date();

  const quizzes = await Promise.all(
    calls.flatMap((call) => {
      const payload = readBlockPayload(call);
      const { checkpoint } = payload;

      if (checkpoint?.kind !== "weekly" || checkpoint.weeklyActivity || checkpoint.unitCall) {
        return [];
      }

      return loadWeeklyQuiz({
        checkpoint,
        examBlueprintId: goal.examBlueprintId,
        now,
        payload,
        userId: goal.userId,
      }).then((quiz) => (quiz ? { ...call, ...quiz } : null));
    }),
  );

  return quizzes.filter((quiz) => quiz !== null);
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
  const quizzes = await toWeeklyQuizzes({ calls: locked, goal });

  const quizIds = new Set(quizzes.map((block) => block.id));
  const lockedIds = locked.filter((block) => !quizIds.has(block.id)).map((block) => block.id);

  const replaced = new Set(
    session.blocks.flatMap((block) => readBlockPayload(block).entitlementReplacementFor),
  );

  const replacesTime = !lockedIds.every((id) => replaced.has(id));

  if (!replacesTime && quizzes.length === 0) {
    return null;
  }

  const basis = await prisma.plan.findUnique({
    select: { id: true, inputVersion: true, version: true },
    where: { goalId: goal.id },
  });

  if (!basis) {
    return null;
  }

  const { blocks: planned, plannedMinutes } = replacesTime
    ? await planRestOfDayWithPlan({
        day: { goal, session: { ...session, goal }, timeZone },
        kept: [...kept, ...quizzes],
        readSubscription,
      })
    : { blocks: [], plannedMinutes: 0 };

  const lessons = planned
    .filter((block) => block.kind === "learn")
    .map((block) => ({
      ...block,
      payload: { ...block.payload, entitlementReplacementFor: lockedIds },
    }));

  if (lessons.length === 0 && quizzes.length === 0) {
    return null;
  }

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
          sumBlockMinutes(
            session.blocks.filter((block) => !keptIds.has(block.id) && !quizIds.has(block.id)),
          )
        : session.plannedMinutes -
          sumBlockMinutes(locked.filter((block) => quizIds.has(block.id))) +
          sumBlockMinutes(quizzes),
    quizzes,
  };
}

/** Learner POST only; concurrent Opens append the previewed work once. */
export async function persistEntitlementLapseRefill({
  goal,
  matches,
  session,
  timeZone,
}: {
  goal: Goal;
  matches?: (blocks: readonly DayBlockInput[]) => boolean;
  session: StudySessionRow;
  timeZone: string;
}): Promise<StudySessionRow | null> {
  const refill = await planEntitlementLapseRefill({ goal, session, timeZone });

  if (!refill || (matches && !matches(refill.blocks))) {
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
