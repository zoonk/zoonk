import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { answerScreen } from "../../lesson-player/_test-utils/answer-screen";
import { loadToPlay } from "../lessons/_utils/given-content";
import { placeAt, playAs } from "./given-course";
import { type Persona, type TeamsWorld } from "./teams-world";

/** One of Zoonk's courses, with nothing written until `write` says so. */
export async function makeCatalogCourse(chapters: readonly (readonly string[])[]) {
  const library = await aiOrganizationFixture();

  const course = await courseFixture({
    isPublished: true,
    language: "en",
    organizationId: library.id,
    slug: `course-${randomUUID()}`,
    visibility: "public",
  });

  const made = await Promise.all(
    chapters.map(async (titles, position) => {
      const chapter = await libraryChapterFixture({
        homeCourseId: course.id,
        language: "en",
        organizationId: null,
        outlineStatus: "completed",
        visibility: "public",
      });

      await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position });

      const lessonIds = await Promise.all(
        titles.map(async (title, place) => {
          const { lesson } = await playableLessonFixture({
            lesson: {
              contentStatus: "pending",
              homeChapterId: chapter.id,
              language: "en",
              organizationId: null,
              title,
              visibility: "public",
            },
            steps: ["explanation", "check"],
          });

          await chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: place,
          });

          return lesson.id;
        }),
      );

      return { chapterId: chapter.id, lessonIds };
    }),
  );

  return {
    chapterIds: made.map(({ chapterId }) => chapterId),
    courseId: course.id,
    lessonIds: made.flatMap(({ lessonIds }) => lessonIds),
    write: (lessonIds: readonly string[]) =>
      db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(matching.lessons({ id: { in: [...lessonIds] } })),
  };
}

export async function takeLesson(
  world: TeamsWorld,
  { givenId, lessonId, persona }: { givenId: string; lessonId: string; persona: Persona },
) {
  const { answer, finish } = playAs(world, persona, { givenId, lessonId });
  const loaded = await loadToPlay({ lessonId, version: 1 });
  const steps = loaded?.lesson.steps ?? [];

  for (const step of steps) {
    const { right } = answerScreen(step);

    if (right) {
      // oxlint-disable-next-line no-await-in-loop -- One screen after the other, as somebody takes it.
      await answer({ answer: right, attemptId: randomUUID(), stepId: step.id });
    }
  }

  return finish(placeAt(steps.at(-1)?.id ?? ""));
}
