import "server-only";
import { type Filter, db } from "@zoonk/db";
import { type TutorSubject } from "./tutor-subject";

const NOT_FOUND = { status: "notFound" } as const;

export function getSubjectThreadColumn(subject: TutorSubject) {
  switch (subject.kind) {
    case "call":
      return { languageConversationId: subject.call.id } satisfies Filter<"lessonQuestionThreads">;
    case "chapter":
      return { chapterId: subject.chapterId } satisfies Filter<"lessonQuestionThreads">;
    case "item":
      return { itemId: subject.item.id } satisfies Filter<"lessonQuestionThreads">;
    case "lesson":
      return { libraryLessonId: subject.lesson.id } satisfies Filter<"lessonQuestionThreads">;
    case "mock":
      return { mockExamId: subject.mockExamId } satisfies Filter<"lessonQuestionThreads">;
    case "plan":
      return {
        goalId: subject.goal.id,
        id: subject.conversationId,
        kind: subject.kind,
      } satisfies Filter<"lessonQuestionThreads">;
    case "subject":
      return {
        subjectGoalId: subject.goal.id,
        subjectKey: subject.syllabusSubject.key,
      } satisfies Filter<"lessonQuestionThreads">;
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
    const thread = await db.query.lessonQuestionThreads.findFirst({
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
      (await db.query.tutorQuestionActivities.findFirst({
        columns: { questionId: true },
        where: { conversationId: subject.conversationId },
      }))
    ) {
      return NOT_FOUND;
    }

    return { status: "ready" as const, thread };
  }

  const thread = await db.query.lessonQuestionThreads.findFirst({
    where: { ...getSubjectThreadColumn(subject), userId },
  });

  return { status: "ready" as const, thread };
}
