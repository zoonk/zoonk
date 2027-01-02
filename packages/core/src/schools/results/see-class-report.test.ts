import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { makeOneSchool } from "../_test-utils/one-school";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool } from "../_test-utils/sign-in";
import { loadTestCurriculum } from "../_test-utils/test-curriculum";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { changeSharedLibrary } from "../access/shared-library";
import { listGradeItems } from "../library/shared-items";
import { joinPeople } from "../people/join-people";
import { type SeededName } from "../seed/seeded-ids";
import { takeClassReport } from "./export-class-report";
import { takeSchoolReport } from "./export-results";
import { seeClassReport, seeReportSkill } from "./see-class-report";

const ANA = ["Ana", "Cole"] as const;
const BO = ["Bo", "Diaz"] as const;
const CY = ["Cy", "Evans"] as const;

/** In the second of Brazil's four terms. */
const NOW = new Date("2026-06-10T15:00:00Z");
const FIRST_TERM = new Date("2026-03-10T15:00:00Z");
const SECOND_TERM = new Date("2026-05-20T15:00:00Z");

describe("one term of a class", () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let coordinator: Awaited<ReturnType<typeof userFixture>>;
  let skillId: string;
  let skillName: string;

  const place = (subject: "math" | "science" = "math") => ({
    classId: school.classId("6A"),
    classSubjectId: school.subjectId("6A", subject),
  });

  const answer = (
    name: SeededName,
    answers: string,
    startsAt: Date,
    subject: "math" | "science" = "math",
    about = skillId,
  ) =>
    school.within(async (db) => {
      const { assignmentId } = await addAnswers(db, {
        ...place(subject),
        answers,
        enrollmentId: school.enrollmentId(name),
        personId: school.personId(name),
        skillId: about,
        startsAt,
      });

      await db
        .update(tables.assignments)
        .set({ createdAt: startsAt })
        .where(eq(tables.assignments.id, assignmentId));
    });

  const report = (termKey: string | null = null) =>
    ready(askSchool(seeClassReport, { classId: place().classId, subjectId: null, termKey }));

  /** The same as a file, which asks who they are first. The term the page opens on when nobody says. */
  const takeFile = async (termKey?: string) => {
    await school.signInAgain();

    return ready(
      takeClassReport({
        classId: place().classId,
        language: "en",
        subjectId: null,
        termKey: termKey ?? (await report())?.termKey ?? "",
      }),
    );
  };

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const skill = await skillFixture();
    skillId = skill.id;
    skillName = skill.name;
    coordinator = await userFixture({ name: "Cora Lind" });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA, BO, CY], subjects: ["math", "science"] }],
      place: "BR",
      staff: [{ email: coordinator.email, name: ["Cora", "Lind"], role: "coordinator" }],
      timeZone: "America/Sao_Paulo",
    });

    await answer(ANA, "WWWW", FIRST_TERM);
    await answer(BO, "RRRR", FIRST_TERM);
    await answer(ANA, "RRRR", SECOND_TERM);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts who took part and what they knew by its end, and nothing of the other term", async () => {
    const now = await report();
    const [first = ""] = (now?.terms ?? []).map(({ key }) => key);

    expect(now).toMatchObject({
      pieces: [{ done: 1, of: 1 }],
      skills: [{ gettingThere: 0, knows: 1, name: skillName, needsHand: 0 }],
      students: 3,
      took: 1,
    });

    await expect(report(first)).resolves.toMatchObject({
      pieces: [{ done: 1 }, { done: 1 }],
      skills: [{ gettingThere: 0, knows: 1, needsHand: 1 }],
      termKey: first,
      took: 2,
    });

    const seen = await ready(
      askSchool(seeReportSkill, {
        classId: place().classId,
        skillId,
        subjectId: null,
        termKey: first,
      }),
    );

    expect(seen?.students.map(({ level, name }) => [name.short, level])).toStrictEqual([
      ["Ana", "needsHand"],
      ["Bo", "knows"],
    ]);
  });

  it("counts in a subject what it asked, though another asked the same skill", async () => {
    await answer(CY, "WWWW", SECOND_TERM, "science");
    const { classId, classSubjectId: subjectId } = place();
    const asked = { classId, subjectId, termKey: null };

    await expect(ready(askSchool(seeClassReport, asked))).resolves.toMatchObject({
      skills: [{ gettingThere: 0, knows: 1, needsHand: 0 }],
      took: 1,
    });

    const seen = await ready(askSchool(seeReportSkill, { ...asked, skillId }));

    expect(seen?.students.map(({ name }) => name.short)).toStrictEqual(["Ana"]);
  });

  it("keeps what only somebody's other record answered, once the office joined the two", async () => {
    const { id, name } = await skillFixture();
    await answer(CY, "RRRR", SECOND_TERM, "math", id);

    await ready(
      changeSchool(joinPeople, { otherId: school.personId(CY), personId: school.personId(BO) }),
    );

    // The other record's last day in the class still counts.
    vi.setSystemTime(new Date(NOW.getTime() + MS_PER_DAY));

    await expect(report()).resolves.toMatchObject({
      skills: expect.arrayContaining([expect.objectContaining({ knows: 1, name })]),
      students: 2,
    });
  });

  it("leaves out words of a language somebody went over, and says no subject for paths in two", async () => {
    await school.within(async (db) => {
      const { id: givenById } = foundRow(await db.query.schoolPeople.findFirst());

      const [words] = await db
        .insert(tables.assignments)
        .values([
          { ...place(), createdAt: SECOND_TERM, kind: "lesson" as const },
          ...(["math", "science"] as const).map((subject) => ({
            ...place(subject),
            createdAt: SECOND_TERM,
            enrollmentIds: [school.enrollmentId(subject === "math" ? BO : CY)],
            givenById,
            kind: "practice" as const,
            path: { answerIds: [], goalSkillId: skillId, id: subject, position: 1 },
          })),
        ])
        .returning();

      await db
        .insert(tables.works)
        .values({
          assignmentId: words?.id ?? "",
          classId: place().classId,
          enrollmentId: school.enrollmentId(CY),
          personId: school.personId(CY),
          state: "finished",
        });
    });

    const file = await takeFile();

    expect(
      file.use.map(({ isPaths, kind, of, subject }) => [kind, isPaths, of, subject]),
    ).toStrictEqual([
      ["practice", true, 2, ""],
      ["practice", false, 1, "Mathematics"],
    ]);
  });

  it("counts what's done after a term with it, until the next one begins", async () => {
    // The fourth ends on December 17, and a class still has work the week after.
    vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
    await school.signIn();
    await answer(BO, "RR", new Date("2026-12-20T15:00:00Z"));
    const seen = await report();

    expect(seen).toMatchObject({
      pieces: [{ done: 1 }],
      skills: [{ knows: 1, needsHand: 0 }],
      termKey: seen?.terms.at(-1)?.key,
      took: 1,
    });
  });

  it("has what's for the whole class, and everybody's paths as one line, on the page and in the file", async () => {
    const ofCy = { enrollmentId: school.enrollmentId(CY), personId: school.personId(CY) };

    await school.within(async (db) => {
      const { id: givenById } = foundRow(await db.query.schoolPeople.findFirst());

      const given = { ...place(), createdAt: SECOND_TERM, givenById, kind: "practice" as const };

      const rows = await db
        .insert(tables.assignments)
        .values([
          { ...given, title: "Fractions on a line" },
          ...[1, 2].map((position) => ({
            ...given,
            enrollmentIds: [ofCy.enrollmentId],
            path: { answerIds: [], goalSkillId: skillId, id: "one", position },
          })),
        ])
        .returning();

      // The first of the two things on it, so the path isn't done.
      await db
        .insert(tables.works)
        .values({
          ...ofCy,
          assignmentId: rows[1]?.id ?? "",
          classId: place().classId,
          state: "finished",
        });
    });

    const seen = await report();

    expect(seen?.pieces).toHaveLength(3);

    expect(seen?.pieces).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ done: 0, of: 3, title: "Fractions on a line" }),
        expect.objectContaining({ done: 0, id: null, of: 1 }),
      ]),
    );

    const file = await takeFile();

    expect(file.use.map(({ done, isPaths, of }) => ({ done, isPaths, of }))).toStrictEqual(
      seen?.pieces.map(({ done, id, of }) => ({ done, isPaths: id === null, of })),
    );
  });

  it("is a file with each student's own, for whoever gives the class work", async () => {
    const seen = await report();

    const asked = {
      classId: place().classId,
      language: "en",
      subjectId: null,
      termKey: seen?.termKey ?? "",
    };

    await expect(takeClassReport(asked)).resolves.toStrictEqual({ status: "secondStepNeeded" });

    await school.signInAgain();
    const file = await ready(takeClassReport(asked));

    expect(file).toMatchObject({
      activities: [{ isDone: true, of: 4, right: 4, student: "Ana Cole" }],
      name: "6A",
      skills: [{ knows: 1, skill: skillName }],
      studentSkills: [
        { lastOn: "2026-05-20", level: "knows", of: 4, right: 4, student: "Ana Cole" },
      ],
      took: { done: 1, of: 3 },
    });
  });

  it("names a school's students only for whoever may take its records", async () => {
    const asked = { language: "en", schoolId: school.schoolId, termKey: null };

    await expect(takeSchoolReport(asked)).resolves.toStrictEqual({ status: "secondStepNeeded" });

    await school.signInAgain();
    const whole = await ready(takeSchoolReport(asked));
    const named = await Array.fromAsync(whole.studentSkills ?? []);

    expect(named.flat().map(({ student }) => student)).toStrictEqual(["Ana Cole"]);

    // Three students are too few for a number of the grade's.
    await expect(Array.fromAsync(whole.skills)).resolves.toMatchObject([
      [{ knows: null, skill: skillName, students: null }],
    ]);

    await setSettings(school.schoolId, {
      roles: {
        coordinator: {
          access: {
            classes: "see",
            learning: "see",
            people: "see",
            results: "change",
            work: "see",
          },
          name: "Coordinator",
        },
      },
    });

    await recordSecondStep({
      sessionId: await signInToSchool(coordinator),
      userId: coordinator.id,
    });

    await expect(ready(takeSchoolReport(asked))).resolves.toMatchObject({
      activities: null,
      studentSkills: null,
    });
  });

  it("opens on the last term with any work, which a test nobody gave yet isn't", async () => {
    vi.setSystemTime(new Date("2026-08-12T15:00:00Z"));
    await school.signIn();
    const before = await report();

    await school.within((db) =>
      db
        .insert(tables.assignments)
        .values({ ...place(), createdAt: new Date("2026-08-11T15:00:00Z"), kind: "test" }),
    );

    await expect(report()).resolves.toMatchObject({ termKey: before?.termKey, took: 1 });
  });

  it("counts whoever was in the class when a term ended, after they left and after the year closes", async () => {
    const [first = ""] = ((await report())?.terms ?? []).map(({ key }) => key);

    await school.within(async (db) => {
      await db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-06-01") })
        .where(eq(tables.enrollments.id, school.enrollmentId(BO)));

      await db.update(tables.schoolYears).set({ state: "closed" });
    });

    await expect(report(first)).resolves.toMatchObject({ students: 3, took: 2 });
    await expect(report()).resolves.toMatchObject({ students: 2, took: 1 });
  });

  it("keeps a closed year's last term as it ended, whatever its students answer the next year", async () => {
    await answer(ANA, "RRRR", new Date("2026-11-18T15:00:00Z"));
    const personId = school.personId(ANA);
    const startsOn = new Date("2027-02-05");

    await school.within(async (db) => {
      const { endsOn, rules } = foundRow(await db.query.schoolYears.findFirst());
      await db.update(tables.schoolYears).set({ state: "closed" });
      await db.update(tables.enrollments).set({ endsOn });

      const year = foundRow(
        await db
          .insert(tables.schoolYears)
          .values({ endsOn: new Date("2027-12-15"), name: "2027", rules, startsOn, state: "open" })
          .returning(),
      );

      const { id: classId } = foundRow(
        await db
          .insert(tables.schoolClasses)
          .values({ gradeKeys: ["7"], name: "7A", yearId: year.id })
          .returning(),
      );

      const { id: classSubjectId } = foundRow(
        await db.insert(tables.classSubjects).values({ classId, subjectKey: "math" }).returning(),
      );

      const { id: enrollmentId } = foundRow(
        await db
          .insert(tables.enrollments)
          .values({ classId, gradeKey: "7", personId, startsOn })
          .returning(),
      );

      await addAnswers(db, {
        answers: "WWWW",
        classId,
        classSubjectId,
        enrollmentId,
        personId,
        skillId,
        startsAt: new Date("2027-03-10T15:00:00Z"),
      });
    });

    vi.setSystemTime(new Date("2027-03-20T15:00:00Z"));
    await school.signIn();

    await expect(report()).resolves.toMatchObject({
      skills: [{ gettingThere: 0, knows: 1, needsHand: 0 }],
      took: 1,
    });
  });

  it("names each student's skill by their own grade's code, and a mixed class's by both", async () => {
    const curriculum = randomUUID();

    await loadTestCurriculum({
      curriculum,
      items: [
        { code: "M5", grade: "5", id: `${curriculum}.5` },
        { code: "M6", grade: "6", id: `${curriculum}.6` },
      ],
    });

    const items = await Promise.all(
      ["5", "6"].map((gradeKey) => listGradeItems({ curriculum, gradeKey, subjectKey: "math" })),
    );

    await changeSharedLibrary((client) =>
      client
        .insert(tables.curriculumItemSkills)
        .values(
          items.flat().map(({ id: itemId }) => ({ itemId, linkedBy: "test", share: 1, skillId })),
        ),
    );

    const grades = ["5", "6"];

    await school.within(async (db) => {
      await db.update(tables.schoolClasses).set({ gradeKeys: grades });

      await db
        .update(tables.classSubjects)
        .set({ grades: grades.map((grade) => ({ curriculum, grade })) });

      await db
        .update(tables.enrollments)
        .set({ gradeKey: "5" })
        .where(eq(tables.enrollments.id, school.enrollmentId(BO)));
    });

    const now = await report();
    const [first = ""] = (now?.terms ?? []).map(({ key }) => key);

    const listCodes = (seen: typeof now) =>
      seen?.skills.map(({ codes }) => codes.map((one) => one.code));

    // Only Ana, in grade 6, answered this term.
    expect(listCodes(now)).toStrictEqual([["M6"]]);
    expect(listCodes(await report(first))).toStrictEqual([["M5", "M6"]]);

    const file = await takeFile(first);

    expect(file.studentSkills.map(({ codes, student }) => [student, codes])).toStrictEqual([
      ["Ana Cole", "M6"],
      ["Bo Diaz", "M5"],
    ]);
  });

  it("files a test by its last try, and the day by the school's own clock", async () => {
    // Ten at night in São Paulo is already tomorrow in UTC.
    await answer(BO, "RRR", new Date("2026-05-21T01:00:00Z"));
    await answer(CY, "WWW", new Date("2026-05-21T01:00:00Z"));

    await school.within(async (db) => {
      const ofCy = { enrollmentId: school.enrollmentId(CY), personId: school.personId(CY) };
      const tried = foundRow(await db.query.works.findFirst({ where: ofCy }));

      await db
        .update(tables.assignments)
        .set({ kind: "test" })
        .where(eq(tables.assignments.id, tried.assignmentId));

      await db
        .insert(tables.works)
        .values({
          ...ofCy,
          assignmentId: tried.assignmentId,
          classId: place().classId,
          state: "finished",
          try: 2,
        });
    });

    const file = await takeFile();

    expect(file.activities.find(({ student }) => student === "Cy Evans")).toMatchObject({
      isDone: true,
      of: 0,
      right: 0,
    });

    expect(file.studentSkills.map(({ lastOn, student }) => [student, lastOn])).toStrictEqual([
      ["Ana Cole", "2026-05-20"],
      ["Bo Diaz", "2026-05-20"],
    ]);
  });
});
