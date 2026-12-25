import { type LessonQuestionContextSnapshot } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { db, eq, foundRow, sameAs, tables } from "@zoonk/db";
import "server-only";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getBuddyConversationsCacheTag } from "../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../entitlements/_utils/entitlement-viewer";
import { type UsageDecision } from "../entitlements/contract";
import { getLearnerTimeZone } from "../learner/_utils/goal-time-zone";
import { type LearnerScope } from "../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { grantGlasses } from "../milestones/grant-glasses";
import { settleActivityOnboardingMissions } from "../onboarding-missions/activity-onboarding-missions";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { type MissionMomentView } from "../sessions/completion-contract";
import { loadMissionMoment } from "../sessions/missions/mission-moment";
import { settleLearnerMissions } from "../sessions/missions/settle-learner-missions";
import { saveDayBeforeActivity } from "../sessions/save-day-before-activity";
import { admitQuestion } from "./_utils/admit-question";
import { type AskedQuestion, type WordSuggestion, toAskedQuestion } from "./_utils/asked-question";
import { toDatabaseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { ensureTutorThread } from "./_utils/ensure-tutor-thread";
import { mistakeQuestionWhere } from "./_utils/mistake-scope";
import {
  type LessonQuestionResourceSource,
  lessonQuestionResourceQuery,
  markItemTurnAnswered,
  toLessonQuestionResource,
} from "./_utils/question-resource";
import { questionsOf } from "./_utils/questions-of";
import { getLessonQuestionRequestFingerprint } from "./_utils/request-fingerprint";
import { lockLessonQuestionThread } from "./_utils/thread-lock";
import { toTutorClaimSubject } from "./_utils/tutor-claim-subject";
import { buildTutorContextSnapshot } from "./_utils/tutor-context-snapshot";
import { getTutorAskedEvent } from "./_utils/tutor-events";
import { type TutorSubject, findTutorSubject } from "./_utils/tutor-subject";
import { findTutorThread, getSubjectThreadColumn } from "./_utils/tutor-thread";
import { blockingQuestionWhere } from "./answer-status";
import { type CreateLessonQuestionInput, type TutorTarget } from "./contract";

async function settleAskedQuestion({
  questionId,
  userId,
}: {
  questionId: string;
  userId: string;
}): Promise<{
  missionMoment: MissionMomentView | null;
  onboardingMissions: OnboardingMissionsView | null;
}> {
  const timeZone = await getLearnerTimeZone({ userId });
  const source = { id: questionId, kind: "buddyQuestion" };

  await settleLearnerMissions({ source, timeZone, userId });

  const [missionMoment, onboardingMissions] = await Promise.all([
    loadMissionMoment({ source, timeZone, userId }),
    settleActivityOnboardingMissions({ userId }),
  ]);

  return { missionMoment, onboardingMissions };
}

type PersistedQuestionOutcome =
  | Awaited<ReturnType<typeof getCreateLessonQuestionOutcome>>
  | { decision: Exclude<UsageDecision, { status: "allowed" }>; status: "usageRefused" };

type QuestionWriteOutcome = PersistedQuestionOutcome | { status: "notFound" };

async function finishCreatedQuestion({
  outcome,
  subject,
  userId,
}: {
  outcome: QuestionWriteOutcome;
  subject: TutorSubject;
  userId: string;
}) {
  if (outcome.status !== "created") {
    return outcome;
  }

  if (subject.kind === "plan") {
    revalidateCacheTags([getBuddyConversationsCacheTag(userId, subject.goal.id)]);
  }

  const [question, settled] = await Promise.all([
    markItemTurnAnswered({ question: outcome.question }),
    settleAskedQuestion({ questionId: outcome.question.id, userId }),
  ]);

  return { ...settled, question, status: outcome.status };
}

async function getCreateLessonQuestionOutcome({
  question,
  requestFingerprint,
}: {
  question: LessonQuestionResourceSource;
  requestFingerprint: string;
}) {
  if (question.requestFingerprint !== requestFingerprint) {
    return { status: "conflict" as const };
  }

  return { question: await toLessonQuestionResource(question), status: "created" as const };
}

function findExistingLessonQuestion({
  learner,
  requestId,
  subject,
}: {
  learner: LearnerScope;
  requestId: string;
  subject: TutorSubject;
}) {
  return db.query.lessonQuestions.findFirst({
    ...lessonQuestionResourceQuery,
    where: {
      ...questionsOf(learner),
      requestId,
      thread: { ...getSubjectThreadColumn(subject), userId: learner.userId },
    },
  });
}

async function persistLessonQuestion({
  asked,
  contextSnapshot,
  goalId,
  input,
  requestFingerprint,
  stepId,
  stepNumber,
  subject,
  viewer,
}: {
  asked: AskedQuestion;
  contextSnapshot: LessonQuestionContextSnapshot;
  /** The goal whose plan the snapshot holds; null without one. */
  goalId: string | null;
  input: CreateLessonQuestionInput;
  requestFingerprint: string;
  stepId: string | null;
  stepNumber: number | null;
  subject: TutorSubject;
  viewer: EntitlementViewer;
}) {
  const { userId } = viewer;
  const mistakeId = "mistakeId" in input.context ? input.context.mistakeId : undefined;

  return writeLearnerChange<QuestionWriteOutcome>({ userId }, async (transaction) => {
    const thread = await ensureTutorThread({ subject, transaction, userId });

    if (!thread) {
      return unchanged({ status: "notFound" });
    }

    await lockLessonQuestionThread({ threadId: thread.id, transaction });

    const existingQuestion = await transaction.query.lessonQuestions.findFirst({
      ...lessonQuestionResourceQuery,
      where: { requestId: input.requestId, threadId: thread.id },
    });

    if (existingQuestion) {
      if (viewer.organizationId && existingQuestion.goalId !== goalId) {
        return unchanged({ status: "conflict" });
      }

      return unchanged(
        await getCreateLessonQuestionOutcome({ question: existingQuestion, requestFingerprint }),
      );
    }

    const askedAt = new Date();

    const unfinishedQuestion = await transaction.query.lessonQuestions.findFirst({
      columns: { id: true },
      where: {
        ...mistakeQuestionWhere(mistakeId),
        ...blockingQuestionWhere({ now: askedAt }),
        libraryStepId: sameAs(stepId),
        threadId: thread.id,
      },
    });

    if (unfinishedQuestion) {
      return unchanged({ status: "conflict" });
    }

    const questionSnapshot = {
      ...toDatabaseLessonQuestionContextSnapshot(contextSnapshot),
      ...(mistakeId && { mistakeId }),
    };

    const [created] = await Promise.all([
      transaction
        .insert(tables.lessonQuestions)
        .values({
          contextKind: input.context.kind,
          contextSnapshot: questionSnapshot,
          ...(subject.kind === "plan" && { createdAt: askedAt }),
          goalId,
          libraryStepId: stepId,
          question: asked.question,
          requestFingerprint,
          requestId: input.requestId,
          stepNumber,
          suggestion: asked.suggestion,
          threadId: thread.id,
        })
        .returning()
        .then(foundRow),
      transaction
        .update(tables.lessonQuestionThreads)
        .set({ updatedAt: askedAt })
        .where(eq(tables.lessonQuestionThreads.id, thread.id))
        .returning()
        .then(foundRow),
    ]);

    const admission = await admitQuestion({
      question: created,
      subject: toTutorClaimSubject({ goalId, subject }),
      transaction,
      viewer,
    });

    if (admission.status !== "admitted") {
      return unchanged(admission);
    }

    await grantGlasses(transaction, { glasses: "diamond", userId });

    const event = getTutorAskedEvent({ input, subject, suggestion: asked.suggestion });
    after(() => trackLearnerEvents({ events: [event], userId }));

    return getCreateLessonQuestionOutcome({ question: admission.question, requestFingerprint });
  });
}

/** Requires a learner session and current subject access; builds all content-bearing context on the server. */
export async function createLessonQuestion({
  input,
  target,
  wordSuggestion,
}: {
  input: CreateLessonQuestionInput;
  target: TutorTarget;
  /** Without a suggestion translator, supplied text remains a personal question. */
  wordSuggestion?: WordSuggestion;
}) {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" as const };
  }

  const { userId } = viewer;
  const access = await findTutorSubject({ learner: viewer, target });

  if (access.status !== "ready") {
    return access;
  }

  const { subject } = access;
  const requestFingerprint = getLessonQuestionRequestFingerprint(input);

  const knownThread = subject.kind === "plan" ? await findTutorThread({ subject, userId }) : null;

  if (knownThread?.status === "notFound") {
    return knownThread;
  }

  const existingQuestion =
    !knownThread || knownThread.thread
      ? await findExistingLessonQuestion({ learner: viewer, requestId: input.requestId, subject })
      : null;

  if (existingQuestion) {
    return finishCreatedQuestion({
      outcome: await getCreateLessonQuestionOutcome({
        question: existingQuestion,
        requestFingerprint,
      }),
      subject,
      userId,
    });
  }

  // Save the offered day before a question can complete one of its missions.
  await saveDayBeforeActivity({ organizationId: viewer.organizationId, userId });

  const [context, asked] = await Promise.all([
    buildTutorContextSnapshot({ context: input.context, learner: viewer, subject }),
    toAskedQuestion({ input, language: subject.language, wordSuggestion }),
  ]);

  if (context.status !== "ready") {
    return context;
  }

  const outcome = await persistLessonQuestion({
    asked,
    contextSnapshot: context.contextSnapshot,
    goalId: context.goalId,
    input,
    requestFingerprint,
    stepId: context.stepId,
    stepNumber: context.stepNumber,
    subject,
    viewer,
  });

  if (outcome.status === "created") {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return finishCreatedQuestion({ outcome, subject, userId });
}
