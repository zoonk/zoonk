import "server-only";
import { randomUUID } from "node:crypto";
import { type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { withoutLockedPhaseChallenges } from "../checkpoints/_utils/phase-challenge-access";
import { getWritingAttemptId } from "../exams/essays/_utils/writing-attempt-id";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadRecordedBlockPractice } from "../mistakes/_utils/practice-runs";
import { settleLockedPracticeRun } from "../mistakes/_utils/settle-practice-run";
import { toIsoDate } from "../plans/planner/plan-calendar";
import { getSession } from "../users/get-session";
import { getBlockSkip, isStudyBlockSkipDayOpen } from "./_utils/block-skip";
import { lockStudyBlockClocks, pausedBlockTiming } from "./_utils/block-timing";
import { completeDrillBlock } from "./_utils/complete-drill-block";
import { oweStartedDaySettlements } from "./_utils/owe-started-day-settlements";
import { trackQuestionBlockCompleted } from "./_utils/session-events";
import { lockSessionQueue } from "./_utils/session-queue-lock";
import {
  type QuestionBlockSettlement,
  settleLockedQuestionBlock,
} from "./_utils/settle-question-block";
import { findTargetSession, resolveRef } from "./_utils/study-block-skip-target";
import { type StudySessionRow } from "./_utils/study-session-access";
import {
  type BlockPayload,
  getBlockItemIds,
  isLearnerSkipped,
  readBlockPayload,
} from "./block-payload";
import {
  type SetStudyBlockSkippedInput,
  type SetStudyBlockSkippedResult,
} from "./set-study-block-skipped-contract";

type SkipWriteResult =
  | SetStudyBlockSkippedResult
  | {
      block: StudySessionBlock;
      session: StudySessionRow;
      settlement: QuestionBlockSettlement;
      status: "settled";
    };

async function hasProtectedAnswers(
  tx: TransactionClient,
  { block, payload, userId }: { block: StudySessionBlock; payload: BlockPayload; userId: string },
): Promise<boolean> {
  if (block.kind === "checkpoint") {
    if (payload.checkpointAnswers.length > 0) {
      return true;
    }

    const itemIds = getBlockItemIds(payload);

    return (
      itemIds.length > 0 &&
      Boolean(
        await tx.attempt.findFirst({
          select: { id: true },
          where: {
            fromLesson: false,
            itemId: { in: itemIds },
            studySessionId: block.sessionId,
            userId,
          },
        }),
      )
    );
  }

  const [itemId] = payload.itemIds;
  const admissionId = payload.writing?.admissionId;

  return (
    block.kind === "produce" &&
    Boolean(
      itemId &&
      admissionId &&
      (await tx.attempt.findUnique({
        select: { id: true },
        where: { id: getWritingAttemptId({ admissionId, itemId }), userId },
      })),
    )
  );
}

async function settleBeforeSkip(
  tx: TransactionClient,
  input: {
    block: StudySessionBlock;
    payload: BlockPayload;
    session: StudySessionRow;
    timeZone: string;
    userId: string;
  },
) {
  const { block, payload, session, timeZone, userId } = input;

  if (payload.mistakeIds.length > 0) {
    const answers = await loadRecordedBlockPractice(tx, block, userId);

    if (answers.length === 0) {
      return null;
    }

    await settleLockedPracticeRun(tx, { answers, goalId: session.goalId, timeZone, userId });
    await completeDrillBlock(tx, { ...input, now: new Date(), settledBySkip: true });
    return { status: "settled" as const };
  }

  if (block.kind !== "review" && block.kind !== "practice") {
    return null;
  }

  const result = await settleLockedQuestionBlock(tx, { ...input, settledBySkip: true });

  return result.status === "ready"
    ? { settlement: result.settlement, status: "settled" as const }
    : null;
}

async function checkSkipChange(
  tx: TransactionClient,
  {
    block,
    dayOpen,
    goalKind,
    payload,
    skipRevision,
    skipped,
    userId,
  }: {
    block: StudySessionBlock;
    dayOpen: boolean;
    goalKind?: NonNullable<StudySessionRow["goal"]>["kind"];
    payload: BlockPayload;
    skipRevision: string | null;
    skipped: boolean;
    userId: string;
  },
): Promise<"ready" | "unchanged" | "changed" | "notSkippable"> {
  if (isLearnerSkipped(block) && skipped) {
    return "unchanged";
  }

  if (skipped && payload.settledBySkip) {
    return (payload.skipRevision ?? null) === skipRevision ? "unchanged" : "changed";
  }

  if (
    !dayOpen ||
    payload.checkpoint?.mock ||
    block.status === "completed" ||
    (block.status === "skipped" && !payload.skippedAt)
  ) {
    return "notSkippable";
  }

  if (!skipped && block.status !== "skipped") {
    return "unchanged";
  }

  if ((payload.skipRevision ?? null) !== skipRevision) {
    return "changed";
  }

  const protectedAnswers = await hasProtectedAnswers(tx, { block, payload, userId });

  return getBlockSkip({
    answered: protectedAnswers,
    block,
    dayOpen,
    goalKind,
    payload,
    writingSent: protectedAnswers,
  }) === (skipped ? "offer" : "putBack")
    ? "ready"
    : "notSkippable";
}

function matchesGoal({
  session,
  target,
}: {
  session: StudySessionRow;
  target: SetStudyBlockSkippedInput["target"];
}): boolean {
  return target.goalId === undefined || target.goalId === session.goalId;
}

export async function setStudyBlockSkipped(
  input: SetStudyBlockSkippedInput,
): Promise<SetStudyBlockSkippedResult> {
  const actor = await getSession();

  if (!actor) {
    return { status: "unauthorized" };
  }

  const userId = actor.user.id;
  const { skipped, skipRevision, target } = input;

  const found = await findTargetSession({
    maySave: skipped && skipRevision === null,
    now: new Date(),
    target,
    timeZone: input.timeZone,
    userId,
  });

  if (found.status !== "ready") {
    return { status: found.status };
  }

  const sessionId = found.session.id;

  const result = await writeLearnerChange<SkipWriteResult>(
    { planInputs: true, userId },
    async (tx) => {
      if (found.blockId) {
        await lockStudyBlockClocks({ blockId: found.blockId, tx, userId });
      }

      const session = await lockSessionQueue({ sessionId, tx });

      if (!session || session.userId !== userId || !matchesGoal({ session, target })) {
        return unchanged({ status: target.kind === "block" ? "notFound" : "changed" });
      }

      const blocks = withoutLockedPhaseChallenges({
        blocks: session.blocks,
        phaseChallengesRequired: found.required,
      });

      const block =
        target.kind === "ref"
          ? resolveRef(blocks, target.ref)
          : blocks.find((candidate) => candidate.id === target.blockId);

      if (!block) {
        return unchanged({ status: "changed" });
      }

      const timeZone = getAnswerTimeZone({ goal: session.goal, timeZone: input.timeZone });
      const now = new Date();
      const today = getDateInTimeZone({ date: now, timeZone });

      if (
        session.localDate.getTime() !== today.getTime() ||
        (target.shownDate && target.shownDate !== toIsoDate(today))
      ) {
        return unchanged({ status: "changed" });
      }

      const payload = readBlockPayload(block);

      const checked = await checkSkipChange(tx, {
        block,
        dayOpen: isStudyBlockSkipDayOpen({ now, session, timeZone }),
        goalKind: session.goal?.kind,
        payload,
        skipRevision,
        skipped,
        userId,
      });

      if (checked !== "ready") {
        return unchanged({ status: checked });
      }

      if (skipped) {
        const settled = await settleBeforeSkip(tx, { block, payload, session, timeZone, userId });

        if (settled) {
          return { ...settled, block, session };
        }
      }

      const restoredStatus = block.startedAt ? "active" : "pending";

      const { count } = await tx.studySessionBlock.updateMany({
        data: {
          payload: {
            ...payload,
            skipRevision: randomUUID(),
            skippedAt: skipped ? now.toISOString() : undefined,
            timing: { ...pausedBlockTiming({ block, now }), clock: null },
          },
          status: skipped ? "skipped" : restoredStatus,
        },
        where: { id: block.id, status: block.status },
      });

      if (count === 0) {
        return unchanged({ status: "changed" });
      }

      if (skipped) {
        await oweStartedDaySettlements(tx, [block]);
      }

      return { sessionId, status: "applied" as const };
    },
  );

  if (result.status === "settled") {
    if ("settlement" in result) {
      trackQuestionBlockCompleted({
        block: result.block,
        payload: readBlockPayload(result.block),
        session: result.session,
        settlement: result.settlement,
      });
    }

    return { status: "settled" };
  }

  return result;
}
