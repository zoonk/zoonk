import "server-only";
import { prisma } from "@zoonk/db";
import { type TutorSubject } from "./tutor-subject";

const NOT_FOUND = { status: "notFound" } as const;

export function getSubjectThreadColumn(subject: TutorSubject) {
  switch (subject.kind) {
    case "call":
      return { languageConversationId: subject.call.id };
    case "chapter":
      return { chapterId: subject.chapterId };
    case "item":
      return { itemId: subject.item.id };
    case "lesson":
      return { libraryLessonId: subject.lesson.id };
    case "mock":
      return { mockExamId: subject.mockExamId };
    case "plan":
      return { goalId: subject.goal.id, id: subject.conversationId, kind: subject.kind };
    case "subject":
      return { subjectGoalId: subject.goal.id, subjectKey: subject.syllabusSubject.key };
    default:
      return subject satisfies never;
  }
}

export async function findTutorThread({
  subject,
  userId,
}: {
  subject: TutorSubject;
  userId: string;
}) {
  if (subject.kind === "plan") {
    const thread = await prisma.lessonQuestionThread.findUnique({
      where: { id: subject.conversationId },
    });

    if (
      thread &&
      (thread.userId !== userId || thread.kind !== "plan" || thread.goalId !== subject.goal.id)
    ) {
      return NOT_FOUND;
    }

    if (
      !thread &&
      (await prisma.tutorQuestionActivity.findFirst({
        select: { questionId: true },
        where: { conversationId: subject.conversationId },
      }))
    ) {
      return NOT_FOUND;
    }

    return { status: "ready" as const, thread };
  }

  const thread = await prisma.lessonQuestionThread.findFirst({
    where: { ...getSubjectThreadColumn(subject), userId },
  });

  return { status: "ready" as const, thread };
}
