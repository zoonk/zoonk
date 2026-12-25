import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";

export const details = {
  categories: ["health" as const, "science" as const],
  description: "Immunology is how the body tells friend from foe.",
  foreignLanguage: null,
  landingPage: {
    audience: ["Parents deciding on vaccines"],
    outcomes: ["Explain how a vaccine trains memory cells"],
    valueProposition: "Make sense of vaccine news.",
  },
};

export const provenance = {
  generatedAt: "2026-09-27T12:00:00.000Z",
  model: "openai/gpt-6-luna",
  promptVersion: "details-test",
  runId: "details-run-1",
};

export async function outlinedCourse(attrs?: Parameters<typeof courseFixture>[0]) {
  const course = await courseFixture({ title: "Immunology", ...attrs });

  const [chapter] = await Promise.all([
    libraryChapterFixture({ description: "How antibodies find germs", title: "Antibodies" }),
    attrs?.description
      ? null
      : db
          .update(tables.courses)
          .set({ description: null })
          .where(eq(tables.courses.id, course.id))
          .returning()
          .then(foundRow),
  ]);

  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, level: "overview" });

  return course;
}
