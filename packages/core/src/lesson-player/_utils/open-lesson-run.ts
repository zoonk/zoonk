import "server-only";
import {
  type LearningEvent,
  type TransactionClient,
  db,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import {
  lockLearner,
  lockLearnerPlans,
  markLockedPlanInputsChanged,
} from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type UsageDecision } from "../../entitlements/contract";
import { findActiveGoalId } from "../../goals/_utils/goal-view";
import { markOpeningStarted } from "../../goals/_utils/ready-opening";
import { adoptStudyZone } from "../../learner/_utils/goal-time-zone";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { oweLessonFigures } from "../../lesson-questions/figures/claim-figures";
import { startLearningEvent } from "../../stats/record-learning-event";
import { readPathOnboarding } from "../../view-models/onboarding/get-onboarding";
import { startLessonClock } from "./lesson-clock";
import { isOwnExplanation } from "./lesson-rows";
import { getRunStudySessionId } from "./lesson-runs";
import { findResumableRun, moveRun } from "./resumable-run";

const LIBRARY_LESSON_KIND = "library";

type StartClaim = { lessonId: string; viewer: EntitlementViewer } | null;

type RefusedStart = {
  refused: Exclude<UsageDecision, { status: "allowed" }> | { status: "setupRequired" };
};

type OpenedRun = { clockId: string | null; isNew: boolean; run: LearningEvent };
type ReopenedRun = Omit<OpenedRun, "isNew"> | { stale: true };

type RunSource = {
  askedRedoBlockId: string | null;
  /** A claim from the client, checked against the learner's own goals. */
  goalId?: string;
  lesson: { homeChapterId: string | null; id: string; planItems: unknown[]; title: string };
  now: Date;
  studySessionId: string | null;
  timeZone?: string;
  userId: string;
};

/**
 * A lesson opened from no goal counts for the active one without moving a run it already has,
 * unless it is that goal's lesson 1 before the reveal: the visit that starts a goal is that goal's,
 * so its "See plan" opens it.
 */
async function findRunGoal({
  goalId,
  lessonId,
  studySessionId,
  userId,
}: {
  goalId?: string;
  lessonId: string;
  studySessionId: string | null;
  userId: string;
}): Promise<{ chosen: boolean; goalId: string | null }> {
  const [session, opened] = await Promise.all([
    studySessionId
      ? db.query.studySessions.findFirst({
          columns: { goalId: true },
          where: { id: studySessionId, userId },
        })
      : null,
    goalId
      ? db.query.goals.findFirst({ columns: { id: true }, where: { id: goalId, userId } })
      : null,
  ]);

  const chosen = session?.goalId ?? opened?.id;

  if (chosen) {
    return { chosen: true, goalId: chosen };
  }

  const active = await findActiveGoalId(userId);

  const opens =
    active !== null &&
    (await db.$count(
      tables.goals,
      matching.goals({ id: active, openingLessonId: lessonId, planRevealedAt: { isNull: true } }),
    )) > 0;

  return { chosen: opens, goalId: active };
}

/** A goal's lesson 1 waits for the questions its plan can't be made without, however it was offered. */
async function waitsForRequiredSetup({
  goalId,
  lessonId,
  userId,
}: {
  goalId: string;
  lessonId: string;
  userId: string;
}): Promise<boolean> {
  const goal = await db.query.goals.findFirst({
    where: { id: goalId, openingLessonId: lessonId, openingStartedAt: { isNull: true }, userId },
  });

  if (!goal) {
    return false;
  }

  const read = await readPathOnboarding({ owned: { goal, status: "ready", userId } });
  return read.status === "ready" && read.onboarding.required.length > 0;
}

/** Opening the goal's lesson 1 for it is the goal's start, even when the learner tried it before. */
function markGoalStart({
  goalId,
  lessonId,
  now,
  tx,
}: {
  goalId: string | null;
  lessonId: string;
  now: Date;
  tx: TransactionClient;
}): Promise<boolean> {
  return goalId ? markOpeningStarted(tx, { goalId, lessonId, now }) : Promise.resolve(false);
}

/**
 * Claims inside the run's own write, so a start waits for the learner's lock once for both and is
 * charged only when its run opens.
 */
async function claimStart({
  claim,
  goalId,
  tx,
}: {
  goalId: string | null;
  claim: StartClaim;
  tx: TransactionClient;
}): Promise<RefusedStart | { recorded: boolean }> {
  if (!claim) {
    return { recorded: false };
  }

  const { decision, recorded } = await claimUsageInWrite({
    kind: "lessonStart",
    subject: { goalId },
    targetId: claim.lessonId,
    transaction: tx,
    viewer: claim.viewer,
  });

  if (decision.status !== "allowed") {
    return { refused: decision };
  }

  const drawings =
    goalId && (await oweLessonFigures({ ...claim, goalId, tx, userId: claim.viewer.userId }));

  return { recorded: recorded || Boolean(drawings && drawings.recorded) };
}

export async function reopenRunClock({
  claim,
  goalId = null,
  isPlaced = () => true,
  lessonId,
  now = new Date(),
  run,
  userId,
}: {
  claim: StartClaim;
  /** The goal this start is for, which it starts when the lesson is that goal's lesson 1. */
  goalId?: string | null;
  isPlaced?: (run: LearningEvent) => boolean;
  lessonId: string;
  now?: Date;
  run: LearningEvent;
  userId: string;
}): Promise<ReopenedRun | RefusedStart> {
  return writeLearnerChange<ReopenedRun | RefusedStart>({ userId }, async (tx) => {
    const current = foundRow(await tx.query.learningEvents.findFirst({ where: { id: run.id } }));

    if (current.endedAt || !isPlaced(current)) {
      return unchanged({ stale: true });
    }

    const usage = await claimStart({ claim, goalId: current.goalId, tx });

    if ("refused" in usage) {
      return unchanged(usage);
    }

    const clockId = await startLessonClock({ lessonId, run: current, tx, userId });
    const started = await markGoalStart({ goalId, lessonId, now, tx });
    const result = { clockId, run: current };
    return clockId || usage.recorded || started ? result : unchanged(result);
  });
}

async function openRun({
  askedRedoBlockId,
  claim,
  goalId: openedFrom,
  lesson,
  now,
  studySessionId,
  timeZone,
  userId,
}: RunSource & { claim: StartClaim }): Promise<OpenedRun | RefusedStart> {
  const { chosen, goalId } = await findRunGoal({
    goalId: openedFrom,
    lessonId: lesson.id,
    studySessionId,
    userId,
  });

  const existing = await findResumableRun(db, {
    askedRedoBlockId,
    goalId,
    lessonId: lesson.id,
    now,
    userId,
  });

  if (chosen && goalId && (await waitsForRequiredSetup({ goalId, lessonId: lesson.id, userId }))) {
    return { refused: { status: "setupRequired" } };
  }

  const isPlaced = (run: LearningEvent) =>
    (!chosen || run.goalId === goalId) &&
    (!studySessionId || getRunStudySessionId(run) === studySessionId);

  if (existing && isPlaced(existing)) {
    const reopened = await reopenRunClock({
      claim,
      goalId,
      isPlaced,
      lessonId: lesson.id,
      now,
      run: existing,
      userId,
    });

    if ("refused" in reopened) {
      return reopened;
    }

    if ("run" in reopened) {
      return { ...reopened, isNew: false };
    }
  }

  return db.transaction(async (tx) => {
    const planIds = await lockLearnerPlans(tx, { userIds: [userId] });
    await lockLearner(tx, { userId });
    const usage = await claimStart({ claim, goalId, tx });

    if ("refused" in usage) {
      return usage;
    }

    await markGoalStart({ goalId, lessonId: lesson.id, now, tx });

    const resumable = await findResumableRun(tx, {
      askedRedoBlockId,
      goalId,
      lessonId: lesson.id,
      now,
      userId,
    });

    if (resumable && isPlaced(resumable)) {
      const clockId = await startLessonClock({ lessonId: lesson.id, run: resumable, tx, userId });
      return { clockId, isNew: false, run: resumable };
    }

    await markLockedPlanInputsChanged(tx, { planIds });

    if (resumable) {
      const run = await moveRun({ goalId, now, run: resumable, studySessionId, tx, userId });

      return {
        clockId: await startLessonClock({ lessonId: lesson.id, run, tx, userId }),
        isNew: false,
        run,
      };
    }

    const run = await startLearningEvent(tx, {
      contentIds: {
        lessonId: lesson.id,
        ...(askedRedoBlockId && { askedRedoBlockId }),
        ...(lesson.homeChapterId && { chapterId: lesson.homeChapterId }),
        ...(studySessionId && { studySessionId }),
      },
      goalId,
      kind: "lesson",
      lessonKind: LIBRARY_LESSON_KIND,
      startedAt: now,
      timeZone: await adoptStudyZone(tx, { goalId, now, timeZone, userId }),
      titleSnapshot: lesson.title,
      userId,
    });

    return {
      clockId: await startLessonClock({ lessonId: lesson.id, run, tx, userId }),
      isNew: true,
      run,
    };
  });
}

/** Resumes the learner's recent run of the lesson or starts one, charging the start in the same write. */
export async function openLessonRun(source: RunSource): Promise<OpenedRun | RefusedStart> {
  // Quick explanations already claimed their own allowance and must not consume a lesson allowance too.
  const viewer = isOwnExplanation(source.lesson) ? null : await getEntitlementViewer();

  if (!viewer && !isOwnExplanation(source.lesson)) {
    return { refused: { status: "unauthorized" } };
  }

  const opened = await openRun({
    ...source,
    claim: viewer && { lessonId: source.lesson.id, viewer },
  });

  if (!("refused" in opened)) {
    revalidateCacheTags([getAllowanceCacheTag(source.userId), getGoalsCacheTag(source.userId)]);
  }

  return opened;
}
