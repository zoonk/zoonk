import "server-only";
import { randomUUID } from "node:crypto";
import {
  type Goal,
  type GoalKind,
  type ResearchUploadReason,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { type ExamDocument, getExamDocument } from "../../exams/exam-document";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { getLearnerSession } from "../../users/get-session";
import { type ResearchAccess, getResearchAccess } from "../exams/research-access";
import { linkGoalSources } from "./link-goal-sources";
import { getSourceReadStatus, sourceReadStatusFields } from "./source-read-status";

export type GoalUploadRequest = {
  examDocument: ExamDocument;
  goalId: string;
  goalKind: GoalKind;
  language: string;
  reason: ResearchUploadReason;
  unreadableUpload: { title: string } | null;
};

async function findLatestUnreadableUpload(goalId: string) {
  const latest = await db.query.goalSources.findFirst({
    columns: {},
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { answeredAt: "desc", source: { hasReadableText: "desc" }, sourceId: "asc" },
    where: { answeredAt: { isNotNull: true }, goalId, origin: "upload" },
    with: { source: { columns: { ...sourceReadStatusFields.columns, title: true } } },
  });

  return latest && getSourceReadStatus(latest.source) === "unreadable"
    ? { title: latest.source.title }
    : null;
}

export async function toGoalUploadRequest(goal: Goal): Promise<GoalUploadRequest | null> {
  if (!goal.researchUploadReason) {
    return null;
  }

  return {
    examDocument: getExamDocument(goal),
    goalId: goal.id,
    goalKind: goal.kind,
    language: goal.language,
    reason: goal.researchUploadReason,
    unreadableUpload: await findLatestUnreadableUpload(goal.id),
  };
}

export type ResearchUploadAnswerKey = { answerId: string; userId: string };

type ResearchUploadAccess = ResearchAccess & { pendingUploadAnswer?: ResearchUploadAnswerKey };

type ResearchUploadRefusal =
  | { status: "alreadyAnswered" }
  | { status: "noUploadRequest" }
  | { status: "unreadable" };

export async function dismissGoalUploadRequest({
  goalId,
}: {
  goalId: string;
}): Promise<{ status: "dismissed" | "notFound" | "unauthorized" }> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  await writeLearnerChange({ userId: owned.userId }, async (tx) => {
    const { rowCount } = await tx
      .update(tables.goals)
      .set({ researchUploadReason: null })
      .where(
        matching.goals({
          id: goalId,
          researchUploadReason: { isNotNull: true },
          userId: owned.userId,
        }),
      );

    return rowCount ? null : unchanged(null);
  });

  revalidateCacheTags([getGoalsCacheTag(owned.userId)]);

  return { status: "dismissed" };
}

async function linkRequestedUploads({
  access,
  goalId,
  userId,
}: {
  access: Extract<ResearchUploadAccess, { status: "ready" }>;
  goalId: string;
  userId: string;
}): Promise<Extract<ResearchUploadAccess, { status: "ready" }> | ResearchUploadRefusal> {
  const answered = await writeLearnerChange<
    Extract<ResearchUploadAccess, { status: "ready" }>,
    ResearchUploadRefusal
  >({ userId }, async (transaction) => {
    const goal = await transaction.query.goals.findFirst({
      columns: { researchUploadReason: true },
      where: { id: goalId, userId },
    });

    if (!goal?.researchUploadReason) {
      return unchanged({ status: "noUploadRequest" } as const);
    }

    await linkGoalSources(transaction, {
      goalId,
      origin: "upload",
      sourceIds: access.sourceIds,
      userId,
    });

    const claimed = await transaction
      .update(tables.goalSources)
      .set({ answeredAt: new Date() })
      .where(
        matching.goalSources({
          answeredAt: { isNull: true },
          goalId,
          sourceId: { in: [...access.sourceIds] },
        }),
      )
      .returning({ sourceId: tables.goalSources.sourceId });

    const sources = await transaction.query.sources.findMany({
      columns: { ...sourceReadStatusFields.columns, id: true },
      where: { id: { in: [...access.sourceIds] } },
    });

    const statuses = new Map(sources.map((source) => [source.id, getSourceReadStatus(source)]));
    const claimedSourceIds = claimed.map(({ sourceId }) => sourceId);
    const idsToCheck = claimedSourceIds.length > 0 ? claimedSourceIds : access.sourceIds;

    if (
      !idsToCheck.some((id) => statuses.get(id) === "readable" || statuses.get(id) === "reading")
    ) {
      return unchanged({ status: "unreadable" } as const);
    }

    if (claimedSourceIds.length === 0) {
      return unchanged({ status: "alreadyAnswered" } as const);
    }

    foundRow(
      await transaction
        .update(tables.goals)
        .set({ researchUploadReason: null })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );

    const answerId = randomUUID();

    await recordFollowUps({
      db: transaction,
      followUps: [
        {
          input: {
            answerId,
            claimedSourceIds,
            goalId,
            reason: goal.researchUploadReason,
            sourceIds: access.sourceIds,
          },
          kind: "answerResearchUpload",
        },
      ],
      userId,
    });

    return { ...access, pendingUploadAnswer: { answerId, userId } };
  });

  if (answered.status === "ready") {
    revalidateCacheTags([getGoalsCacheTag(userId)]);
  }

  return answered;
}

type ResearchStart =
  | Exclude<ResearchUploadAccess, { status: "ready" }>
  | ResearchUploadRefusal
  | (Extract<ResearchUploadAccess, { status: "ready" }> & {
      onboardingMissions: OnboardingMissionsView | null;
    });

export async function answerGoalUploadRequest({
  goalId,
  sourceIds = [],
}: {
  goalId: string;
  sourceIds?: string[];
}): Promise<ResearchStart> {
  const [access, session] = await Promise.all([
    getResearchAccess({ goalId, sourceIds }),
    getLearnerSession(),
  ]);

  if (access.status !== "ready") {
    return access;
  }

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (access.sourceIds.length === 0) {
    return { ...access, onboardingMissions: await loadOnboardingMissionsView({ goalId, userId }) };
  }

  const { finished, result } = await trackFinishedMissions(() =>
    linkRequestedUploads({ access, goalId, userId }),
  );

  if (result.status !== "ready") {
    return result;
  }

  return {
    ...result,
    onboardingMissions: await loadOnboardingMissionsView({ finished, goalId, userId }),
  };
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function recordGoalResearchRun({
  goalId,
  runId,
}: {
  goalId: string;
  runId: string;
}): Promise<void> {
  await db.update(tables.goals).set({ researchRunId: runId }).where(eq(tables.goals.id, goalId));
}

/**
 * A learn goal's `classMaterial` comes from the learner's own words, so only their upload or "Not
 * now" ends it, never what research found. Any other ask is research's.
 */
function isLearnersOwnAsk({ kind, researchUploadReason }: Goal): boolean {
  return kind === "learn" && researchUploadReason === "classMaterial";
}

/**
 * Internal workflow bridge: the public boundary must already have authorized the goal. A run another
 * one followed, such as the one reading the learner's upload, has nothing left to ask.
 */
export async function recordGoalResearchOutcome({
  goalId,
  runId,
  uploadReason,
}: {
  goalId: string;
  runId: string;
  uploadReason: ResearchUploadReason | null;
}): Promise<void> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId } });

  if (!goal) {
    return;
  }

  await writeLearnerChange({ userId: goal.userId }, async (tx) => {
    const current = await tx.query.goals.findFirst({ where: { id: goalId, userId: goal.userId } });

    const superseded = current?.researchRunId && current.researchRunId !== runId;

    if (
      !current ||
      superseded ||
      current.researchUploadReason === uploadReason ||
      isLearnersOwnAsk(current)
    ) {
      return unchanged(null);
    }

    const { rowCount } = await tx
      .update(tables.goals)
      .set({ researchUploadReason: uploadReason })
      .where(matching.goals({ id: goalId, userId: goal.userId }));

    return rowCount ? null : unchanged(null);
  });
}
