import { LEVEL_TEST_LEVELS } from "@zoonk/ai/tasks/language/level-test-levels";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { levelTestBankFixture } from "@zoonk/testing/fixtures/level-tests";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { endWriting } from "../../library/official-units/writing-rows";
import { makeOneSchool } from "../_test-utils/one-school";
import { CONTRACT } from "../_test-utils/school-contracts";
import { addSchoolSession } from "../_test-utils/school-session";
import { writeSchoolCourse } from "../_test-utils/seeded-lesson";
import { asSomeone, signInWithSchoolSession } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { toCourseSubject } from "../classes/class-shape";
import { claimOwedContent } from "../content/claim-owed-content";
import { moveStudent } from "../people/enrollments";
import { joinPeople } from "../people/join-people";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { openNextLesson, startLesson } from "../work/play-lesson";
import { seeLanguageWeeks, setWeeklyMinutes } from "./language-weeks";
import {
  checkLanguageStart,
  moveLanguageStudent,
  seeLanguageStudent,
  seeMyLanguage,
} from "./placement";

const students = Array.from({ length: 30 }, (_, index) => ["Ari", `Student ${index}`] as const);

const SPANISH = { language: "en", targetLanguage: "es" };

async function languageClass(pair = SPANISH, { check = false } = {}) {
  const [school, { course, first, second }, organization] = await Promise.all([
    makeOneSchool({
      classes: [{ grade: "6", name: "6A", students, subjects: ["math"] }],
      contract: CONTRACT,
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
    }),
    writeSchoolCourse(),
    aiOrganizationFixture(),
  ]);

  const courseId = course.id;
  const classSubjectId = school.subjectId("6A", "math");

  const language = { check, from: pair.language, stage: "youngTeens", to: pair.targetLanguage };

  await db
    .update(tables.courses)
    .set({
      format: "language",
      organizationId: organization.id,
      outlineStatus: "completed",
      ...pair,
    })
    .where(eq(tables.courses.id, courseId));

  await db.update(tables.lessons).set(pair).where(eq(tables.lessons.id, first.lesson.id));

  await db
    .update(tables.lessons)
    .set({ contentStatus: "running", ...pair })
    .where(eq(tables.lessons.id, second.lesson.id));

  await school.within((client) =>
    client
      .update(tables.classSubjects)
      .set({
        grades: [{ course: courseId, grade: "6", language }],
        subjectKey: toCourseSubject(courseId),
      })
      .where(eq(tables.classSubjects.id, classSubjectId)),
  );

  return { classSubjectId, courseId, lessonId: first.lesson.id, next: second.lesson.id, school };
}

describe("a class starting a language together", () => {
  it("keeps Monday's practice through a Thursday transfer and a new amount for one student", async () => {
    freezeClock(new Date("2026-10-05T16:00:00Z"));

    const { school, classSubjectId, courseId, lessonId } = await languageClass();
    const name = foundRow(students);
    const personId = school.personId(name);
    const classId = school.classId("6A");
    const into = school.classId("6B");
    const subject = school.subjectId("6B", "Spanish");

    await school.within(async (client) => {
      const { grades, subjectKey } = foundRow(
        await client.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
      );

      await client
        .insert(tables.schoolClasses)
        .values({ gradeKeys: ["6"], id: into, name: "6B", yearId: school.yearId });

      await client
        .insert(tables.classSubjects)
        .values({ classId: into, grades, id: subject, subjectKey });

      const assignment = foundRow(
        await client
          .insert(tables.assignments)
          .values({
            classId,
            classSubjectId,
            content: { questions: [] },
            kind: "lesson",
            lessonId,
            lessonVersion: 1,
          })
          .returning(),
      );

      await client
        .insert(tables.works)
        .values({
          assignmentId: assignment.id,
          classId,
          enrollmentId: school.enrollmentId(name),
          finishedAt: new Date(),
          personId,
          seconds: 660,
          startedAt: new Date("2026-10-05T15:49:00Z"),
          state: "finished",
        });
    });

    const destination = { classSubjectId: subject };

    await ready(changeSchool(setWeeklyMinutes, { ...destination, enrollmentIds: [], minutes: 20 }));
    vi.setSystemTime(new Date("2026-10-08T16:00:00Z"));

    const { enrollmentId } = await ready(
      changeSchool(moveStudent, { classId: into, from: "2026-10-08", personId }),
    );

    const change = { ...destination, enrollmentIds: [enrollmentId], minutes: 30 };

    await ready(changeSchool(setWeeklyMinutes, change));

    const { own, rule, weeks } = await ready(askSchool(seeLanguageWeeks, destination));
    const practice = { minutes: 11, target: 20 };

    expect(rule).toStrictEqual({ enrollmentIds: [], from: "2026-10-05", minutes: 20 });
    expect(own).toStrictEqual([{ enrollmentIds: [enrollmentId], minutes: 30 }]);
    expect(weeks[0]?.students).toMatchObject([{ ...practice, enrollmentId }]);

    await signInWithSchoolSession({ personId, schoolId: school.schoolId });

    await expect(
      ready(askSchool(seeMyLanguage, { ...destination, courseId })),
    ).resolves.toMatchObject({ week: practice });
  });

  it("keeps a teacher's move when the student sends a check answer from before the move", async () => {
    const { pair } = await levelTestBankFixture({ levels: LEVEL_TEST_LEVELS });
    const { school, classSubjectId, courseId } = await languageClass(pair);
    const personId = school.personId(foundRow(students));
    const place = { classSubjectId, courseId };
    const student = { ...place, personId };
    const { chapters } = await ready(askSchool(seeLanguageStudent, student));
    const chapterId = foundRow(chapters).id;
    const signIn = () => signInWithSchoolSession({ personId, schoolId: school.schoolId });

    await signIn();

    const { question } = await ready(changeSchool(checkLanguageStart, { ...place, answer: null }));
    const answer = { answerIndex: 0, questionId: foundRow(question).id };

    await school.signIn();
    await ready(changeSchool(moveLanguageStudent, { ...student, chapterId }));
    await signIn();

    await expect(
      ready(changeSchool(checkLanguageStart, { ...place, answer })),
    ).resolves.toStrictEqual({ question: null });

    const saved = await school.within((client) =>
      client.query.studentCourses.findFirst({ where: { courseId, personId } }),
    );

    expect(saved).toMatchObject({
      chapterId,
      check: null,
      level: null,
      movedById: expect.any(String),
    });
  });

  it("opens one assignment for thirty students and claims the next lesson only once", async () => {
    const { school, next, ...place } = await languageClass();
    const { schoolId } = school;

    const identities = await Promise.all(
      students.map(async (name) => {
        const token = await addSchoolSession({ personId: school.personId(name), schoolId });
        const request = new Headers({ [SCHOOL_SESSION_HEADER]: token });
        return { account: null, request, sessionId: null };
      }),
    );

    const assignments = await Promise.all(
      identities.map((identity) =>
        asSomeone(identity, async () => {
          const { assignmentId } = await ready(changeSchool(openNextLesson, place));

          await ready(
            changeSchool(startLesson, { assignmentId, lessonId: place.lessonId, version: 1 }),
          );

          return assignmentId;
        }),
      ),
    );

    expect(new Set(assignments).size).toBe(1);

    const due = await school.within((client) =>
      client.query.schoolDues.findMany({
        columns: { rowId: true },
        where: { kind: "writeLanguageLesson" },
      }),
    );

    expect(due).toStrictEqual([{ rowId: next }]);

    const work = {
      kind: "writeLanguageLesson" as const,
      rowId: foundRow(due).rowId,
      schoolId,
      tries: 1,
    };

    const claim = () => claimOwedContent({ now: new Date(), owed: [work] });
    const runs = (await Promise.all([claim(), claim()])).flatMap((result) => result.runs);
    const rows = await db.query.contentWritings.findMany({ where: { itemId: next } });

    await endWriting({ ids: rows.map((row) => row.id), state: "written" });

    expect(runs.map((run) => run.itemId)).toStrictEqual([next]);
    expect(rows).toHaveLength(1);
  });

  it("goes on from what a student did under another record, once the office joined the two", async () => {
    const { classSubjectId, courseId, lessonId, next, school } = await languageClass();
    const [kept = ["", ""], other = ["", ""]] = students;
    const classId = school.classId("6A");

    await school.within(async (client) => {
      const { id: assignmentId } = foundRow(
        await client
          .insert(tables.assignments)
          .values({ classId, classSubjectId, content: {}, kind: "lesson", lessonId })
          .returning(),
      );

      await client
        .insert(tables.works)
        .values({
          assignmentId,
          classId,
          enrollmentId: school.enrollmentId(other),
          finishedAt: new Date(),
          personId: school.personId(other),
          seconds: 600,
          state: "finished",
        });
    });

    await ready(
      changeSchool(joinPeople, {
        otherId: school.personId(other),
        personId: school.personId(kept),
      }),
    );

    const { weeks } = await ready(askSchool(seeLanguageWeeks, { classSubjectId }));
    const [{ students: listed } = { students: [] }] = weeks;

    expect(listed).toHaveLength(students.length - 1);

    expect(listed.filter(({ minutes }) => minutes > 0)).toMatchObject([
      { minutes: 10, personId: school.personId(kept) },
    ]);

    await signInWithSchoolSession({ personId: school.personId(kept), schoolId: school.schoolId });

    await expect(
      ready(askSchool(seeMyLanguage, { classSubjectId, courseId })),
    ).resolves.toMatchObject({
      lesson: { id: lessonId, review: true },
      lessonOn: next,
      week: { minutes: 10 },
    });
  });

  it("asks for the lesson after one our checks held back", async () => {
    const { school, lessonId, next } = await languageClass();

    await db
      .update(tables.lessons)
      .set({ setAsideAt: new Date() })
      .where(eq(tables.lessons.id, lessonId));

    const { runs } = await claimOwedContent({
      now: new Date(),
      owed: [{ kind: "writeLanguageLesson", rowId: lessonId, schoolId: school.schoolId, tries: 1 }],
    });

    await endWriting({
      ids: (await db.query.contentWritings.findMany({ where: { itemId: next } })).map(
        ({ id }) => id,
      ),
      state: "written",
    });

    expect(runs.map(({ itemId }) => itemId)).toStrictEqual([next]);
  });

  it("starts at lesson 1 before the check has questions, and offers it once it does", async () => {
    const pair = { language: "en", targetLanguage: "awa" };
    const { school, lessonId, ...place } = await languageClass(pair, { check: true });
    const { classSubjectId, courseId } = place;
    const personId = school.personId(foundRow(students));
    await signInWithSchoolSession({ personId, schoolId: school.schoolId });
    const see = () => ready(askSchool(seeMyLanguage, { classSubjectId, courseId }));

    // Somebody is still writing them.
    await db
      .insert(tables.languageLevelTests)
      .values({ ...pair, content: {}, model: "", promptVersion: "", runId: "school" });

    await expect(see()).resolves.toMatchObject({ check: "none", lesson: { id: lessonId } });

    await db
      .update(tables.languageLevelTests)
      .set({ content: { questions: [{}], speaking: [] } })
      .where(matching.languageLevelTests(pair));

    await expect(see()).resolves.toMatchObject({ check: "start" });

    const { assignmentId } = await ready(
      changeSchool(openNextLesson, { classSubjectId, courseId, lessonId }),
    );

    await school.within((client) =>
      client
        .insert(tables.works)
        .values({
          assignmentId,
          classId: school.classId("6A"),
          enrollmentId: school.enrollmentId(foundRow(students)),
          finishedAt: new Date(),
          personId,
          startedAt: new Date(),
          state: "finished",
        }),
    );

    // Whoever did lesson 1 meanwhile goes on, and may still take it.
    await expect(see()).resolves.toMatchObject({ check: "offer" });
  });
});
