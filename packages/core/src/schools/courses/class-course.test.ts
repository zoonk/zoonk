import { db, eq, foundRow, inArray, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { writeSchoolCourse } from "../_test-utils/seeded-lesson";
import { ANA, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { readSharedLibrary } from "../access/shared-library";
import { giveWork } from "../work/give-work";
import { openNextLesson } from "../work/play-lesson";
import { seeNextLesson } from "../work/see-lesson";
import { seeToGive } from "../work/see-to-give";

describe("the course of what a class is taught", () => {
  it("is there for a class nobody added it to, and a student opens it after their teacher does", async () => {
    const [school, { curriculum }, { course, first, second }] = await Promise.all([
      makeTestSchool(),
      makeCurriculum(),
      writeSchoolCourse(),
    ]);

    const classSubjectId = await followCurriculum(school, { curriculum });

    const { id: curriculumId } = await readSharedLibrary((client) =>
      client.query.curriculumFrameworks
        .findFirst({ columns: { id: true }, where: { publisherId: curriculum } })
        .then(foundRow),
    );

    const lessonIds = [first.lesson.id, second.lesson.id];

    const setLessons = (contentStatus: "completed" | "running") =>
      db.update(tables.lessons).set({ contentStatus }).where(inArray(tables.lessons.id, lessonIds));

    const readCourse = async () => {
      const seen = await ready(askSchool(seeToGive, { classSubjectId }));
      return seen.courses.map(({ courseId }) => courseId);
    };

    await setLessons("running");

    await db
      .update(tables.courses)
      .set({ curriculumId, gradeKey: "6", language: "en", subjectKey: "math" })
      .where(eq(tables.courses.id, course.id));

    // Its first lesson is still being written, so there's nothing to open.
    await expect(readCourse()).resolves.toStrictEqual([null]);

    await setLessons("completed");

    await expect(readCourse()).resolves.toStrictEqual([course.id]);

    const place = { classSubjectId, courseId: course.id };
    const readNext = () => school.asStudent(ANA, () => ready(askSchool(seeNextLesson, place)));

    // Nobody gave the class anything, so no student finds a lesson there.
    await expect(readNext()).resolves.toStrictEqual({ lesson: null });

    await expect(
      school.asStudent(ANA, () =>
        changeSchool(openNextLesson, { ...place, lessonId: first.lesson.id }),
      ),
    ).resolves.toStrictEqual({ reason: "notYet", status: "refused" });

    await ready(
      changeSchool(giveWork, {
        classSubjectId,
        dueOn: null,
        enrollmentIds: [],
        work: { kind: "lesson", lessonId: first.lesson.id },
      }),
    );

    await expect(readNext()).resolves.toMatchObject({ lesson: { id: first.lesson.id } });

    // Another grade's course is never theirs.
    await db.update(tables.courses).set({ gradeKey: "7" }).where(eq(tables.courses.id, course.id));

    await expect(readNext()).resolves.toStrictEqual({ lesson: null });
  });
});
