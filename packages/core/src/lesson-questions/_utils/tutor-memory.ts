import "server-only";
import { MemoryCategory, and, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { markMemoryFactsUsed } from "../../memory/_utils/mark-facts-used";
import { type MemoryFactForTask, findMemoryForTask } from "../../memory/get-memory-for-task";
import { type MemoryChange } from "../../memory/memory-contract";
import { updateMemoryFromActivity } from "../../memory/update-memory-from-activity";
import { findThreadSubject } from "./tutor-subject";

const TUTOR_MEMORY_CATEGORIES = Object.values(MemoryCategory);

/** Memory failures never block an answer; markTutorMemoryUsed records only facts used in a personal answer. */
export async function findTutorMemory({
  goalId,
  question,
  userId,
}: {
  goalId: string | null;
  question: string;
  userId: string;
}): Promise<MemoryFactForTask[]> {
  const { data: facts, error } = await safeAsync(() =>
    findMemoryForTask({
      analytics: { contentScope: "personal", distinctId: userId, goalId: goalId ?? undefined },
      categories: TUTOR_MEMORY_CATEGORIES,
      includeSensitive: true,
      need: `A tutor answering the learner's question about their studies: ${question}`,
      userId,
    }),
  );

  if (error) {
    logWarning(`Could not read memory for the tutor of learner ${userId}.`, error);
    return [];
  }

  return facts;
}

/** Recording failures do not block the answer. */
export async function markTutorMemoryUsed({
  facts,
  userId,
}: {
  facts: readonly MemoryFactForTask[];
  userId: string;
}): Promise<string[]> {
  const { error } = await safeAsync(() =>
    markMemoryFactsUsed({ ids: facts.map((fact) => fact.id), now: new Date(), userId }),
  );

  if (error) {
    logWarning(`Could not record the memory the tutor read for learner ${userId}.`, error);
  }

  return facts.map((fact) => fact.statement);
}

async function learnFromExchange({
  questionId,
  userId,
}: {
  questionId: string;
  userId: string;
}): Promise<MemoryChange[]> {
  const question = await prisma.orm.public.LessonQuestion.where((row) =>
    and(
      row.id.eq(questionId),
      row.teachingChange.none(),
      row.thread.some((thread) => thread.userId.eq(userId)),
    ),
  )
    .select("answer", "goalId", "question", "sharedAnswerId", "status")
    .include("thread")
    .first();

  if (!question?.answer || question.status !== "completed" || question.sharedAnswerId) {
    return [];
  }

  const access = await findThreadSubject({ learner: { userId }, thread: question.thread });

  if (access.status !== "ready") {
    return [];
  }

  return updateMemoryFromActivity({
    ...(question.goalId && { goalId: question.goalId }),
    source: {
      id: questionId,
      kind: "chat",
      language: access.subject.language,
      messages: [
        { role: "learner", text: question.question },
        { role: "tutor", text: question.answer },
      ],
    },
    userId,
  });
}

/** Call after saving the answer; `rememberTutorAnswer` reports a failure without undoing the answer. */
export function rememberTutorExchange({
  questionId,
  userId,
}: {
  questionId: string;
  userId: string;
}): Promise<MemoryChange[]> {
  return learnFromExchange({ questionId, userId });
}
