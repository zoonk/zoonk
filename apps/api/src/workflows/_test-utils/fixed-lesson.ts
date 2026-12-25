import { randomUUID } from "node:crypto";
import { type writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { completeLessonContent } from "@zoonk/core/library/generation/lesson-generation-state";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { taskResult } from "@zoonk/testing/task-result";
import { writeLessonContent } from "../../../../../packages/core/src/_test-utils/write-lesson-content";
import { recordedLessonFixture } from "./recorded-lesson";
import { recordedOutput } from "./recorded-outputs";

type RecordedDraft = Awaited<ReturnType<typeof writeLessonDraft>>["data"];

const [recordedSpec] = recordedOutput<{ lessons: object[] }>("lesson-spec").lessons;

export const recordedDraft = recordedOutput<RecordedDraft>("lesson-draft");

export const wrongReview = taskResult({
  issues: [
    {
      fix: "Say that vaccines train the immune system without causing the disease.",
      problem: "Screen 3 says the vaccine gives a mild case of the disease.",
      screen: 2,
    },
  ],
});

export const FIX = "A vaccine never gives you the disease.";

export const fixedDraft: RecordedDraft = {
  ...recordedDraft,
  screens: recordedDraft.screens.map((screen, index) =>
    index === 2 && screen.kind === "explanation"
      ? { ...screen, text: `${screen.text} ${FIX}` }
      : screen,
  ),
};

export async function publishRecordedLesson() {
  const workflowRunId = randomUUID();
  const chapter = await libraryChapterFixture({ title: "How vaccines train the immune system" });

  const lesson = await recordedLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    homeChapterId: chapter.id,
    level: "overview",
    spec: recordedSpec,
    specStatus: "completed",
  });

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });
  const written = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

  if (written.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${written.status}`);
  }

  await completeLessonContent({ lessonId: lesson.id, workflowRunId });
  return { lesson, plan: written.check };
}
