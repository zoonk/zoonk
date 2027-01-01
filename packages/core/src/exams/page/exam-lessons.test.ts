import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { examSkillGraphFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { listSubjectCourses, listSubjectLessons } from "./exam-lessons";

async function subjectFixture(weights: readonly number[]) {
  const [{ course, lessons }, reading] = await Promise.all([
    catalogCourseFixture({ language: "pt", lessonCounts: weights.map(() => 1) }),
    examBlueprintFixture({ language: "pt" }),
  ]);

  const skills = await Promise.all(
    weights.map(async (weight) => ({ id: (await skillFixture({ language: "pt" })).id, weight })),
  );

  await examSkillGraphFixture({
    blueprint: reading,
    graph: {
      skills: skills.map(({ id, weight }, round) => ({
        courseIds: [course.id],
        lessons: 1,
        name: "Topic",
        round,
        skillId: id,
        weight,
      })),
    },
  });

  return { lessonIds: lessons.flat().map(({ id }) => id), readingId: reading.id, skills };
}

async function readLessonIds(readingId: string) {
  const courses = await listSubjectCourses({ language: "pt", readingIds: [readingId] });
  return (await listSubjectLessons(courses)).map(({ id }) => id);
}

describe(listSubjectLessons, () => {
  it("shows a subject's first lesson on what the exam asks most, or its first when none is on it", async () => {
    const { lessonIds, readingId, skills } = await subjectFixture([2, 5]);
    const [opening, heaviest] = lessonIds;

    await expect(readLessonIds(readingId)).resolves.toStrictEqual([opening]);

    await Promise.all(
      skills.map(({ id }, index) =>
        lessonSkillFixture({ lessonId: lessonIds[index] ?? "", skillId: id }),
      ),
    );

    await expect(readLessonIds(readingId)).resolves.toStrictEqual([heaviest]);
  });
});
