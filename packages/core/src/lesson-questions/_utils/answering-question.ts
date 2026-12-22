import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type LearnerScope, goalsOf } from "../../learner/_utils/learner-scope";
import { questionsOf } from "./questions-of";
import { findThreadSubject } from "./tutor-subject";

/** Uses only the question's saved goal while this revision still answers an accessible thread; never follows a goal switch. */
export async function findAnsweringQuestion({
  learner,
  questionId,
  revision,
}: {
  learner: LearnerScope;
  questionId: string;
  revision: number;
}) {
  const question = await prisma.lessonQuestion.findFirst({
    select: {
      contextSnapshot: true,
      goalId: true,
      libraryStepId: true,
      question: true,
      thread: true,
    },
    where: {
      generationRevision: revision,
      id: questionId,
      status: "running",
      ...questionsOf(learner),
    },
  });

  if (!question?.goalId) {
    return null;
  }

  const [access, goal] = await Promise.all([
    findThreadSubject({ learner, thread: question.thread }),
    prisma.goal.findFirst({ where: { id: question.goalId, ...goalsOf(learner) } }),
  ]);

  return access.status === "ready" && goal ? { goal, question, subject: access.subject } : null;
}

export async function findAnsweringGoal(
  input: Parameters<typeof findAnsweringQuestion>[0],
): Promise<Goal | null> {
  const answering = await findAnsweringQuestion(input);
  return answering?.goal ?? null;
}
