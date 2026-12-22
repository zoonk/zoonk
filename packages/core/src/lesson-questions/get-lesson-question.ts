import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import {
  lessonQuestionResourceQuery,
  markItemTurnAnswered,
  toLessonQuestionResource,
} from "./_utils/question-resource";
import { questionsOf } from "./_utils/questions-of";
import { inTutorReaderScript } from "./_utils/tutor-reader";
import { findThreadSubject } from "./_utils/tutor-subject";

/** Requires ownership; omits the immutable AI snapshot. */
export async function getLessonQuestion({ questionId }: { questionId: string }) {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(questionId)) {
    return { status: "notFound" as const };
  }

  const question = await prisma.lessonQuestion.findFirst({
    include: { ...lessonQuestionResourceQuery.include, thread: true },
    omit: lessonQuestionResourceQuery.omit,
    where: { id: questionId, ...questionsOf(learner) },
  });

  if (!question) {
    return { status: "notFound" as const };
  }

  const access = await findThreadSubject({ learner, thread: question.thread });

  if (access.status !== "ready") {
    return access;
  }

  const resource = await markItemTurnAnswered({
    question: await toLessonQuestionResource(question),
  });

  return {
    question: await inTutorReaderScript(resource, {
      subject: access.subject,
      userId: learner.userId,
    }),
    status: "ready" as const,
  };
}
