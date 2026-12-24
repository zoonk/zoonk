import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInWithSchoolSession } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { readYear } from "../years/saved-year";
import { changeClosedMark, shareTerm } from "./close-term";
import { decideYear } from "./council";
import { closeClassYear } from "./papers";
import { saveComment } from "./reports";
import { saveMarks } from "./save-marks";
import { shareYear, takeBackYear } from "./share-year";
import { seeSharedMarks } from "./shared-marks";

const QUENTIN = ["Quentin", "Shaw"] as const;
const MOTHER = ["Maya", "Shaw"] as const;
const A_DAY_MS = 24 * 60 * 60_000;
/** Four terms close one after another, and then the year. */
const A_WHOLE_YEAR_MS = 60_000;

const NOTHING = { outcome: null, year: null };

function passTime(ms: number): void {
  vi.setSystemTime(new Date(Date.now() + ms));
}

describe("how a year ended", { timeout: A_WHOLE_YEAR_MS }, () => {
  let school: OneSchool;
  let classId: string;
  let classSubjectId: string;
  let recoveryId: string;
  let termKeys: string[];

  // Quentin averages 5 where 6 passes, so there's a second exam and then the teachers' council.
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [QUENTIN], subjects: ["math"] }],
      families: [{ children: [{ maySee: true, name: QUENTIN }], name: MOTHER, relation: "mother" }],
      place: "BR",
      // Students sign in only where two people are named to answer them.
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
      year: 2026,
    });

    classId = school.classId("6A");
    classSubjectId = school.subjectId("6A", "math");
    const { rules } = await school.within((db) => readYear(db, school.yearId));
    termKeys = rules.terms.map(({ key }) => key);
    vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));

    await writeDays({ className: "6A", days: 5, missed: [], rules, school, students: [QUENTIN] });

    const columns = await writeColumns(school, [
      ...termKeys.map((termKey) => ({
        className: "6A",
        marks: [[QUENTIN, 5]] as const,
        subject: "math",
        termKey,
      })),
      {
        className: "6A",
        isRecovery: true,
        marks: [],
        subject: "math",
        termKey: termKeys.at(-1) ?? "",
      },
    ]);

    recoveryId = columns.at(-1) ?? "";
    await school.signIn();
    await closeTerms({ className: "6A", school, subject: "math", termKeys });

    for (const termKey of termKeys) {
      // oxlint-disable-next-line no-await-in-loop -- One term after another.
      await ready(changeSchool(shareTerm, { classSubjectId, termKey }));
    }

    passTime(2 * A_DAY_MS);
    await school.signIn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** What each of them reads of the year, with every term already theirs. */
  const read = async () => {
    const readAs = async (kind: "family" | "student") => {
      await signInWithSchoolSession({
        kind,
        personId: school.personId(kind === "student" ? QUENTIN : MOTHER),
        schoolId: school.schoolId,
      });

      const marks = await ready(askSchool(seeSharedMarks, { personId: school.personId(QUENTIN) }));

      expect(marks.terms).toHaveLength(termKeys.length);

      const [student] = marks.paper.students;
      return { outcome: student?.outcome, year: student?.subjects[0]?.year };
    };

    const seen = { family: await readAs("family"), student: await readAs("student") };
    await school.signIn();
    return seen;
  };

  const takeSecondExam = (value: number) =>
    changeSchool(saveMarks, {
      classSubjectId,
      marks: [
        {
          columnId: recoveryId,
          enrollmentId: school.enrollmentId(QUENTIN),
          typed: { is: "mark", value },
          was: { is: "blank" },
        },
      ],
    });

  const decision = { present: ["Paula Nadar"], why: "Went from 4 to 6" };

  const decide = (is: "failed" | "passed", { isShared }: { isShared?: true } = {}) =>
    changeSchool(decideYear, {
      classId,
      decision: is,
      ...decision,
      enrollmentId: school.enrollmentId(QUENTIN),
      isShared,
    });

  it("reaches nobody before it's shared, and then the student first and the family after", async () => {
    const nobody = { family: NOTHING, student: NOTHING };

    await expect(read()).resolves.toStrictEqual(nobody);

    await ready(takeSecondExam(5.5));

    await expect(read()).resolves.toStrictEqual(nobody);

    await ready(decide("passed"));

    await expect(read()).resolves.toStrictEqual(nobody);

    await expect(changeSchool(shareYear, { classId })).resolves.toStrictEqual({
      reason: "notClosed",
      status: "refused",
    });

    await ready(changeSchool(closeClassYear, { classId }));

    // They can still change their mind, since nobody was told.
    await ready(decide("failed"));
    await ready(decide("passed"));

    await expect(read()).resolves.toStrictEqual(nobody);

    await ready(changeSchool(shareYear, { classId }));
    await ready(changeSchool(takeBackYear, { classId }));

    const { familySeesAt, studentSeesAt } = await ready(changeSchool(shareYear, { classId }));

    await expect(read()).resolves.toStrictEqual(nobody);

    const ended = { outcome: "passedByCouncil", year: 5.5 };
    vi.setSystemTime(new Date(studentSeesAt));

    await expect(read()).resolves.toStrictEqual({ family: NOTHING, student: ended });

    vi.setSystemTime(new Date(familySeesAt));

    await expect(read()).resolves.toStrictEqual({ family: ended, student: ended });

    await expect(changeSchool(takeBackYear, { classId })).resolves.toStrictEqual({
      reason: "alreadySeen",
      status: "refused",
    });
  });

  it("changes after that only with a reason and a second step, and is shared again", async () => {
    await ready(takeSecondExam(5.5));
    await ready(decide("passed"));
    await ready(changeSchool(closeClassYear, { classId }));
    const { familySeesAt } = await ready(changeSchool(shareYear, { classId }));
    vi.setSystemTime(new Date(familySeesAt));
    await school.signIn();

    await expect(changeSchool(closeClassYear, { classId })).resolves.toStrictEqual({
      reason: "termClosed",
      status: "refused",
    });

    await expect(decide("failed")).resolves.toStrictEqual({
      reason: "yearShared",
      status: "refused",
    });

    await expect(decide("failed", { isShared: true })).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });

    await school.signInAgain();
    await ready(decide("failed", { isShared: true }));

    // Somebody read it, so it can't be taken back to change it again with no second step.
    await expect(changeSchool(takeBackYear, { classId })).resolves.toStrictEqual({
      reason: "alreadySeen",
      status: "refused",
    });

    // Out of sight until the next calm hour, whoever had read it.
    await expect(read()).resolves.toStrictEqual({ family: NOTHING, student: NOTHING });

    passTime(A_DAY_MS);

    await expect(read()).resolves.toMatchObject({
      family: { outcome: "failed" },
      student: { outcome: "failed" },
    });

    // The second exam had been added up wrong: he passes by the rules, and nobody's word is needed.
    await school.signInAgain();

    await ready(
      changeSchool(changeClosedMark, {
        classSubjectId,
        mark: {
          columnId: recoveryId,
          enrollmentId: school.enrollmentId(QUENTIN),
          typed: { is: "mark", value: 8 },
          was: { is: "mark", value: 5.5 },
        },
        why: "Added up wrong",
      }),
    );

    await expect(read()).resolves.toStrictEqual({ family: NOTHING, student: NOTHING });

    passTime(A_DAY_MS);
    const { student } = await read();

    expect(student.outcome).toBe("passed");
  });

  it("asks for the same to change a comment that was shared", async () => {
    const [termKey = ""] = termKeys;

    const comment = {
      classSubjectId,
      enrollmentId: school.enrollmentId(QUENTIN),
      termKey,
      text: "Compares ratios with ease.",
    };

    await expect(changeSchool(saveComment, comment)).resolves.toStrictEqual({
      reason: "whyNeeded",
      status: "refused",
    });

    const withReason = { ...comment, why: "It was about somebody else" };

    await expect(changeSchool(saveComment, withReason)).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });

    await school.signInAgain();
    await ready(changeSchool(saveComment, withReason));

    const history = await school.within((db) =>
      db.schoolHistory.findFirstOrThrow({ where: { capability: "saveComment" } }),
    );

    expect(history).toMatchObject({
      after: { comment: comment.text, why: withReason.why },
      before: { comment: "" },
    });
  });
});
