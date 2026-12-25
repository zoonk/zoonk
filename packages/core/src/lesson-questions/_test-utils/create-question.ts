import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../_test-utils/mock-session";
import { askLesson } from "./ask-question";

type LessonSteps = NonNullable<Parameters<typeof playableLessonFixture>[0]>["steps"];

export async function createLessonQuestionFixture({ steps }: { steps?: LessonSteps } = {}) {
  const [user, { lesson, steps: lessonSteps }] = await Promise.all([
    userFixture(),
    playableLessonFixture({ steps }),
  ]);

  mockSession(user.id);

  const created = await askLesson({
    context: { kind: "lesson" },
    lessonId: lesson.id,
    question: "How does this connect?",
  });

  return { lesson, question: created, steps: lessonSteps, user };
}
