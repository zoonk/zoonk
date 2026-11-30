import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import {
  arePhaseChallengesRequired,
  withoutLockedPhaseChallenges,
} from "../../checkpoints/_utils/phase-challenge-access";
import { findGoalFor, getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { readBlockPayload } from "../block-payload";
import { type DayBlockRef, resolveDayBlock } from "../day-block";
import { type SetStudyBlockSkippedInput } from "../set-study-block-skipped-contract";
import { isStudyBlockSkipDayOpen } from "./block-skip";
import { type DayBlockInput, toDayBlockView } from "./day-block-view";
import { persistEntitlementLapseRefill } from "./entitlement-lapse-refill";
import { savePlannedDay } from "./open-planned-day";
import { toUnstartedBlocks } from "./plan-study-day";
import { findSavedDaySession } from "./saved-day-session";
import { persistSavedMockReview } from "./saved-mock-review";
import { type StudySessionRow } from "./study-session-access";

type Target = SetStudyBlockSkippedInput["target"];

export function resolveRef<Block extends DayBlockInput>(
  blocks: readonly Block[],
  ref: DayBlockRef,
) {
  const resolved = resolveDayBlock({
    blocks: blocks.map((block) => ({
      ...toDayBlockView({ answeredItemIds: new Set(), block, blocks, goalKind: null }),
      row: block,
    })),
    ref,
  });

  return resolved.status === "resolved" ? resolved.block.row : undefined;
}

async function findSavedSkipTarget({
  goal,
  maySave,
  now,
  ref,
  required,
  saved,
  timeZone,
}: {
  goal: Goal;
  maySave: boolean;
  now: Date;
  ref: DayBlockRef;
  required: boolean;
  saved: StudySessionRow;
  timeZone: string;
}) {
  const findVisibleBlockId = ({ blocks }: StudySessionRow) =>
    resolveRef(withoutLockedPhaseChallenges({ blocks, phaseChallengesRequired: required }), ref)
      ?.id;

  const blockId = findVisibleBlockId(saved);

  const persistPreview =
    goal.kind === "language" ? persistEntitlementLapseRefill : persistSavedMockReview;

  const session =
    blockId || !maySave || !isStudyBlockSkipDayOpen({ now, session: saved, timeZone })
      ? saved
      : await persistPreview({
          goal,
          matches: (blocks) => Boolean(resolveRef(blocks, ref)),
          session: saved,
          timeZone,
        });

  if (!session) {
    return { status: "changed" as const };
  }

  return {
    blockId: session === saved ? blockId : findVisibleBlockId(session),
    required,
    session,
    status: "ready" as const,
  };
}

export async function findTargetSession({
  now,
  maySave,
  showsMapReview,
  target,
  timeZone: requestedTimeZone,
  userId,
}: {
  now: Date;
  maySave: boolean;
  showsMapReview?: boolean;
  target: Target;
  timeZone: string | undefined;
  userId: string;
}) {
  if (target.kind === "block") {
    const valid = isUuid(target.blockId) && (target.goalId === undefined || isUuid(target.goalId));

    const session = valid
      ? await prisma.studySession.findFirst({
          include: { goal: true },
          where: { blocks: { some: { id: target.blockId } }, goalId: target.goalId, userId },
        })
      : null;

    if (!session) {
      return { status: "notFound" as const };
    }

    const required =
      !session.goal || (await arePhaseChallengesRequired({ goalKind: session.goal.kind, userId }));

    return { blockId: target.blockId, required, session, status: "ready" as const };
  }

  const owned = await findGoalFor({ goalId: target.goalId, userId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal } = owned;
  const timeZone = getAnswerTimeZone({ goal, timeZone: requestedTimeZone });
  const localDate = getDateInTimeZone({ date: now, timeZone });

  if (target.shownDate !== toIsoDate(localDate)) {
    return { status: "changed" as const };
  }

  if (goal.status !== "active") {
    return { status: "notSkippable" as const };
  }

  const [saved, required] = await Promise.all([
    findSavedDaySession({ goalId: goal.id, now, timeZone, userId }),
    arePhaseChallengesRequired({ goalKind: goal.kind, userId }),
  ]);

  if (saved) {
    return findSavedSkipTarget({ goal, maySave, now, ref: target.ref, required, saved, timeZone });
  }

  if (!maySave) {
    return { status: "changed" as const };
  }

  const opened = await savePlannedDay({
    goal,
    localDate,
    matches: (planned) => {
      const blocks = withoutLockedPhaseChallenges({
        blocks: toUnstartedBlocks(planned.blocks).map((block) => ({ ...block, brainPower: 0 })),
        phaseChallengesRequired: required,
      });

      const block = resolveRef(blocks, target.ref);
      return Boolean(block && !readBlockPayload(block).checkpoint?.mock);
    },
    now,
    showsMapReview,
    timeZone,
    userId,
  });

  return opened.status === "opened"
    ? {
        blockId: resolveRef(opened.session.blocks, target.ref)?.id,
        required,
        session: opened.session,
        status: "ready" as const,
      }
    : { status: "changed" as const };
}
