import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { type ClaimSubject } from "../entitlements/_utils/find-sponsor";
import { claimUsage } from "../entitlements/claim-usage";
import { type UsageDecision } from "../entitlements/contract";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type MemoryChange } from "../memory/memory-contract";
import { getSession } from "../users/get-session";
import { claimAnswerInTransaction } from "./_utils/answer-claim";
import { markClaimedLessonQuestionAnswerFailed } from "./_utils/failed-answer";
import { loadLearnerNames } from "./_utils/learner-names";
import { lessonQuestionResourceOmit } from "./_utils/question-resource";
import {
  type CompleteLessonQuestionAnswerInput,
  saveCompletedAnswer,
} from "./_utils/save-completed-answer";
import { toTutorClaimSubject } from "./_utils/tutor-claim-subject";
import { findTutorMemory, markTutorMemoryUsed, rememberTutorExchange } from "./_utils/tutor-memory";
import { inTutorReaderScript, loadTutorReader } from "./_utils/tutor-reader";
import { findThreadSubject } from "./_utils/tutor-subject";

async function getQuestionAnswerAccess({
  questionId,
  userId,
}: {
  questionId: string;
  userId: string;
}) {
  const thread = await prisma.lessonQuestionThread.findFirst({
    where: { questions: { some: { id: questionId } }, userId },
  });

  return thread ? findThreadSubject({ thread, userId }) : { status: "notFound" as const };
}

/** Release the claimed revision before propagating infrastructure failures. */
async function claimTutorUsage({
  question,
  subject,
  userId,
}: {
  question: { questionId: string; revision: number };
  subject: ClaimSubject;
  userId: string;
}): Promise<UsageDecision> {
  try {
    return await claimUsage({
      kind: "tutorMessage",
      subject,
      targetId: question.questionId,
      tutorRevision: question.revision,
    });
  } catch (error) {
    await markClaimedLessonQuestionAnswerFailed({
      questionId: question.questionId,
      revision: question.revision,
      userId,
    });

    throw error;
  }
}

type AnswerClaimOutcome = Awaited<ReturnType<typeof claimAnswerInTransaction>>;

type ClaimedQuestion = Extract<AnswerClaimOutcome, { status: "ready" }>["claim"];

/** Shared answers never read personal memory; allowance must succeed before any memory read. */
async function claimTutorAnswer({
  question,
  subject,
  userId,
}: {
  question: ClaimedQuestion;
  subject: ClaimSubject;
  userId: string;
}): Promise<
  | { holdId?: string; learnerMemory: string[]; shareAnswer: boolean; status: "ready" }
  | Exclude<UsageDecision, { status: "allowed" }>
> {
  const usage = await claimTutorUsage({ question, subject, userId });

  if (usage.status !== "allowed") {
    await markClaimedLessonQuestionAnswerFailed({
      questionId: question.questionId,
      revision: question.revision,
      userId,
    });

    return usage;
  }

  const { holdId } = usage;

  if (question.shareAnswer) {
    return { holdId, learnerMemory: [], shareAnswer: true, status: "ready" };
  }

  const facts = await findTutorMemory({
    goalId: question.goalId,
    question: question.question,
    userId,
  });

  const learnerMemory = await markTutorMemoryUsed({ facts, userId });

  return { holdId, learnerMemory, shareAnswer: false, status: "ready" };
}

function getAnswerAnalytics({
  goalId,
  holdId,
  userId,
}: {
  goalId: string | null;
  holdId?: string;
  userId: string;
}): Pick<AiGenerationContext, "distinctId" | "goalId" | "holdId"> {
  return { distinctId: userId, ...(goalId && { goalId }), ...(holdId && { holdId }) };
}

/** Requires the owner session; an existing shared answer completes immediately without allowance or memory reads, giving back a message charged when it was asked. */
export async function claimLessonQuestionAnswer(input: { questionId: string }) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(input.questionId)) {
    return { status: "notFound" as const };
  }

  const userId = session.user.id;
  const access = await getQuestionAnswerAccess({ questionId: input.questionId, userId });

  if (access.status !== "ready") {
    return access;
  }

  const now = new Date();

  const claimed = await writeLearnerChange<AnswerClaimOutcome>({ userId }, async (transaction) => {
    const result = await claimAnswerInTransaction({ input, now, transaction, userId });

    return result.status === "conflict" || result.status === "notFound"
      ? unchanged(result)
      : result;
  });

  if (claimed.status === "shared") {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);

    return inTutorReaderScript(
      { answer: claimed.answer, questionId: claimed.questionId, status: "shared" as const },
      { subject: access.subject, userId },
    );
  }

  if (claimed.status !== "ready") {
    return claimed;
  }

  const {
    addressForm,
    contextSnapshot,
    goalId,
    learnerNeeds,
    practitioner,
    priorTurns,
    question,
    questionId,
    revision,
  } = claimed.claim;

  const [tutor, learnerNames, reader] = await Promise.all([
    claimTutorAnswer({
      question: claimed.claim,
      subject: toTutorClaimSubject({ goalId, subject: access.subject }),
      userId,
    }),
    loadLearnerNames(userId),
    loadTutorReader({ contextSnapshot, goalId, userId }),
  ]);

  if (tutor.status !== "ready") {
    return { decision: tutor, status: "usageRefused" as const };
  }

  const { holdId, learnerMemory, shareAnswer } = tutor;

  return {
    claim: {
      addressForm,
      analytics: getAnswerAnalytics({ goalId, holdId, userId }),
      contextSnapshot,
      learnerMemory,
      /** Only use these names to exclude them from outgoing web searches. */
      learnerNames,
      learnerNeeds,
      practitioner,
      priorTurns,
      question,
      questionId,
      /** Who reads the streamed answer: its text is written in their script as it streams. */
      reader,
      revision,
      shareAnswer,
    },
    status: "ready" as const,
  };
}

async function getConditionalWriteOutcome({
  questionId,
  updatedCount,
  userId,
}: {
  questionId: string;
  updatedCount: number;
  userId: string;
}) {
  if (updatedCount > 0) {
    return { status: "updated" as const };
  }

  const exists = await prisma.lessonQuestion.findFirst({
    omit: lessonQuestionResourceOmit,
    where: { id: questionId, thread: { userId } },
  });

  return exists ? { status: "stale" as const } : { status: "notFound" as const };
}

/** Saves only the current owned revision; learn personal memory separately after completion. */
export async function completeLessonQuestionAnswer(input: CompleteLessonQuestionAnswerInput) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(input.questionId)) {
    return { status: "notFound" as const };
  }

  const saved = await saveCompletedAnswer({ input, userId: session.user.id });

  const outcome = await getConditionalWriteOutcome({
    questionId: input.questionId,
    updatedCount: saved.count,
    userId: session.user.id,
  });

  return outcome;
}

/** Shared, unsaved, or another learner's answers never affect memory. */
export async function rememberLessonQuestionAnswer({
  questionId,
}: {
  questionId: string;
}): Promise<MemoryChange[]> {
  const session = await getSession();

  if (!session || !isUuid(questionId)) {
    return [];
  }

  return rememberTutorExchange({ questionId, userId: session.user.id });
}

/**
 * Changes only the owned current revision; stale streaming failures have no effect. An answer that
 * failed before any of its words reached the learner gives its tutor message back
 * (`answerShown: false`); one they saw part of keeps it, and a retry of the question is free.
 */
export async function failLessonQuestionAnswer({
  answerShown,
  questionId,
  revision,
}: {
  answerShown: boolean;
  questionId: string;
  revision: number;
}) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(questionId)) {
    return { status: "notFound" as const };
  }

  const updated = await markClaimedLessonQuestionAnswerFailed({
    givesBack: !answerShown,
    questionId,
    revision,
    userId: session.user.id,
  });

  return getConditionalWriteOutcome({
    questionId,
    updatedCount: updated.count,
    userId: session.user.id,
  });
}
