import { prisma, related } from "@zoonk/db";

/** What staff read of a question, with where it was asked and who asked it. */
export const reviewedQuestion = prisma.orm.public.LessonQuestion.fragment((questions) =>
  questions
    .select(
      "answer",
      "contextKind",
      "createdAt",
      "finishReason",
      "generationRevision",
      "id",
      "model",
      "provider",
      "question",
      "requestedModel",
      "runId",
      "status",
      "stepNumber",
      "updatedAt",
    )
    .include("goal", (goal) => goal.select("kind", "title"))
    .include("thread", (thread) =>
      thread
        .select("itemId", "kind")
        .include("chapter", (chapter) =>
          chapter.select("title").include("homeCourse", (course) => course.select("id", "title")),
        )
        .include("goal", (goal) => goal.select("kind", "title"))
        .include("languageConversation", (conversation) => conversation.select("titleSnapshot"))
        .include("libraryLesson", (lesson) =>
          lesson
            .select("id", "title")
            .include("homeChapter", (chapter) =>
              chapter
                .select("title")
                .include("homeCourse", (course) => course.select("id", "title")),
            ),
        )
        .include("mockExam", (mock) =>
          mock.select("id").include("goal", (goal) => goal.select("kind", "title")),
        )
        .include("subjectGoal", (goal) => goal.select("kind", "title"))
        .include("user", (user) => user.select("email", "id", "name", "username")),
    ),
);

type ReviewedQuestion = NonNullable<
  Awaited<ReturnType<ReturnType<typeof reviewedQuestion>["first"]>>
>;

/** Every question has a thread, and every thread a learner. */
export function toReviewedQuestion(question: ReviewedQuestion) {
  const thread = related(question.thread);
  return { ...question, thread: { ...thread, user: related(thread.user) } };
}
