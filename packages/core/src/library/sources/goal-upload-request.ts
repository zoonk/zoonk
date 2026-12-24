import "server-only";
import { randomUUID } from "node:crypto";
import {
  type Goal,
  type GoalKind,
  type ResearchUploadReason,
  and,
  found,
  prisma,
  related,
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
import { SOURCE_READING, getSourceReadStatus } from "./source-read-status";

export type GoalUploadRequest = {
  examDocument: ExamDocument;
  goalId: string;
  goalKind: GoalKind;
  language: string;
  reason: ResearchUploadReason;
  unreadableUpload: { title: string } | null;
};

async function findLatestUnreadableUpload(goalId: string) {
  const uploads = await prisma.orm.public.GoalSource.where({ goalId, origin: "upload" })
    .where((link) => link.answeredAt.isNotNull())
    .orderBy([(link) => link.answeredAt.desc(), (link) => link.sourceId.asc()])
    .select("answeredAt")
    .include("source", (source) => source.select(...SOURCE_READING, "title"))
    .all();

  // Files sent together were answered at one moment, and one that can be read speaks for them all.
  const latest = uploads
    .filter((link) => link.answeredAt?.getTime() === uploads[0]?.answeredAt?.getTime())
    .map((link) => related(link.source));

  const source = latest.find((upload) => upload.hasReadableText) ?? latest[0];

  return source && getSourceReadStatus(source) === "unreadable" ? { title: source.title } : null;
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
    const count = await tx.orm.public.Goal.where((goal) =>
      and(goal.id.eq(goalId), goal.researchUploadReason.isNotNull(), goal.userId.eq(owned.userId)),
    ).updateAndCount({ researchUploadReason: null });

    return count === 0 ? unchanged(null) : null;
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
    const goal = await transaction.orm.public.Goal.where({ id: goalId, userId })
      .select("researchUploadReason")
      .first();

    if (!goal?.researchUploadReason) {
      return unchanged({ status: "noUploadRequest" } as const);
    }

    await linkGoalSources(transaction, {
      goalId,
      origin: "upload",
      sourceIds: access.sourceIds,
      userId,
    });

    const claimed = await transaction.orm.public.GoalSource.where((goalSource) =>
      and(
        goalSource.answeredAt.isNull(),
        goalSource.goalId.eq(goalId),
        goalSource.sourceId.in(access.sourceIds),
      ),
    )
      .select("sourceId")
      .updateAll({ answeredAt: new Date() });

    const sources = await transaction.orm.public.Source.where((source) =>
      source.id.in(access.sourceIds),
    )
      .select(...SOURCE_READING, "id")
      .all();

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

    await found(
      transaction.orm.public.Goal.where({ id: goalId }).updateAll({ researchUploadReason: null }),
    );

    if (![...statuses.values()].includes("reading")) {
      return {
        ...access,
        sourceIds: access.sourceIds.filter((id) => statuses.get(id) === "readable"),
      };
    }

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
  await prisma.orm.public.Goal.where({ id: goalId }).updateAndCount({ researchRunId: runId });
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function recordGoalResearchOutcome({
  goalId,
  uploadReason,
}: {
  goalId: string;
  uploadReason: ResearchUploadReason | null;
}): Promise<void> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).first();

  if (!goal) {
    return;
  }

  await writeLearnerChange({ userId: goal.userId }, async (tx) => {
    const current = await tx.orm.public.Goal.where({ id: goalId, userId: goal.userId }).first();

    if (!current || current.researchUploadReason === uploadReason) {
      return unchanged(null);
    }

    const count = await tx.orm.public.Goal.where({
      id: goalId,
      userId: goal.userId,
    }).updateAndCount({ researchUploadReason: uploadReason });

    return count === 0 ? unchanged(null) : null;
  });
}
