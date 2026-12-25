import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { workInSchool } from "../access/work-in-school";
import { seededId } from "../seed/seeded-ids";
import { loadGivenLesson, toLessonContent } from "../work/given-lesson";
import { toJson } from "../work/to-json";

/** What a class and one of its students have to do with a lesson. */
export type GivenPlace = {
  assignmentId: string;
  courseId: string;
  lessonId: string;
  nextLessonId: string;
  stepId: string;
  workId: string;
};

type Place = { classId: string; classSubjectId: string; enrollmentId: string; schoolId: string };

function toGivenIds({ classSubjectId, enrollmentId }: Place) {
  return {
    assignmentId: seededId(classSubjectId, "assignment"),
    workId: seededId(enrollmentId, "work"),
  };
}

/** A course of two lessons for this age, whose first screen explains and whose next ones ask. */
export async function writeSchoolCourse() {
  const [course, chapter, skill, first, second] = await Promise.all([
    courseFixture({ stage: "youngTeens" }),
    libraryChapterFixture(),
    skillFixture(),
    playableLessonFixture({
      lesson: { stage: "youngTeens" },
      steps: ["explanation", "check", "typedAnswer"],
    }),
    playableLessonFixture({ lesson: { stage: "youngTeens" }, steps: ["check"] }),
  ]);

  await db
    .insert(tables.courseChapters)
    .values({ chapterId: chapter.id, courseId: course.id, level: "beginner", position: 0 });

  await Promise.all(
    [first, second].flatMap(({ lesson }, position) => [
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    ]),
  );

  return { course, first, second, skill };
}

/** Gives the course's first lesson to a class, already opened by one of its students. */
export async function giveSchoolLesson(
  place: Place,
  { course, first, second }: Awaited<ReturnType<typeof writeSchoolCourse>>,
): Promise<GivenPlace> {
  const ids = toGivenIds(place);
  const { classId, classSubjectId, enrollmentId, schoolId } = place;
  const lesson = await loadGivenLesson({ lessonId: first.lesson.id, version: 1 });
  const stepId = first.steps.find((step) => step.kind === "check")?.id;

  if (!lesson || !stepId) {
    throw new Error("Expected the seeded lesson to play.");
  }

  await workInSchool(schoolId, async ({ db: client }) => {
    const { gradeKey, personId } = foundRow(
      await client.query.enrollments.findFirst({ where: { id: enrollmentId } }),
    );

    await client
      .update(tables.classSubjects)
      .set({ grades: [{ course: course.id, grade: gradeKey }] })
      .where(eq(tables.classSubjects.id, classSubjectId));

    await client
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson(toLessonContent(lesson)),
        id: ids.assignmentId,
        kind: "lesson",
        lessonId: lesson.id,
        lessonVersion: 1,
      });

    await client
      .insert(tables.works)
      .values({ assignmentId: ids.assignmentId, classId, enrollmentId, id: ids.workId, personId });
  });

  return {
    ...ids,
    courseId: course.id,
    lessonId: lesson.id,
    nextLessonId: second.lesson.id,
    stepId,
  };
}
