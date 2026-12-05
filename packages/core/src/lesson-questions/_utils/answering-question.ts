import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { findThreadSubject } from "./tutor-subject";

/** Uses only the question's saved goal while this revision still answers an accessible thread; never follows a goal switch. */
export async function findAnsweringQuestion({
  questionId,
  revision,
  userId,
}: {
  questionId: string;
  revision: number;
  userId: string;
}) {
  const question = await prisma.lessonQuestion.findFirst({
    select: {
      contextSnapshot: true,
      goalId: true,
      libraryStepId: true,
      question: true,
      thread: true,
    },
    where: { generationRevision: revision, id: questionId, status: "running", thread: { userId } },
  });

  if (!question?.goalId) {
    return null;
  }

  const [access, goal] = await Promise.all([
    findThreadSubject({ thread: question.thread, userId }),
    prisma.goal.findFirst({ where: { id: question.goalId, userId } }),
  ]);

  return access.status === "ready" && goal ? { goal, question, subject: access.subject } : null;
}

export async function findAnsweringGoal(
  input: Parameters<typeof findAnsweringQuestion>[0],
): Promise<Goal | null> {
  const answering = await findAnsweringQuestion(input);
  return answering?.goal ?? null;
}
