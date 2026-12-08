import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag, getUserProgressCacheTag } from "../cache/tags";
import {
  arePhaseChallengesRequired,
  withoutLockedPhaseChallenges,
} from "../checkpoints/_utils/phase-challenge-access";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readActiveSubscription } from "../learner/facts/subscription";
import { getSession } from "../users/get-session";
import { isStudyBlockSkipDayOpen } from "./_utils/block-skip";
import { loadBlockSkip } from "./_utils/load-block-skip";
import { loadSessionWritingTasks } from "./_utils/writing-block-tasks";
import { readBlockPayload } from "./block-payload";

export async function getStudyBlockSkipOffer(blockId: string) {
  "use cache: private";

  const actor = isUuid(blockId) ? await getSession() : null;

  if (!actor) {
    return null;
  }

  const userId = actor.user.id;

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  const [block, now] = await Promise.all([
    prisma.studySessionBlock.findFirst({
      include: {
        session: {
          select: {
            endedAt: true,
            goal: {
              select: {
                examBlueprintId: true,
                id: true,
                kind: true,
                language: true,
                status: true,
                timezone: true,
              },
            },
            localDate: true,
            status: true,
          },
        },
      },
      where: { id: blockId, session: { userId } },
    }),
    getRequestInstant(),
  ]);

  if (!block) {
    return null;
  }

  const { session } = block;
  const { goal, localDate } = session;

  if (!goal) {
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal });
  const dayOpen = isStudyBlockSkipDayOpen({ now, session, timeZone });
  const payload = readBlockPayload(block);
  const skip = await loadBlockSkip({ block, dayOpen, goalKind: goal.kind, payload, userId });

  if (skip !== "offer") {
    return null;
  }

  if (
    goal.kind === "language" &&
    withoutLockedPhaseChallenges({ blocks: [block], phaseChallengesRequired: false }).length ===
      0 &&
    !(await arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription: readActiveSubscription,
      userId,
    }))
  ) {
    return null;
  }

  if (block.kind === "produce" && goal.examBlueprintId && payload.writing) {
    const { removed } = await loadSessionWritingTasks({ session: { blocks: [block], goal } });

    if (removed.has(blockId)) {
      return null;
    }
  }

  return {
    block: {
      id: block.id,
      kind: block.kind,
      lessonId: block.lessonId,
      mistakesPractice: payload.mistakeIds.length > 0,
      patternId: payload.patternId,
      planItemId: payload.planItemId,
      skip,
      skipRevision: payload.skipRevision ?? null,
    },
    goalId: goal.id,
    localDate,
    sessionId: block.sessionId,
  };
}
