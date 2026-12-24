import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInWithSchoolSession } from "../_test-utils/sign-in";
import { type OneSchool, closeTerms, writeColumns, writeDays } from "../_test-utils/term-marks";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { readYear } from "../years/saved-year";
import { shareTerm } from "./close-term";
import { printSharedPaper, readSharedPaperToPrint } from "./papers-to-print";

/** What crosses to whoever draws the paper. */
const asked = vi.hoisted(() => [] as unknown[]);

vi.mock("../../follow-ups/ask-api", () => ({
  askApiForFile: async (request: unknown) => {
    asked.push(request);
    return new Response("%PDF");
  },
}));

const QUENTIN = ["Quentin", "Shaw"] as const;
const LENA = ["Lena", "Ortiz"] as const;
const MOTHER = ["Maya", "Shaw"] as const;
const FATHER = ["Frank", "Shaw"] as const;
const NEIGHBOR = ["Nora", "Ortiz"] as const;
const A_YEAR_MS = 60_000;
const A_DAY_MS = 24 * 60 * 60_000;

describe("a child's report card as a paper", { timeout: A_YEAR_MS }, () => {
  let school: OneSchool;
  let classSubjectId: string;
  let termKeys: string[];

  const signInAs = (kind: "family" | "student", name: readonly [string, string]) =>
    signInWithSchoolSession({ kind, personId: school.personId(name), schoolId: school.schoolId });

  const print = () => printSharedPaper({ personId: school.personId(QUENTIN) });

  const readFor = (audience: "family" | "student") =>
    readSharedPaperToPrint({
      audience,
      personId: school.personId(QUENTIN),
      schoolId: school.schoolId,
    });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    asked.length = 0;

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [QUENTIN, LENA], subjects: ["math"] }],
      families: [
        {
          children: [{ maySee: true, name: QUENTIN }],
          email: "mother@example.com",
          name: MOTHER,
          relation: "mother",
        },
        {
          // He may not see how his child is doing.
          children: [{ maySee: false, name: QUENTIN }],
          email: "father@example.com",
          name: FATHER,
          relation: "father",
        },
        {
          children: [{ maySee: true, name: LENA }],
          email: "neighbor@example.com",
          name: NEIGHBOR,
          relation: "mother",
        },
      ],
      place: "BR",
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
      year: 2026,
    });

    classSubjectId = school.subjectId("6A", "math");
    const { rules } = await school.within((db) => readYear(db, school.yearId));
    termKeys = rules.terms.slice(0, 2).map(({ key }) => key);
    vi.setSystemTime(new Date(`${rules.ends}T12:00:00Z`));

    await writeDays({
      className: "6A",
      days: 5,
      missed: [],
      rules,
      school,
      students: [QUENTIN, LENA],
    });

    // Nine in the term that's shared, and a two the school hasn't said yet.
    await writeColumns(
      school,
      termKeys.map((termKey, index) => ({
        className: "6A",
        marks: [
          [QUENTIN, index === 0 ? 9 : 2],
          [LENA, 7],
        ] as const,
        subject: "math",
        termKey,
      })),
    );

    await school.signIn();
    await closeTerms({ className: "6A", school, subject: "math", termKeys });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("has what the school shared, once it's the family's hour, and nothing before or besides", async () => {
    await expect(readFor("family")).resolves.toStrictEqual([]);

    await ready(changeSchool(shareTerm, { classSubjectId, termKey: termKeys[0] ?? "" }));

    // Shared, and its hour hasn't come.
    await expect(readFor("family")).resolves.toStrictEqual([]);

    await signInAs("family", MOTHER);

    await expect(print()).resolves.toBeNull();

    vi.setSystemTime(new Date(Date.now() + 2 * A_DAY_MS));
    const [paper, ...others] = await readFor("family");

    expect(others).toStrictEqual([]);
    expect(paper?.card.student).toBe("Quentin Shaw");

    const marks = paper?.card.rows.flatMap(({ values }) => values);

    expect(["9", "2", "7"].map((mark) => marks?.some((one) => one.startsWith(mark)))).toStrictEqual(
      [true, false, false],
    );
  });

  it("is only for whoever may see that child's marks, and only ids cross to the printer", async () => {
    await ready(changeSchool(shareTerm, { classSubjectId, termKey: termKeys[0] ?? "" }));
    vi.setSystemTime(new Date(Date.now() + 2 * A_DAY_MS));

    await signInAs("family", FATHER);

    await expect(print()).resolves.toBeNull();

    await signInAs("family", NEIGHBOR);

    await expect(print()).resolves.toBeNull();

    // A teacher prints a class's, from the class.
    await school.signIn();

    await expect(print()).resolves.toBeNull();
    expect(asked).toStrictEqual([]);

    await signInAs("family", MOTHER);

    await expect(print()).resolves.not.toBeNull();

    await signInAs("student", QUENTIN);

    await expect(print()).resolves.not.toBeNull();

    const { schoolId } = school;
    const personId = school.personId(QUENTIN);

    expect(asked).toMatchObject([
      { input: { audience: "family", personId, schoolId }, path: "school-papers" },
      { input: { audience: "student", personId, schoolId }, path: "school-papers" },
    ]);
  });
});
