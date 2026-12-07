import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getSession } from "../users/get-session";
import {
  lessonQuestionResourceQuery,
  markItemTurnAnswered,
  toLessonQuestionResource,
} from "./_utils/question-resource";
import { inTutorReaderScript } from "./_utils/tutor-reader";
import { findThreadSubject } from "./_utils/tutor-subject";

/** Requires ownership; omits the immutable AI snapshot. */
export async function getLessonQuestion({ questionId }: { questionId: string }) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(questionId)) {
    return { status: "notFound" as const };
  }

  const question = await prisma.lessonQuestion.findFirst({
    include: { ...lessonQuestionResourceQuery.include, thread: true },
    omit: lessonQuestionResourceQuery.omit,
    where: { id: questionId, thread: { userId: session.user.id } },
  });

  if (!question) {
    return { status: "notFound" as const };
  }

  const access = await findThreadSubject({ thread: question.thread, userId: session.user.id });

  if (access.status !== "ready") {
    return access;
  }

  const resource = await markItemTurnAnswered({
    question: await toLessonQuestionResource(question),
  });

  return {
    question: await inTutorReaderScript(resource, {
      subject: access.subject,
      userId: session.user.id,
    }),
    status: "ready" as const,
  };
}
