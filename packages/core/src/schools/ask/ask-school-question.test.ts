import { randomUUID } from "node:crypto";
import { type SchoolQuestionSchema } from "@zoonk/ai/tasks/schools/read-school-question";
import { type AttendanceRoll, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool } from "../_test-utils/term-marks";
import { startCase } from "../absences/hold-absence";
import { seeAbsences } from "../absences/list-absences";
import { askSchoolNow, changeSchool } from "../access/run-school-capability";
import { listClasses } from "../classes/list-classes";
import { moveStudent } from "../people/enrollments";
import { type SeededName } from "../seed/seeded-ids";
import { type QuestionAnswer, answerSchoolQuery, askSchoolQuestion } from "./ask-school-question";
import { type NumbersAnswer } from "./query-answer";
import { type SchoolQuery } from "./school-query";

const { readSchoolQuestion } = vi.hoisted(() => ({ readSchoolQuestion: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/read-school-question", () => ({ readSchoolQuestion }));

const nameStudents = (className: string, count: number) =>
  Array.from({ length: count }, (_, index) => [`Zuri${index}`, `Um${className}`] as const);

const SIX_A = [["Rosa", "Moss"], ...nameStudents("6A", 5)] as const;
const SIX_B = nameStudents("6B", 5);
const SEVEN_A = nameStudents("7A", 6);
const SEVEN_B = nameStudents("7B", 6);
const EIGHT = nameStudents("8A", 4);
const NINE = nameStudents("9A", 7);

/** A Thursday, in the last of Brazil's four terms. */
const NOW = new Date("2026-12-10T18:00:00Z");
const TODAY = "2026-12-10";
const TOMORROW = "2026-12-11";
const YESTERDAY = "2026-12-09";

const NOTHING_SAID: SchoolQuestionSchema = {
  askBack: null,
  by: null,
  classes: [],
  grades: [],
  kind: null,
  point: null,
  refuse: null,
  subjects: [],
  term: null,
  topic: null,
  when: null,
};

const GRADES: SchoolQuery = {
  by: "grade",
  classIds: [],
  gradeKeys: [],
  kind: "grades",
  point: null,
  subjectKeys: ["math"],
  termKey: null,
  topic: null,
  when: null,
};

const CAME: SchoolQuery = {
  ...GRADES,
  by: "whole",
  kind: "attendance",
  subjectKeys: [],
  when: "yesterday",
};

const ofMath = (name: string, grade: string, students: readonly SeededName[]) => ({
  grade,
  name,
  students,
  subjects: ["math", "science"],
});

function read(answer: QuestionAnswer | string): NumbersAnswer {
  if (typeof answer === "string" || answer.is !== "answer") {
    throw new Error(`Expected numbers, got ${JSON.stringify(answer)}`);
  }

  return answer;
}

const values = (answer: QuestionAnswer | string) =>
  read(answer).parts.map(({ name, value }) => [name, value]);

describe("a question about the school in somebody's own words", () => {
  let school: OneSchool;
  let teacher: Account;
  let office: Account;

  function close({
    className,
    students,
    termKey,
    value,
  }: {
    className: string;
    students: readonly SeededName[];
    termKey: string;
    value: number;
  }) {
    return school.within((db) =>
      db
        .insert(tables.termResults)
        .values(
          students.map((name) => ({
            calculated: { gradeKey: className.slice(0, 1), parts: [], value },
            classId: school.classId(className),
            classSubjectId: school.subjectId(className, "math"),
            closedAt: NOW,
            enrollmentId: school.enrollmentId(name),
            present: [],
            termKey,
          })),
        ),
    );
  }

  function saveRolls(
    taken: (Pick<AttendanceRoll, "classId" | "day" | "expected"> &
      Partial<Pick<AttendanceRoll, "classSubjectId" | "slot">> & { away: readonly string[] })[],
  ) {
    const saved = taken.map(({ away, ...roll }) => {
      const { classId } = roll;
      const rollId = randomUUID();

      return {
        marks: away.map((enrollmentId) => ({
          classId,
          code: "falta",
          enrollmentId,
          meaning: "unexcused" as const,
          rollId,
        })),
        roll: { ...roll, id: rollId, takenAt: NOW },
      };
    });

    const marks = saved.flatMap((one) => one.marks);

    return school.within(async (db) => {
      await db.insert(tables.attendanceRolls).values(saved.map(({ roll }) => roll));

      if (marks.length > 0) {
        await db.insert(tables.attendanceMarks).values(marks);
      }
    });
  }

  function takeRoll({
    away,
    className,
    slot = 1,
    students,
    subject,
  }: {
    away: readonly SeededName[];
    className: string;
    slot?: number;
    students: readonly SeededName[];
    /** Whose lesson it was, where attendance is taken in each. */
    subject?: string;
  }) {
    return saveRolls([
      {
        away: away.map((name) => school.enrollmentId(name)),
        classId: school.classId(className),
        classSubjectId: subject ? school.subjectId(className, subject) : null,
        day: parseIsoDay(YESTERDAY),
        expected: students.map((name) => school.enrollmentId(name)),
        slot,
      },
    ]);
  }

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });

    [teacher, office] = await Promise.all([
      userFixture({ name: "Theo Park" }),
      userFixture({ name: "Rita Prado" }),
    ]);

    school = await makeOneSchool({
      classes: [
        ofMath("6A", "6", SIX_A),
        ofMath("6B", "6", SIX_B),
        ofMath("7A", "7", SEVEN_A),
        ofMath("7B", "7", SEVEN_B),
        ofMath("8A", "8", EIGHT),
        ofMath("9A", "9", NINE),
      ],
      place: "BR",
      staff: [
        {
          email: teacher.email,
          name: ["Theo", "Park"],
          place: { inClass: "7B", subject: "math" },
          role: "teacher",
        },
        { email: office.email, name: ["Rita", "Prado"], role: "office" },
      ],
      timeZone: "America/Sao_Paulo",
    });

    const each = [
      { className: "6A", students: SIX_A, termKey: "3", value: 8 },
      { className: "6A", students: SIX_A, termKey: "4", value: 6 },
      { className: "6B", students: SIX_B, termKey: "3", value: 8 },
      { className: "6B", students: SIX_B, termKey: "4", value: 6 },
      { className: "7A", students: SEVEN_A, termKey: "4", value: 7 },
      { className: "7B", students: SEVEN_B, termKey: "3", value: 7 },
      { className: "7B", students: SEVEN_B, termKey: "4", value: 9 },
      { className: "8A", students: EIGHT, termKey: "4", value: 2 },
      { className: "9A", students: NINE, termKey: "3", value: 9 },
      { className: "9A", students: NINE, termKey: "4", value: 4 },
    ];

    for (const one of each) {
      // oxlint-disable-next-line no-await-in-loop -- One school, one transaction at a time.
      await close(one);
    }

    await takeRoll({ away: [["Rosa", "Moss"]], className: "6A", students: SIX_A });
    // Away in one lesson and there for the other is a student who came.
    await takeRoll({ away: [], className: "6A", slot: 2, students: SIX_A.slice(0, 1) });
    await takeRoll({ away: SEVEN_B.slice(0, 3), className: "7B", students: SEVEN_B });
    await takeRoll({ away: EIGHT.slice(0, 1), className: "8A", students: EIGHT });
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    readSchoolQuestion.mockReset();
    return school.signIn();
  });

  async function run(query: Partial<SchoolQuery>, from: SchoolQuery = GRADES) {
    const answer = await answerSchoolQuery({
      language: "en",
      query: { ...from, ...query },
      schoolId: school.schoolId,
    });

    return answer.status === "ready" ? answer.data : answer.status;
  }

  const ask = (said: string, reads: Partial<SchoolQuestionSchema>) => {
    readSchoolQuestion.mockResolvedValue({ data: { ...NOTHING_SAID, ...reads } });
    return askSchoolQuestion({ language: "en", said, schoolId: school.schoolId });
  };

  it("sends nobody's name to the model, and no number either", async () => {
    await ask("Is Rosa Moss or theo doing better in 6A? Call 11 98765-4321", { refuse: "person" });
    const [sent] = readSchoolQuestion.mock.calls[0] ?? [];
    const whole = JSON.stringify(sent);

    expect(whole).not.toMatch(/rosa|moss|theo|zuri|98765/iu);
    expect(sent).toMatchObject({ question: expect.stringContaining("6A") });
  });

  it("answers with the numbers Results shows, and finds the grade that fell", async () => {
    const answer = await ask("Which grade fell behind in math?", {
      by: "grade",
      kind: "grades",
      point: "fell",
      subjects: ["math"],
    });

    const data = answer.status === "ready" ? answer.data : "failed";

    // Grade 8 has four students. Grade 9 fell the most, but its one class is one teacher's.
    expect(values(data)).toStrictEqual([
      ["Grade 6", 0.6],
      ["Grade 7", 0.8],
      ["Grade 8", null],
      ["Grade 9", 0.4],
    ]);

    expect(read(data).pointKey).toBeNull();
  });

  it("points at a grade several classes are behind", async () => {
    const answer = read(await run({ gradeKeys: ["6", "7"], point: "fell" }));

    expect(answer.pointKey).toBe("6");
  });

  it("never puts one class's grades over another's", async () => {
    const answer = read(await run({ by: "class", point: "lowest" }));

    expect(answer.parts.map(({ name }) => name)).toStrictEqual([
      "6A",
      "6B",
      "7A",
      "7B",
      "8A",
      "9A",
    ]);

    expect(answer.pointKey).toBeNull();
  });

  it("counts who came as Today does, and hides a class of four", async () => {
    await expect(run({ by: "class", kind: "away" }, CAME).then(values)).resolves.toStrictEqual([
      ["6A", 0],
      ["7B", 3],
      ["8A", null],
    ]);

    // Six came of 6A, three of 7B's six and three of 8A's four.
    await expect(run({}, CAME).then(values)).resolves.toStrictEqual([[null, 12 / 16]]);
  });

  it("asks what's missing with each choice already filled in", async () => {
    const answer = await ask("How is grade 6?", { askBack: "kind", grades: ["6"] });

    const data = answer.status === "ready" ? answer.data : null;

    if (data?.is !== "askBack") {
      throw new Error("Expected a question back");
    }

    const grades = data.choices.find(({ key }) => key === "grades");
    readSchoolQuestion.mockClear();

    await expect(run(grades?.query ?? {}).then(values)).resolves.toStrictEqual([
      ["Mathematics", 0.6],
    ]);

    expect(readSchoolQuestion).not.toHaveBeenCalled();
  });

  it("asks for the subject and for the days when nobody said them", async () => {
    await expect(run({ subjectKeys: [] })).resolves.toMatchObject({
      gap: "subject",
      is: "askBack",
    });

    await expect(run({ when: null }, CAME)).resolves.toMatchObject({ gap: "when", is: "askBack" });
  });

  it("tells a teacher only of their own class and subject", async () => {
    await signInToSchool(teacher);
    const own = await run({ by: "class" }).then(values);

    expect(own).toStrictEqual([["7B", 0.9]]);

    await expect(
      run({ by: "class", kind: "attendance" }, CAME).then(values),
    ).resolves.toStrictEqual([["7B", 0.5]]);

    // A class of somebody else's, by its id.
    await expect(run({ classIds: [school.classId("6A")] })).resolves.toBe("notFound");
  });

  it("says how attendance changed over the year, and not by a month that just began", async () => {
    const [enrollments, classId] = [
      SIX_B.map((name) => school.enrollmentId(name)),
      school.classId("6B"),
    ];

    // All five came in September, one was away each day of October, and December has two days so far.
    const months = [
      { away: 0, days: ["2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18"] },
      { away: 1, days: ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"] },
      { away: 5, days: ["2026-12-01", "2026-12-02"] },
    ];

    await saveRolls(
      months.flatMap(({ away, days }) =>
        days.map((day) => ({
          away: enrollments.slice(0, away),
          classId,
          day: parseIsoDay(day),
          expected: enrollments,
        })),
      ),
    );

    const asked = { classIds: [classId], point: "fell", when: null } as const;
    const came = read(await run({ ...asked, classIds: [classId] }, CAME));

    expect(came.query.by).toBe("month");
    expect(came.parts).toHaveLength(3);
    expect(came.change).toStrictEqual({ before: 1, is: "fell", value: 0.8 });

    // Asked about who was away, it answers in the same words they used.
    const away = read(
      await run({ classIds: [classId], kind: "away", point: "rose", when: null }, CAME),
    );

    expect(away).toMatchObject({ change: { before: 0, is: "rose", value: 0.2 }, unit: "share" });
  });

  it("never lets two days say whether it's getting worse", async () => {
    const year = read(await run({ by: "day", point: "fell", when: null }, CAME));

    expect(year.query.by).toBe("month");

    const week = read(await run({ by: "day", point: "fell", when: "thisWeek" }, CAME));

    expect(week).toMatchObject({
      comparedWith: { period: { from: "2026-11-30", to: "2026-12-06" } },
      parts: [{ key: "whole" }],
    });
  });

  it("says how one number changed since the time before", async () => {
    const november = read(
      await run({ classIds: [school.classId("6B")], point: "fell", when: "lastMonth" }, CAME),
    );

    // Nobody took attendance in November, so there's nothing in it to have fallen.
    expect(november.parts).toStrictEqual([]);

    const math = read(await run({ gradeKeys: ["6"], point: "fell" }));

    expect(math).toMatchObject({
      change: { before: 0.8, is: "fell", value: 0.6 },
      parts: [{ value: 0.6 }],
      pointKey: null,
    });

    const month = read(await run({ point: "fell", when: "thisMonth" }, CAME));

    expect(month).toMatchObject({
      change: { is: "tooFew" },
      comparedWith: { period: { from: "2026-11-01", to: "2026-11-30" } },
    });
  });

  it("never says nothing fell when what fell the most can't be named", async () => {
    // Grade 9 fell the most, and it's one class, so one teacher.
    const answer = read(await run({ point: "fell" }));

    expect(answer.pointKey).toBeNull();
    expect(answer.change).toMatchObject({ count: 2, is: "some", way: "fell" });
    expect(answer.comparedWith?.term).not.toBeNull();
  });

  it("counts a teacher's questions as Results counts them for the principal", async () => {
    const [classId, assignmentId] = [school.classId("7B"), randomUUID()];

    await school.within(async (db) => {
      await db
        .insert(tables.assignments)
        .values({
          classId,
          classSubjectId: school.subjectId("7B", "math"),
          givenById: school.personId(["Theo", "Park"]),
          id: assignmentId,
          kind: "practice",
        });

      const works = SEVEN_B.map((name) => ({
        assignmentId,
        classId,
        enrollmentId: school.enrollmentId(name),
        id: randomUUID(),
        personId: school.personId(name),
        state: "finished" as const,
      }));

      await db.insert(tables.works).values(works);

      // Each answers three questions and gets one right. Asked again, they all know, which isn't counted.
      await db
        .insert(tables.workAnswers)
        .values(
          works.flatMap(({ id: workId, personId }) =>
            [1, 2, 3, 4].map((question) => ({
              answer: {},
              answeredAt: NOW,
              assignmentId,
              personId,
              questionKey: question === 4 ? "1" : String(question),
              round: question === 4 ? 2 : 1,
              submissionId: randomUUID(),
              verdict: question === 1 || question === 4 ? ("right" as const) : ("wrong" as const),
              via: "screen" as const,
              workId,
            })),
          ),
        );
    });

    const asked: Partial<SchoolQuery> = {
      by: "class",
      classIds: [classId],
      kind: "questionsRight",
    };

    const seenAbove = values(await run(asked));
    await signInToSchool(teacher);
    const seenByTeacher = values(await run(asked));

    expect(seenAbove).toStrictEqual([[null, 0.33]]);
    expect(seenByTeacher).toStrictEqual(seenAbove);
  });

  it("tells the office of attendance and students, and not of grades", async () => {
    await signInToSchool(office);

    await expect(run({})).resolves.toBe("notFound");

    await expect(run({ by: "grade", kind: "students" }, CAME).then(values)).resolves.toStrictEqual([
      ["Grade 6", 11],
      ["Grade 7", 12],
      ["Grade 8", 4],
      ["Grade 9", 7],
    ]);

    const answer = await ask("Which grade is best in math?", {
      by: "grade",
      kind: "grades",
      subjects: ["math"],
    });

    expect(answer).toMatchObject({ data: { is: "refused", why: "notHere" } });
  });

  it("refuses a query that names what the school doesn't have", async () => {
    const answer = await ask("How is astronomy?", { kind: "grades", subjects: ["astronomy"] });

    expect(answer).toMatchObject({ data: { is: "refused", why: "other" } });
  });

  it("gives the day's try back when the model couldn't be asked", async () => {
    readSchoolQuestion.mockRejectedValue(new Error("Down"));

    await expect(
      askSchoolQuestion({ language: "en", said: "How many came?", schoolId: school.schoolId }),
    ).resolves.toStrictEqual({ reason: "failed", status: "refused" });
  });

  async function missed(className: string, subjectKeys: string[]) {
    const classIds = [school.classId(className)];
    return read(await run({ classIds, kind: "away", subjectKeys }, CAME));
  }

  it("counts who missed a subject by its own lessons, and says when nobody can tell", async () => {
    await takeRoll({ away: SIX_B.slice(0, 2), className: "6B", students: SIX_B, subject: "math" });
    await takeRoll({ away: [], className: "6B", slot: 2, students: SIX_B, subject: "science" });

    await expect(missed("6B", ["math"])).resolves.toMatchObject({ parts: [{ value: 2 }] });
    await expect(missed("6B", ["science"])).resolves.toMatchObject({ parts: [{ value: 0 }] });
    await expect(missed("6B", [])).resolves.toMatchObject({ parts: [{ value: 0 }] });
    await expect(missed("7B", ["math"])).resolves.toMatchObject({ notBySubject: true, parts: [] });
  });

  it("keeps a child in today's class until the day they move", async () => {
    const personId = school.personId(SIX_A[0]);
    const { schoolId } = school;

    const away = startCase([{ at: NOW, personId: null, step: "away" }]);

    await school.within((db) =>
      db
        .insert(tables.absences)
        .values({ day: parseIsoDay(TODAY), personId, ...away })
        .returning()
        .then(foundRow),
    );

    await expect(
      changeSchool(moveStudent, { classId: school.classId("6B"), from: TOMORROW, personId }),
    ).resolves.toMatchObject({ status: "ready" });

    const count = async (className: string) => {
      const classIds = [school.classId(className)];
      return read(await run({ classIds, kind: "unexplained", when: null }, CAME)).parts[0]?.value;
    };

    await expect(count("6A")).resolves.toBe(1);
    await expect(count("6B")).resolves.toBe(0);

    await expect(askSchoolNow(seeAbsences, { schoolId })).resolves.toMatchObject({
      data: { absences: [{ className: "6A" }] },
    });

    await expect(askSchoolNow(listClasses, { schoolId })).resolves.toMatchObject({
      data: {
        classes: expect.arrayContaining([
          expect.objectContaining({ name: "6A", students: 6 }),
          expect.objectContaining({ name: "6B", students: 5 }),
        ]),
      },
    });
  });

  it("tells a teacher's two classes of one grade apart", async () => {
    await school.within((db) =>
      db
        .insert(tables.schoolRoles)
        .values({
          classSubjectId: school.subjectId("7A", "math"),
          personId: school.personId(["Theo", "Park"]),
          reach: "classSubject",
          role: "teacher",
          startsAt: parseIsoDay("2026-03-01"),
        })
        .returning()
        .then(foundRow),
    );

    await signInToSchool(teacher);
    const answer = await run({ by: "whole", gradeKeys: ["7"] });

    expect(read(answer).query.by).toBe("class");

    expect(values(answer)).toStrictEqual([
      ["7A", 0.7],
      ["7B", 0.9],
    ]);
  });
});
