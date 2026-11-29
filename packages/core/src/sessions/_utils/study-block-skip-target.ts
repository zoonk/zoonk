import "server-only";
import { prisma } from "@zoonk/db";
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
import { type DayBlockInput, toDayBlockView } from "./day-block-view";
import { savePlannedDay } from "./open-planned-day";
import { toUnstartedBlocks } from "./plan-study-day";
import { findSavedDaySession } from "./saved-day-session";

type Target = SetStudyBlockSkippedInput["target"];

export function resolveRef<Block extends DayBlockInput>(
  blocks: readonly Block[],
  ref: DayBlockRef,
) {
  const resolved = resolveDayBlock({
    blocks: blocks.map((block) => ({
      ...toDayBlockView({ answeredItemIds: new Set(), block, blocks }),
      row: block,
    })),
    ref,
  });

  return resolved.status === "resolved" ? resolved.block.row : undefined;
}

export async function findTargetSession({
  now,
  maySave,
  target,
  timeZone: requestedTimeZone,
  userId,
}: {
  now: Date;
  maySave: boolean;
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

    return session
      ? { blockId: target.blockId, required: true, session, status: "ready" as const }
      : { status: "notFound" as const };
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
    return {
      blockId: resolveRef(saved.blocks, target.ref)?.id,
      required,
      session: saved,
      status: "ready" as const,
    };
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
